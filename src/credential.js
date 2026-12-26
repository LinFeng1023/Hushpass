import { getCommitment, verify } from '../proof/index.js'
import key from './data/issuer.json' with { type: 'json' }

export const campaign = 'Hushpass / Chiang Mai / 2026-12-19..25 / 7h x 5'
export function message(commitment) {
  return new TextEncoder().encode(JSON.stringify([campaign, commitment]))
}

export async function check(packet) {
  const { challenge, bundle, signature } = packet ?? {}
  if (
    !packet ||
    Object.keys(packet).sort().join() !== 'bundle,challenge,signature' ||
    !(await verify(bundle, challenge))
  )
    return { valid: false, signed: false }
  let signed = false
  if (typeof signature === 'string' && /^[A-Za-z0-9+/]{86}==$/.test(signature)) {
    const pub = await crypto.subtle.importKey('jwk', key, 'Ed25519', false, ['verify'])
    signed = await crypto.subtle.verify(
      'Ed25519',
      pub,
      Uint8Array.from(atob(signature), (c) => c.charCodeAt(0)),
      message(getCommitment(bundle)),
    )
  }
  return { valid: true, signed }
}
