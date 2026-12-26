# Hushpass sleep proof

This module proves that **at least N of seven durations reach M minutes**, for independently selected public integers N in 1–7 and M in 1–1440. Every private duration must be an integer from 0 to 1440. The example rules have no medical interpretation.

`sleep.circom` uses Circom 2.2.3, circomlib's range checks, comparisons and Poseidon, and Groth16 via snarkjs. The output has five public signals in this order.

| Signal | Value |
| --- | --- |
| Commitment | Poseidon(salt, m0, …, m6) |
| Session tag | Poseidon(challenge, salt) |
| Challenge | The verifier's 128-bit value as a decimal string |
| Minimum nights | N as a decimal string |
| Minimum minutes | M as a decimal string |

The proof reveals a pass, but omits the individual durations, the precise number of qualifying nights and the salt. The rewards service issues a fresh random challenge and consumes it once. Checking offline verifies the selected rule and challenge when both are supplied independently. An offline check cannot establish whether a challenge is still fresh or has already been spent.

## Integration

Run `npm ci --prefix proof` and `npm test --prefix proof` from the repository root. A browser with WebAssembly, Web Crypto, DecompressionStream and Web Workers is required for the full demo. Node 22.13+ is supported for server and test workflows. In Node, run scripts from a file so the snarkjs worker pool can start normally.

```js
import { commit, prove, verify, getCommitment, closeProofWorkers } from "./proof/index.js"

// An issuer signs this commitment with the source and week dates.
const expected = await commit(minutes, salt)

// The participant keeps minutes and salt local.
const rule = { minNights: 5, minMinutes: 420 }
const bundle = await prove(minutes, challenge, rule, salt)

// The verifier independently checks the signature and verifies the bundle.
const matches = await verify(bundle, challenge, rule) && getCommitment(bundle) === expected

// Only at shutdown in a Node CLI or test runner.
await closeProofWorkers()
```

Use separate cryptographically random 32-character lowercase hex strings for the salt and challenge. Without an issuer, omit the salt when proving to generate a fresh one. In that mode a proof means only that someone knows seven qualifying numbers. Treat it as self-reported.

## Trust and privacy boundaries

- The host app checks the issuer's Ed25519 signature outside the circuit. The proof covers the exact values behind the signed commitment. The signature binds dates declared by the synthetic source. Neither the proof nor the signature establishes a trusted issuance time, sensor accuracy, personal identity or genuine sleep. The signed example is a public synthetic fixture. Anyone can reuse it.
- The same signed commitment is recognizable across presentations even with different challenges. Avoid repeated presentations if unlinkability matters. A production deployment would need issuance, credential protection and a separate redemption policy.
- Setup is local and single-party for this prototype. No production trust ceremony, independent audit or independent validation of sensor data has taken place.
- The prover lazily loads the compressed WASM and proving key from the bundled JS module. The verifier uses the bundled verification key. Neither path needs an external proving service.

## Rebuilding the demo keys

`npm run setup --prefix proof` compiles the circuit, generates local randomness for both phases, checks the Powers of Tau transcript and proving key, and replaces `proving-assets.js` and `verification-key.js`. This rotates the keys and makes existing proofs incompatible. Rebuild and restart the client and server together after a rotation. Routine installation uses the included keys.
