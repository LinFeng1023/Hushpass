export const RECORD_SOURCE = 'Hushpass demo sleep recorder'
export const SAMPLE_WEEK = Object.freeze({ weekStart: '2026-12-19', weekEnd: '2026-12-25' })

function dateTime(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN
  const time = Date.parse(date)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date ? time : NaN
}

export function isRecordCredential(credential) {
  return (
    credential &&
    typeof credential === 'object' &&
    !Array.isArray(credential) &&
    Object.keys(credential).length === 4 &&
    credential.source === RECORD_SOURCE &&
    dateTime(credential.weekEnd) - dateTime(credential.weekStart) === 6 * 86400000 &&
    typeof credential.signature === 'string' &&
    /^[A-Za-z0-9+/]{86}==$/.test(credential.signature)
  )
}

export function recordMessage(commitment, { source, weekStart, weekEnd }) {
  return new TextEncoder().encode(JSON.stringify(['Hushpass sleep record v2', commitment, source, weekStart, weekEnd]))
}
