import { useState } from 'react'
import { BrowserProvider, Contract } from 'ethers'
import PageShell from './PageShell.jsx'

const API = 'http://127.0.0.1:5000/api'
const CONTRACT = '0x5FbDB2315678afecb367f032d93F642f64180aa3'
const ISSUER_DID = 'did:polyu:computing-issuer'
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
  {
    type: 'function',
    name: 'getIssuer',
    stateMutability: 'view',
    inputs: [{ name: 'did', type: 'string' }],
    outputs: [{
      name: '',
      type: 'tuple',
      components: [
        { name: 'exist', type: 'bool' },
        { name: 'methodType', type: 'string' },
        { name: 'pk', type: 'string' },
        { name: 'revocationList', type: 'string[]' },
      ],
    }],
  },
  {
    type: 'function',
    name: 'registerIssuer',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'did', type: 'string' },
      { name: '_methodType', type: 'string' },
      { name: 'pk', type: 'string' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'revoke',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'did', type: 'string' },
      { name: 'cred_id', type: 'string' },
    ],
    outputs: [],
  },
]

function readModule(mod) {
  if (mod && (mod.sign || mod.Bls12381G2KeyPair || mod.BbsBlsSignature2020)) return mod
  return mod && mod.default ? mod.default : mod
}

export default function University() {
  const [username, setUsername] = useState('polyu-issuer')
  const [password, setPassword] = useState('')
  const [user, setUser] = useState(null)
  const [account, setAccount] = useState('')
  const [didInfo, setDidInfo] = useState(null)
  const [templates, setTemplates] = useState([])
  const [applications, setApplications] = useState([])
  const [issuingId, setIssuingId] = useState(null)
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
      if (Number(data.role_id) !== 1) {
        setMessage('This page is the university account. Role must be Issuer.')
        return
      }
      setUser(data)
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

  async function signerContract() {
    await useAnvil()
    const provider = new BrowserProvider(window.ethereum)
    const signer = await provider.getSigner()
    return new Contract(CONTRACT, ABI, signer)
  }

  async function readDid(provider) {
    const contract = new Contract(CONTRACT, ABI, provider)
    try {
      const doc = await contract.getDID(ISSUER_DID)
      setDidInfo({ did: doc.did, address: doc.pk })
      setMessage('This DID is already on the local chain.')
    } catch {
      setDidInfo(null)
      setMessage('This DID is not on the chain yet. Press Register DID.')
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
      setAccount(await signer.getAddress())
      await readDid(provider)
    } catch (error) {
      setMessage(error.shortMessage || error.message || 'Wallet connection failed')
    }
  }

  async function registerDid() {
    setMessage('')
    try {
      const contract = await signerContract()
      const tx = await contract.registerDID(ISSUER_DID)
      setMessage('Waiting for the local chain...')
      await tx.wait()
      const provider = new BrowserProvider(window.ethereum)
      await readDid(provider)
    } catch (error) {
      setMessage(error.shortMessage || error.message || 'Register DID failed')
    }
  }

  async function openRevocationList() {
    setMessage('')
    try {
      const contract = await signerContract()
      try {
        const issuer = await contract.getIssuer(ISSUER_DID)
        if (issuer.exist) {
          setMessage('The revocation list is already open.')
          return
        }
      } catch {
        // The issuer has no revocation list yet.
      }
      const tx = await contract.registerIssuer(ISSUER_DID, 'JSON-LD-BBSPLUS', 'null')
      setMessage('Waiting for the local chain...')
      await tx.wait()
      setMessage('The revocation list is open.')
    } catch (error) {
      setMessage(error.shortMessage || error.message || 'Could not open the revocation list.')
    }
  }

  async function loadTemplates() {
    setMessage('')
    try {
      const response = await fetch(`${API}/templates/searchbyissuerid/${encodeURIComponent(ISSUER_DID)}`)
      const data = await response.json()
      const rows = data.templates || []
      setTemplates(rows.map((row) => ({ id: row.id, name: row.name })))
      if (rows.length === 0) setMessage('No template is saved for this DID yet.')
    } catch {
      setMessage('Cannot reach the API. Leave the Flask window running.')
    }
  }

  async function loadApplications() {
    const response = await fetch(`${API}/applications/issuer/${encodeURIComponent(ISSUER_DID)}`)
    const data = await response.json()
    const rows = (data.applications || []).map((row) => ({
      ...row,
      application_json: typeof row.application_json === 'string'
        ? JSON.parse(row.application_json)
        : row.application_json,
    }))
    setApplications(rows)
    return rows
  }

  async function checkApplications() {
    setMessage('')
    try {
      const rows = await loadApplications()
      if (rows.length === 0) setMessage('No applications for this university yet.')
    } catch {
      setMessage('Cannot reach the API. Leave the Flask window running.')
    }
  }

  async function issue(application) {
    setIssuingId(application.id)
    setMessage('Signing the credential. This can take a few seconds.')
    try {
      const templateResponse = await fetch(`${API}/templates/${application.template_id}`)
      const templateData = await templateResponse.json()
      let template = templateData.template && templateData.template.template_json
      if (typeof template === 'string') template = JSON.parse(template)
      const signatures = readModule(await import('jsonld-signatures'))
      const keyModule = readModule(await import('@mattrglobal/bls12381-key-pair'))
      const proofModule = readModule(await import('@mattrglobal/jsonld-signatures-bbs'))
      const documentLoader = signatures.extendContextLoader((url) => {
        const context = template.documents[url]
        if (context) return { contextUrl: null, document: context, documentUrl: url }
        throw new Error(`Attempted to remote load context: '${url}', please cache instead`)
      })
      const keyPair = await new keyModule.Bls12381G2KeyPair(template.documents[template.publicKeyId])
      const signedDocument = await signatures.sign(application.application_json, {
        suite: new proofModule.BbsBlsSignature2020({ key: keyPair }),
        purpose: new signatures.purposes.AssertionProofPurpose(),
        documentLoader,
      })
      const saveResponse = await fetch(`${API}/credentials/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          holder_id: application.holder_id,
          template_id: application.template_id,
          credential_json: signedDocument,
          issuer_id: ISSUER_DID,
        }),
      })
      const saved = await saveResponse.json()
      if (saved.code !== 'success') {
        setMessage(saved.message || 'The credential was not saved.')
        return
      }
      const statusResponse = await fetch(`${API}/applications/update_status/completed/${application.id}`, { method: 'PUT' })
      const statusData = await statusResponse.json()
      if (statusData.code !== 'success') {
        setMessage('The credential was saved, but the application status was not updated.')
        return
      }
      await loadApplications()
      setMessage(`Application ${application.id} issued. Status: completed.`)
    } catch (error) {
      setMessage(error.message || 'Issue failed')
    } finally {
      setIssuingId(null)
    }
  }

  async function reject(application) {
    setMessage('')
    try {
      const response = await fetch(`${API}/applications/update_status/rejected/${application.id}`, { method: 'PUT' })
      const data = await response.json()
      if (data.code !== 'success') {
        setMessage(data.message || 'The application was not rejected.')
        return
      }
      await loadApplications()
      setMessage(`Application ${application.id} rejected.`)
    } catch {
      setMessage('Cannot reach the API. Leave the Flask window running.')
    }
  }

  async function revokeApplication(application) {
    setMessage('')
    const credentialId = application.application_json && application.application_json.id
    if (!credentialId) {
      setMessage('This application has no credential id to revoke.')
      return
    }
    try {
      const contract = await signerContract()
      const tx = await contract.revoke(ISSUER_DID, credentialId)
      setMessage('Waiting for the local chain...')
      await tx.wait()
      const response = await fetch(`${API}/applications/update_status/revoked/${application.id}`, { method: 'PUT' })
      const data = await response.json()
      if (data.code !== 'success') {
        setMessage('The credential was revoked on the chain, but the application status was not updated.')
        return
      }
      await loadApplications()
      setMessage(`Application ${application.id} revoked.`)
    } catch (error) {
      setMessage(error.shortMessage || error.message || 'Revoke failed. Open the revocation list first.')
    }
  }

  return (
    <PageShell title="PolyU issuer">
      {user ? (
        <section>
          <p className="signed-in">Signed in as <strong>{user.name}</strong></p>
          <div className="panel">
            <h2>DID</h2>
            <p className="did-value">{ISSUER_DID}</p>
            <div className="actions">
              <button type="button" onClick={connectWallet}>Connect wallet</button>
              <button type="button" onClick={registerDid} disabled={!account || didInfo}>Register DID</button>
              <button type="button" className="secondary" onClick={openRevocationList} disabled={!account}>Open revocation list</button>
            </div>
            {account ? <p className="account-line">Connected account: {account}</p> : null}
            {didInfo ? <p className="account-line">Registered by: {didInfo.address}</p> : null}
          </div>
          <div className="panel">
            <h2>Template</h2>
            <div className="actions">
              <button type="button" className="secondary" onClick={loadTemplates}>Check saved template</button>
            </div>
            {templates.map((row) => <p key={row.id}>Template {row.id}: {row.name}</p>)}
          </div>
          <div className="panel">
            <h2>Applications</h2>
            <div className="actions">
              <button type="button" className="secondary" onClick={checkApplications}>Check applications</button>
            </div>
            <div className="application-list">
              {applications.map((row) => (
                <div className="application-row" key={row.id}>
                  <p>
                    Application {row.id}: <span className={`status status-${row.status}`}>{row.status}</span> for {row.holder_id}
                  </p>
                  <div className="actions">
                    {row.status === 'waited' ? (
                      <>
                        <button type="button" onClick={() => issue(row)} disabled={issuingId === row.id}>Issue</button>
                        <button type="button" className="secondary" onClick={() => reject(row)}>Reject</button>
                      </>
                    ) : null}
                    {row.status === 'completed' ? (
                      <button type="button" className="secondary" onClick={() => revokeApplication(row)}>Revoke</button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
          {message ? <p className="message">{message}</p> : null}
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
          <button type="submit">Log in</button>
          {message ? <p className="message">{message}</p> : null}
        </form>
      )}
    </PageShell>
  )
}