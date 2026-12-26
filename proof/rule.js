export const DEFAULT_RULE = Object.freeze({ minNights: 5, minMinutes: 420 })

export function isRule(rule) {
  return (
    rule &&
    typeof rule === 'object' &&
    !Array.isArray(rule) &&
    Object.keys(rule).length === 2 &&
    Number.isInteger(rule.minNights) &&
    rule.minNights >= 1 &&
    rule.minNights <= 7 &&
    Number.isInteger(rule.minMinutes) &&
    rule.minMinutes >= 1 &&
    rule.minMinutes <= 1440
  )
}

export function matchesRule(left, right) {
  return isRule(left) && isRule(right) && left.minNights === right.minNights && left.minMinutes === right.minMinutes
}

export function qualifyingNights(minutes, rule) {
  return minutes.filter((duration) => duration >= rule.minMinutes).length
}

export function ruleText(rule) {
  return `At least ${rule.minNights} of 7 nights reached ${rule.minMinutes} minutes.`
}

export const ALTERNATE_RULE = Object.freeze({ minNights: 6, minMinutes: 360 })

export function isChallenge(challenge) {
  return typeof challenge === 'string' && /^[0-9a-f]{32}$/.test(challenge)
}

export function isProofRequest(request) {
  return (
    request &&
    typeof request === 'object' &&
    !Array.isArray(request) &&
    Object.keys(request).length === 2 &&
    isChallenge(request.challenge) &&
    isRule(request.rule)
  )
}
