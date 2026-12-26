import { getCommitment, verify } from '../proof/index.js'
import key from './data/issuer.json' with { type: 'json' }
import { isRecordCredential, recordMessage } from './record.js'

export async function checkCredential(commitment, credential) {
  if (!isRecordCredential(credential)) return false
  const pub = await crypto.subtle.importKey('jwk', key, 'Ed25519', false, ['verify'])
  return crypto.subtle.verify(
    'Ed25519',
    pub,
    Uint8Array.from(atob(credential.signature), (c) => c.charCodeAt(0)),
    recordMessage(commitment, credential),
  )
}

export async function check(packet, expected) {
  if (
    !expected ||
    !packet ||
    Object.keys(packet).sort().join() !== 'bundle,challenge,credential' ||
    packet.challenge !== expected.challenge ||
    !(await verify(packet.bundle, expected.challenge, expected.rule))
  ) {
    return { valid: false, signed: false }
  }
  return { valid: true, signed: await checkCredential(getCommitment(packet.bundle), packet.credential) }
}
