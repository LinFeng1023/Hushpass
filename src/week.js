import { SAMPLE_WEEK } from './record.js'

export const demoDates = Array.from({ length: 7 }, (_, i) =>
  new Date(Date.parse(SAMPLE_WEEK.weekStart) + i * 86400000).toISOString().slice(0, 10),
)
export const dateLabel = (date, options) =>
  new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { ...options, timeZone: 'UTC' })
export const duration = (n) => Math.floor(n / 60) + 'h ' + String(n % 60).padStart(2, '0') + 'm'
export function fromCSV(csv) {
  const [head, ...rows] = csv.trim().split(/\r?\n/)
  if (head.trim().toLowerCase() !== 'date,minutes' || rows.length !== 7)
    throw Error('Use the CSV template with seven rows and the header date,minutes.')
  const minutes = [],
    dates = []
  for (const row of rows) {
    const m = row.trim().match(/^(\d{4}-\d{2}-\d{2}),\s*(\d{1,4})$/)
    if (
      !m ||
      Number(m[2]) > 1440 ||
      !Number.isFinite(Date.parse(m[1])) ||
      new Date(m[1]).toISOString().slice(0, 10) !== m[1]
    )
      throw Error('Expected YYYY-MM-DD and a whole number from 0 to 1440.')
    if (dates.length && Date.parse(m[1]) - Date.parse(dates.at(-1)) !== 86400000)
      throw Error('Use seven consecutive dates, earliest first.')
    minutes.push(Number(m[2]))
    dates.push(m[1])
  }
  return { minutes, dates, source: 'CSV import' }
}
