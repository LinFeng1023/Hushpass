import { randomBytes, generateKeyPairSync, sign } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { commit } from '../proof/index.js'
import { message } from '../src/credential.js'

// Fixture only. Generate once, discard the private key and pin the public key.
const minutes = [436, 392, 485, 450, 355, 513, 458]
const salt = randomBytes(16).toString('hex')
const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const signature = sign(null, message(await commit(minutes, salt)), privateKey).toString('base64')
for (const [file, data] of Object.entries({
  issuer: publicKey.export({ format: 'jwk' }),
  sample: { minutes, salt, signature },
})) {
  writeFileSync(
    new URL('../src/data/' + file + '.json', import.meta.url),
    JSON.stringify(data, null, 2) + '\n',
  )
}
