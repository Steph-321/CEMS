function pdfText(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[—–]/g, '-')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/[\\()]/g, '\\$&')
}

function wrapText(value, maxLength = 88) {
  const words = String(value ?? '').split(/\s+/).filter(Boolean)
  const lines = []
  let line = ''
  words.forEach((word) => {
    if (!line) line = word
    else if (`${line} ${word}`.length <= maxLength) line += ` ${word}`
    else { lines.push(line); line = word }
  })
  if (line || !lines.length) lines.push(line)
  return lines
}

/** Wraps finished page content streams into a PDF file (Helvetica as F1, Helvetica-Bold as F2). */
export function assemblePdf(pageStreams, pageWidth, pageHeight) {
  const objects = []
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  const pageIds = []
  let nextId = 5
  pageStreams.forEach((stream) => {
    const contentId = nextId++
    const pageId = nextId++
    objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`
    pageIds.push(pageId)
  })
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`
  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = new TextEncoder().encode(pdf).length
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`
  }
  const xrefOffset = new TextEncoder().encode(pdf).length
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`
  for (let id = 1; id < objects.length; id += 1) pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  return pdf
}

/** Saves PDF text as a file download. */
export function savePdf(filename, pdf) {
  const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function createPdf(title, sections) {
  const pageWidth = 595
  const pageHeight = 842
  const margin = 48
  const lineHeight = 15
  const pages = []
  let commands = []
  let cursorY = pageHeight - margin
  const startPage = () => {
    commands = []
    cursorY = pageHeight - margin
    pages.push(commands)
  }
  const addText = (text, size = 10, bold = false, gap = 0) => {
    wrapText(text).forEach((line) => {
      if (cursorY < margin + lineHeight) startPage()
      commands.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${margin} ${cursorY} Td (${pdfText(line)}) Tj ET`)
      cursorY -= lineHeight
    })
    cursorY -= gap
  }
  startPage()
  addText(title, 18, true, 12)
  sections.forEach(({ heading, lines }) => {
    if (cursorY < margin + 60) startPage()
    addText(heading, 12, true, 3)
    lines.forEach((line) => addText(line, 10, false, 1))
    cursorY -= 8
  })

  const objects = []
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[2] = ''
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'
  const pageIds = []
  let nextId = 5
  pages.forEach((pageCommands) => {
    const contentId = nextId++
    const pageId = nextId++
    const stream = pageCommands.join('\n')
    objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`
    pageIds.push(pageId)
  })
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`

  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = new TextEncoder().encode(pdf).length
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`
  }
  const xrefOffset = new TextEncoder().encode(pdf).length
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`
  for (let id = 1; id < objects.length; id += 1) pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  return pdf
}

export function downloadPdf(filename, title, sections) {
  const url = URL.createObjectURL(new Blob([createPdf(title, sections)], { type: 'application/pdf' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}
