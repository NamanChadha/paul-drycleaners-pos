import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { database, desktopStore } from '../electron/database.mjs'
import { printJob, validateProfile } from '../electron/printing.mjs'
import { createPosServer } from '../server.mjs'
import { expandOrderTags } from '../src/utils/garments.ts'
import { serviceFor, priceFor } from '../src/utils/pricing.ts'

const fresh = () => database(mkdtempSync(join(tmpdir(),'paul-storage-')))
const sample = () => ({version:0,state:{
  customers:[], orders:[], items:[], payments:[],
  settings:{nextOrderNumber:1, garmentTypes:['Coat'], quickAddItems:[],garmentPrices:{Coat:110},localUsers:{
    admin:{username:'admin',password:''},reception:{username:'staff',password:''}
  }}
}})

test('snapshots survive invalid writes and recovery archives the damaged original', () => {
  const db = fresh()
  const data = sample()
  db.save(data)
  data.state.settings.nextOrderNumber = 2
  db.save(data)
  assert.equal(readdirSync(db.backups).length,2)
  assert.throws(()=>db.save({}))
  assert.deepEqual(db.read(),data)
  writeFileSync(db.file,'damaged')
  assert.throws(()=>db.save(data))
  assert.equal(readFileSync(db.file,'utf8'),'damaged')
  db.save(data,true)
  assert.deepEqual(db.read(),data)
  const name = readdirSync(db.backups).find(n=>n.startsWith('before-restore-'))
  assert.equal(readFileSync(join(db.backups,name),'utf8'),'damaged')
})

test('first run, lock, invalid login, redaction and missing order guard', () => {
  const db = fresh()
  const store = desktopStore(db)
  assert.throws(()=>store.read())
  const input = {username:'admin',role:'admin',password:'temporary-only'}
  assert(store.session().setup)
  assert(store.login(input))
  const data = sample()
  data.state.customers.push({id:'c',name:'Sample',phone:'',address:''})
  data.state.orders.push({id:'o',customerId:'c',orderNumber:1,totalAmount:20,receiptDate:'2026-01-01',deliveryDate:'2026-01-02',status:'pending'})
  store.write(data)
  assert(!readFileSync(db.file,'utf8').includes(input.password))
  assert(!store.session().setup)
  assert(!store.login({...input,password:'incorrect'}))
  assert(store.login(input))
  assert.equal(store.read().state.settings.localUsers.admin.password,'')
  assert.throws(()=>store.write(sample()))
  assert.equal(db.read().state.orders.length,1)
})

test('desktop HTTP cannot read or erase local records', async () => {
  const server=createPosServer({desktop:true})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  try {
    for (const method of ['GET','PUT','DELETE']) {
      const result=await fetch('http://127.0.0.1:'+server.address().port+'/api/store',{method})
      assert.equal(result.status,403)
    }
  } finally { server.close() }
})

test('custom jobs are silent and ambiguous queues are rejected', async () => {
  const profile={name:'',width:40,height:30,cups:false}
  assert.throws(()=>validateProfile({...profile,height:-1}))
  const calls=[]
  const wc={getPrintersAsync:async()=>[{name:'BLUPRINT'},{name:'BluPrint Unnati TT'}],print:(options,done)=>{calls.push(options);done(true)}}
  await assert.rejects(printJob(wc,'tags',profile))
  await assert.rejects(printJob(wc,'receipt',profile))
  await printJob(wc,'tags',{...profile,name:'BLUPRINT'})
  assert.equal(calls.length,1)
  assert(calls[0].silent)
  assert.deepEqual(calls[0].pageSize,{width:40000,height:30000})
})

test('multi-piece quantities, service prices and exceptions',()=>{
  const tags=expandOrderTags(1,[{id:'i',garmentType:'Suit 3pc.',quantity:2,serviceType:'Charakh'}])
  assert.equal(tags.length,6)
  assert.equal(tags.at(-1).totalTags,6)
  const settings=sample().state.settings
  assert.equal(priceFor(settings,'Coat','Steam Press'),60)
  settings.rates={Coat:{Steampress:75}}
  assert.equal(priceFor(settings,'Coat','Steam Press'),75)
  for(const name of ['Last Balance','Darning','Alteration']) assert.equal(serviceFor(name,'Dryclean'),'')
})

test('reception can update sofa bookings without reading or changing staff pay', () => {
  const db = fresh()
  const store = desktopStore(db)
  store.session()
  assert(store.login({username:'admin',role:'admin',password:'sample-test-owner'}))
  const data = sample()
  data.state.settings.localUsers.reception.password = 'sample-test-staff'
  data.state.staff = [{id:'a',name:'Sample',phone:'',entries:[{id:'log',kind:'Salary',date:'2026-12-01',value:500,note:''}]}]
  store.write(data)
  store.session()
  assert(store.login({username:'staff',role:'reception',password:'sample-test-staff'}))
  const reception = store.read()
  assert(!reception.state.staff)
  reception.state.staff = []
  reception.state.sofas = [{id:'s',name:'Sample',phone:'123',address:'Test',seats:5,date:'2026-12-01',status:'Booked'}]
  store.write(reception)
  assert.equal(db.read().state.staff[0].entries[0].value,500)
  assert.equal(db.read().state.sofas[0].seats,5)
  reception.state.sofas[0].seats = -1
  assert.throws(()=>store.write(reception))
})
