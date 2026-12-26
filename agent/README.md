# Hushpass voucher agent

The agent selects one offer from a synthetic Chiang Mai coworking inventory. It only sees the public promise and voucher text. It has no access to wearable records or court decisions. The standard inventory adds one genuinely free day to the same three limited offers. No merchant participation is implied.

The selector implements a small explicit semantic analysis (ESA) model. At startup it fits word weights on 16 original, hand-written reference documents. Each represents a domain concept such as a full day or a meeting room. Text is converted to a TF-IDF bag of words and projected onto the references using cosine similarity. A second cosine compares the promise and each offer in that 16-dimensional space. Scores are rounded to four decimal places, sorted in descending order and ties retain inventory order. No external model, network requests, pretrained weights or API keys are involved.

The score measures semantic similarity on a scale of 0 to 1. It cannot establish whether a merchant kept a promise. Word order, unrecognized words and logical negation are limitations. For instance, a free day conditional on buying a pass can outrank a free morning. This is the dispute in the limited demo. The agent has no authority to adjudicate it. The examples illustrate the behavior of the ranking rule and provide no estimate of real-world accuracy.

From the repository root, run the standalone tests or inspect the ranking.

```sh
node --test agent/agent.test.mjs
node --input-type=module -e "import {choose} from './agent/index.mjs'; console.table((await choose('limited')).offers)"
```
