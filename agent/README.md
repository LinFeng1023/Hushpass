# Hushpass voucher agent

The fictional campaign promises “One free day of coworking in Chiang Mai. No purchase required.” The agent reads that promise, the voucher text, and synthetic catalog facts. The catalog contains no wearable data or court decisions.

| `choose(mode)` | Action | Result |
|---|---|---|
| `standard` | `issue` | A complimentary all-day hot desk in Chiang Mai with no purchase required. The agent prioritizes it even though the deposit voucher has a higher similarity score. |
| `limited` | `issue` | A full coworking day with a refundable 500 THB keycard deposit at check-in and no purchase required. Both parties can review whether the upfront deposit fits the promise of a free day. |
| `blocked` | `refuse` | All three candidates fail the requirements. The bonus day needs a five-day purchase, the free desk covers only a morning, and the meeting room is paid and hourly. |

The hard checks use hand-curated catalog facts for location, type of access, duration, mandatory purchases, and access fees. A refundable deposit leads to `review` after the voucher passes these checks. The selector takes the highest-ranked `eligible` voucher, then the highest-ranked `review` voucher if there are no eligible ones. When all offers are `ineligible`, selection ends with a refusal. This prototype uses deterministic rules for the supplied catalog. Extracting and checking facts from real merchant terms would require a separate step.

The similarity ranking uses explicit semantic analysis (ESA). At startup, the agent fits TF-IDF weights on 16 hand-written reference documents about concepts such as a full day or a meeting room. The model projects text into that reference space using cosine similarity, then compares the promise with each voucher in that space. Scores range from 0 to 1, rounded to four decimals. Ties retain inventory order. The ranking runs locally and uses no pretrained weights or external model. Its bag-of-words representation cannot reliably interpret word order, unfamiliar words, or negation. A score measures similarity of wording, while the hard checks and deposit review determine the action.

`choose` returns `action`, `title`, `terms`, `eligibility`, `reason`, `offers`, and `model`. An issued voucher has string `title` and `terms`, and an `eligibility` of `eligible` or `review`. With a refusal, `title`, `terms`, and `eligibility` are `null`, and `reason` explains why nothing was issued. In both cases, `offers` is sorted by similarity and includes `title`, `terms`, `score`, `eligibility`, and `reason` for each candidate. An unknown mode throws `RangeError` via the returned promise. The separate `rankOffers(request, inventory)` export still returns just `title`, `terms`, and `score` for each text pair.

From the repository root, run the standalone tests and inspect the refusal candidates.

```sh
node --test agent/agent.test.mjs
node --input-type=module -e "import {choose} from './agent/index.mjs'; console.table((await choose('blocked')).offers)"
```
