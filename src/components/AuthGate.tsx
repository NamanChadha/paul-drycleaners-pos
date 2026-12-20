import { useEffect, useState, type PropsWithChildren } from 'react'
import { useShopStore } from '../store/useShopStore'
import { useSessionStore } from '../store/useSessionStore'
import type { UserRole } from '../types/models'

export function AuthGate({ children }: PropsWithChildren) {
  const [ready,setReady] = useState(false)
  const [failed,setFailed] = useState(false)
  const [setup,setSetup] = useState<boolean>()
  const [username,setName] = useState('')
  const [password,setPassword] = useState('')
  const [repeat,setRepeat] = useState('')
  const [role,setRole] = useState<UserRole>('admin')
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const login = useSessionStore(s => s.loginLocal)

  useEffect(() => {
    const fail = () => setFailed(true)
    window.addEventListener('storage-failure', fail)
    if (window.pos) {
      window.pos.session().then(info => {
        setSetup(info.setup)
        if (info.setup) setName(info.username)
        document.title = 'Paul Drycleaners POS ' + info.version
      }).catch(fail)
    } else {
      login('admin','admin')
      Promise.resolve(useShopStore.persist.rehydrate()).then(() => setReady(true)).catch(fail)
    }
    return () => window.removeEventListener('storage-failure', fail)
  }, [login])

  if (failed) return <main className="card stack" role="alert">
    <h2>Storage unavailable</h2>
    <p>Work paused to protect the database. Check free space and file access. Reopen Orders after restarting before entering any transaction again.</p>
    <button className="button" onClick={() => location.reload()}>Reload saved data</button>
  </main>
  if (ready) return children
  if (setup === undefined) return <main className="card">Opening shop…</main>
  return <main className="login-shell"><form className="card stack login-card" onSubmit={async event => {
    event.preventDefault()
    if (busy) return
    if (setup && password !== repeat) return setError('Passwords do not match.')
    setBusy(true)
    try {
      if (!await window.pos!.login({role,username,password})) {
        setError('Sign-in failed. After five attempts wait 30 seconds.')
        return
      }
      login(role,username)
      await useShopStore.persist.rehydrate()
      if (!useShopStore.persist.hasHydrated()) throw new Error()
      if (setup) useShopStore.getState().updateSettings({})
      setPassword('')
      setRepeat('')
      setReady(true)
    } catch { setFailed(true) } finally { setBusy(false) }
  }}>
    <p className="eyebrow">Paul Drycleaners POS</p>
    <h2>{setup ? 'Set your admin password' : 'Sign in'}</h2>
    {!setup && <label>Account<select value={role} onChange={e => setRole(e.target.value as UserRole)}>
      <option value="admin">Admin</option><option value="reception">Reception</option>
    </select></label>}
    <label>Username<input required readOnly={setup} value={username} onChange={e => setName(e.target.value)} /></label>
    <label>{setup ? 'New password (12 or more characters)' : 'Password'}<input type="password" minLength={setup ? 12 : 1} maxLength={256} required value={password} onChange={e => setPassword(e.target.value)} /></label>
    {setup && <label>Confirm password<input type="password" required value={repeat} onChange={e => setRepeat(e.target.value)} /></label>}
    {error && <p role="alert">{error}</p>}
    <button className="button primary" disabled={busy}>{setup ? 'Save and open shop' : 'Sign in'}</button>
  </form></main>
}
