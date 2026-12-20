import { useState } from 'react'
import { useShopStore } from '../store/useShopStore'
import { useSessionStore } from '../store/useSessionStore'
import { formatDate, todayIso } from '../utils/date'
import type { StaffMember, StaffEntry } from '../types/models'

const kinds = ['Holiday', 'Overtime', 'Salary', 'Advance'] as const
const blank = (): StaffEntry => ({ id: '', kind: 'Holiday', date: todayIso(), value: 1, note: '' })
function display(kind: StaffEntry['kind'], value: number) {
  const number = value.toLocaleString('en-IN', { maximumFractionDigits: 2 })
  if (kind === 'Holiday') return number + (value === 1 ? ' day' : ' days')
  if (kind === 'Overtime') return number + ' hrs'
  return '₹' + number
}

function entryLabel(entry: StaffEntry) {
  if (entry.hourlyLeave) return display('Overtime', entry.value)
  if (entry.kind === 'Holiday') return entry.value === 0.5 ? 'Half day' : 'Full day'
  return display(entry.kind,entry.value)
}

export function StaffPage() {
  const { staff, saveMember } = useShopStore()
  const admin = useSessionStore(s => s.role === 'admin')
  const [selected, select] = useState(staff[0]?.id ?? '')
  const member = staff.find(person => person.id === selected)
  const [editing, edit] = useState(false)
  if (!admin) return <section className="card">Sign in as admin to manage staff and payments.</section>
  return <section className="stack records">
    <header className="page-header"><h2>Staff</h2>
      <button className="button primary" onClick={() => { select(''); edit(false) }}>+ Add staff member</button>
    </header>
    <div className="records-layout">
      <aside className="card stack team-list">
        <h3>Team ({staff.length})</h3>
        {staff.map(person => <button key={person.id} className="button" aria-pressed={selected === person.id}
          onClick={() => { select(person.id); edit(false) }}>{person.name}<small>{person.phone}</small></button>)}
        {!staff.length && <p className="muted">Add your first staff member to start a log.</p>}
      </aside>
      {!member || editing ? <form className="card stack" key={selected} onSubmit={event => {
        event.preventDefault()
        const fields = new FormData(event.currentTarget)
        const name = String(fields.get('name')).trim()
        const phone = String(fields.get('phone')).trim()
        if (!name) return
        const id = member?.id ?? crypto.randomUUID()
        saveMember({ id, name, phone, entries: member?.entries ?? [] })
        select(id)
        edit(false)
      }}>
        <h3>{member ? 'Edit staff member' : 'New staff member'}</h3>
        <label>Name<input name="name" required pattern=".*\S.*" defaultValue={member?.name} /></label>
        <label>Phone (optional)<input name="phone" type="tel" defaultValue={member?.phone} /></label>
        <div className="row"><button className="button primary">Save member</button>
          {!!staff.length && <button type="button" className="button" onClick={() => { select(member?.id ?? staff[0].id); edit(false) }}>Cancel</button>}
        </div>
      </form> : <Ledger key={member.id} member={member} edit={() => edit(true)} />}
    </div>
  </section>
}

function Ledger({member, edit}: {member: StaffMember; edit: () => void}) {
  const save = useShopStore(s => s.saveMember)
  const [month, setMonth] = useState(todayIso().slice(0,7))
  const [entry, set] = useState(blank)
  const rows = member.entries.filter(e => e.date.startsWith(month)).sort((a,b) => b.date.localeCompare(a.date))
  const holiday = entry.kind === 'Holiday'
  const hours = entry.kind === 'Overtime' || entry.hourlyLeave
  const leaveHours = rows.reduce((sum,e) => sum + (e.hourlyLeave ? e.value : 0),0)
  return <div className="stack">
    <div className="row between"><h3>{member.name}</h3>
      <button className="button" onClick={edit}>Edit details</button></div>
    <div className="row"><input type="month" aria-label="Log month" value={month} onChange={e => setMonth(e.target.value)} />
      <button className="button" onClick={() => setMonth('')}>All time</button>
      {!month && <strong>All entries</strong>}
    </div>
    <div className="metric-grid team-totals">{kinds.map(kind => <article key={kind}>
      <span>{{Holiday:'Holidays',Overtime:'Extra time',Salary:'Salary paid',Advance:'Advances'}[kind]}</span>
      <strong>{display(kind, rows.reduce((sum,e) => sum + (e.kind === kind && !e.hourlyLeave ? e.value : 0),0))}</strong>
      {kind === 'Holiday' && leaveHours > 0 && <span>+ {display('Overtime',leaveHours)} leave</span>}
    </article>)}</div>
    <form className="card stack" onSubmit={event => {
      event.preventDefault()
      if (holiday && member.entries.some(e => e.id !== entry.id && e.kind === 'Holiday' && e.date === entry.date)) {
        window.alert('A holiday is already logged for this date. Edit the existing entry.')
        return
      }
      const record = { ...entry, id: entry.id || crypto.randomUUID(), note: entry.note.trim() }
      save({...member, entries: [record,...member.entries.filter(e => e.id !== record.id)]})
      setMonth(entry.date.slice(0,7))
      set(blank())
    }}>
      <h3>{entry.id ? 'Edit entry' : 'Add entry'}</h3>
      <div className="log-fields">
        <label>Type<select name="kind" value={entry.kind} onChange={e => set({...entry,kind:e.target.value as StaffEntry['kind'],hourlyLeave:false,value:e.target.value === 'Holiday' ? 1 : 0})}>
          {kinds.map(k => <option key={k} value={k}>{k === 'Overtime' ? 'Extra time' : k}</option>)}</select></label>
        <label>Date<input required type="date" value={entry.date} onChange={e => set({...entry,date:e.target.value})}/></label>
        {holiday && <label>Duration
          <select name="duration" value={entry.hourlyLeave ? 'hours' : entry.value === 0.5 ? 'half' : 'full'}
            onChange={e => set({...entry,hourlyLeave:e.target.value === 'hours',value:e.target.value === 'half' ? 0.5 : 1})}>
            <option value="full">Full day</option>
            <option value="half">Half day</option>
            <option value="hours">Hours</option>
          </select>
        </label>}
        {(!holiday || entry.hourlyLeave) && <label>{holiday ? 'Leave hours' : hours ? 'Hours' : 'Amount (₹)'}
          <input name="value" type="number" required min="0.01" max={hours ? 24 : 99999999}
            step="0.01" value={entry.value || ''} onChange={e => set({...entry,value:Number(e.target.value)})}/></label>}
      </div>
      <label>Note (optional)<input value={entry.note} onChange={e => set({...entry,note:e.target.value})}/></label>
      <div className="row"><button className="button primary">{entry.id ? 'Save changes' : 'Save entry'}</button>
        {entry.id && <button type="button" className="button" onClick={() => set(blank())}>Cancel</button>}</div>
    </form>
    <section className="card stack"><h3>Activity ({rows.length})</h3>
      {!rows.length && <p className="muted">No entries for this period.</p>}
      {rows.map(e => <div key={e.id} className="record-line">
        <div><strong>{e.kind}</strong><small>{formatDate(e.date)}{e.note && ' · ' + e.note}</small></div>
        <strong>{entryLabel(e)}</strong>
        <button className="button" onClick={() => set(e)}>Edit</button>
        <button className="button" onClick={() => {
          if (!window.confirm('Remove ' + e.kind + ' of ' + entryLabel(e) + ' on ' + formatDate(e.date) + '?')) return
          save({...member, entries:member.entries.filter(row => row.id !== e.id)})
          if (entry.id === e.id) set(blank())
        }}>Remove</button>
      </div>)}
    </section>
  </div>
}
