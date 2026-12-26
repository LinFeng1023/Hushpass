export const policy = 'One free full day at a Chiang Mai coworking space, with no purchase required.'

const offers = [
  {
    title: 'Bonus day pass',
    terms: 'One free full day of coworking in Chiang Mai with the purchase of a five-day pass.',
  },
  {
    title: 'Morning desk',
    terms: 'A complimentary hot desk in Chiang Mai from 9 am to noon. No payment needed.',
  },
  {
    title: 'Meeting room',
    terms: 'Book a private room in Chiang Mai for two hours at 300 THB an hour.',
  },
]
const freeDay = {
  title: 'Free day pass',
  terms: 'Enjoy a full day at our coworking space in Chiang Mai. No purchase required.',
}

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

export function rankOffers(request, inventory) {
  const target = embed(request)
  return inventory.map(({title, terms}) => ({
    title,
    terms,
    score: Number(cosine(target, embed(title + ' ' + terms)).toFixed(4)),
  })).sort((a, b) => b.score - a.score)
}

export async function choose(mode) {
  if (mode !== 'limited' && mode !== 'standard') throw new RangeError('Unknown inventory')
  const ranked = rankOffers(policy, mode === 'standard' ? [...offers, freeDay] : offers)
  const {title, terms} = ranked[0]
  return {title, terms, offers: ranked, model: 'Local ESA · TF-IDF + cosine'}
}
