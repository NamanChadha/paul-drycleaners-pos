import { useRef, useState, type ChangeEvent } from 'react'
import { saved, useShopStore } from '../store/useShopStore'
import { useSessionStore } from '../store/useSessionStore'
import { downloadExcelBackup, downloadTransferBackup, isTransferBackup } from '../utils/backup'
import type { Settings } from '../types/models'

import { services, priceFor, noService } from '../utils/pricing'
// Helper: convert settings arrays/objects to editable strings
function settingsToStrings(s: Settings) {
  return {
    garmentTypes: s.garmentTypes.join(', '),

    quickAddItems: s.quickAddItems.join(', '),

  }
}

export function SettingsPage() {
  const { settings, updateSettings, customers, orders, items, payments, staff, sofas, replaceData } = useShopStore()
  const role = useSessionStore((state) => state.role)

  // Draft holds all field values while editing; only committed on Save.
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState<Settings>(settings)
  const [draftStrings, setDraftStrings] = useState(() => settingsToStrings(settings))
  const transferInputRef = useRef<HTMLInputElement>(null)

  const startEditing = () => {
    setDraft(structuredClone(settings))
    setDraftStrings(settingsToStrings(settings))
    setIsEditing(true)
  }

  const cancelEditing = () => {
    setIsEditing(false)
    // Discard draft — do NOT call updateSettings, so the store stays unchanged.
  }

  const saveEditing = () => {
    if (Object.values(draft.localUsers).some(u => !u.username.trim() || (u.password && (u.password.length < 12 || u.password.length > 256)))) {
      window.alert('Enter usernames and use 12–256 characters for new passwords.')
      return
    }
    if (!Number.isSafeInteger(draft.nextOrderNumber) || (draft.nextOrderNumber !== settings.nextOrderNumber && orders.some(o => o.orderNumber === draft.nextOrderNumber))) {
      window.alert('Choose an unused receipt number.')
      return
    }
    // Parse the text-area style string fields into arrays/objects
    const garmentTypes = draftStrings.garmentTypes.split(',').map((e) => e.trim()).filter(Boolean)

    const rawQuickAdd = draftStrings.quickAddItems.split(',').map((e) => e.trim()).filter(Boolean)
    const quickAddItems = [...new Set(rawQuickAdd)]

    updateSettings({
      ...draft,
      garmentTypes: [...new Set([...garmentTypes, ...quickAddItems])],
      serviceTypes: services,
      quickAddItems,

    })
    if (window.pos) {
      const localUsers = structuredClone(draft.localUsers)
      localUsers.admin.password = ''
      localUsers.reception.password = ''
      updateSettings({localUsers})
      setDraft({...draft,localUsers})
    }
    setIsEditing(false)
  }

  const restoreTransferBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const parsed = JSON.parse(await file.text())
      const backup: unknown = parsed?.state ?? parsed
      if (!isTransferBackup(backup)) throw new Error('Invalid backup')
      if (!window.confirm(`Restore ${backup.customers.length} customers and ${backup.orders.length} receipts? Staff: ${backup.staff?.length ?? "keep current"}. Sofa bookings: ${backup.sofas?.length ?? "keep current"}. This replaces the included records and shop settings.`)) return
      if (window.pos) {
        await window.pos.restore(JSON.stringify(backup))
        location.reload()
        return
      }
      replaceData({ ...backup, staff: backup.staff ?? staff, sofas: backup.sofas ?? sofas, settings: { ...backup.settings, localUsers: settings.localUsers } })
      await saved()
      window.alert('Backup restored successfully.')
    } catch {
      window.alert('That file is not a valid Paul Drycleaners transfer backup.')
    }
  }

  if (role === 'reception') {
    return <section className="card">Only the admin can change prices and account settings.</section>
  }

  // Display values: use draft while editing, live settings when locked
  const d = isEditing ? draft : settings
  const ds = isEditing ? draftStrings : settingsToStrings(settings)

  const setD = (patch: Partial<Settings>) => setDraft((prev) => ({ ...prev, ...patch }))
  const setDs = (patch: Partial<typeof draftStrings>) => setDraftStrings((prev) => ({ ...prev, ...patch }))

  return (
    <section className="stack">
      <header className="page-header">
        <div><p className="eyebrow">Configuration · v{__POS_VERSION__}</p><h2>Settings</h2></div>
        <div className="row">
          {isEditing ? (
            <>
              <button className="button" onClick={cancelEditing}>Cancel</button>
              <button className="button primary" onClick={saveEditing}>Save settings</button>
            </>
          ) : (
            <button className="button primary" onClick={startEditing}>Edit settings</button>
          )}
        </div>
      </header>
      <p data-guide="" className="settings-save-note">Choose <strong>Edit settings</strong> before changing values, then <strong>Save settings</strong> to keep them. Nothing is saved until you click Save.</p>

      {window.pos && <button className="button" onClick={async () => {
        const error = await window.pos!.backups()
        if (error) window.alert(error)
      }}>Open automatic backups</button>}
      <div className="card backup-card">
        <div><p className="eyebrow">Data safety</p><h3>Download a backup for Excel</h3><p data-guide="">Includes every receipt, customer balance, delivery handover record, and payment.</p></div>
        <button className="button primary" onClick={() => downloadExcelBackup({ customers, orders, items, payments })}>Download backup</button>
      </div>
      <div className="card backup-card">
        <div><p className="eyebrow">Move to another laptop</p><h3>Transfer all app data</h3><p data-guide="">Download this file on the old laptop, then restore it from Settings on the new one.</p></div>
        <div className="row">
          <button className="button" onClick={() => downloadTransferBackup({ customers, orders, items, payments, staff, sofas, settings })}>Download transfer file</button>
          <input ref={transferInputRef} className="hidden-input" type="file" accept="application/json,.json" onChange={restoreTransferBackup} />
          <button className="button primary" onClick={() => transferInputRef.current?.click()}>Restore transfer file</button>
        </div>
      </div>

      <fieldset className="card form-grid settings-fields" disabled={!isEditing}>
        <label>Shop name<input value={d.shopName} onChange={(e) => setD({ shopName: e.target.value })} /></label>
        <label>Phone<input value={d.phone} onChange={(e) => setD({ phone: e.target.value })} /></label>
        <label className="full">Address<input value={d.address} onChange={(e) => setD({ address: e.target.value })} /></label>
        <label>Delivery offset (days)<input type="number" value={d.deliveryOffsetDays} onChange={(e) => setD({ deliveryOffsetDays: Number(e.target.value) })} /></label>
        <label>Next order number<input type="number" min={1} max={999999999} value={d.nextOrderNumber} onChange={(e) => setD({ nextOrderNumber: Math.min(999999999, Math.max(1, Number(e.target.value))) })} /></label>
        <label>Sunday closed<input type="checkbox" checked={d.sundayClosed} onChange={(e) => setD({ sundayClosed: e.target.checked })} /></label>
        <div className="full card" style={{ background: '#f8fafc', padding: 14 }}>
          <p className="eyebrow" style={{ color: '#004b93', margin: 0 }}>Pre-printed Stationery Calibration</p>
          <p data-guide="" style={{ fontSize: 13, color: '#475569', margin: '4px 0 10px 0' }}>
            Fine-tune sheet alignment to match your printer tray. Individual field positions (Name, Address, Mobile, Dates, Items) are calibrated in <code>src/print/preprinted.css</code>.
          </p>
          <div className="form-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
            <label>
              Receipt Global Top Offset (mm)
              <input
                type="number"
                step="0.5"
                value={d.receiptOffsets.top}
                onChange={(e) => setD({ receiptOffsets: { ...d.receiptOffsets, top: Number(e.target.value) } })}
              />
              <small data-guide="">Shifts all fields up (-) or down (+) on the pad.</small>
            </label>
            <label>
              Receipt Global Left Offset (mm)
              <input
                type="number"
                step="0.5"
                value={d.receiptOffsets.left}
                onChange={(e) => setD({ receiptOffsets: { ...d.receiptOffsets, left: Number(e.target.value) } })}
              />
              <small data-guide="">Shifts all fields left (-) or right (+) on the pad.</small>
            </label>
          </div>
        </div>
        <label className="full">
          Garment types (comma-separated)
          <input value={ds.garmentTypes} onChange={(e) => setDs({ garmentTypes: e.target.value })} />
          <small data-guide="">Tip: Include "2pc.", "3pc.", or "4pc." in a garment name to count 2, 3, or 4 clothes/tags per quantity.</small>
        </label>
        <label className="full">Show tips and instructions
          <input type="checkbox" checked={d.showGuides ?? true} onChange={e => setD({ showGuides: e.target.checked })} />
        </label>
        <div className="full price-list">
          <h3>Prices per item (₹)</h3>
          <table><thead><tr><th>Item</th>{services.map(s => <th key={s}>{s}</th>)}</tr></thead>
          <tbody>{[...new Set([ds.garmentTypes, ds.quickAddItems].join(',').split(',').map(s => s.trim()).filter(Boolean))].map(name =>
            <tr key={name}><th scope="row">{name}</th>
            {(noService(name) ? [''] : services).map(service =>
              <td key={service} colSpan={service ? 1 : 3}>
                <input type="number" min="0" step="0.01" aria-label={name + ' ' + service}
                  value={priceFor(d, name, service) || ''}
                  placeholder="0" onChange={e => setD({ rates: { ...d.rates,
                    [name]: { ...d.rates?.[name], [service]: Math.max(0, Number(e.target.value)) }
                  } })} />
              </td>)}</tr>)}</tbody></table>
        </div>
        <label className="full">
          Quick Add items
          <input value={ds.quickAddItems} placeholder="e.g. Shirts, Pant, Suit 2pc., Saree" onChange={(e) => setDs({ quickAddItems: e.target.value })} />
          <small data-guide="">Comma-separated item names shown as Quick Add buttons on a new order.</small>
        </label>

        <label>Admin username<input value={d.localUsers.admin.username} onChange={(e) => setD({ localUsers: { ...d.localUsers, admin: { ...d.localUsers.admin, username: e.target.value } } })} /></label>
        <label>Admin password<input type="password" placeholder="Leave blank to keep unchanged" value={d.localUsers.admin.password} onChange={(e) => setD({ localUsers: { ...d.localUsers, admin: { ...d.localUsers.admin, password: e.target.value } } })} /></label>
        <label>Reception username<input value={d.localUsers.reception.username} onChange={(e) => setD({ localUsers: { ...d.localUsers, reception: { ...d.localUsers.reception, username: e.target.value } } })} /></label>
        <label>Reception password<input type="password" placeholder="Leave blank to keep unchanged" value={d.localUsers.reception.password} onChange={(e) => setD({ localUsers: { ...d.localUsers, reception: { ...d.localUsers.reception, password: e.target.value } } })} /></label>
      </fieldset>
    </section>
  )
}
