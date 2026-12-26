import React, { useEffect, useRef, useState } from 'react'
import {
  X,
  ChevronRight,
  MoonStar,
  Check,
  Fingerprint,
  FileUp,
  FileCheck2,
  ShieldCheck,
  PencilLine,
  Download,
  CalendarDays,
  ArrowRight,
  ChevronDown,
  BadgeCheck,
  Info,
  LoaderCircle,
  CheckCircle2,
  FileJson,
  CircleX,
} from 'lucide-react'
import { dateLabel, duration, fromCSV } from './week'
import { ALTERNATE_RULE, DEFAULT_RULE, isChallenge, isProofRequest, isRule, matchesRule, qualifyingNights, ruleText } from '../proof/rule.js'
import { randomChallenge, save } from './io'
import { readAppleHealth } from '../import/health.mjs'

export function Modal({ title, close, children }) {
  const ref = useRef()
  useEffect(() => {
    const node = ref.current
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <div className="row spread">
          <h2>{title}</h2>
          <button className="iconbtn" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}
export function Action({ children, busy, ...props }) {
  return (
    <button type="button" className="action" {...props} disabled={busy || props.disabled}>
      {busy ? (
        <>
          <LoaderCircle className="spin" />
          {busy}
        </>
      ) : (
        children
      )}
    </button>
  )
}
export function Chart({ week, rule, edit, source }) {
  const { dates, minutes } = week
  const label = (date) => dateLabel(date, { month: 'short', day: 'numeric' })
  const average = Math.round(minutes.reduce((sum, x) => sum + x) / 7)
  const targetMinutes = isRule(rule) ? rule.minMinutes : DEFAULT_RULE.minMinutes
  const targetHours = targetMinutes / 60
  const top = Math.max(10, Math.ceil(Math.max(targetMinutes, ...minutes) / 120) * 2)
  const ticks =
    top === 10
      ? [10, 8, 6, 4, 2, 0]
      : [top, Math.round(top * 0.75), Math.round(top * 0.5), Math.round(top * 0.25), 0].filter(
          (n) => Math.abs(n - targetHours) > 1,
        )
  return (
    <section className="card chartCard">
      <div className="row spread">
        <h2 className="row">
          <span className="square">
            <MoonStar />
          </span>{' '}
          Sleep overview
        </h2>
        <button className="pill source" onClick={source}>
          {week.credential ? <BadgeCheck /> : <Info />}
          {week.source}
          <ChevronDown />
        </button>
      </div>
      <div className="recordSeal">
        <div>
          <span>1 · Holder’s record</span>
          <b>{week.credential ? 'Issued before the rule' : 'Local unsigned week'}</b>
        </div>
        {week.credential ? (
          <div className="sealMeta">
            <span>Demo issuer now offline</span>
            <code title={week.credential.signature}>Signature {week.credential.signature.slice(0, 10)}…</code>
          </div>
        ) : <span>Practice proofs only</span>}
      </div>
      <div className="stats">
        <div>
          <span>Nights on target</span>
          <strong>
            {isRule(rule) ? qualifyingNights(minutes, rule) : '–'} <small>/ 7</small>
          </strong>
        </div>
        <div>
          <span>Average sleep</span>
          <strong>{duration(average)}</strong>
        </div>
      </div>
      <div className="chart" aria-label="Sleep duration in hours">
        {ticks.map((t) => (
          <div key={t} className="gridLine" style={{ bottom: (t / top) * 100 + '%' }}>
            <span>{t}h</span>
          </div>
        ))}
        <div className="bars">
          {minutes.map((n, i) => (
            <button
              key={i}
              aria-label={label(dates[i]) + ', ' + duration(n) + '. Edit week'}
              onClick={() => edit(i)}
              className={'column ' + (n < targetMinutes ? 'low' : '')}
              style={{ '--h': (n / 60 / top) * 100 + '%' }}
            >
              <span className="bar" />
              <span className="tick">{dateLabel(dates[i], { weekday: 'short' })}</span>
              <span className="tip">{duration(n)}</span>
            </button>
          ))}
        </div>
        <div className="target" style={{ bottom: (targetHours / top) * 100 + '%' }}>
          <span>{duration(targetMinutes).replace(' 00m', '')} goal</span>
        </div>
      </div>
      <div className="chartFoot row spread">
        <div className="row">
          <CalendarDays />
          {label(dates[0])} – {label(dates[6])}, {dates[6].slice(0, 4)}
        </div>
        <button onClick={() => edit(0)} className="textbtn">
          <PencilLine /> Edit nights
        </button>
      </div>
    </section>
  )
}

export function SourcePicker({ apply, reset, week }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const picker = useRef()
  const selected = async (e) => {
    const f = e.target.files[0]
    if (!f) return
    e.target.value = ''
    setError('')
    setBusy(true)
    try {
      if (/\.xml$/i.test(f.name)) {
        apply({ ...(await readAppleHealth(f)), source: 'Apple Health' })
      } else {
        if (f.size > 12000) throw Error('Please select a seven-row CSV or Apple Health export.xml.')
        apply(fromCSV(await f.text()))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <p>
        Choose a week to prove. Files are read in this tab only. Imported or edited weeks can create proofs,
        and the rewards service accepts only the signed sample.
      </p>
      <button className="choice" onClick={reset} disabled={busy}>
        <BadgeCheck />
        <div>
          <b>Signed sample</b>
          <span>Synthetic sleep data · demo issuer</span>
        </div>
        {week.credential ? <Check /> : <ChevronRight />}
      </button>
      <button className="choice" disabled={busy} onClick={() => picker.current.click()}>
        <FileUp />
        <div>
          <b>{busy ? 'Reading on device…' : 'Import CSV or Apple Health'}</b>
          <span>7 consecutive dates or an export.xml file</span>
        </div>
        <ChevronRight />
      </button>
      <input hidden ref={picker} type="file" accept=".xml,.csv" onChange={selected} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <a className="textbtn" href="/week.csv" download>
        <Download /> Download CSV template
      </a>
      <p className="hint">
        Apple Health estimates use the latest seven consecutive nights with asleep records, from 6 pm to noon
        the next day. Overlaps are merged. Missing nights are skipped when finding a full week.
      </p>
    </>
  )
}
export function EditWeek({ week, apply, focus }) {
  const [values, setValues] = useState(week.minutes.map((n) => String(n)))
  const ok = values.every((n) => /^\d{1,4}$/.test(n) && Number(n) <= 1440)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (ok) apply({ dates: week.dates, minutes: values.map(Number), source: 'Self-reported' })
      }}
    >
      <p>Enter each night in minutes. Saving creates an unsigned week for private testing.</p>
      {values.map((n, i) => (
        <label className="editRow" key={i}>
          <b>{dateLabel(week.dates[i], { weekday: 'short', month: 'short', day: 'numeric' })}</b>
          <input
            type="number"
            min="0"
            max="1440"
            step="1"
            required
            autoFocus={focus === i}
            value={n}
            onChange={(e) => setValues(values.map((v, j) => (i === j ? e.target.value : v)))}
          />
          <span>{n !== '' && Number(n) <= 1440 && Number(n) >= 0 ? duration(Number(n)) : '—'}</span>
        </label>
      ))}
      <button className="action" disabled={!ok}>
        Save week <ArrowRight />
      </button>
    </form>
  )
}
export function RuleFields({ rule, onChange, disabled = false }) {
  return (
    <div className="ruleFields">
      <label>
        <span>Minimum nights</span>
        <input
          type="number" min="1" max="7" step="1" disabled={disabled}
          value={rule.minNights || ''}
          onChange={(event) => onChange({ ...rule, minNights: Number(event.target.value) })}
        />
      </label>
      <label>
        <span>Minutes per night</span>
        <input
          type="number" min="1" max="1440" step="1" disabled={disabled}
          value={rule.minMinutes || ''}
          onChange={(event) => onChange({ ...rule, minMinutes: Number(event.target.value) })}
        />
      </label>
    </div>
  )
}

export function VerifierRequest({ apply }) {
  const [error, setError] = useState('')
  const [raw, setRaw] = useState('')
  async function read(event) {
    const file = event.target.files[0]
    if (file) setRaw(file.size <= 3000 ? await file.text() : '')
  }
  function load(event) {
    event.preventDefault()
    try {
      const request = JSON.parse(raw)
      if (!isProofRequest(request)) throw Error()
      apply(request)
    } catch {
      setError('Use a verifier request with a valid rule and a 32-character challenge.')
    }
  }
  return (
    <form onSubmit={load} className="requestImport">
      <p>Choose a request from the offline verifier. Review its rule here before creating a proof on this device.</p>
      <label>Choose request file <input type="file" accept=".json,application/json" onChange={read} /></label>
      <label>Or paste request JSON
        <textarea value={raw} onChange={(event) => { setRaw(event.target.value); setError('') }} />
      </label>
      {error && <p role="alert" className="error">{error}</p>}
      <button className="action" type="submit" disabled={!raw.trim()}>Review this request <ArrowRight /></button>
    </form>
  )
}

export function Verify({ packet, expected }) {
  const [raw, setRaw] = useState(() => (packet ? JSON.stringify(packet, null, 2) : ''))
  const [rule, setRule] = useState(expected?.rule ?? DEFAULT_RULE)
  const [challenge, setChallenge] = useState(expected?.challenge ?? '')
  const [result, setResult] = useState(null)
  const [comparison, setComparison] = useState(null)
  const [busy, setBusy] = useState(false)
  const input = useRef()
  async function verify({ selected = rule, requestChallenge = challenge, previous = null } = {}) {
    setBusy(true)
    setComparison(previous)
    try {
      const posted = JSON.parse(raw)
      const digestChallenge = requestChallenge || posted.challenge
      const { check } = await import('./credential')
      const verdict = await check(posted, { rule: selected, challenge: digestChallenge })
      setResult({
        ...verdict,
        selected,
        credential: verdict.signed ? posted.credential : null,
        invalidCredential: verdict.valid && !!posted.credential && !verdict.signed,
        requestChallenge,
      })
    } catch {
      setResult({ valid: false })
    } finally {
      setBusy(false)
    }
  }
  function tryDifferent(kind) {
    const previous = { rule, challenge }
    if (kind === 'rule') {
      const next = matchesRule(rule, ALTERNATE_RULE) ? DEFAULT_RULE : ALTERNATE_RULE
      setRule(next)
      return verify({ selected: next, previous })
    }
    const original = challenge || JSON.parse(raw).challenge
    const next = (original[0] === '0' ? '1' : '0') + original.slice(1)
    setChallenge(next)
    return verify({ requestChallenge: next, previous })
  }
  function restore() {
    setRule(comparison.rule)
    setChallenge(comparison.challenge)
    verify({ selected: comparison.rule, requestChallenge: comparison.challenge })
  }
  const altered = () => { setComparison(null); setResult(null) }
  const canVerify = isRule(rule) && (!challenge || isChallenge(challenge))
  const accepted = result?.valid && !result.invalidCredential
  return (
    <section className="card verifier">
      <div className="row spread verifierHead">
        <h2 className="row"><span className="square"><ShieldCheck /></span> Verifier’s request</h2>
        <button className="textbtn" disabled={busy} onClick={() => input.current.click()}>
          <FileUp /> Load proof
        </button>
        <input
          type="file" hidden ref={input} accept=".json"
          onChange={async (event) => {
            const file = event.target.files[0]
            event.target.value = ''
            if (file) {
              altered()
              setRaw(file.size <= 12000 ? await file.text() : 'File too large. Choose a proof under 12 KB.')
            }
          }}
        />
      </div>
      <RuleFields rule={rule} disabled={busy} onChange={(next) => { setRule(next); altered() }} />
      <label className="challengeField">
        <span>Expected challenge</span>
        <input
          value={challenge} disabled={busy} spellCheck="false" placeholder="Optional when checking a saved proof"
          onChange={(event) => { setChallenge(event.target.value.trim()); altered() }} />
      </label>
      {!expected && (
        <div className="row requestActions">
          <button className="textbtn" disabled={busy} onClick={() => { setChallenge(randomChallenge()); altered() }}>
            New local challenge
          </button>
          <button className="textbtn" disabled={busy || !canVerify || !challenge}
            onClick={() => save('request', { rule, challenge })}>
            <Download /> Export request
          </button>
        </div>
      )}
      {!canVerify && <p className="hint">Use 1–7 nights, 1–1440 minutes and a 32-character hexadecimal challenge.</p>}
      <Action busy={busy ? 'Verifying…' : ''} onClick={() => verify()} disabled={!raw.trim() || !canVerify}>
        <ShieldCheck /> Verify locally
      </Action>
      {result && (
        <div className={'result ' + (accepted ? '' : 'bad')} role="status">
          <b className="row">
            {accepted ? <CheckCircle2 /> : <CircleX />}
            {accepted ? 'Proof verified' : result.invalidCredential ? 'Issuer signature invalid' : 'Proof rejected for this request'}
          </b>
          {accepted ? (
            <p>
              {ruleText(result.selected)}{' '}
              {result.signed
                ? `Issuer signature verified for ${result.credential.weekStart} to ${result.credential.weekEnd}.`
                : 'No verified issuer signature. This proof cannot claim a pass.'}{' '}
              {!result.requestChallenge && 'The verifier used the packet’s challenge for this saved proof.'}
            </p>
          ) : (
            <p>{result.invalidCredential
              ? 'The proof calculation verified, but the claimed record signature did not.'
              : 'The proof must match the selected rule and expected challenge. Ask the holder for a new proof if the request changes.'}</p>
          )}
          {accepted && !comparison && (
            <div className="row compareActions">
              <button className="textbtn" disabled={busy} onClick={() => tryDifferent('rule')}>
                Try another rule <ChevronRight />
              </button>
              <button className="textbtn" disabled={busy} onClick={() => tryDifferent('challenge')}>
                Try a different challenge <ChevronRight />
              </button>
            </div>
          )}
          {comparison && (
            <button className="textbtn" disabled={busy} onClick={restore}>Restore original request</button>
          )}
        </div>
      )}
      <details className="rawProof">
        <summary>{raw ? 'Inspect or edit proof JSON' : 'Paste proof JSON'}</summary>
        <textarea aria-label="Proof JSON" disabled={busy} value={raw} spellCheck="false"
          onChange={(event) => { setRaw(event.target.value); altered() }}
          placeholder="Paste a Hushpass proof packet." />
      </details>
      <p className="hint">
        This verifier checks the proof and issuer signature locally. Treat a missing proof as no disclosure.
        Repeated threshold requests can reveal information. A reused record commitment is linkable.
      </p>
    </section>
  )
}
export function Payload({ title, data, name }) {
  return (
    <>
      <div className="row spread">
        <b>{title}</b>
        <button className="textbtn" onClick={() => save(name, data)}>
          <Download /> Export
        </button>
      </div>
      <pre>{JSON.stringify(data, null, 2)}</pre>
    </>
  )
}
export function How() {
  return (
    <div className="how">
      {[
        [
          MoonStar,
          'Choose seven nights',
          'Try the signed demo or open a local file. The issuer signs the record, fictitious source and date range before the verifier chooses a rule.',
        ],
        [
          Fingerprint,
          'Prove one fact',
          'Review a rule and prove it locally. Each rule needs a fresh proof. The exact count, nightly durations and salt stay in the tab.',
        ],
        [
          FileCheck2,
          'Review before sharing',
          'The recipient checks the expected rule and challenge, and the signature over the record. The rewards service separately checks that its challenge is unused. Repeated requests can reveal information and the public fixture is linkable.',
        ],
        [
                  'Check the fine print',
          'A local text-ranking agent posts a bond and selects a coworking offer. It may overlook a condition. Accept the pass or challenge the terms.',
        ],
        [
          ShieldCheck,
          'Dispute only the offer',
          'The Solidity contract settles after a Kleros V2 callback. This offline demo uses a test arbitrator and simulated ETH. No real vouchers, merchant partnerships or public rulings.',
        ],
      ].map(([Icon, title, body]) => (
        <div key={title}>
          <span className="square">
            <Icon />
          </span>
          <div>
            <b>{title}</b>
            <p>{body}</p>
          </div>
        </div>
      ))}
    </div>
  )
}
