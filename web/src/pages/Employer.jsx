import { useState } from 'react'
import { BrowserProvider, Contract } from 'ethers'
import PageShell from './PageShell.jsx'

const API = 'http://127.0.0.1:5000/api'
const CONTRACT = '0x5FbDB2315678afecb367f032d93F642f64180aa3'
const WITHHELD = ['holder_name', 'student_number', 'course_average_score']
const ANVIL = {
  chainId: '0x7a69',
  chainName: 'Anvil',
  rpcUrls: ['http://127.0.0.1:8545'],
  nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
}
const ABI = [
  {
    type: 'function',
    name: 'checkRevocation',
    stateMutability: 'view',
    inputs: [
      { name: 'issuer_did', type: 'string' },
      { name: 'cred_id', type: 'string' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
]

function readModule(mod) {
  if (mod && (mod.verify || mod.BbsBlsSignatureProof2020)) return mod
  return mod && mod.default ? mod.default : mod
}

function templateNameFrom(proof) {
  const type = proof.credentialSubject && proof.credentialSubject.type
  if (Array.isArray(type)) {
    return type.find((item) => item !== 'VerifiableCredential' && item !== 'MetaData')
  }
  return type
}

export default function Employer() {
  const [username, setUsername] = useState('polyu-employer')
  const [password, setPassword] = useState('')
  const [user, setUser] = useState(null)
  const [proof, setProof] = useState(null)
  const [fileName, setFileName] = useState('')
  const [result, setResult] = useState(null)
  const [message, setMessage] = useState('')

  async function login(event) {
    event.preventDefault()
    setMessage('')
    try {
      const response = await fetch(`${API}/users/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const data = await response.json()
      if (data.code !== 'success') {
        setMessage(data.message || 'Login failed')
        return
      }
      if (Number(data.role_id) !== 3) {
        setMessage('This page is the employer account. Role must be Verifier.')
        return
      }
      setUser(data)
    } catch {
      setMessage('Cannot reach the API. Leave the Flask window running.')
    }
  }

  async function createAccount() {
    setMessage('')
    try {
      const response = await fetch(`${API}/users/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, role_id: 3 }),
      })
      const data = await response.json()
      if (data.code !== 'success') {
        setMessage(data.message || 'Could not create the employer account. Try Log in.')
        return
      }
      setMessage('Employer account created. Press Log in.')
    } catch {
      setMessage('Cannot reach the API. Leave the Flask window running.')
    }
  }

  function readFile(file) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        setProof(JSON.parse(reader.result))
        setFileName(file.name)
        setResult(null)
        setMessage(`Loaded ${file.name}`)
      } catch {
        setMessage('That file is not valid JSON.')
      }
    }
    reader.readAsText(file)
  }

  async function checkRevocation(presentation) {
    if (!window.ethereum) return 'Wallet is not available, so revocation was not checked.'
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: ANVIL.chainId }],
      })
    } catch (error) {
      if (error.code !== 4902) return 'Revocation was not checked.'
      await window.ethereum.request({ method: 'wallet_addEthereumChain', params: [ANVIL] })
    }
    const provider = new BrowserProvider(window.ethereum)
    const contract = new Contract(CONTRACT, ABI, provider)
    try {
      const revoked = await contract.checkRevocation(presentation.issuer, presentation.id)
      return revoked ? 'revoked' : 'This credential is not on the revocation list.'
    } catch {
      return 'This credential is not on the revocation list.'
    }
  }

  async function checkPresentation() {
    if (!proof) {
      setMessage('Choose derivedProof.json first.')
      return
    }
    setMessage('Checking the presentation. This can take a few seconds.')
    setResult(null)
    try {
      const revocation = await checkRevocation(proof)
      if (revocation === 'revoked') {
        setResult({ valid: false, revocation: 'This credential has been revoked.', subject: {}, hiddenPresent: [] })
        setMessage('This credential has been revoked.')
        return
      }
      const name = templateNameFrom(proof)
      const templateResponse = await fetch(`${API}/templates/searchbyname/${encodeURIComponent(name)}`)
      const templateData = await templateResponse.json()
      let template = templateData.template && templateData.template.template_json
      if (typeof template === 'string') template = JSON.parse(template)
      if (!template) {
        setMessage('The internship template could not be loaded.')
        return
      }
      const signatures = readModule(await import('jsonld-signatures'))
      const proofModule = readModule(await import('@mattrglobal/jsonld-signatures-bbs'))
      const documentLoader = signatures.extendContextLoader((url) => {
        const context = template.documents[url]
        if (context) return { contextUrl: null, document: context, documentUrl: url }
        throw new Error(`Attempted to remote load context: '${url}', please cache instead`)
      })
      let verified
      try {
        verified = await signatures.verify(proof, {
          suite: new proofModule.BbsBlsSignatureProof2020(),
          purpose: new signatures.purposes.AssertionProofPurpose(),
          documentLoader,
        })
      } catch {
        verified = { verified: false }
      }
      const subject = proof.credentialSubject || {}
      const hiddenPresent = WITHHELD.filter((key) => subject[key] !== undefined)
      const year = Number(subject.study_year)
      setResult({
        valid: Boolean(verified.verified),
        revocation,
        subject,
        hiddenPresent,
        yearOk: Number.isFinite(year) && year >= 2,
      })
      setMessage(verified.verified ? 'Proof valid.' : 'Proof not valid.')
    } catch (error) {
      setMessage(error.message || 'The presentation could not be checked.')
    }
  }

  return (
    <PageShell title="Employer verifier">
      {user ? (
        <section>
          <p className="signed-in">Signed in as <strong>{user.name}</strong></p>
          <div className="panel">
            <h2>Summer internship, Computing</h2>
            <p>The posting needs the institution, the programme, and study year 2 or above.</p>
            <p>To test a changed file, edit one revealed value, save the file, and press Check again. The proof should then be not valid.</p>
            <p>It does not need the student name, student number, or course average.</p>
            <p className="field">
              <input type="file" accept="application/json,.json" onChange={(event) => readFile(event.target.files[0])} />
            </p>
            {fileName ? <p>File: {fileName}</p> : null}
            <div className="actions">
              <button type="button" onClick={checkPresentation} disabled={!proof}>Check</button>
            </div>
          </div>
          {result ? (
            <div className="panel">
              <p className={result.valid ? 'result-banner result-ok' : 'result-banner result-bad'}>{result.valid ? 'Proof valid.' : 'Proof not valid.'}</p>
              <p>{result.revocation}</p>
              {result.valid ? <p>{result.yearOk ? `Study year ${result.subject.study_year} meets the posting rule.` : 'Study year does not meet the posting rule.'}</p> : null}
              <h2>Revealed fields</h2>
              <div className="field-list">
                <p>Student DID: {result.subject.id}</p>
                <p>Programme: {result.subject.programme_name}</p>
                <p>Institution: {result.subject.institution_name}</p>
                <p>Study year: {result.subject.study_year}</p>
              </div>
              <h2>Private fields</h2>
              {result.hiddenPresent.length === 0
                ? <p>Name, student number, and course average are absent.</p>
                : <p>The file still contains: {result.hiddenPresent.join(', ')}</p>}
            </div>
          ) : null}
          {message && message !== 'Proof valid.' && message !== 'Proof not valid.' && message !== 'This credential has been revoked.' ? <p className="message">{message}</p> : null}
        </section>
      ) : (
        <form className="login-card" onSubmit={login}>
          <p className="field">
            <label>Account
              <input value={username} onChange={(event) => setUsername(event.target.value)} />
            </label>
          </p>
          <p className="field">
            <label>Password
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
          </p>
          <div className="actions">
            <button type="submit">Log in</button>
            <button type="button" className="secondary" onClick={createAccount}>Create employer account</button>
          </div>
          {message ? <p className="message">{message}</p> : null}
        </form>
      )}
    </PageShell>
  )
}