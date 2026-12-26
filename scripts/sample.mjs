import { randomBytes, generateKeyPairSync, sign } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { commit } from '../proof/index.js'
import { RECORD_SOURCE, SAMPLE_WEEK, recordMessage } from '../src/record.js'

// Synthetic issuance fixture. Export only the public key and the signed record.
const minutes = [436, 392, 485, 450, 355, 513, 458]
const salt = randomBytes(16).toString('hex')
const metadata = { source: RECORD_SOURCE, ...SAMPLE_WEEK }
const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const commitment = await commit(minutes, salt)
const signature = sign(null, recordMessage(commitment, metadata), privateKey).toString('base64')
for (const [file, data] of Object.entries({
  issuer: publicKey.export({ format: 'jwk' }),
  sample: { minutes, salt, commitment, credential: { ...metadata, signature } },
})) {
  writeFileSync(
    new URL('../src/data/' + file + '.json', import.meta.url),
    JSON.stringify(data, null, 2) + '\n',
  )
}
