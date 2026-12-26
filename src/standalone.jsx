import React from 'react'
import { createRoot } from 'react-dom/client'
import { Verify } from './components'
import './style.css'
import mark from '../public/mark.svg?raw'

function Offline() {
  return (
    <>
      <header>
        <div className="wrap">
          <div className="wordmark">
            <img width="35" height="35" src={'data:image/svg+xml,' + encodeURIComponent(mark)} alt="" />
            Hushpass
          </div>
          <div className="right">
            <span className="demo">
              <i /> Offline verifier
            </span>
          </div>
        </div>
      </header>
      <main className="wrap" style={{ maxWidth: 760 }}>
        <div className="intro">
          <div>
            <h1>Verify a sleep proof</h1>
            <p>
              Choose the expected rule and challenge, then open a proof file. Verification runs on this device.
            </p>
          </div>
        </div>
        <Verify />
        <p className="hint">
          This copy trusts only the Hushpass demo issuer and verification key bundled at build time. A valid
          proof cannot establish identity or sensor accuracy.
        </p>
      </main>
    </>
  )
}
createRoot(document.getElementById('root')).render(<Offline />)
