import { useState } from 'react'
import { BrowserProvider, Contract } from 'ethers'
import PageShell from './PageShell.jsx'

const API = 'http://127.0.0.1:5000/api'
const CONTRACT = '0x5FbDB2315678afecb367f032d93F642f64180aa3'
const HOLDER_DID = 'did:polyu:25018534D'
const UNIVERSITY_ACCOUNT = '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266'
const TEMPLATE_ID = 3
const REVEALED = ['id', 'programme_name', 'institution_name', 'study_year']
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
    name: 'getDID',
    stateMutability: 'view',
    inputs: [{ name: 'did', type: 'string' }],
    outputs: [{
      name: '',
      type: 'tuple',
      components: [
        { name: 'did', type: 'string' },
        { name: 'pk', type: 'address' },
        { name: 'methodType', type: 'string' },
        { name: 'context', type: 'string[]' },
      ],
    }],
  },
  {
    type: 'function',
    name: 'registerDID',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'did', type: 'string' }],
    outputs: [],
  },
]

function readModule(mod) {
  if (mod && (mod.sign || mod.deriveProof || mod.Bls12381G2KeyPair || mod.BbsBlsSignature2020 || mod.BbsBlsSignatureProof2020)) return mod
  return mod && mod.default ? mod.default : mod
}

function createInputDocument(vocabUrl, templateName, issuerId, attributes) {
  const issued = new Date()
  const expires = new Date()
  expires.setMonth(issued.getMonth() + 1)
  const identifier = Math.round(Math.random() * 100000)
  return {
    '@context': [
      'https://www.w3.org/2018/credentials/v1',
      'https://w3id.org/security/bbs/v1',
      vocabUrl,
    ],
    id: `https://issuer.oidp.uscis.gov/credentials/${identifier}`,
    type: ['VerifiableCredential', 'MetaData'],
    issuanceDate: issued.toISOString(),
    expirationDate: expires.toISOString(),
    identifier,
    issuer: issuerId,
    credentialSubject: {
      type: [templateName],
      ...attributes,
    },
  }
}

function createRevealDoc(template, revealed) {
  const credentialSubject = {
    '@explicit': true,
    type: [template.templateName],
  }
  for (const key of Object.keys(revealed)) credentialSubject[key] = revealed[key]
  return {
    '@context': [
      'https://www.w3.org/2018/credentials/v1',
      'https://w3id.org/security/bbs/v1',
      template.vocabUrl,
    ],
    type: ['VerifiableCredential', 'MetaData'],
    credentialSubject,
  }
}

function downloadJson(data, fileName) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

export default function Student() {
  const [username, setUsername] = useState('polyu-student')
  const [password, setPassword] = useState('')
  const [user, setUser] = useState(null)
  const [account, setAccount] = useState('')
  const [didInfo, setDidInfo] = useState(null)
  const [message, setMessage] = useState('')
  const [credential, setCredential] = useState(null)
  const [presented, setPresented] = useState(null)
  const [attributes, setAttributes] = useState({
    id: HOLDER_DID,
    programme_name: 'BSc (Hons) Computing',
    institution_name: 'The Hong Kong Polytechnic University',
    study_year: '4',
    holder_name: 'CHUNG Wing Yan',
    student_number: '25018534D',
    course_average_score: '3.50',
  })

  function updateAttribute(name, value) {
    setAttributes((current) => ({ ...current, [name]: value }))
  }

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
      if (Number(data.role_id) !== 2) {
        setMessage('This page is the student account. Role must be Holder.')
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
        body: JSON.stringify({ username, password, role_id: 2 }),
      })
      const data = await response.json()
      if (data.code !== 'success') {
        setMessage(data.message || 'Could not create the holder account. Try Log in.')
        return
      }
      setMessage('Holder account created. Press Log in.')
    } catch {
      setMessage('Cannot reach the API. Leave the Flask window running.')
    }
  }

  async function useAnvil() {
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: ANVIL.chainId }],
      })
    } catch (error) {
      if (error.code !== 4902) throw error
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [ANVIL],
      })
    }
  }

  async function readDid(provider) {
    const contract = new Contract(CONTRACT, ABI, provider)
    try {
      const doc = await contract.getDID(HOLDER_DID)
      setDidInfo({ did: doc.did, address: doc.pk })
      setMessage('This student DID is already on the local chain.')
    } catch {
      setDidInfo(null)
      setMessage('This student DID is not on the chain yet. Press Register DID.')
    }
  }

  async function connectWallet() {
    setMessage('')
    if (!window.ethereum) {
      setMessage('Open this page in the browser where MetaMask is installed.')
      return
    }
    try {
      await useAnvil()
      const provider = new BrowserProvider(window.ethereum)
      const signer = await provider.getSigner()
      const address = await signer.getAddress()
      if (address.toLowerCase() === UNIVERSITY_ACCOUNT) {
        setAccount('')
        setMessage('MetaMask is on the university account. Switch to the account that starts with 0x7099, then press Connect wallet again.')
        return
      }
      setAccount(address)
      await readDid(provider)
    } catch (error) {
      setMessage(error.shortMessage || error.message || 'Wallet connection failed')
    }
  }

  async function registerDid() {
    setMessage('')
    try {
      const provider = new BrowserProvider(window.ethereum)
      const signer = await provider.getSigner()
      const contract = new Contract(CONTRACT, ABI, signer)
      const tx = await contract.registerDID(HOLDER_DID)
      setMessage('Waiting for the local chain...')
      await tx.wait()
      await readDid(provider)
    } catch (error) {
      setMessage(error.shortMessage || error.message || 'Register DID failed')
    }
  }

  async function sendApplication(event) {
    event.preventDefault()
    setMessage('')
    try {
      const templateResponse = await fetch(`${API}/templates/${TEMPLATE_ID}`)
      const templateData = await templateResponse.json()
      let template = templateData.template && templateData.template.template_json
      if (typeof template === 'string') template = JSON.parse(template)
      if (!template) {
        setMessage('Template 3 could not be loaded.')
        return
      }
      const applicationJson = createInputDocument(template.vocabUrl, template.templateName, template.issuerId, attributes)
      const response = await fetch(`${API}/applications/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          holder_id: HOLDER_DID,
          application_json: applicationJson,
          issuer_id: template.issuerId,
          template_id: TEMPLATE_ID,
        }),
      })
      const data = await response.json()
      if (data.code !== 'success') {
        setMessage(data.message || 'The application was not saved.')
        return
      }
      setMessage(`Application ${data.application.id} sent. Status: ${data.application.status}.`)
    } catch {
      setMessage('Cannot reach the API. Leave the Flask window running.')
    }
  }

  async function loadCredential() {
    setMessage('')
    setPresented(null)
    try {
      const response = await fetch(`${API}/credentials/holder/${encodeURIComponent(HOLDER_DID)}`)
      const data = await response.json()
      const rows = data.credentials || []
      if (rows.length === 0) {
        setCredential(null)
        setMessage('No credential is saved for this student yet.')
        return
      }
      const newest = rows.reduce((best, row) => (row.id > best.id ? row : best))
      const detailResponse = await fetch(`${API}/credentials/${newest.id}`)
      const detail = await detailResponse.json()
      let saved = detail.credential
      if (typeof saved.credential_json === 'string') saved = { ...saved, credential_json: JSON.parse(saved.credential_json) }
      setCredential(saved)
      setMessage(`Credential ${saved.id} is ready.`)
    } catch {
      setMessage('Cannot reach the API. Leave the Flask window running.')
    }
  }

  async function createPresentation() {
    setMessage('Creating the presentation. This can take a few seconds.')
    try {
      const templateResponse = await fetch(`${API}/templates/${credential.template_id}`)
      const templateData = await templateResponse.json()
      let template = templateData.template && templateData.template.template_json
      if (typeof template === 'string') template = JSON.parse(template)
      const signatures = readModule(await import('jsonld-signatures'))
      const proofModule = readModule(await import('@mattrglobal/jsonld-signatures-bbs'))
      const documentLoader = signatures.extendContextLoader((url) => {
        const context = template.documents[url]
        if (context) return { contextUrl: null, document: context, documentUrl: url }
        throw new Error(`Attempted to remote load context: '${url}', please cache instead`)
      })
      const subject = credential.credential_json.credentialSubject
      const revealed = {}
      for (const key of REVEALED) {
        if (subject[key] !== undefined) revealed[key] = subject[key]
      }
      const derived = await proofModule.deriveProof(
        credential.credential_json,
        createRevealDoc(template, revealed),
        { suite: new proofModule.BbsBlsSignatureProof2020(), documentLoader },
      )
      downloadJson(derived, 'derivedProof.json')
      setPresented(derived.credentialSubject || {})
      setMessage('derivedProof.json downloaded.')
    } catch (error) {
      setMessage(error.message || 'The presentation could not be created.')
    }
  }

  return (
    <PageShell title="Student holder">
      {user ? (
        <section>
          <p className="signed-in">Signed in as <strong>{user.name}</strong></p>
          <div className="panel">
            <h2>DID</h2>
            <p className="did-value">{HOLDER_DID}</p>
            <div className="actions">
              <button type="button" onClick={connectWallet}>Connect wallet</button>
              <button type="button" onClick={registerDid} disabled={!account || didInfo}>Register DID</button>
            </div>
            {account ? <p className="account-line">Connected account: {account}</p> : null}
            {didInfo ? <p className="account-line">Registered by: {didInfo.address}</p> : null}
          </div>
          <div className="panel">
            <h2>Internship application</h2>
            <form onSubmit={sendApplication}>
              <div className="form-grid">
                <p className="field"><label>Programme<input value={attributes.programme_name} onChange={(event) => updateAttribute('programme_name', event.target.value)} /></label></p>
                <p className="field"><label>Institution<input value={attributes.institution_name} onChange={(event) => updateAttribute('institution_name', event.target.value)} /></label></p>
                <p className="field"><label>Study year<input value={attributes.study_year} onChange={(event) => updateAttribute('study_year', event.target.value)} /></label></p>
                <p className="field"><label>Name<input value={attributes.holder_name} onChange={(event) => updateAttribute('holder_name', event.target.value)} /></label></p>
                <p className="field"><label>Student number<input value={attributes.student_number} onChange={(event) => updateAttribute('student_number', event.target.value)} /></label></p>
                <p className="field"><label>Course average<input value={attributes.course_average_score} onChange={(event) => updateAttribute('course_average_score', event.target.value)} /></label></p>
              </div>
              <button type="submit">Send application</button>
            </form>
          </div>
          <div className="panel">
            <h2>Presentation</h2>
            <p>Shown to the employer: student DID, programme, institution, study year.</p>
            <p>Kept private: name, student number, course average.</p>
            <div className="actions">
              <button type="button" onClick={loadCredential}>Load credential</button>
              <button type="button" className="secondary" onClick={createPresentation} disabled={!credential}>Create presentation</button>
            </div>
            <div className="compare-grid">
              {credential ? (
                <div>
                  <h3>Full credential held by the student</h3>
                  <p>Using credential {credential.id}</p>
                  <div className="field-list">
                    {['id', 'programme_name', 'institution_name', 'study_year', 'holder_name', 'student_number', 'course_average_score'].map((key) => (
                      <p key={key}>{key}: {String(credential.credential_json.credentialSubject[key] ?? '')}</p>
                    ))}
                  </div>
                </div>
              ) : null}
              {presented ? (
                <div>
                  <h3>Presentation given to the employer</h3>
                  <div className="field-list">
                    {REVEALED.map((key) => <p key={key}>{key}: {String(presented[key] ?? '')}</p>)}
                    {WITHHELD.map((key) => <p className="absent" key={key}>{key}: absent</p>)}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
                   {message && !/^Credential \d+ is ready\.$/.test(message) ? <p className="message">{message}</p> : null}
        </section>
      ) : (
        <form className="login-card" onSubmit={login}>
          <p className="field"><label>Account<input value={username} onChange={(event) => setUsername(event.target.value)} /></label></p>
          <p className="field"><label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></label></p>
          <div className="actions">
            <button type="submit">Log in</button>
            <button type="button" className="secondary" onClick={createAccount}>Create holder account</button>
          </div>
          {message ? <p className="message">{message}</p> : null}
        </form>
      )}
    </PageShell>
  )
}