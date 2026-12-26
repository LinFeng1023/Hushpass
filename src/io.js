export async function api(route, data) {
  let response
  try {
    response = await fetch('/api/' + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  } catch {
    throw new Error('The local demo service could not be reached. Reopen Hushpass if the service stopped.')
  }
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Local demo service unavailable.')
  return result
}
export function save(file, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: 'hushpass-' + file + '.json' })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export const randomChallenge = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
