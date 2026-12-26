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
  CircleCheck,
  ListChecks,
  FileSearch,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react'
import { Action, Chart, EditWeek, How, Modal, Payload, SourcePicker, TicketArt, Verify } from './components'
import { demoDates, nightsMet } from './week'
import { api, save, randomChallenge } from './io'
import sample from './data/sample.json'
import fork from '../court/examples/fork.json'
import './style.css'

const signed = { ...sample, dates: demoDates, source: 'Signed sample' }
const headings = {
  week: ['Sleep rewards', 'Turn a week of sleep into a free coworking day. Keep your nightly data private.'],
  ready: ['Review your proof', 'See exactly what the rewards service will receive before you share.'],
  practice: ['Your private proof', 'A valid calculation on an unsigned week. Nothing has been sent.'],
  offer: ['Review your pass', 'The agent selected an offer. Check its terms against the promise.'],
  disputed: ['Decide the dispute', 'Act as a simulated juror. Did the agent deliver what it promised?'],
  settled: ['Bond settlement', 'The contract allocated the bond. Withdraw to complete the local demo.'],
  paid: ['Settlement complete', 'The bond has been transferred on the local chain.'],
  verify: ['Verify a proof', 'Check a Hushpass file in your browser. No sleep log or server required.'],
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
            : 'A zero-knowledge proof shows you met the goal without revealing when or how long you slept each night.'}
        </p>
      </div>
    </div>
  )
}

function Reward({ week, busy, generate, pick }) {
  const count = nightsMet(week.minutes)
  return (
    <section className="card reward">
      <TicketArt />
      <div className="rewardBody">
        <div className="row spread">
          <h3>Sleep goal</h3>
          <span className={'pill ' + (count >= 5 ? 'green' : 'neutral')}>
            {count >= 5 ? (
              <>
                <CircleCheck /> {week.signature ? 'Eligible' : 'Goal met'}
              </>
            ) : (
              <>In progress</>
            )}
          </span>
        </div>
        <p>Sleep at least 7 hours on 5 of 7 nights.</p>
        <div className="squares" aria-label={count + ' qualifying nights'}>
          {week.minutes.map((m, i) => (
            <div key={i} className={m >= 420 ? 'met' : ''} />
          ))}
        </div>
        <div className="row spread goal">
          <b>{count} of 7 nights</b>
          <span>{count >= 5 ? 'Goal reached' : 5 - count + ' more needed'}</span>
        </div>
        <div className="promise row">
          <ShieldCheck />
          <span>
            <b>Agent guarantee</b> · No purchase required
          </span>
        </div>
        <Action busy={busy} onClick={generate} disabled={count < 5}>
          <Fingerprint />
          {week.signature ? 'Generate proof' : 'Generate practice proof'}
          <ArrowRight />
        </Action>
        {week.signature ? (
          <div className="micro row">
            <LockKeyhole /> Generated privately in your browser
          </div>
        ) : (
          <button className="micro textbtn" onClick={pick}>
            Unsigned week · Use signed sample to claim
          </button>
        )}
      </div>
    </section>
  )
}

function ProofPanel({ packet, open, practice, shared, verify }) {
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
          <Check /> {shared ? 'Verified by service' : 'Verified locally'}
        </span>
      </div>
      <div className="attest">
        <span>Proof of eligibility</span>
        <h3>
          At least 5 of 7 nights
          <br />
          met the 7-hour goal.
        </h3>
        <div className="row">
          <BadgeCheck />
          {practice ? 'Self-reported · unsigned' : 'Signed by the demo issuer'}
        </div>
      </div>
      <div className="field">
        <Eye />
        <div>
          <b>Visible to the verifier</b>
          <p>
            Pass result, proof, session challenge, commitment, tag{practice ? '' : ' and sample signature'}.
            Reused commitments can be linked.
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
      {practice && (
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
      </div>
      <button className="textbtn" onClick={() => open('scores')}>
        <ListChecks /> How the agent chose <ChevronRight />
      </button>
      <hr />
      <div className="row spread">
        <button className="textbtn" onClick={() => open('evidence')}>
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
    <button className="ledger" onClick={() => open('ledger')}>
      <span className="square">
        <LockKeyhole />
      </span>
      <div>
        <b>Agent bond · {bond.bondEth} ETH</b>
        <span>
          Local EVM · {bond.status} · #{bond.id}
        </span>
      </div>
      <ChevronRight />
    </button>
  )
}

function App() {
  const [week, setWeek] = useState(signed)
  const [inventory, setInventory] = useState('limited')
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
      const { prove } = await import('../proof/index.js')
      const { check } = await import('./credential')
      const active = week.signature ? await api('session', { inventory }) : { challenge: randomChallenge() }
      const { challenge } = active
      const bundle = await prove(week.minutes, challenge, week.salt)
      const proof = { challenge, bundle, signature: week.signature ?? null }
      const result = await check(proof)
      if (!result.valid || (week.signature && !result.signed))
        throw Error('Local proof or signature verification failed.')
      setPacket(proof)
      if (active.bond) {
        setSession(active)
        update(active.bond, 'Bond posted')
      }
      setStep(active.bond ? 'ready' : 'practice')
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
  const last = step === 'paid' ? history.at(-2) : bond
  const switchToVerify = () => nav(true)
  const modals = {
    source: ['Sleep data', <SourcePicker key="source" reset={() => reset()} apply={reset} week={week} />],
    edit: ['Edit sleep duration', <EditWeek key="edit" focus={focus} week={week} apply={reset} />],
    how: ['How Hushpass works', <How />],
    settings: [
      'Demo settings',
      <>
        <p>
          Choose what the local rewards agent can offer. It ranks the available vouchers by similarity to the
          same promise.
        </p>
        {[
          ['limited', 'Limited inventory', 'The closest match requires a purchase.'],
          ['standard', 'Full inventory', 'Includes a genuinely free day pass.'],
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
        <Payload title="Voucher evidence" name="evidence" data={evidence} />
      </>,
    ],
    ledger: [
      'Local transactions',
      <>
        <p>
          In-memory EVM · chain 31337. The Kleros callback in this demo comes from a test arbitrator. Each row
          records a contract transaction.
        </p>
        {history.map((h) => (
          <div className="tx" key={h.txHash}>
            <b>{h.action}</b>
            <code>{h.txHash}</code>
          </div>
        ))}
        <Payload title="Transaction history" data={history} name="ledger" />
      </>,
    ],
    scores: [
      'Agent decision',
      <>
        <p>
          {selection?.model}. The agent ranks available offers by similarity to the promise. A high score does
          not guarantee compliance.
        </p>
        {selection?.offers.map((offer, i) => (
          <div key={offer.title} className="tx">
            <div className="row spread">
              <b>
                {i === 0 ? 'Selected · ' : ''}
                {offer.title}
              </b>
              <code>{offer.score.toFixed(4)}</code>
            </div>
            <p>{offer.terms}</p>
          </div>
        ))}
      </>,
    ],
    fork: [
      'Kleros V2 integration',
      <>
        <p>
          The interactive demo uses a local arbitrator to rehearse both rulings. A separate integration run
          tested dispute creation and evidence against real Kleros contracts on a local fork of {fork.source}.
        </p>
        <div className="result">
          <b className="row">
            <CheckCircle2 /> Saved fork test · block {fork.sourceBlock}
          </b>
          <p>
            Court {fork.courtId} · dispute #{fork.forkDisputeId} on the local fork. No public transaction or
            jury vote.
          </p>
        </div>
        <Payload title="Recorded run" name="fork" data={fork} />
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
          <Verify packet={packet} />
        ) : (
          <div className="columns">
            <div className="left">
              {step === 'week' ? (
                <Chart
                  week={week}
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
                  practice={step === 'practice'}
                  verify={switchToVerify}
                />
              )}
              <PrivacyNote shared={!!selection} />
            </div>
            {step === 'week' ? (
              <Reward week={week} busy={busy} generate={generate} pick={() => reset()} />
            ) : (
              <section className="card rightCard">
                {step === 'ready' || step === 'practice' ? (
                  <>
                    <TicketArt />
                    <div className="rewardBody">
                      {step === 'ready' ? (
                        <>
                          <h3>Reward promise</h3>
                          <p>{session.policy}</p>
                          <Ledger bond={bond} open={open} />
                          <Action busy={busy} onClick={() => transact('claim', 'Checking proof…')}>
                            Share proof &amp; claim <ArrowRight />
                          </Action>
                          <div className="micro row">
                            <ShieldCheck /> Local rewards service · simulated ETH
                          </div>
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
                      <>
                        <span className="square jumbo">
                          <Scale />
                        </span>
                        <h2>Kleros · Case #{bond.disputeId}</h2>
                        <p>
                          Simulated ruling on a local EVM. Award the bond to the participant if any promised
                          condition was missed.
                        </p>
                        <Ledger bond={bond} open={open} />
                        <Action busy={busy} onClick={() => transact('rule', 'Applying ruling…', 2)}>
                          Compensate participant
                        </Action>
                        <button
                          disabled={!!busy}
                          className="secondary wide"
                          onClick={() => transact('rule', 'Applying ruling…', 1)}
                        >
                          Return bond to agent
                        </button>
                        <button
                          disabled={!!busy}
                          className="textbtn standalone"
                          onClick={() => transact('rule', 'Splitting…', 0)}
                        >
                          Refuse to rule · split equally
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="square jumbo success">
                          <CheckCircle2 />
                        </span>
                        <h2>
                          {step === 'paid'
                            ? 'Transfer confirmed'
                            : last.ruling === 0
                              ? 'Bond split'
                              : Number(last.userCreditEth) > 0
                                ? 'Participant wins'
                                : last.ruling === null
                                  ? 'Pass accepted'
                                  : 'Agent wins'}
                        </h2>
                        <p>
                          {last.ruling === null
                            ? 'The participant accepted the voucher.'
                            : 'The simulated court callback determined the payout.'}
                        </p>
                        <div className="payout">
                          <div className="row spread">
                            Participant <b>{last.userCreditEth} ETH</b>
                          </div>
                          <div className="row spread">
                            Agent <b>{last.agentCreditEth} ETH</b>
                          </div>
                        </div>
                        <Ledger bond={bond} open={open} />
                        {step === 'paid' ? (
                          <button className="action" onClick={() => reset()}>
                            <RotateCcw /> New demo
                          </button>
                        ) : (
                          <Action busy={busy} onClick={() => transact('withdraw', 'Transferring…')}>
                            Withdraw bond <ArrowRight />
                          </Action>
                        )}
                        <div className="micro row">
                          Simulated ETH · {step === 'paid' ? 'transferred' : 'available to withdraw'}
                        </div>
                      </>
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
          <button onClick={() => open('fork')}>
            <Scale /> Kleros integration <ArrowUpRight />
          </button>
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
