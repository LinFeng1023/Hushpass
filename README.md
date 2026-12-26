# Hushpass

**Prove a sleep goal. Keep your nights private. Hold the rewards agent to its promise.**

A coworking club offers a free day in Chiang Mai if you meet a weekly sleep goal. A screenshot exposes every night. Hushpass proves the one fact the club needs. When a voucher comes with a purchase requirement, the dispute is about the voucher terms. The sleep log stays out of the evidence.

Built for ETHChiangmai & Longevity Hackathon 2026. Main track **Privacy & Data Sovereignty**, sponsor track **Kleros · Build the AI Economy**. The campaign, participants, offers and issuer are fictional. The signed sample is synthetic.

![Hushpass reward and a synthetic week](docs/rewards.png)

## Run the demo

Use Node 24 or 26, npm, and a recent Chromium browser. On macOS you can also run [Start Hushpass.command](Start%20Hushpass.command). From a clean checkout run the following from the project root.

```sh
npm run setup
npm run demo
```

Open [127.0.0.1:4173](http://127.0.0.1:4173). After setup the live demo works without internet. No wallet, API key, browser extension, external proving service or funded account is needed. Use Ctrl+C to stop. Run `npm start` to reuse an existing build or `npm run dev` during development. The local EVM and service sessions reset on restart. The browser keeps the active flow in memory only.

1. **Generate proof** with the signed sample. The local rewards service reserves a bond and issues a challenge. Look at the proof packet before sharing. No nightly values are submitted.
2. In **Verify proof**, click **Verify locally**, then **Try a different challenge**. Watch verification fail. The demo changes a copy. Go **Back to rewards** to use the original.
3. **Share proof & claim** sends the packet to the local verifier. The ranking agent selects the closest voucher. In the default inventory a supposedly free day requires buying a five-day pass.
4. Open **How the agent chose** and **Inspect evidence**. Compare the original promise and the fine print. **Challenge offer** locks the bond in dispute.
5. Try **Compensate participant** then **Withdraw bond**. The Solidity contract credits and transfers 0.1 simulated ETH. Use the agent bond row to inspect the history. A refusal splits the bond. An opposite decision returns it to the agent.
6. Start another demo. Use the settings icon beside **Import data** to choose **Full inventory**. The same agent now selects an unconditional offer. Accept it to return the bond without a dispute.

## Prove or verify independently

- **Import data** supports [seven-row CSV](public/week.csv) or Apple Health's unzipped export.xml. You can also edit the nights by hand. Data is processed locally. Unsigned inputs produce exportable practice proofs only. Try changing the first sample night to 315 minutes to see the four-night failure.
- **Export proof** writes a JSON file. For a second device, run `npm run verifier`. Open `submission/Hushpass-verify.html` directly, even without a server, then load your proof or the generated `signed-example.json`. Its content security policy disables network connections. Use a trusted copy of this verifier.
- Verification distinguishes a valid computation from a recognized signature. The verifier cannot determine freshness on its own. The rewards service issues a random 128-bit challenge and consumes it with a successful claim. The public sample is deliberately reusable across separate sessions.

## What actually runs

| Component | Implementation | Limits |
|---|---|---|
| [Import](import/README.md) | A streaming Apple Health reader merges overlapping sleep segments. CSV dates and durations are validated. | Estimates from exports are unsigned. Tests use synthetic XML. |
| [Proof](proof/README.md) | Circom, Poseidon, Groth16 and snarkjs run in the browser. The circuit requires seven whole-minute durations in 0–1440 and at least five at or above 420. | This is a campaign rule. It does not establish sensor accuracy, identity or a medical outcome. Setup is single-party. |
| [Credential](src/credential.js) | Ed25519 binds a salted commitment to a fixed campaign and week. The service independently checks signature and proof. | The sample is public. Reusing its commitment is linkable. There is no device attestation, production issuance or person-level abuse prevention. |
| [Agent](agent/README.md) | A local explicit semantic analysis model ranks offers and selects the highest cosine similarity. The service submits the terms digest and the accepted proof receipt. | Small illustrative inventory and model. Similarity can miss contractual conditions. No external LLM or merchant redemption. |
| [Settlement](court/README.md) | A Solidity bond contract verifies committed texts and submits minimal evidence. Only the configured arbitrator can settle a disputed bond. | The offline stage arbitrator simulates the jury. A separate fork run executes real Kleros V2 creation and evidence code. No public case, mainnet eligibility, real funds or live verdict. |

The browser never posts imported health data. The local rewards service receives a challenge-bound proof and demo signature only when the participant chooses to share. The agent's selector reads the promise and offers. The contract stores commitments, account and timing information. On dispute, the evidence record contains the public promise, delivered terms and receipt digest. Anyone with the original packet can match the digest. Participation itself could be sensitive on a public chain. The local server controls all test signers, including the mock judge. Do not expose this demo server or use the contract for real funds.

## Reproduce the Kleros integration

```sh
npm run fork --prefix court
```

This optional command reads a public RPC and runs writes on an ephemeral local fork of Arbitrum Sepolia. It generates a fresh signed-sample proof, selects a voucher, deploys the bond locally, registers a template and checks the actual Kleros V2 Core dispute and EvidenceModule entry. See the [recorded run](court/examples/fork.json) and [contract](court/contracts/HushpassBond.sol). The fork stops at an open dispute. Callback settlement is tested separately in the offline EVM. The example's court number, transaction hash and case are local to that fork.

## Test

```sh
npm test
npx playwright install chromium
# Keep npm run demo running in a separate terminal for this step.
npm run e2e
```

The suites cover data handling, circuit constraints, signatures, replay rejection, evidence consistency, access control, timeouts, payout outcomes, mobile layout and disconnected file verification. A browser test inspects HTTP traffic during imports and claims. The approximately 2 MB proving asset is loaded on demand. It is included so the demo can run offline.

## After the weekend

Pilot one opt-in reward with a coworking operator. First measure whether participants can explain what was shared, complete the claim without help and distinguish a conditional voucher. For a real deployment, source issuance, single-use credentials, economic sizing, a reviewed dispute policy, anti-linkability measures and independent audits are prerequisites. The present bond covers delivered voucher terms. It does not compensate non-delivery or guarantee entry at a physical desk. A real club should resolve clear mismatches cheaply and reserve arbitration for unresolved or batched disputes.

This prototype was built during the hackathon with AI coding assistance and existing open-source libraries. The verifier keys and sample are generated demo material. Use the root setup command for installation. The proof subproject's separate setup script rotates the proof keys, and `npm run sample` replaces the sample issuer.
