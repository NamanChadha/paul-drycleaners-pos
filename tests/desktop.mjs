import { app, BrowserWindow } from 'electron'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { installHandlers } from '../electron/ipc.mjs'
import { createPosServer } from '../server.mjs'

const dir = mkdtempSync(join(tmpdir(),'paul-smoke-'))
app.setPath('userData',dir)
app.whenReady().then(async () => {
const server = createPosServer({desktop:true})
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve))
const url = 'http://127.0.0.1:' + server.address().port
const win = new BrowserWindow({show:false,webPreferences:{preload:resolve('electron/preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}})
const wc = win.webContents
const jobs = []
wc.getPrintersAsync = async () => [{name:'BLUPRINT'},{name:'HP Laser 1008w'}]
const pages = []
wc.print = async (options,done) => {
  const pdf = await wc.printToPDF({preferCSSPageSize:true,printBackground:true})
  const text = pdf.toString('latin1')
  pages.push((text.match(/\/Type\s*\/Page\b/g) ?? []).length)
  console.log('PDF',pages.at(-1),text.match(/MediaBox[^\]]+/)?.[0])
  jobs.push(options)
  done(options.deviceName === 'BLUPRINT','Simulated receipt failure')
}
wc.on('console-message',(_e,details) => console.log(details.message))
const run = code => wc.executeJavaScript(code)
async function wait(code) {
  for (let i=0;i<60;i++) {
    if (await run(code)) return
    await delay(100)
  }
  throw new Error('Timeout: '+code+' '+await run('document.body.innerText.slice(0,300)'))
}
const fill = (selector,value) => run(`document.querySelectorAll('${selector}').forEach(el=>{
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'${value}')
 el.dispatchEvent(new Event('input',{bubbles:true}))
})`)
const go = async path => {
  await run(`document.querySelector('a[href="${path}"]').click()`)
  await delay(200)
}
try {
  await installHandlers(url,()=>win)
  await win.loadURL(url)
  await wait("document.querySelectorAll('input[type=password]').length===2")
  await fill('input[type=password]','temporary-test-only')
  await run("document.querySelector('form').requestSubmit()")
  await wait("!!document.querySelector('nav')")
  await go('/staff')
  const submit = async () => {
    await run("document.querySelector('form').requestSubmit()")
    await delay(120)
  }
  await fill('input[name=name]','Staff sample')
  await submit()
  await wait("!!document.querySelector('select[name=kind]')")
  const duration = async value => run(`(() => {
    const field = document.querySelector('select[name=duration]')
    field.value = '${value}'
    field.dispatchEvent(new Event('change',{bubbles:true}))
  })()`)
  await duration('half')
  await submit()
  await wait("document.querySelector('.record-line')?.innerText.includes('Half day')")
  await duration('hours')
  await fill('input[type=date]','2025-01-01')
  await fill('input[name=value]','1.75')
  await submit()
  await wait("document.querySelector('.record-line')?.innerText.includes('1.75 hrs')")
  for (const [kind,value] of [['Overtime','2.5'],['Salary','12000'],['Advance','750']]) {
    await run(`const selectKind = document.querySelector('select[name=kind]');selectKind.value='${kind}';selectKind.dispatchEvent(new Event('change',{bubbles:true}));true`.replace('const selectKind','var selectKind'))
    await fill('input[name=value]',value)
    await submit()
  }
  await run("[...document.querySelectorAll('button')].find(b=>b.innerText==='All time').click()")
  await wait("document.querySelectorAll('.record-line').length === 5")
  await wait("document.querySelector('.team-totals').innerText.includes('1.75 hrs leave')")
  assert.match(await run("document.querySelector('.team-totals').innerText"), /0.5 days/)
  assert.match(await run("document.querySelector('.team-totals').innerText"), /2.5 hrs/)
  await go('/sofas')
  for (const [key,value] of Object.entries({name:'Booking sample',phone:'0123456789',address:'Sample address',seats:'5'})) {
    await fill('input[name='+key+']',value)
  }
  await submit()
  await wait("document.querySelector('.record-line')?.innerText.includes('5 seats')")
  await go('/settings')
  await wait("!!document.querySelector('.price-list input')")
  await go('/printers')
  await wait("document.querySelectorAll('select').length===2")
  await go('/orders/new')
  await fill('input[placeholder="Customer name"]','Sample')
  await run("document.querySelectorAll('.quick-garments button')[2].click()")
  await delay(200)
  await run("window.alert=msg=>{window.notice=msg}; const b=[...document.querySelectorAll('button')].find(el=>el.innerText.includes('Print All'));b.click();b.click()")
  await wait('!!window.notice')
  assert.equal(jobs.length,2)
  assert.deepEqual(pages,[1,2])
  assert.equal(jobs[0].pageSize,'A5')
  assert.equal(jobs[1].pageSize.width,38100)
  assert(jobs.every(j=>j.silent))
  assert.match(await run('window.notice'),/Simulated receipt failure/)
  const file=join(dir,'data','paul-drycleaners-data.json')
  const raw=readFileSync(file,'utf8')
  assert.equal(JSON.parse(raw).state.orders.length,1)
  assert(!raw.includes('temporary-test-only'))
  await win.loadURL(url+'/orders')
  await wait("!!document.querySelector('input[type=password]')")
  await fill('input:not([type=password])','admin')
  await fill('input[type=password]','temporary-test-only')
  await run("document.querySelector('form').requestSubmit()")
  await wait("!!document.querySelector('nav')")
  assert.equal(jobs.length,2)
  await go('/staff')
  await run("[...document.querySelectorAll('button')].find(b=>b.innerText==='All time').click()")
  await wait("document.querySelectorAll('.record-line').length === 5")
  await wait("document.querySelector('.team-totals').innerText.includes('1.75 hrs leave')")
  assert.match(await run("document.querySelector('.team-totals').innerText"), /0.5 days/)
  assert.match(await run("document.querySelector('.team-totals').innerText"), /2.5 hrs/)
  await go('/sofas')
  await wait("document.querySelector('.record-line')?.innerText.includes('0123456789')")
  console.log('Desktop smoke test passed')
  app.exit(0)
} catch (error) {
  console.error(error)
  app.exit(1)
}

}).catch(err => { console.error(err); app.exit(1) })
