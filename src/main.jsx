import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ArrowLeft,
  Download,
  SlidersHorizontal,
  RotateCcw,
  Scale,
  ShieldCheck,
  CircleHelp,
  ChevronRight,
  BadgeCheck,
  Eye,
  LockKeyhole,
  Ticket,
  Check,
  FileUp,
  Fingerprint,
  FileJson,
  ListChecks,
  FileSearch,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react'
import { Action, Chart, EditWeek, How, Modal, Payload, RuleFields, SourcePicker, VerifierRequest, Verify } from './components'
import { demoDates } from './week'
import { ALTERNATE_RULE, DEFAULT_RULE, isRule, matchesRule, qualifyingNights, ruleText } from '../proof/rule.js'
import { choose } from '../agent/index.mjs'
import { api, save, randomChallenge } from './io'
import sample from './data/sample.json'
import fork from '../court/examples/fork.json'
import './style.css'

const signed = { ...sample, dates: demoDates, source: 'Signed sample' }
const headings = {
  week: ['Sleep rewards', 'Use a previously signed sleep record to answer a new eligibility request.'],
  ready: ['Review your proof', 'See exactly what the rewards service will receive before you share.'],
  practice: ['Your private proof', 'A calculation on an unsigned week. None of your records have been sent.'],
  external: ['Your private proof', 'Review and export a proof for the request you imported.'],
  offer: ['Review your pass', 'The agent selected an offer. Check its terms against the promise.'],
  disputed: ['Decide the dispute', 'Review the voucher before choosing a ruling on the local demo chain.'],
  settled: ['Bond settlement', 'The contract allocated the bond. Withdraw to complete the local demo.'],
  paid: ['Settlement complete', 'The bond has been transferred on the local chain.'],
  verify: ['Verify a proof', 'Check a proof against the recipient’s expected rule and challenge.'],
}

function PrivacyNote({ shared }) {
  return (
    <div className="privacyNote">
      <ShieldCheck />
      <div>
        <b>{shared ? 'Sleep records stayed on device' : 'Your sleep data stays on this device'}</b>
        <p>
          {shared
            ? 'The rewards service verified eligibility. The court only needs the promise, the offer and a receipt hash.'
            : 'You choose whether to share a proof. A missing proof reveals no result.'}
        </p>
      </div>
    </div>
  )
}

function Reward({ week, rule, changeRule, request, clearRequest, busy, generate, pick, inventory, preview }) {
  const valid = isRule(rule)
  const count = valid ? qualifyingNights(week.minutes, rule) : 0
  const passes = valid && count >= rule.minNights
  const blocked = inventory === 'blocked' && !request && week.credential
  return (
    <section className="card reward">
      <div className="requestBanner">
        <span>2 · Verifier’s request</span>
        <h2>Choose the eligibility rule</h2>
        <p>{request ? 'Imported from an independent verifier.' : 'The activity publishes its rule after the record was signed.'}</p>
      </div>
      <div className="rewardBody requestBody">
        {!request && (
          <div className="presetRules">
            {[DEFAULT_RULE, ALTERNATE_RULE].map((preset) => (
              <button
                className="secondary"
                key={preset.minNights}
                disabled={!!busy}
                aria-pressed={matchesRule(rule, preset)}
                onClick={() => changeRule(preset)}
              >
                {preset.minNights} nights × {preset.minMinutes / 60}h
              </button>
            ))}
          </div>
        )}
        <RuleFields rule={rule} onChange={changeRule} disabled={!!request || !!busy} />
        <p className="privateResult" role="status">
          {valid ? (passes ? 'This record can answer the request.' : 'This record cannot answer this rule. Nothing will be sent.') : 'Choose 1–7 nights and 1–1440 minutes.'}
        </p>
        <div className="promise row">
          <ShieldCheck />
          <span><b>{request ? 'Independent verifier' : 'Fictional reward'}</b> · {request ? 'Export only' : 'Chiang Mai coworking'}</span>
        </div>
        {blocked ? (
          <Action busy={busy} onClick={preview}>See why no voucher can be issued <ArrowRight /></Action>
        ) : (
          <Action busy={busy} onClick={generate} disabled={!passes}>
            <Fingerprint /> {week.credential ? 'Generate proof' : 'Generate practice proof'} <ArrowRight />
          </Action>
        )}
        {request ? (
          <button className="micro textbtn" onClick={clearRequest} disabled={!!busy}>Clear imported request</button>
        ) : week.credential ? (
          <div className="micro row"><LockKeyhole /> Proof generated in your browser</div>
        ) : (
          <button className="micro textbtn" onClick={pick}>Unsigned record · Use signed demo</button>
        )}
      </div>
    </section>
  )
}

function ProofPanel({ packet, rule, open, practice, exportOnly, verify }) {
  return (
    <section className="card proofPanel">
      <div className="row spread">
        <h2 className="row">
          <span className="square">
            <ShieldCheck />
          </span>{' '}
          Sleep proof
        </h2>
        <span className="pill green">
          <Check /> Verified locally
        </span>
      </div>
      <div className="attest">
        <span>Proof of eligibility</span>
        <h3>
          {ruleText(rule)}
        </h3>
        <div className="row">
          <BadgeCheck />
          {practice ? 'Self-reported · unsigned' : 'Same demo issuer signature as the original record'}
        </div>
        {packet.credential && (
          <p className="credentialSummary">
            {packet.credential.source} · {packet.credential.weekStart} – {packet.credential.weekEnd}
            <br />Signature {packet.credential.signature.slice(0, 10)}…
          </p>
        )}
      </div>
      <div className="field">
        <Eye />
        <div>
          <b>Visible to the verifier</b>
          <p>
            The selected rule, proof, challenge, commitment and tag{practice ? '' : ', plus the signed source and week dates'}.
            A reused commitment is linkable.
          </p>
        </div>
      </div>
      <div className="field">
        <LockKeyhole />
        <div>
          <b>Kept on this device</b>
          <p>Nightly records, exact count, average and secret salt.</p>
        </div>
      </div>
      <div className="row spread panelFoot">
        <button className="textbtn" onClick={() => open('proof')}>
          <FileJson /> See proof JSON
        </button>
        <button className="textbtn" onClick={() => save('proof', packet)}>
          <Download /> Export proof
        </button>
      </div>
      {exportOnly && (
        <button className="action" onClick={verify}>
          Open verifier <ArrowRight />
        </button>
      )}
    </section>
  )
}

function Terms({ session, selection, open }) {
  return (
    <section className="card terms">
      <h2 className="row">
        <span className="square">
          <FileSearch />
        </span>{' '}
        Voucher terms
      </h2>
      <div className="quote">
        <span>Agent’s promise</span>
        <p>{session.policy}</p>
      </div>
      <div className="quote issued">
        <span>Delivered · {selection.title}</span>
        <p>{selection.terms}</p>
        {selection.eligibility === 'review' && <strong className="reviewFlag">Review required · refundable deposit</strong>}
      </div>
      <button className="textbtn" onClick={() => open('scores')}>
        <ListChecks /> How the agent chose <ChevronRight />
      </button>
      <hr />
      <div className="row spread">
        <button className="textbtn evidenceLink" onClick={() => open('evidence')}>
          <Scale /> Inspect evidence
        </button>
        <button className="textbtn" onClick={() => open('proof')}>
          <FileJson /> View proof
        </button>
      </div>
    </section>
  )
}

function Ledger({ bond, open }) {
  return (
    <button className="ledger" aria-label="View local transactions" onClick={() => open('ledger')}>
      <span className="square"><LockKeyhole /></span>
      <div>
        <b>View local transactions</b>
        <span>{bond.bondEth} ETH bond · {bond.status} · #{bond.id}</span>
      </div>
      <ChevronRight />
    </button>
  )
}

function RulingPanel({ bond, selection, busy, open, decide }) {
  const choices = [
    { ruling: 2, decision: 'Promise unmet', receiver: 'Participant', other: 'Agent', button: 'Rule for participant' },
    { ruling: 1, decision: 'Promise met', receiver: 'Agent', other: 'Participant', button: 'Rule for agent' },
  ]
  return (
    <div className="rulingPanel">
      <div className="row rulingMode"><Scale /> Local simulated judge · Case #{bond.disputeId}</div>
      <h2>{selection.eligibility === 'review'
        ? 'Does a refundable deposit count as free?'
        : 'Did the voucher satisfy the promise?'}</h2>
      <p className="rulingHelp">Preview each simulated payout. This case can be ruled once. No wallet needed.</p>
      <div className="rulingChoices" role="group" aria-label="Ruling previews">
        {choices.map(({ ruling, decision, receiver, other, button }) => (
          <section key={ruling} className="rulingChoice" aria-label={decision}>
            <h3>{decision}</h3>
            <div className="rulingAmount"><span>{receiver} receives</span><b>{bond.bondEth} ETH</b></div>
            <span className="rulingZero">{other} receives 0 ETH</span>
            <button className="secondary rulingButton" disabled={!!busy} onClick={() => decide(ruling)}>
              {button}
            </button>
          </section>
        ))}
      </div>
      <Ledger bond={bond} open={open} />
      <button className="textbtn splitRuling" disabled={!!busy} onClick={() => decide(0)}>
        Refuse to rule · split equally
      </button>
    </div>
  )
}

function Settlement({ bond, paid, busy, open, withdraw, restart }) {
  const payout = paid
    ? bond.events.filter((event) => event.name === 'Withdrawn').map((event) => ({
        party: event.recipient === bond.user ? 'Participant' : 'Agent',
        amount: event.amountEth,
      }))
    : [
        { party: 'Participant', amount: bond.userCreditEth },
        { party: 'Agent', amount: bond.agentCreditEth },
      ]
  const result = bond.ruling === 2 ? 'Participant wins'
    : bond.ruling === 1 ? 'Agent wins'
      : bond.ruling === 0 ? 'Bond split' : 'Pass accepted'
  return (
    <>
      <span className="square jumbo success"><CheckCircle2 /></span>
      <h2>{paid ? 'Transfer confirmed' : result}</h2>
      <p>{bond.ruling === null
        ? 'The participant accepted the voucher.'
        : `Local case #${bond.disputeId} · ${result}. ${paid ? 'Withdrawal mined.' : 'The contract credited the bond.'}`}</p>
      <div className="payout" role="group" aria-label={paid ? 'Confirmed bond transfers' : 'On-chain bond credits'}>
        {payout.map(({ party, amount }) => (
          <div key={party} className="row spread">
            <span>{party}</span><b>{amount} ETH</b>
          </div>
        ))}
      </div>
      <Ledger bond={bond} open={open} />
      {paid ? (
        <>
          <button className="action" onClick={restart}><RotateCcw /> New demo</button>
          <button className="textbtn standalone" onClick={() => open('fork')}>
            <Scale /> Kleros integration <ArrowUpRight />
          </button>
        </>
      ) : (
        <Action busy={busy} onClick={withdraw}>Withdraw bond <ArrowRight /></Action>
      )}
      <div className="micro row">Simulated ETH · {paid ? 'transferred' : 'available to withdraw'}</div>
    </>
  )
}

function App() {
  const [week, setWeek] = useState(signed)
  const [inventory, setInventory] = useState('limited')
  const [rule, setRule] = useState(DEFAULT_RULE)
  const [verifierRequest, setVerifierRequest] = useState(null)
  const [packetRequest, setPacketRequest] = useState(null)
  const [previewSelection, setPreviewSelection] = useState(null)
  const [modal, open] = useState('')
  const [step, setStep] = useState('week')
  const [verifier, setVerifier] = useState(location.hash === '#verify')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [focus, setFocus] = useState(0)
  const [packet, setPacket] = useState(null)
  const [session, setSession] = useState(null)
  const [bond, setBond] = useState(null)
  const [selection, setSelection] = useState(null)
  const [evidence, setEvidence] = useState(null)
  const [history, setHistory] = useState([])
  const view = verifier ? 'verify' : step
  const [title, subtitle] = headings[view]
  function nav(verify) {
    if (busy) return
    historyReplace(verify)
    setVerifier(verify)
    setError('')
    window.scrollTo(0, 0)
  }
  function historyReplace(yes) {
    window.history.replaceState(null, '', yes ? '#verify' : location.pathname)
  }
  function reset(next = signed) {
    if (busy) return
    setWeek(next)
    setPacket(null)
    setPacketRequest(null)
    setVerifierRequest(null)
    setPreviewSelection(null)
    setSession(null)
    setHistory([])
    setSelection(null)
    setEvidence(null)
    setStep('week')
    setBond(null)
    nav(false)
    open('')
  }
  async function run(label, task) {
    if (busy) return
    setBusy(label)
    setError('')
    try {
      await task()
      window.scrollTo(0, 0)
    } catch (e) {
      setError(e.message || 'Step failed. Please retry.')
    } finally {
      setBusy('')
    }
  }
  function update(b, action) {
    setHistory((list) => [...list, { action, ...b }])
    setBond(b)
  }
  const generate = () =>
    run('Generating proof…', async () => {
      if (!isRule(rule) || qualifyingNights(week.minutes, rule) < rule.minNights) {
        throw Error('This record cannot answer the selected rule.')
      }
      const { prove } = await import('../proof/index.js')
      const { check } = await import('./credential')
      const active = verifierRequest ?? (week.credential
        ? await api('session', { inventory, rule })
        : { challenge: randomChallenge(), rule })
      if (active.selection?.action === 'refuse') {
        setPreviewSelection(active.selection)
        open('scores')
        return
      }
      const { challenge } = active
      const bundle = await prove(week.minutes, challenge, rule, week.salt)
      const proof = { challenge, bundle, credential: week.credential ?? null }
      const expected = { challenge, rule }
      const result = await check(proof, expected)
      if (!result.valid || (week.credential && !result.signed)) {
        throw Error('Local proof or issuer signature verification failed.')
      }
      setPacket(proof)
      setPacketRequest(expected)
      if (active.bond) {
        setSession(active)
        update(active.bond, 'Bond posted')
      }
      setStep(active.bond ? 'ready' : week.credential ? 'external' : 'practice')
    })
  const transact = (action, label, ruling) =>
    run(label, async () => {
      const data = await api(action, {
        token: session.token,
        packet: action === 'claim' ? packet : undefined,
        ruling,
      })
      if (data.selection) {
        setEvidence(data.evidence)
        setSelection(data.selection)
      }
      update(data.bond, action)
      setStep(
        { claim: 'offer', accept: 'settled', challenge: 'disputed', rule: 'settled', withdraw: 'paid' }[
          action
        ],
      )
    })
  const switchToVerify = () => nav(true)
  const shownSelection = selection ?? previewSelection
  const previewAvailability = () => run('Checking inventory…', async () => {
    setPreviewSelection(await choose(inventory))
    open('scores')
  })
  const modals = {
    source: ['Sleep data', <SourcePicker key="source" reset={() => reset()} apply={reset} week={week} />],
    edit: ['Edit sleep duration', <EditWeek key="edit" focus={focus} week={week} apply={reset} />],
    how: ['How Hushpass works', <How />],
    request: ['Import verifier request', <VerifierRequest apply={(request) => {
      setVerifierRequest(request)
      setRule(request.rule)
      open('')
    }} />],
    settings: [
      'Demo settings',
      <>
        <p>
          The agent first checks the Chiang Mai day, duration and purchase requirements. A refundable deposit requires review.
        </p>
        {[
          ['limited', 'Limited inventory', 'Only the refundable-deposit pass survives the hard constraints.'],
          ['standard', 'Full inventory', 'Includes a fully eligible day pass.'],
          ['blocked', 'No eligible vouchers', 'All available vouchers fail a hard constraint.'],
        ].map(([id, label, desc]) => (
          <button
            key={id}
            className="choice"
            aria-pressed={inventory === id}
            onClick={() => {
              setInventory(id)
              open('')
            }}
          >
            <Ticket />
            <div>
              <b>{label}</b>
              <span>{desc}</span>
            </div>
            {inventory === id && <Check />}
          </button>
        ))}
        <p className="hint">
          All offers and sleep samples are illustrative. Agent bonds run on a local chain. No wallet, real
          funds or live court action.
        </p>
      </>,
    ],
    proof: [
      'Proof details',
      <>
        <p>This is the full proof packet. The session control token is separate.</p>
        <Payload name="proof" title="Groth16 · BN254" data={packet} />
        <button
          className="action"
          onClick={() => {
            open('')
            nav(true)
          }}
        >
          Open verifier <ArrowRight />
        </button>
      </>,
    ],
    evidence: [
      'Dispute evidence',
      <>
        <p>
          Only these three fields enter the evidence record. The receipt is a SHA-256 digest of the submitted
          proof packet.
        </p>
        <dl className="evidenceSummary">
          <dt>Promise</dt><dd>{evidence?.policy}</dd>
          <dt>Voucher terms</dt><dd>{evidence?.report}</dd>
          <dt>Proof receipt hash</dt><dd><code>{evidence?.receipt?.slice(0, 18)}…</code></dd>
        </dl>
        <details className="rawProof"><summary>See or export evidence JSON</summary>
          <Payload title="Voucher evidence" name="evidence" data={evidence} />
        </details>
      </>,
    ],
    ledger: [
      'Local transactions',
      <>
        <p>
          In-memory EVM · chain 31337. The local test arbitrator calls the settlement contract. Newest activity first.
        </p>
        {history.toReversed().map((h) => (
          <div className="tx" key={h.txHash}>
            <b>{h.action}</b>
            <code>{h.txHash}</code>
            {h.events.map((event) => (
              <div key={event.name + event.txHash} className="transactionEvent">
                <p>{
                  event.name === 'Withdrawn'
                    ? `Withdrawn · ${event.amountEth} ETH to ${event.recipient === h.user ? 'participant' : 'agent'}`
                    : event.name === 'Settled'
                      ? `Settled · participant ${event.userCreditEth} ETH · agent ${event.agentCreditEth} ETH`
                      : `Ruling callback · case #${event.disputeId} · ruling ${event.ruling}`
                }</p>
                {event.name === 'Withdrawn' && <code>{event.recipient}</code>}
                {event.txHash !== h.txHash && <code>{event.txHash}</code>}
              </div>
            ))}
          </div>
        ))}
        <Payload title="Transaction history" data={history} name="ledger" />
      </>,
    ],
    scores: [
      'Agent decision',
      <>
        <p>{shownSelection?.model}. {shownSelection?.reason}</p>
        {shownSelection?.offers.map((offer) => (
          <div key={offer.title} className="tx">
            <div className="row spread">
              <b>
                {offer.title === shownSelection.title ? 'Selected · ' : ''}
                {offer.title}
              </b>
              <code>{offer.score.toFixed(4)}</code>
            </div>
            <p>{offer.terms}</p>
            <p className="hint">{offer.eligibility} · {offer.reason}</p>
          </div>
        ))}
      </>,
    ],
    fork: [
      'Kleros V2 integration',
      <>
        <p>
          The interactive demo uses a local judge. A separate run used the deployed Kleros V2 contracts
          on a local fork of {fork.source} to open the refundable-deposit dispute and submit its evidence.
        </p>
        <div className="result">
          <b className="row">
            <CheckCircle2 /> Saved v2 fork run · source block {fork.sourceBlock}
          </b>
          <p>
            Court {fork.courtId} · dispute #{fork.forkDisputeId} on local chain {fork.localChainId}.
            The run stopped at the open dispute. No public transaction or jury vote.
          </p>
          <p>{ruleText(fork.rule)} The proof and demo issuer signature verified before case creation.</p>
        </div>
        <dl className="evidenceSummary">
          <dt>Voucher in the fork run</dt><dd>{fork.voucher.terms}</dd>
        </dl>
        <details className="rawProof">
          <summary>See or export v2 fork snapshot</summary>
          <Payload title="Saved run and public synthetic proof" name="kleros-v2-fork" data={fork} />
        </details>
        <p className="hint">
          Reproduce from the project root with <code>npm run fork --prefix court</code>. This uses read-only
          access to the source network.
        </p>
      </>,
    ],
  }
  return (
    <>
      <header>
        <div className="wrap">
          <div className="wordmark">
            <img src="/mark.svg" width="35" height="35" alt="" />
            Hushpass
          </div>
          <nav>
            {['Rewards', 'Verify proof'].map((label, i) => (
              <button
                disabled={!!busy}
                key={label}
                aria-current={verifier === !!i ? 'page' : undefined}
                onClick={() => nav(!!i)}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="right row">
            <span className="demo">
              <i /> Local demo
            </span>
            <button
              className="iconbtn"
              title="How it works"
              aria-label="How it works"
              onClick={() => open('how')}
            >
              <CircleHelp />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="intro">
          <div>
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
          <div className="row">
            {view === 'week' ? (
              <>
                <button className="secondary" disabled={!!busy} onClick={() => open('source')}>
                  <FileUp /> Import data
                </button>
                <button className="secondary requestImportButton" disabled={!!busy} onClick={() => open('request')}>
                  Import request
                </button>
                <button
                  className="secondary gear"
                  aria-label="Demo settings"
                  title="Demo settings"
                  disabled={!!busy}
                  onClick={() => open('settings')}
                >
                  <SlidersHorizontal />
                </button>
              </>
            ) : verifier ? (
              <button className="secondary" onClick={() => nav(false)}>
                <ArrowLeft /> Back to rewards
              </button>
            ) : (
              <button className="secondary" disabled={!!busy} onClick={() => reset(week)}>
                <RotateCcw /> Start over
              </button>
            )}
          </div>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {verifier ? (
          <Verify packet={packet} expected={packetRequest} />
        ) : (
          <div className="columns">
            <div className="left">
              {step === 'week' ? (
                <Chart
                  week={week}
                  rule={rule}
                  edit={(i) => {
                    if (!busy) {
                      setFocus(i)
                      open('edit')
                    }
                  }}
                  source={() => {
                    if (!busy) open('source')
                  }}
                />
              ) : selection ? (
                <Terms session={session} selection={selection} open={open} />
              ) : (
                <ProofPanel
                  packet={packet}
                  open={open}
                  rule={packetRequest.rule}
                  practice={!packet.credential}
                  exportOnly={step === 'practice' || step === 'external'}
                  verify={switchToVerify}
                />
              )}
              <PrivacyNote shared={!!selection} />
            </div>
            {step === 'week' ? (
              <Reward
                week={week}
                rule={rule}
                changeRule={setRule}
                request={verifierRequest}
                clearRequest={() => setVerifierRequest(null)}
                busy={busy}
                generate={generate}
                pick={() => reset()}
                inventory={inventory}
                preview={previewAvailability}
              />
            ) : (
              <section className="card rightCard">
                {step === 'ready' || step === 'practice' || step === 'external' ? (
                  <>
                    <div className="requestBanner">
                      <span>{step === 'ready' ? '3 · Holder’s choice' : 'Ready to export'}</span>
                      <h2>{step === 'ready' ? 'Share only with consent' : 'Your proof stays here'}</h2>
                    </div>
                    <div className="rewardBody">
                      {step === 'ready' ? (
                        <>
                          <h3>Reward promise</h3>
                          <p>{session.policy}</p>
                          <p>You can decline the request. A missing proof does not indicate whether you met the rule.</p>
                          <Ledger bond={bond} open={open} />
                          <Action busy={busy} onClick={() => transact('claim', 'Checking proof…')}>
                            Share proof &amp; claim <ArrowRight />
                          </Action>
                          <div className="micro row">
                            <ShieldCheck /> Local rewards service · simulated ETH
                          </div>
                        </>
                      ) : step === 'external' ? (
                        <>
                          <p>Export the proof file and hand it to the recipient when you are ready.</p>
                          <button className="action" onClick={() => save('proof', packet)}><Download /> Export for verifier</button>
                        </>
                      ) : (
                        <>
                          <h3>Practice mode</h3>
                          <p>
                            Edited and imported records are unsigned. Explore the proof or switch back to the
                            signed sample to test a reward.
                          </p>
                          <button className="action" onClick={() => reset()}>
                            Use signed sample <ArrowRight />
                          </button>
                          <button className="textbtn standalone" onClick={() => reset(week)}>
                            Edit my week
                          </button>
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="resolution">
                    {step === 'offer' ? (
                      <>
                        <span className="square jumbo">
                          <Ticket />
                        </span>
                        <h2>{selection.title}</h2>
                        <p>Accepting returns the bond to the agent. A challenge locks it for arbitration.</p>
                        <Ledger bond={bond} open={open} />
                        <Action busy={busy} onClick={() => transact('challenge', 'Opening dispute…')}>
                          <Scale /> Challenge offer
                        </Action>
                        <button
                          className="secondary wide"
                          disabled={!!busy}
                          onClick={() => transact('accept', 'Accepting…')}
                        >
                          Accept pass
                        </button>
                        <p className="micro">Challenge fee · {bond.feeEth} simulated ETH</p>
                      </>
                    ) : step === 'disputed' ? (
                      <RulingPanel
                        bond={bond}
                        selection={selection}
                        busy={busy}
                        open={open}
                        decide={(ruling) => transact('rule', 'Applying ruling…', ruling)}
                      />
                    ) : (
                      <Settlement
                        bond={bond}
                        paid={step === 'paid'}
                        busy={busy}
                        open={open}
                        withdraw={() => transact('withdraw', 'Transferring…')}
                        restart={() => reset()}
                      />
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
        <footer>
          <div>
            Hushpass <span>·</span> ETHChiangmai 2026
          </div>
          {step !== 'paid' && <button onClick={() => open('fork')}>
            <Scale /> Kleros integration <ArrowUpRight />
          </button>}
        </footer>
      </main>
      {modal && (
        <Modal title={modals[modal][0]} close={() => open('')}>
          {modals[modal][1]}
        </Modal>
      )}
    </>
  )
}

createRoot(document.getElementById('root')).render(<App />)
