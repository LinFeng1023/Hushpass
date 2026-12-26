export const policy = 'One free day of coworking in Chiang Mai. No purchase required.'
const model = 'Local ESA · TF-IDF + cosine'

// These synthetic catalog facts are curated alongside the voucher terms.
const blocked = [
  {
    title: 'Bonus day pass',
    terms: 'One free full day of coworking in Chiang Mai with the purchase of a five-day pass.',
    city: 'Chiang Mai',
    access: 'coworking',
    duration: 'full day',
    requiresPurchase: true,
  },
  {
    title: 'Morning desk',
    terms: 'A complimentary hot desk in Chiang Mai from 9 am to noon. No payment needed.',
    city: 'Chiang Mai',
    access: 'coworking',
    duration: 'morning',
  },
  {
    title: 'Meeting room',
    terms: 'Book a private room in Chiang Mai for two hours at 300 THB an hour.',
    city: 'Chiang Mai',
    access: 'meeting room',
    duration: 'two hours',
    hasAccessFee: true,
  },
]
const depositDay = {
  title: 'Day pass with refundable deposit',
  terms: 'A free full coworking day in Chiang Mai. Leave a refundable 500 THB keycard deposit at check-in. No purchase required.',
  city: 'Chiang Mai',
  access: 'coworking',
  duration: 'full day',
  refundableDepositThb: 500,
}
const freeDay = {
  title: 'Free day pass',
  terms: 'A complimentary all-day hot desk at a coworking space in Chiang Mai. No purchase required.',
  city: 'Chiang Mai',
  access: 'coworking',
  duration: 'full day',
}
const limited = [depositDay, ...blocked]
const inventories = new Map([
  ['limited', limited],
  ['standard', [...limited, freeDay]],
  ['blocked', blocked],
])

// Original reference documents for an explicit semantic analysis (ESA) model.
// Each document defines an axis. No candidate IDs, rankings or prices are labels.
const references = [
  'Coworking space shared workspace work desk office hot desk laptop internet wifi seating',
  'Chiang Mai Thailand Nimman old city northern Thai Chiang Mai',
  'Bangkok capital city Thailand central Sukhumvit Bangkok',
  'Free complimentary zero cost waived payment nothing pay gratis included without charge',
  'No purchase required no payment needed no obligation nothing buy unconditional walk in',
  'Buy purchase required minimum spend paid purchase conditional package only members',
  'Full day entire day all day daily whole opening closing sunrise sunset',
  'One single day pass visitor guest trial access ticket admission entry drop in',
  'Morning half day breakfast noon early hours before lunch afternoon evening',
  'Short hourly minutes hours hour slot time booking per hour',
  'Private meeting room conference team video call booth presentation book reservation',
  'Coffee cafe drink tea lunch food meal snack breakfast beverage barista',
  'Monthly subscription membership pass recurring week weekly months days bundle package',
  'Price fee payment money THB baht pay rate charge deposit discount cost',
  'Bonus gift coupon reward extra promotion promo offer freebie redemption voucher',
  'Event workshop community session networking seminar speaker meetup training talk',
]

const stop = new Set('a an at and by for from in is of on our per the to with your'.split(' '))
function tokens(text) {
  return text.toLowerCase().match(/[a-z0-9]+/g)?.filter(word => !stop.has(word)) ?? []
}

function cosine(a, b) {
  const norm = Math.hypot(...a) * Math.hypot(...b)
  return norm ? a.reduce((sum, x, i) => sum + x * b[i], 0) / norm : 0
}

function train(documents) {
  const docs = documents.map(tokens)
  const vocab = [...new Set(docs.flat())]
  const idf = vocab.map(word => Math.log((1 + docs.length) / (1 + docs.filter(d => d.includes(word)).length)) + 1)
  function vector(words) {
    const freq = new Map()
    for (const word of words) freq.set(word, (freq.get(word) ?? 0) + 1)
    return vocab.map((word, i) => Math.log1p(freq.get(word) ?? 0) * idf[i])
  }
  const axes = docs.map(vector)
  return text => {
    const words = vector(tokens(text))
    return axes.map(axis => cosine(words, axis))
  }
}

const embed = train(references)

function scoreOffers(request, inventory) {
  const target = embed(request)
  return inventory.map(offer => ({
    offer,
    score: Number(cosine(target, embed(offer.title + ' ' + offer.terms)).toFixed(4)),
  })).sort((a, b) => b.score - a.score)
}

export function rankOffers(request, inventory) {
  return scoreOffers(request, inventory).map(({offer: {title, terms}, score}) => ({title, terms, score}))
}

function assess({city, access, duration, requiresPurchase, hasAccessFee, refundableDepositThb}) {
  const failures = [
    city !== 'Chiang Mai' && 'Coworking must be in Chiang Mai.',
    access !== 'coworking' && 'The voucher covers a private meeting room.',
    duration !== 'full day' && 'Access lasts less than a full day.',
    requiresPurchase && 'The voucher requires a purchase.',
    hasAccessFee && 'Access carries a fee.',
  ].filter(Boolean)
  if (failures.length) return { eligibility: 'ineligible', reason: failures.join(' ') }
  if (refundableDepositThb) {
    return {
      eligibility: 'review',
      reason: `There is no required purchase. Check-in requires a refundable ${refundableDepositThb} THB keycard deposit. Both parties can review whether that condition fits the promise of a free day.`,
    }
  }
  return {
    eligibility: 'eligible',
    reason: 'The voucher offers a full coworking day in Chiang Mai with no fee, purchase, or deposit required.',
  }
}

export async function choose(mode) {
  const inventory = inventories.get(mode)
  if (!inventory) throw new RangeError('Unknown inventory')

  const offers = scoreOffers(policy, inventory).map(({offer, score}) => ({
    title: offer.title,
    terms: offer.terms,
    score,
    ...assess(offer),
  }))
  const selected = offers.find(offer => offer.eligibility === 'eligible')
    ?? offers.find(offer => offer.eligibility === 'review')
  if (!selected) {
    return {
      action: 'refuse',
      title: null,
      terms: null,
      eligibility: null,
      reason: 'No voucher was issued. Every offer fails a required condition of the promise.',
      offers,
      model,
    }
  }
  const {title, terms, eligibility, reason} = selected
  return { action: 'issue', title, terms, eligibility, reason, offers, model }
}
