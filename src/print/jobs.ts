let request: string | undefined
export function requestPrint(id: string) { request = id }
export function takePrint(id: string) {
  if (request !== id) return false
  request = undefined
  return true
}

export async function printDocument(kind: PrintKind, classes: string[], test = false) {
  const style = document.createElement('style')
  try {
    if (window.pos) {
      const { profiles } = await window.pos.printers()
      const { width, height } = profiles[kind]
      const size = width + 'mm ' + height + 'mm'
      const scale = kind === 'tags' ? Math.min(width / 38.1, height / 38.1) : Math.min(width / 148, height / 210)
      style.textContent = `
        @page { size: ${size}; margin: 0; }
        @page tagRoll { size: ${size}; margin: 0; }
        @media print {
          body.print-mode-tags.print-tags-roll .tag-card { zoom: ${scale}; }
          body:not(.print-mode-tags) .a5-preview-container { transform-origin: top left; transform: scale(${scale}); }
          ${test ? 'body #root {display:none!important} body #printer-test {display:block!important;visibility:visible!important;color:black;font: bold 10pt sans-serif;text-align:center;padding:3mm;overflow-wrap:anywhere}' : ''}
        }`
      document.head.append(style)
      if (test) {
        const sample = document.createElement('div')
        sample.id = 'printer-test'
        sample.hidden = true
        sample.textContent = 'TEST · ' + kind.toUpperCase() + ' · ' + width + ' × ' + height + ' mm'
        document.body.append(sample)
      }
    }
    document.body.classList.add(...classes)
    await document.fonts.ready
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    if (window.pos) await window.pos.print(kind)
    else window.print()
  } finally {
    document.body.classList.remove(...classes)
    style.remove()
    document.getElementById('printer-test')?.remove()
  }
}
