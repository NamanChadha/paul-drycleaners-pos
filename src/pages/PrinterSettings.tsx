import { useEffect, useState } from 'react'
import { printDocument } from '../print/jobs'
import { useSessionStore } from '../store/useSessionStore'

export function PrinterSettings() {
  const [queues,setQueues] = useState<{name:string;label:string}[]>([])
  const [profiles,setProfiles] = useState<Profiles>()
  const [status,setStatus] = useState('')
  const [busy,setBusy] = useState(false)
  const admin = useSessionStore(s => s.role === 'admin')
  async function refresh() {
    try {
      const info = await window.pos!.printers()
      setQueues(info.queues)
      setProfiles(info.profiles)
      setStatus(info.queues.length ? '' : 'No printers detected. Install a printer in system settings and refresh.')
    } catch (error) { setStatus(String(error)) }
  }
  useEffect(() => {
    if (!window.pos) return
    const timer = setTimeout(refresh, 0)
    return () => clearTimeout(timer)
  },[])
  if (!window.pos) return <section className="card">Open the desktop app to configure system printers.</section>
  async function save(kind?: PrintKind) {
    if (!profiles || busy) return
    setBusy(true)
    try {
      await window.pos!.configure(profiles)
      if (kind) await printDocument(kind,kind === 'tags' ? ['print-mode-tags'] : ['print-mode-full'],true)
      setStatus(kind ? 'Test submitted. Check the printer output.' : 'Printer settings saved on this computer.')
    } catch (error) { setStatus(String(error)) } finally { setBusy(false) }
  }
  return <section className="stack">
    <header className="page-header"><h2>Printer Settings</h2>
      <button className="button" disabled={busy} onClick={refresh}>Refresh printers</button>
    </header>
    {!admin && <p>Sign in as admin to change printers.</p>}
    {profiles && (['receipt','tags'] as const).map(kind => {
      const profile = profiles[kind]
      const patch = (value: Partial<Profile>) => setProfiles({...profiles,[kind]:{...profile,...value}})
      return <fieldset key={kind} className="card form-grid settings-fields" disabled={!admin || busy}>
        <h3 className="full">{kind === 'receipt' ? 'Receipts · A5 portrait' : 'Garment tags · label roll'}</h3>
        <label className="full">Printer<select value={profile.name} onChange={e => patch({name:e.target.value})}>
          <option value="">Automatic · {kind === 'receipt' ? 'HP Laser 1008w' : 'BluPrint Unnati TT'}</option>
          {profile.name && !queues.some(q => q.name === profile.name) && <option value={profile.name}>{profile.name} (missing)</option>}
          {queues.map(q => <option key={q.name} value={q.name}>{q.label}</option>)}
        </select></label>
        {(['width','height'] as const).map(axis => <label key={axis}>{axis === 'width' ? 'Width' : 'Height'} (mm)
          <input type="number" min="10" max="600" step="0.1" value={profile[axis] || ''} onChange={e => patch({[axis]:Number(e.target.value)})}/>
        </label>)}
        {window.pos?.mac && <label className="full"><input type="checkbox" checked={profile.cups} onChange={e => patch({cups:e.target.checked})}/> Use macOS CUPS for this printer</label>}
        <button className="button" onClick={() => patch(kind === 'receipt' ? {width:148,height:210} : {width:38.1,height:38.1})}>Reset size</button>
        <button className="button" onClick={() => save(kind)}>Save &amp; test {kind === 'receipt' ? 'receipt' : 'tag'}</button>
      </fieldset>
    })}
    <p role="status">{status}</p>
    <button disabled={!admin || busy || !profiles} className="button primary" onClick={() => save()}>Save printer settings</button>
  </section>
}
