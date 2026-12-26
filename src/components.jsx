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
  MapPin,
  ArrowRight,
  ChevronDown,
  BadgeCheck,
  Info,
  LoaderCircle,
  Ticket,
  CheckCircle2,
  FileJson,
  CircleX,
} from 'lucide-react'
import { dateLabel, duration, fromCSV, nightsMet } from './week'
import { save } from './io'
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
export function TicketArt() {
  return (
    <div className="illustration">
      <div className="passLabel">
        <Ticket size={17} /> Reward pass
      </div>
      <h2>
        Coworking
        <br />
        Day Pass
      </h2>
      <div className="row city">
        <MapPin size={16} /> Chiang Mai, Thailand
      </div>
    </div>
  )
}
export function Chart({ week, edit, source }) {
  const { dates, minutes } = week
  const label = (date) => dateLabel(date, { month: 'short', day: 'numeric' })
  const average = Math.round(minutes.reduce((sum, x) => sum + x) / 7)
  const top = Math.max(10, Math.ceil(Math.max(...minutes) / 120) * 2)
  const ticks =
    top === 10
      ? [10, 8, 6, 4, 2, 0]
      : [top, Math.round(top * 0.75), Math.round(top * 0.5), Math.round(top * 0.25), 0].filter(
          (n) => Math.abs(n - 7) > 1,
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
          {week.signature ? <BadgeCheck /> : <Info />}
          {week.source}
          <ChevronDown />
        </button>
      </div>
      <div className="stats">
        <div>
          <span>Nights on target</span>
          <strong>
            {nightsMet(minutes)} <small>/ 7</small>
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
              className={'column ' + (n < 420 ? 'low' : '')}
              style={{ '--h': (n / 60 / top) * 100 + '%' }}
            >
              <span className="bar" />
              <span className="tick">{dateLabel(dates[i], { weekday: 'short' })}</span>
              <span className="tip">{duration(n)}</span>
            </button>
          ))}
        </div>
        <div className="target" style={{ bottom: (7 / top) * 100 + '%' }}>
          <span>7h goal</span>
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
        but only the signed fixture can claim a demo pass.
      </p>
      <button className="choice" onClick={reset} disabled={busy}>
        <BadgeCheck />
        <div>
          <b>Signed sample</b>
          <span>Synthetic sleep data · demo issuer</span>
        </div>
        {week.signature ? <Check /> : <ChevronRight />}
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
export function Verify({ packet }) {
  const [original, saveOriginal] = useState('')
  const [raw, setRaw] = useState(() => (packet ? JSON.stringify(packet, null, 2) : ''))
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const input = useRef()
  async function testChallenge() {
    const edited = JSON.parse(raw)
    saveOriginal(raw)
    edited.challenge = (edited.challenge[0] === '0' ? '1' : '0') + edited.challenge.slice(1)
    edited.bundle.publicSignals[2] = BigInt('0x' + edited.challenge).toString()
    const changed = JSON.stringify(edited, null, 2)
    setRaw(changed)
    await verify(changed)
  }
  async function verify(text = raw) {
    setBusy(true)
    try {
      const { check } = await import('./credential')
      setResult(await check(JSON.parse(text)))
    } catch {
      setResult({ valid: false })
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="card verifier">
      <div className="row spread">
        <h2 className="row">
          <span className="square">
            <FileJson />
          </span>{' '}
          Proof JSON
        </h2>
        <button className="textbtn" disabled={busy} onClick={() => input.current.click()}>
          <FileUp /> Load proof
        </button>
        <input
          type="file"
          hidden
          ref={input}
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files[0]
            e.target.value = ''
            if (file) {
              saveOriginal('')
              setResult(null)
              setRaw(file.size <= 12000 ? await file.text() : 'File too large. Choose a proof under 12 KB.')
            }
          }}
        />
      </div>
      <textarea
        aria-label="Proof JSON"
        disabled={busy}
        value={raw}
        onChange={(e) => {
          setRaw(e.target.value)
          saveOriginal('')
          setResult(null)
        }}
        spellCheck="false"
        placeholder="Paste an exported Hushpass proof here, or create one in Rewards."
      />
      <Action busy={busy ? 'Verifying…' : ''} onClick={() => verify()} disabled={!raw.trim()}>
        <ShieldCheck /> Verify locally
      </Action>
      {result && (
        <div className={'result ' + (result.valid ? '' : 'bad')} role="status">
          <b className="row">
            {result.valid ? <CheckCircle2 /> : <CircleX />}
            {result.valid ? 'Proof verified' : 'Invalid proof'}
          </b>
          {result.valid ? (
            <p>
              At least five nights reached seven hours.{' '}
              {result.signed
                ? 'Demo issuer signature verified.'
                : 'The source has no valid demo signature. No reward can be claimed.'}
            </p>
          ) : (
            <p>Check the format and session challenge. Modified data may fail verification.</p>
          )}
          {result.valid && !original && (
            <button className="textbtn" disabled={busy} onClick={testChallenge}>
              Try a different challenge <ChevronRight />
            </button>
          )}
          {original && (
            <>
              <p>
                We changed the challenge in the packet and public inputs. The original proof is bound to the
                first request.
              </p>
              <button
                disabled={busy}
                className="textbtn"
                onClick={() => {
                  setRaw(original)
                  verify(original)
                  saveOriginal('')
                }}
              >
                Restore original proof
              </button>
            </>
          )}
        </div>
      )}
      <p className="hint">
        Checks the computation and demo signature on this device. Only the rewards service checks that its own
        challenge is fresh and unused.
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
          'Try the signed demo or open a local file. Seven hours on five nights is a campaign rule with no medical interpretation.',
        ],
        [
          Fingerprint,
          'Prove one fact',
          'The browser uses Circom and Groth16 to prove the threshold. The exact count, nightly durations and random salt stay in the tab.',
        ],
        [
          FileCheck2,
          'Review before sharing',
          'A local verifier checks a one-use challenge and an Ed25519 signature over a commitment. The sample issuer is fictional. Its public fixture can be reused and its commitment is linkable.',
        ],
        [
          Ticket,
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
