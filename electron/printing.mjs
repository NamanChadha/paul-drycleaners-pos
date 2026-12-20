import { execFile } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { atomic } from './database.mjs'

export const defaults = {
  receipt: { name: '', width: 148, height: 210, cups: false },
  tags: { name: '', width: 38.1, height: 38.1, cups: false },
}

export function validateProfile(profile) {
  if (!profile || typeof profile.name !== 'string' || typeof profile.cups !== 'boolean' ||
      ![profile.width,profile.height].every(n => Number.isFinite(n) && n >= 10 && n <= 600)) {
    throw new Error('Paper dimensions must be between 10 and 600 mm.')
  }
}

export function printerSettings(file, profiles) {
  if (profiles) {
    for (const kind of Object.keys(defaults)) validateProfile(profiles[kind])
    atomic(file,JSON.stringify(profiles))
  }
  return existsSync(file) ? JSON.parse(readFileSync(file,'utf8')) : defaults
}

export function selectQueue(printers, kind, name) {
  const pattern = kind === 'receipt' ? /(?:^|[^a-z])hp[ _-]*(?:laser(?:jet)?[ _-]*)?1008w?/i : /blu[e _-]*prints?|unnati/i
  const matches = printers.filter(p => name ? p.name === name : pattern.test(p.name + ' ' + p.displayName))
  if (matches.length !== 1) throw new Error('Choose an installed ' + kind + ' printer in Printer Settings.')
  return matches[0].name
}

async function cups(contents, queue, profile) {
  const { width, height } = profile
  const media = width === 148 && height === 210 ? 'A5' : 'Custom.' + width + 'x' + height + 'mm'
  const pdf = await contents.printToPDF({ preferCSSPageSize: true, printBackground: true,
    margins: { top: 0, bottom: 0, left: 0, right: 0 } })
  await new Promise((resolve, reject) => {
    const job = execFile('/usr/bin/lp', ['-d', queue, '-o', 'media=' + media,
      '-o', 'sides=one-sided', '-o', 'print-scaling=none', '-'],
      { timeout: 30000 }, err => err ? reject(err) : resolve())
    job.stdin.on('error', reject)
    job.stdin.end(pdf)
  })
}

export async function printJob(contents, kind, profile) {
  validateProfile(profile)
  const queue = selectQueue(await contents.getPrintersAsync(),kind,profile.name)
  const { width, height } = profile
  const mac = process.platform === 'darwin'
  if (mac && profile.cups) return cups(contents,queue,profile)
  const options = {
    silent: true, deviceName: queue, landscape: false, copies: 1,
    margins: { marginType: 'none' }, printBackground: true,
    pageSize: width === 148 && height === 210 ? 'A5' :
      { width: Math.round(width * 1000), height: Math.round(height * 1000) },
  }
  try {
    await new Promise((resolve,reject) => contents.print(options, (ok,reason) =>
      ok ? resolve() : reject(new Error(reason || 'Printer refused the job'))))
  } catch (error) {
    if (mac && kind === 'tags' && /invalid printer settings|invalid page size|unsupported paper/i.test(error.message)) {
      return cups(contents,queue,profile)
    }
    throw error
  }
}
