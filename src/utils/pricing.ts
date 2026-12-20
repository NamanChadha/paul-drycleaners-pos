import type { Settings } from '../types/models'

export const services = ['Drycleaning', 'Steampress', 'Charakh']
export const extras = ['Last Balance', 'Darning', 'Alteration']
export function noService(name: string) {
  return /^(lastbalance|darning|alterations?)$/i.test(name.replace(/[^a-z]/gi, ''))
}

export function serviceFor(name: string, value = '') {
  if (noService(name)) return ''
  if (/^(steam ?press|press)$/i.test(value)) return services[1]
  if (/^charakh$/i.test(value)) return services[2]
  return !value || /^dryclean(ing)?$/i.test(value) ? services[0] : value
}

export function priceFor(settings: Settings, name: string, service: string) {
  const base = settings.garmentPrices?.[name] ?? 0
  const key = serviceFor(name, service)
  return settings.rates?.[name]?.[key] ?? (key === services[1] ? Math.ceil(base / 20) * 10 : base)
}

export function serviceSuffix(name: string, value: string) {
  const label = serviceFor(name, value)
  return label ? ' (' + label + ')' : ''
}
