# Hushpass

**One signed sleep record. Different eligibility rules. Your choice to share a proof.**

A Chiang Mai coworking club offers a day pass to people who meet a sleep goal. A fictional issuer signs a week’s record before the club publishes its rule. The participant reviews the rule and can share a proof of eligibility without giving the club the nightly values. If the issued voucher requires a refundable deposit and the participant disputes it, jurors see the two sets of terms and a proof receipt digest.

Built for ETHChiangmai & Longevity Hackathon 2026. Main track **Privacy & Data Sovereignty**, sponsor track **Kleros · Build the AI Economy**. The campaign, participants, offers and issuer are fictional. The signed sample is public synthetic data.

**Try it in 30 seconds** · [Download the self-contained verifier](https://github.com/LinFeng1023/Hushpass/raw/refs/heads/main/docs/index.html) and open it in Edge or Chrome. Click **Run proof checks**. Two matching requests pass. Change the rule and the old proof fails. [Watch the 114-second narrated walkthrough](docs/demo-narrated.mp4). [Read the voice-over transcript](docs/voiceover.txt). The video covers the complete voucher dispute. The quick check uses saved proofs, while the full local app generates new ones.

![Hushpass signed sample and eligibility request](docs/rewards.png)

## Run the demo

Use Node 24 or 26, npm and a recent Chromium browser. Set a separate port to keep an earlier demo available.

```sh
npm run setup
PORT=4174 npm run demo
```

Open [127.0.0.1:4174](http://127.0.0.1:4174). Once dependencies are installed, the full demo runs offline on your computer. Stop with Ctrl+C. The local EVM and rewards sessions reset if you restart the process. The browser’s active flow is held in the tab.

1. Read **Issued before the rule** on the signed fixture. The record commitment, fictional source and dates were signed once. The signing key is absent from the application.
2. Choose **5 nights × 7h**, **6 nights × 6h**, or enter your own rule. Select **Generate proof**. Inspect what the recipient can see before deciding to share.
3. Open **Verify proof** and click **Verify locally**. Click **Try another rule** to see the same packet rejected. Return to the rewards tab. The holder’s original proof and request are preserved. Start over to generate a fresh proof for a different rule using the same record signature.
4. Choose **Share proof & claim**. In the default inventory, the pass has a refundable 500 THB keycard deposit. Read the promise and voucher together and inspect the evidence record. The offer is fictional and requires no payment.
5. Select **Challenge offer** to preview both rulings. Choose **Rule for participant** if the deposit breaks the promise or **Rule for agent** if the promise is met. **Withdraw bond** pays the 0.1 simulated ETH to the case’s selected beneficiary. **View local transactions** shows the callback, credits and actual withdrawal event. Start a new demo to try the other ruling. **Kleros integration** opens the separate saved v2 fork check.
6. In **Demo settings**, switch to **Full inventory** to get the fully eligible voucher or **No eligible vouchers** to see hard rejections before any proof or bond is requested.

A failing rule stays local and yields no proof. You can decline a request by leaving the page or starting over. Without a proof, the verifier learns no eligibility result.

## Quick offline proof check

Open `Hushpass-check.html` from the judges package in Chromium and click **Run proof checks**. Both signed examples pass, and using the first proof for the second rule is rejected.

From a checkout with dependencies installed, run `npm run verifier` and `node judge/build.mjs`, then open `judge/Hushpass-check.html`. See the [quick-check instructions](judge/README.md).

## Verify independently

Run `npm run verifier` and open `submission/Hushpass-verify.html` directly. The file’s content security policy blocks HTTP connections. Use a trusted copy. The files below pair a proof with the recipient’s expected rule and challenge.

| Rule | Proof | Expected request |
| --- | --- | --- |
| 5 nights × 7h | `signed-example.json` | `signed-example-request.json` |
| 6 nights × 6h | `signed-example-six-nights.json` | `signed-example-six-nights-request.json` |

Enter the request’s two rule values and challenge, load the proof and click **Verify locally**. Under **Inspect or edit proof JSON**, you can see the commitment, session tag, challenge, rule, proof, signed source and dates, and issuer signature. The exported `verification-key.json` and `demo-issuer-public.jwk.json` are public keys. `Kleros-v2-fork.json` carries the saved refundable-deposit case and its synthetic proof. For a saved packet with no agreed challenge, the verifier can check the packet’s stated challenge. This offers no freshness or one-use check.

To send your own request to a holder, choose the rule in the offline verifier, click **New local challenge** and **Export request**, then import the request in the holder app. Generate and explicitly export a proof on the holder’s device. This path does not call the rewards API. Changing the intended rule requires a fresh proof from the holder. Repeated requests can reveal details over time, and the same record commitment links presentations.

**Import data** accepts a [seven-row CSV](public/week.csv) or an unzipped Apple Health export.xml. You can also edit the demo nights. Imports and edits are unsigned. They can produce local exercise proofs, but the rewards service requires the demo issuer signature.

## What actually runs

| Component | Implementation |
| --- | --- |
| [Import](import/README.md) | Local CSV parsing and streaming Apple Health import. The sample is synthetic. |
| [Proof](proof/README.md) | Circom, Poseidon, Groth16 and snarkjs on the holder’s device. The circuit checks seven integer durations from 0 to 1440, a public minimum number of nights from 1 to 7 and a public nightly threshold from 1 to 1440 minutes. |
| [Credential](src/credential.js) | Ed25519 signs a salted record commitment, a fictional source and a seven-day date range. The issuer signs no activity, eligibility result, proof challenge or rule. The date range describes the record and is not an issuance timestamp. No device attestation or medical or identity claim. |
| [Agent](agent/README.md) | Explicit voucher constraints operate on synthetic catalog facts. Eligible offers precede ambiguous ones. A local semantic model ranks equivalent choices. An empty eligible inventory is refused. No merchant redemption or external model. |
| [Settlement](court/README.md) | Solidity posts and settles the bond and validates the committed terms. The in-app arbitrator simulates jury decisions. The saved Kleros V2 fork transcript records dispute creation and evidence for the refundable-deposit voucher. |

The rewards service creates the session challenge and stores the selected public rule. On claim it verifies the proof, one-use challenge and issuer credential. The service receives the proof only when shared. Public signals are the record commitment, session tag, challenge and two rule parameters. The issuer credential adds its named source, week and signature. The private nightly values, exact qualifying count and salt are absent from the proof packet.

The contract stores financial and timing metadata. The dispute evidence contains the promised and delivered terms and the proof receipt digest. Anyone who has the received packet can compare it to the digest. Addresses, timing and participation would be visible on a public chain. The local server controls all the simulated signers. The prototype provides no anonymity guarantee, person-level abuse prevention or real voucher rights.

## Tests and fork integration

The [independent Node verifier](audit/README.md) cross-checks both exported pairs with snarkjs and Node’s Ed25519 implementation. Run `node audit/verify.mjs --demo` after creating the artifacts. Run `node audit/verify.mjs --fork` to check the saved fork proof and its evidence digest without network access.

```sh
npm test
npx playwright install chromium
PORT=4174 npm run e2e
```

The browser suite expects a running local app. It exercises two rules, rule/challenge mismatches, offline verification, imports with no uploads, alternative inventory and both rulings on the local chain. To reproduce the contract balance changes separately, run `node scripts/ruling-replay.mjs --save`. The replay starts a fresh local EVM and records two independent disputes for the same voucher, along with transaction hashes, emitted amounts and balance changes. The approximately 2 MB proving asset ships with the app and is loaded locally on demand.

`npm run fork --prefix court` optionally reads an Arbitrum Sepolia RPC, creates a local ephemeral fork and opens a case using the current voucher scenario. The checked-in [v2 record](court/examples/fork.json) comes from source block 341103032 and stops at pending adjudication of the refundable-deposit voucher. The release prototype has no public transaction or live jury vote. Simulated payout is tested separately on the offline EVM.

This prototype uses a single-party development proof setup and AI coding assistance. The setup is for the demo. `npm run setup --prefix proof` rotates the proof keys, and `npm run sample` replaces the fixture issuer. Rebuild both the client and offline verifier after rotation. Real issuance and a funded pilot would require a reviewed trust model, policy, privacy design and contract audit.
