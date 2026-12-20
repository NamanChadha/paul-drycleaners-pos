import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

export function validate(data) {
  const state = data?.state
  const fail = () => { throw new Error('Invalid POS database. Original file preserved.') }
  if (!state || data.version !== 0) fail()
  for (const key of ['customers','orders','items','payments']) {
    const rows = state[key]
    if (!Array.isArray(rows) || rows.some(row => !row?.id || typeof row.id !== 'string') ||
        new Set(rows.map(row => row.id)).size !== rows.length) fail()
  }
  const validList = rows => Array.isArray(rows) && rows.every(row => typeof row?.id === 'string' && row.id) &&
    new Set(rows.map(row => row.id)).size === rows.length
  const dated = row => typeof row.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.date)
  const contact = row => typeof row.name === 'string' && row.name.trim() && typeof row.phone === 'string'
  if (state.staff !== undefined && (!validList(state.staff) || state.staff.some(member =>
    !contact(member) || !validList(member.entries) || member.entries.some(entry =>
      !dated(entry) || (entry.hourlyLeave !== undefined && typeof entry.hourlyLeave !== 'boolean') ||
      (entry.hourlyLeave && (entry.kind !== 'Holiday' || entry.value > 24)) ||
      !['Holiday','Overtime','Salary','Advance'].includes(entry.kind) ||
      !Number.isFinite(entry.value) || entry.value <= 0 || typeof entry.note !== 'string')))) fail()
  if (state.sofas !== undefined && (!validList(state.sofas) || state.sofas.some(row =>
    !contact(row) || !dated(row) || !Number.isSafeInteger(row.seats) || row.seats < 1 ||
    typeof row.address !== 'string' || !['Booked','Completed','Cancelled'].includes(row.status)))) fail()
  const customers = new Set(state.customers.map(row => row.id))
  const orders = new Set(state.orders.map(row => row.id))
  if (state.orders.some(row => !customers.has(row.customerId) || !Number.isInteger(row.orderNumber) || !Number.isFinite(row.totalAmount)) ||
      state.items.some(row => !orders.has(row.orderId) || !Number.isFinite(row.quantity) || row.quantity <= 0 || typeof row.garmentType !== 'string') ||
      state.payments.some(row => !customers.has(row.customerId) || !Number.isFinite(row.amountPaid))) fail()
  const settings = state.settings
  if (!Number.isSafeInteger(settings?.nextOrderNumber) || settings.nextOrderNumber < 1 ||
      !Array.isArray(settings.garmentTypes) || settings.garmentTypes.some(name => typeof name !== 'string') ||
      !Array.isArray(settings.quickAddItems) || !settings.garmentPrices) fail()
  if (state.customers.some(c => !['name','phone','address'].every(key => typeof c[key] === 'string')) ||
      state.orders.some(o => !['receiptDate','deliveryDate','status'].every(key => typeof o[key] === 'string')) ||
      state.items.some(i => typeof i.serviceType !== 'string' || !Number.isFinite(i.unitPrice)) ||
      state.payments.some(p => !Array.isArray(p.ordersCovered)) ||
      settings.quickAddItems.some(name => typeof name !== 'string')) fail()
  return data
}

export function atomic(file, text) {
  const temp = file + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(temp, text, { flag: 'wx', mode: 0o600, flush: true })
    renameSync(temp, file)
  } finally {
    if (existsSync(temp)) unlinkSync(temp)
  }
}

export function database(dir) {
  const file = join(dir, 'paul-drycleaners-data.json')
  const backups = join(dir, 'backups')
  const load = () => existsSync(file) ? readFileSync(file,'utf8') : null
  const read = () => {
    const raw = load()
    return raw === null ? null : validate(JSON.parse(raw))
  }
  function save(data, restore = false) {
    validate(data)
    mkdirSync(backups, { recursive: true, mode: 0o700 })
    const previous = load()
    const text = JSON.stringify(data)
    if (previous === text) return
    if (previous !== null) {
      if (!restore) validate(JSON.parse(previous))
      const stamp = new Date().toISOString().replaceAll(':','-')
      const day = 'daily-' + stamp.slice(0,10) + '.json'
      if (!existsSync(join(backups,day))) atomic(join(backups,day),previous)
      atomic(join(backups, (restore ? 'before-restore-' : 'recent-') + stamp + '-' + randomUUID() + '.json'),previous)
      for (const [prefix, count] of [['recent-',10],['daily-',30]]) {
        for (const name of readdirSync(backups).filter(n => n.startsWith(prefix) && n.endsWith('.json')).sort().reverse().slice(count)) {
          unlinkSync(join(backups,name))
        }
      }
    }
    atomic(file,text)
  }
  return { read, save, backups, file }
}

function hash(password) {
  const salt = randomBytes(16).toString('hex')
  return 'scrypt:' + salt + ':' + scryptSync(password,salt,64).toString('hex')
}

function accounts(state) {
  const users = structuredClone(state?.settings?.localUsers ?? {})
  for (const role of ['admin','reception']) {
    const user = users[role] ??= { username: role, password: '' }
    if (user.password === role + String(123)) user.password = ''
    if (user.password && !user.password.startsWith('scrypt:')) user.password = hash(user.password)
  }
  return users
}

export function desktopStore(db) {
  let role
  let users
  let attempts = 0
  let blockedUntil = 0
  function session() {
    users = accounts(db.read()?.state)
    role = undefined
    return { setup: !users.admin.password, username: users.admin.username }
  }
  function login(input) {
    if (!users || !['admin','reception'].includes(input.role) || Date.now() < blockedUntil) return false
    const user = users[input.role]
    if (input.username !== user.username || typeof input.password !== 'string' || input.password.length > 256) return false
    if (!users.admin.password && input.role === 'admin' && input.password.length >= 12) {
      user.password = hash(input.password)
    } else {
      const [,salt,digest] = user.password.split(':')
      if (!salt || !digest || !timingSafeEqual(Buffer.from(digest,'hex'),scryptSync(input.password,salt,64))) {
        if (++attempts >= 5) { blockedUntil = Date.now()+30000; attempts = 0 }
        return false
      }
    }
    role = input.role
    return true
  }
  function read() {
    if (!role) throw new Error('Sign in first')
    const data = db.read()
    if (data) {
      if (role !== 'admin') delete data.state.staff
      data.state.settings.localUsers = structuredClone(users)
      for (const user of Object.values(data.state.settings.localUsers)) user.password = ''
    }
    return data
  }
  function write(data, restore = false) {
    if (!role || (restore && role !== 'admin')) throw new Error('Access denied')
    const next = structuredClone(users)
    const previous = restore ? undefined : db.read()?.state
    if (role === 'admin' && !restore) {
      for (const key of ['admin','reception']) {
        const user = data.state.settings.localUsers[key]
        if (!user.username.trim()) throw new Error('Enter a username')
        next[key].username = user.username.trim()
        if (user.password) {
          if (user.password.length < 12 || user.password.length > 256) throw new Error('Use 12–256 characters')
          next[key].password = hash(user.password)
        }
      }
    }
    if (role !== 'admin') data.state.staff = previous?.staff ?? []
    if (!restore && previous) {
      for (const key of ['customers','orders','payments','staff','sofas']) {
        const ids = new Set((data.state[key] ?? []).map(row => row.id))
        if ((previous[key] ?? []).some(row => !ids.has(row.id))) throw new Error('Missing records. Use explicit restore.')
      }
      if (role !== 'admin') data.state.settings = { ...previous.settings, nextOrderNumber: data.state.settings.nextOrderNumber }
    }
    data.state.settings.localUsers = next
    db.save(data,restore)
    users = next
  }
  return { session, login, read, write, get role() { return role } }
}
