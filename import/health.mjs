// Only read the fields needed for local estimates from Apple's export.xml.
// No DOM, uploads, external entities or file-sized strings.
const HOUR = 3_600_000
const DAY = 24 * HOUR
const ASLEEP = /^HKCategoryValueSleepAnalysisAsleep(?:Core|Deep|REM|Unspecified)?$/
const INVALID_FILE = 'Select export.xml from the unzipped Apple Health export.'
const INCOMPLETE = 'Incomplete Apple Health export. Unzip the full archive and select export.xml.'

function timestamp(value) {
  const match = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)(?:\.\d+)? ([+-])(\d\d):?(\d\d)$/.exec(value)
  if (match) {
    const [, date, time, sign, hours, minutes] = match
    const local = Date.parse(date + 'T' + time + 'Z')
    const offset = (sign === '-' ? -1 : 1) * (+hours * 60 + +minutes) * 60_000
    if (hours <= 14 && minutes < 60 && Number.isFinite(local) &&
        new Date(local).toISOString().startsWith(date + 'T' + time)) {
      return {utc: local - offset, offset}
    }
  }
  throw new Error('An Apple Health date is invalid. Choose an unmodified export.xml.')
}

// Scan only relevant opening tags, including those split across UTF-8 chunks.
// A literal > inside a quoted attribute is legal XML. Comments and CDATA are
// skipped as opaque text, and the Apple DTD is never interpreted.
function tagEnd(text, start) {
  let end = text.indexOf('>', start)
  if (end < 0) return -1
  const quote = /["']/g
  quote.lastIndex = start
  while (quote.lastIndex < end) {
    const opening = quote.exec(text)
    if (!opening || opening.index > end) break
    const close = text.indexOf(opening[0], quote.lastIndex)
    if (close < 0) return -1
    quote.lastIndex = close + 1
    if (close > end) end = text.indexOf('>', close + 1)
  }
  return end
}

async function scan(file, visit) {
  if (!file?.stream || /\.zip$/i.test(file.name)) throw new Error(INVALID_FILE)
  const reader = file.stream().getReader()
  const decoder = new TextDecoder()
  const marker = /<!--|<!\[CDATA\[|<\/?HealthData(?=[\s>])|<(?:ExportDate|Record)(?=[\s/>])/g
  let carry = ''
  let skip = ''
  let inside = false
  let closed = false
  try {
    while (true) {
      const {value, done} = await reader.read()
      if (done) break
      if (value.length >= 2 && !inside && value[0] === 0x50 && value[1] === 0x4b) throw new Error(INVALID_FILE)
      const text = carry + decoder.decode(value, {stream: true})
      let pos = 0
      for (;;) {
        if (skip) {
          const end = text.indexOf(skip, pos)
          if (end === -1) { carry = text.slice(Math.max(pos, text.length - 2)); break }
          pos = end + skip.length
          skip = ''
        }
        marker.lastIndex = pos
        const match = marker.exec(text)
        if (!match) {
          const last = text.lastIndexOf('<')
          carry = last >= pos && text.length - last <= 12 ? text.slice(last) : ''
          break
        }
        const start = match.index
        pos = marker.lastIndex
        if (match[0] === '<!--') { skip = '-->'; continue }
        if (match[0] === '<![CDATA[') { skip = ']]>'; continue }
        const end = tagEnd(text, pos)
        if (end === -1) {
          carry = text.slice(start)
          if (carry.length > 1_048_576) throw new Error(INCOMPLETE)
          break
        }
        pos = end + 1
        if (match[0] === '<HealthData') inside = true
        else if (match[0] === '</HealthData') { closed = inside; inside = false }
        else if (inside) {
          const tag = text.slice(start, pos)
          if (match[0] === '<Record' && !tag.includes('HKCategoryTypeIdentifierSleepAnalysis')) continue
          const attrs = {}
          for (const [, key, , field] of tag.matchAll(/([\w:.-]+)\s*=\s*(["'])(.*?)\2/gs)) {
            if (key === 'type' || key === 'value' || key === 'startDate' || key === 'endDate') attrs[key] = field
          }
          visit(match[0], attrs)
        }
      }
    }
  } finally {
    await reader.cancel()
    reader.releaseLock()
  }
  if (inside) throw new Error(INCOMPLETE)
  if (!closed) throw new Error(INVALID_FILE)
}

export async function readAppleHealth(file) {
  const asleep = []
  let exported
  let latest
  await scan(file, (tag, attrs) => {
    if (tag === '<ExportDate') {
      exported = timestamp(attrs.value)
    } else if (attrs.type === 'HKCategoryTypeIdentifierSleepAnalysis' && ASLEEP.test(attrs.value)) {
      const start = timestamp(attrs.startDate)
      const end = timestamp(attrs.endDate)
      if (end.utc <= start.utc || end.utc - start.utc > DAY) {
        throw new Error('An asleep interval is outside 0–24 hours. Check the source or use manual entry.')
      }
      if (!latest || end.utc > latest.utc) latest = end
      asleep.push([start.utc, end.utc])
    }
  })
  if (!asleep.length) throw new Error('No asleep records found. In-bed or awake records alone cannot measure sleep.')

  const {utc, offset} = exported ?? {utc: Date.now(), offset: latest.offset}
  // Label [18:00 previous day, 12:00 today) by the ending morning.
  // A fixed offset makes the result independent of this browser’s time zone.
  const totals = new Map()
  let lastEnd = -Infinity
  for (const [from, to] of asleep.sort((a, b) => a[0] - b[0])) {
    const start = Math.max(from, lastEnd) + offset
    const end = to + offset
    if (end <= start) continue
    lastEnd = to
    for (let day = Math.floor((start + 6 * HOUR) / DAY) * DAY; day - 6 * HOUR < end; day += DAY) {
      if (day + 12 * HOUR > utc + offset) break
      const overlap = Math.min(end, day + 12 * HOUR) - Math.max(start, day - 6 * HOUR)
      if (overlap > 0) totals.set(day, (totals.get(day) ?? 0) + overlap)
    }
  }

  const run = []
  for (const [day, duration] of [...totals].reverse()) {
    if (duration < 60_000) continue
    if (run.length && run.at(-1) - day !== DAY) run.length = 0
    run.push(day)
    if (run.length === 7) {
      run.reverse()
      return {
        minutes: run.map(d => Math.floor(totals.get(d) / 60_000)),
        dates: run.map(d => new Date(d).toISOString().slice(0, 10)),
      }
    }
  }
  throw new Error('Need 7 consecutive nights with asleep records, each ending by noon at export. Check for gaps or enter minutes manually.')
}
