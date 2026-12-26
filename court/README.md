# Hushpass agent bond

A voucher can offer a full day with no purchase yet ask for a refundable deposit. A user can challenge whether that fits the promise without submitting nights, dates, a proof, or an issuer signature to jurors. Kleros adjudicates the promise and the actual terms. The agent accepts eligibility off-chain before delivery.

## Reproduce the checks

From the repository root after `npm run setup`, use Node.js 22.13+.

| Command | What runs |
|---|---|
| `npm test --prefix court` | Offline local EVM tests for settlement, custody, disclosure, timeouts and invalid transitions |
| `npm run quote --prefix court` | Public read-only RPC checks for Court 34 on Arbitrum One and Court 1 on Arbitrum Sepolia, each using three jurors and Classic kit 1 |
| `npm run fork --prefix court` | Creates an ephemeral local fork of Arbitrum Sepolia and uses the deployed Kleros V2 contracts on that copy |
| `npm run fork --prefix court -- --save` | Reruns the integration and refreshes [the saved run](examples/fork.json) after assertions pass |

No command needs a private key or broadcasts a transaction. Repeating the fork generates a new challenge, proof, receipt and local transaction hash. A working public RPC with historical state is required. The saved v2 log records the 500 THB refundable keycard deposit. It has no corresponding public case or transaction. A public explorer could show an unrelated transaction or case for the same numeric ID.

## Verify the saved v2 snapshot offline

Run `node audit/verify.mjs --fork` from the project root after installing the normal dependencies.
The [saved snapshot](examples/fork.json) records Arbitrum Sepolia source block 341103032, Court 1 and local dispute 257. The independent verifier checks its public proof and issuer signature, recomputes the proof receipt, and matches the promise, voucher and evidence digests. The public synthetic proof and expected request are kept in `proofArtifact`; on the local fork, the evidence record contains only the promise, voucher terms and proof receipt hash.

The optional fork command needs a working RPC. The saved snapshot and full local demo are available when that RPC is unavailable.

## What the fork exercises

1. Read the official deployment configuration. Check the chain, arbitrator, active court, dispute kit, juror fee and EvidenceModule implementation. Look up the template registry through the deployed DisputeResolver.
2. Register a two-choice ballot in the forked registry, deploy [HushpassBond](contracts/HushpassBond.sol) on the local EVM, and have an agent reserve 0.1 local ETH against the SHA-256 digest of its promise.
3. Generate a fresh session proof for the signed synthetic sample. Verify the proof and issuer signature with the application verifier. The [voucher agent](../agent/README.md) chooses an offer and submits two digests, one of the terms and one of the verified proof packet.
4. Challenge with the exact native fee from `arbitrationCost`. The contract checks the supplied texts against both agent commitments, rebuilds the three-field evidence, and verifies its SHA-256 digest. It calls `createDispute(2, extraData)`, emits `DisputeRequest` and calls `EvidenceModule.submitEvidence` in one transaction. The group is derived from the local chain ID, arbitrable address and bond number. It is distinct from the arbitrator's dispute ID.
5. Verify the Core dispute, registry template event, evidence group, evidence content, arbitrable address and amount still held. The fork test stops at the open case. It runs no public jury, indexing, appeals or real-time voting.

## What the live demo exercises

The stage demo runs the same settlement contract against [DemoCourt](contracts/DemoCourt.sol), a local test double. Its judge can choose a hypothetical outcome instantly. The demo fee of 0.001 local ETH is a fixture. All addresses, signers, balances and transaction hashes in the app belong to the in-memory chain. The server controls all three roles.

A reservation expires in 24 hours without delivery. Delivery starts a fresh 24-hour review window. Acceptance or expiry lets the agent reclaim the bond. Once challenged, the only settlement path is a callback from the configured arbitrator. A challenger pays the arbitration fee separately. It is excluded from the distribution.

| Ruling | Meaning | Agent credit | User credit |
|---|---|---:|---:|
| 1 | All conditions met | 100% | 0 |
| 2 | At least one condition unmet | 0 | 100% |
| 0 | Refusal | Half plus any odd wei | Half rounded down |

Withdrawals transfer the credited amount to the fixed beneficiary. The callback sets credit before any transfer. This keeps a reverting beneficiary from blocking a ruling or the other withdrawal. In the app, the two-option preview describes separate possible rulings for the same case. The credits and confirmed results shown after a choice come from that case’s local contract state and emitted events.

Run `node scripts/ruling-replay.mjs --save` from the project root to exercise both directions with two independent cases for the same refundable-deposit voucher. The script uses a fresh local EVM and checks case IDs, both balances and escrow, the decoded ruling and withdrawal events, and the rejection of a repeat ruling by the service and contract. The report is saved as `submission/Hushpass-v2-local-rulings.json`.

## Limits

- The app verifies eligibility off-chain. A receipt is a digest of an accepted packet. The smart contract does not re-verify a health claim or guarantee merchant redemption. Its protection covers the terms of a delivered voucher. Non-delivery expires in the agent's favor.
- A public deployment would reveal addresses, timing and the fact of participation. Dispute evidence contains the promised and delivered texts plus the receipt digest. It is visible in transaction calldata and logs. The contract also allows a digest-only challenge for reservations submitted without a receipt. The Hushpass app always commits a receipt, so these cases require the actual texts. The app uses fixed, public examples. Never include identifying voucher codes or health information in these texts.
- The local ballot embeds criteria in its description. Live use would need a reviewed, published policy URI, confirmation of court suitability and indexing, a verified deployment, distinct wallets, a real issuer, sensible bond sizing and a contract audit. Arbitrum One also uses an arbitrable whitelist. Its fee read does not establish permission to submit a case.
- The local script targets the test network's General Court on a fork. The Agentic Commerce Court is only queried on Arbitrum One. No claims of mainnet adjudication or approval are made.

The implementation follows the [Kleros V2 arbitrable interface](https://github.com/kleros/kleros-v2/blob/master/contracts/src/arbitration/interfaces/IArbitrableV2.sol), [native arbitrator ABI](https://github.com/kleros/kleros-v2/blob/master/contracts/src/arbitration/interfaces/IArbitratorV2.sol), [deployment manifests](https://github.com/kleros/kleros-v2/tree/master/contracts/deployments), [evidence format](https://github.com/kleros/kleros-v2/blob/master/contracts/specifications/evidence-format.md), and [version-specific evidence grouping](https://skills.kleros.io/kleros-create-dispute/references/evidence-module.md).

The npm overrides pin transitive `tmp` and `zod` versions. Hardhat declares the previous Zod major. We exercised the pinned combination with the in-process demo, contract tests and fork command. Recheck these paths when changing Hardhat.
