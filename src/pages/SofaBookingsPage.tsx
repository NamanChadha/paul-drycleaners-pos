import { useState } from 'react'
import { useShopStore } from '../store/useShopStore'
import { formatDate, todayIso } from '../utils/date'
import type { SofaBooking } from '../types/models'

const statuses = ['Booked','Completed','Cancelled'] as const
const blank = (): SofaBooking => ({id:'',name:'',phone:'',address:'',seats:0,date:todayIso(),status:'Booked'})

export function SofaBookingsPage() {
  const { sofas, saveSofa } = useShopStore()
  const [draft,set] = useState(blank)
  const [search,find] = useState('')
  const [status,filter] = useState('All')
  const rows = sofas.filter(row => (status === 'All' || row.status === status) &&
    [row.name,row.address,row.phone,row.date].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a,b) => statuses.indexOf(a.status) - statuses.indexOf(b.status) || a.date.localeCompare(b.date))
  return <section className="stack records">
    <header className="page-header"><h2>Sofa Bookings</h2></header>
    <form className="card form-grid" onSubmit={event => {
      event.preventDefault()
      const record = {...draft,id:draft.id || crypto.randomUUID(),name:draft.name.trim(),phone:draft.phone.trim(),address:draft.address.trim()}
      if (!record.name || !record.address || !record.phone) return
      saveSofa(record)
      set(blank())
      find('')
      filter('All')
    }}>
      <h3 className="full">{draft.id ? 'Edit booking' : 'New booking'}</h3>
      <label>Name<input name="name" required pattern=".*\S.*" value={draft.name} onChange={e=>set({...draft,name:e.target.value})}/></label>
      <label>Phone number<input name="phone" type="tel" required pattern=".*[0-9].*" value={draft.phone} onChange={e=>set({...draft,phone:e.target.value})}/></label>
      <label className="full">Address<input name="address" required pattern=".*\S.*" value={draft.address} onChange={e=>set({...draft,address:e.target.value})}/></label>
      <label>Booking date<input type="date" required value={draft.date} onChange={e=>set({...draft,date:e.target.value})}/></label>
      <label>Total seats<input name="seats" type="number" min="1" max="9999" step="1" required value={draft.seats || ''} onChange={e=>set({...draft,seats:Number(e.target.value)})}/></label>
      <div className="row full"><button className="button primary">{draft.id ? 'Save changes' : 'Add booking'}</button>
        {draft.id && <button className="button" type="button" onClick={()=>set(blank())}>Cancel edit</button>}</div>
    </form>
    <section className="card stack">
      <div className="row between"><h3>{rows.length} bookings · {rows.reduce((total,row)=>total+row.seats,0)} seats</h3>
        <div className="row">
          <input type="search" placeholder="Name, phone or address" value={search} onChange={e=>find(e.target.value)}/>
          <select aria-label="Filter by status" value={status} onChange={e=>filter(e.target.value)}>
            <option value="All">All statuses</option>{statuses.map(s=><option key={s}>{s}</option>)}
          </select>
        </div>
      </div>
      {!rows.length && <p className="muted">{sofas.length ? 'No matching bookings.' : 'No sofa bookings yet.'}</p>}
      {rows.map(row => <article className="record-line" key={row.id}>
        <div><strong>{row.name} · {row.phone}</strong><small>{row.address}</small></div>
        <div><strong>{row.seats} seats</strong><small>{formatDate(row.date)}</small></div>
        <select aria-label={'Status for ' + row.name} value={row.status} onChange={e=>{
          const status = e.target.value as SofaBooking['status']
          saveSofa({...row,status})
          if (draft.id === row.id) set({...draft,status})
        }}>{statuses.map(s=><option key={s}>{s}</option>)}</select>
        <button className="button" onClick={()=>{set(row);window.scrollTo({top:0,behavior:'smooth'})}}>Edit</button>
      </article>)}
    </section>
  </section>
}
