# Independent demo proof check

From a clean checkout, install the project dependencies with `npm run setup` and build the demo artifacts with `npm run verifier`. The checker then reads the public artifacts using local dependencies. The saved fork snapshot is already tracked in Git.

```sh
node audit/verify.mjs --demo
node audit/verify.mjs --fork
node audit/verify.mjs submission/signed-example.json submission/signed-example-request.json
node audit/verify.mjs submission/signed-example-six-nights.json submission/signed-example-six-nights-request.json
```

Use a request supplied by the verifier. Its challenge and rule are the expected values for that presentation. The checker compares them with the proof’s public signals and directly calls `snarkjs` with the prototype’s public Groth16 verification key. Node’s `crypto.verify` checks the record’s Ed25519 signature against the repository’s preconfigured demo issuer public key. The signed message contains the commitment, source label and week dates. The checker has no private key and uses neither application verification function. Its `award` output indicates whether the proof and signature meet this demonstration’s eligibility checks. It issues no vouchers.

| Check | Observed result |
|---|---|
| At least five of seven nights at seven hours or more | Proof and record signature valid. Eligible. |
| At least six of seven nights at six hours or more | Proof and record signature valid. Eligible. |
| Night count or duration threshold changed, original challenge kept | Public rule mismatch. Ineligible. |
| Challenge changed, original proof kept | Challenge mismatch. Ineligible even when the packet’s outer challenge label also changes. |
| Another week put on the same signed record | Proof valid. Signature verification fails. Ineligible. |
| Signature missing | Proof valid. Ineligible. |

The proof exposes the salted commitment, a session tag, the challenge, the minimum number of nights, and the minimum nightly duration. The packet also exposes the proof itself and, for a signed example, the source label, week dates, and signature. The nightly durations, salt, and exact count of qualifying nights stay private. Both files reuse the same commitment and signature for December 19–25, 2026. Their challenges and session tags differ. The shared commitment makes these presentations linkable to the same signed record. The dates describe the week covered. The packet contains no signing time or authenticated participant identity.

This is an independent implementation of a fixture check for the existing demo keys and format. It trusts the configured verification key and issuer key. It tests proof and signature interoperability and leaves protocol security and the correctness of the original sleep measurements outside its scope.

The fork check loads the public synthetic proof used for the saved run and verifies it against the snapshot’s expected request. It recomputes the proof receipt and the promise, voucher and evidence digests. To use the JSON from the offline ZIP, run `node audit/verify.mjs --fork /path/to/Kleros-v2-fork.json`. This checks consistency of the recorded bytes. For the interaction with deployed Kleros V2 bytecode itself, use the [fork reproduction command](../court/README.md).
