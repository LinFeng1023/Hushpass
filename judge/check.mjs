import { check } from '../src/credential.js'
import mark from '../public/mark.svg?raw'
import '../src/style.css'
import './judge.css'

const fixtures = JSON.parse(document.querySelector('#fixtures').textContent)
const [first, second] = fixtures
const changedRule = { ...first.request, rule: second.request.rule }
const cases = [first, second, { packet: first.packet, request: changedRule }]
const ruleLabel = ({ minNights, minMinutes }) => `${minNights} nights × ${minMinutes / 60}h`
const $ = selector => document.querySelector(selector)

$('#root').innerHTML = `
  <header><div class="wrap judge-header">
    <div class="wordmark"><img alt="" width="35" height="35">Hushpass</div>
    <span class="demo"><i></i> Offline verifier</span>
  </div></header>
  <main class="wrap judge-main">
    <section class="judge-intro card">
      <h1>30-second proof check</h1>
      <p>One signed synthetic sleep record. Two requests with different rules. Check what a recipient can verify when the rule is chosen later.</p>
      <button id="run" class="action judge-run" type="button">Run proof checks</button>
      <p class="judge-status" id="summary" role="status">The checks run on this device.</p>
    </section>

    <section class="judge-grid" aria-label="Proof check results">
      <article class="card judge-case" aria-labelledby="first-title">
        <p class="judge-label">First request</p>
        <h2 id="first-title"></h2>
        <p class="judge-detail">Verify the proof and the demo issuer’s signature.</p>
        <p class="judge-result" id="first-result">Ready to check</p>
      </article>
      <article class="card judge-case" aria-labelledby="second-title">
        <p class="judge-label">Second request</p>
        <h2 id="second-title"></h2>
        <p class="judge-detail">Verify a new proof for the same signed record.</p>
        <p class="judge-result" id="second-result">Ready to check</p>
      </article>
      <article class="card judge-case" aria-labelledby="changed-title">
        <p class="judge-label">Change the rule</p>
        <h2 id="changed-title"></h2>
        <p class="judge-detail">Keep the first proof and its challenge. Substitute only the second rule.</p>
        <p class="judge-result" id="changed-result">Ready to check</p>
      </article>
    </section>

    <section class="card judge-link" aria-labelledby="link-title">
      <h2 id="link-title">Can the two presentations be linked?</h2>
      <p id="record-match">Run the checks to compare the signed commitment and signature.</p>
    </section>

    <section class="judge-grid judge-disclosure" aria-label="Data disclosure">
      <article class="card judge-case"><h2>What the recipient sees</h2>
        <p>Proof, rule, challenge, session tag, record commitment, issuer label, week dates and signature.</p>
      </article>
      <article class="card judge-case"><h2>What stays on the holder’s device</h2>
        <p>Each of the seven nightly durations, the random salt and the exact number of qualifying nights.</p>
      </article>
    </section>
    <p class="judge-limits">The signature binds a demo issuer label and week to the record commitment. It provides no sensor attestation, participant identity or signing timestamp. The bundled requests are examples and do not establish freshness.</p>
    <details class="card judge-raw"><summary>Inspect the public proof packets and requests</summary><pre id="raw"></pre></details>
  </main>
`
$('.wordmark img').src = `data:image/svg+xml,${encodeURIComponent(mark)}`
$('#first-title').textContent = ruleLabel(first.request.rule)
$('#second-title').textContent = ruleLabel(second.request.rule)
$('#changed-title').textContent = ruleLabel(changedRule.rule)
$('#raw').textContent = JSON.stringify({ first, second, changedRuleRequest: changedRule }, null, 2)

const cells = ['#first-result', '#second-result', '#changed-result'].map($)
const run = $('#run')

function showResult(cell, state, message) {
  cell.dataset.state = state
  cell.textContent = message
}

run.onclick = async () => {
  run.disabled = true
  $('#summary').textContent = 'Checking the proofs and signatures locally…'
  $('#record-match').textContent = 'Comparing the two signed records…'
  cells.forEach(cell => showResult(cell, '', 'Checking…'))

  const results = await Promise.allSettled(cases.map(({ packet, request }) => check(packet, request)))
  const passed = results.map((result, index) => {
    if (result.status === 'rejected') {
      showResult(cells[index], 'error', 'The verifier could not complete this check')
      return false
    }
    const { valid, signed } = result.value
    if (index === 2 && !valid) {
      showResult(cells[index], 'expected', 'Rejected · same challenge, different rule')
      return true
    }
    if (index === 2) {
      showResult(cells[index], 'error', 'Unexpected result · the old proof was accepted')
      return false
    }
    if (valid && signed) {
      showResult(cells[index], 'pass', 'Proof and signature verified')
      return true
    }
    showResult(cells[index], 'error', valid ? 'Demo issuer signature failed' : 'Proof failed for this request')
    return false
  })

  const sameCommitment = first.packet.bundle.publicSignals[0] === second.packet.bundle.publicSignals[0]
  const sameSignature = first.packet.credential.signature === second.packet.credential.signature
  const linked = passed[0] && passed[1] && sameCommitment && sameSignature
  const mismatch = !passed[0] || !passed[1]
    ? 'Both proofs and signatures must verify before comparing the signed records.'
    : 'The verified packets do not share both a commitment and a signature.'
  $('#record-match').textContent = linked
    ? 'Same commitment and same signature. The recipient can link the presentations even though the rules and challenges differ.'
    : mismatch
  $('#summary').textContent = passed.every(Boolean) && linked
    ? 'Two signed proofs verified. The verifier rejected the old proof for the changed rule.'
    : 'The run did not match the expected demo results.'
  run.disabled = false
}
