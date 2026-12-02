// Formal PDF layout for Reports & Analytics: landscape A4, centred letterhead, numbered sections,
// ruled tables (header repeated per page), signatories and page numbers.
// Text is limited to ASCII so stream lengths stay exact; ₱ becomes "PHP".
import { assemblePdf, savePdf } from './pdfExport.js'

const W = 842
const H = 595
const M = 40
const INNER = W - M * 2

// Helvetica advance widths (1/1000 em) for ASCII 32-126.
const widths = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584]

const ink = [0.106, 0.149, 0.22]
const text = [0.184, 0.239, 0.322]
const muted = [0.365, 0.42, 0.498]
const line = [0.867, 0.89, 0.918]

export function ascii(value) {
  return String(value ?? '')
    .replace(/₱\s?/g, 'PHP ')
    .replace(/[—–−]/g, '-')
    .replace(/÷/g, '/')
    .replace(/×/g, 'x')
    .replace(/[·•]/g, '-')
    .replace(/…/g, '...')
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, '')
}

const textWidth = (value, size, bold) => [...ascii(value)].reduce((sum, ch) => sum + (widths[ch.charCodeAt(0) - 32] || 556), 0) * size / 1000 * (bold ? 1.06 : 1)
const esc = (value) => ascii(value).replace(/[\\()]/g, '\\$&')
const color = ([r, g, b], op) => `${r} ${g} ${b} ${op}`

/** Splits text into lines that fit `maxWidth` points; long words are cut. */
function wrap(value, size, maxWidth, bold = false) {
  const out = []
  let current = ''
  for (const word of ascii(value).split(/\s+/).filter(Boolean)) {
    const next = current ? `${current} ${word}` : word
    if (textWidth(next, size, bold) <= maxWidth) { current = next; continue }
    if (current) out.push(current)
    current = word
    while (textWidth(current, size, bold) > maxWidth && current.length > 1) {
      let cut = current.length - 1
      while (cut > 1 && textWidth(current.slice(0, cut), size, bold) > maxWidth) cut--
      out.push(current.slice(0, cut))
      current = current.slice(cut)
    }
  }
  if (current || !out.length) out.push(current)
  return out
}

// A cell is right-aligned when it reads as a figure: money, a count, a percentage, days or years.
const isFigure = (value) => /^(PHP\s?)?-?[\d,]+(\.\d+)?(%| days?| yrs?)?$/.test(ascii(value).trim()) || /^(-|—)$/.test(String(value).trim())

/**
 * report: { title, subtitle, meta: [[label, value]], note, summary: [[label, value, caption]], preparedBy,
 *           tables: [{ title, caption, headers, rows }] }
 */
export function downloadReportPdf(filename, report) {
  const pages = []
  let ops = []
  let y = 0

  const newPage = () => {
    ops = []
    pages.push(ops)
    y = H - M
  }
  const textAt = (value, x, yy, size, { bold = false, fill = text, align = 'left', width = 0 } = {}) => {
    const w = textWidth(value, size, bold)
    const dx = align === 'right' ? x + width - w : x
    ops.push(`BT ${color(fill, 'rg')} /${bold ? 'F2' : 'F1'} ${size} Tf ${dx.toFixed(2)} ${yy.toFixed(2)} Td (${esc(value)}) Tj ET`)
  }
  const rect = (x, yy, w, h, fill) => ops.push(`${color(fill, 'rg')} ${x.toFixed(2)} ${yy.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`)
  const hline = (x1, x2, yy, stroke = line, weight = 0.6) => ops.push(`${color(stroke, 'RG')} ${weight} w ${x1.toFixed(2)} ${yy.toFixed(2)} m ${x2.toFixed(2)} ${yy.toFixed(2)} l S`)
  const ensure = (needed) => {
    if (y - needed < M + 24) {
      newPage()
      return true
    }
    return false
  }

  const roman = ["I", "II", "III", "IV", "V", "VI"]
  const titleCase = (value) => ascii(value).toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m, pre, ch) => pre + ch.toUpperCase())
  const center = (value, yy, size, bold = false, fill = ink) => textAt(value, M, yy, size, { bold, fill, align: "right", width: INNER / 2 + textWidth(value, size, bold) / 2 })
  const sectionTitle = (index, title) => {
    ensure(70)
    textAt(roman[index] + ". " + title, M, y, 11, { bold: true, fill: ink })
    y -= 14
  }

  // Ruled table: thin grid on every cell, light grey header, header repeated after a page break.
  const drawTable = (table) => {
    const size = 8.5
    const headSize = 8
    const pad = 5
    const grid = [0.45, 0.45, 0.45]
    const headers = table.headers.map(titleCase)
    const right = table.headers.map((_, col) => table.rows.length > 0 && table.rows.every((row) => isFigure(row[col])))
    const sample = table.rows.slice(0, 200)
    const natural = headers.map((header, col) => Math.min(230, Math.max(textWidth(header, headSize, true), ...sample.map((row) => textWidth(row[col], size))) + pad * 2))
    const total = natural.reduce((sum, w) => sum + w, 0)
    const colW = natural.map((w) => (w / total) * INNER)
    const colX = colW.map((_, col) => M + colW.slice(0, col).reduce((sum, w) => sum + w, 0))
    const box = (top, h) => {
      ops.push(color(grid, "RG") + " 0.5 w " + M + " " + (top - h).toFixed(2) + " " + INNER + " " + h.toFixed(2) + " re S")
      colX.slice(1).forEach((x) => ops.push(color(grid, "RG") + " 0.5 w " + x.toFixed(2) + " " + top.toFixed(2) + " m " + x.toFixed(2) + " " + (top - h).toFixed(2) + " l S"))
    }
    const drawHeader = () => {
      const lines = headers.map((header, col) => wrap(header, headSize, colW[col] - pad * 2, true))
      const h = Math.max(...lines.map((l) => l.length)) * 10 + 9
      rect(M, y - h, INNER, h, [0.92, 0.92, 0.92])
      box(y, h)
      lines.forEach((l, col) => l.forEach((t, i) => textAt(t, colX[col] + pad, y - 12 - i * 10, headSize, { bold: true, fill: ink, align: right[col] ? "right" : "left", width: colW[col] - pad * 2 })))
      y -= h
    }
    drawHeader()
    if (!table.rows.length) {
      box(y, 20)
      textAt(table.empty || "No records.", M + pad, y - 13, size, { fill: muted })
      y -= 20
      return
    }
    table.rows.forEach((row) => {
      const cells = row.map((cell, col) => wrap(cell, size, colW[col] - pad * 2))
      const h = Math.max(...cells.map((l) => l.length)) * 10.5 + 8
      if (ensure(h)) {
        textAt(table.title + " (continued)", M, y, 9, { bold: true, fill: ink })
        y -= 12
        drawHeader()
      }
      box(y, h)
      cells.forEach((l, col) => l.forEach((t, i) => textAt(t, colX[col] + pad, y - 12 - i * 10.5, size, { fill: ink, align: right[col] ? "right" : "left", width: colW[col] - pad * 2 })))
      y -= h
    })
  }

  // ── Letterhead ──
  newPage()
  center("CAMPUS EQUIPMENT MANAGEMENT SYSTEM", y - 6, 10, true)
  center(ascii(report.title).toUpperCase(), y - 26, 15, true)
  if (report.subtitle) center(report.subtitle, y - 42, 9, false, text)
  y -= 54
  hline(M, W - M, y, ink, 1.2)
  hline(M, W - M, y - 3, ink, 0.4)
  y -= 22

  // ── Particulars of the report ──
  ;(report.meta || []).forEach(([label, value]) => {
    textAt(label + ":", M, y, 9, { bold: true, fill: ink })
    textAt(value, M + 90, y, 9, { fill: ink })
    y -= 13
  })
  y -= 12

  // ── Sections ──
  let section = 0
  if (report.summary?.length) {
    sectionTitle(section++, "Summary")
    drawTable({ title: "Summary", headers: ["Particulars", "Amount", "Remarks"], rows: report.summary.map(([label, value, caption]) => [label, value, caption]) })
    y -= 16
    if (report.note) {
      const lines = wrap("Basis of computation: " + report.note, 8.5, INNER)
      ensure(lines.length * 11 + 4)
      lines.forEach((l, i) => textAt(l, M, y - i * 11, 8.5, { fill: text }))
      y -= lines.length * 11
    }
    y -= 16
  }
  for (const table of report.tables || []) {
    sectionTitle(section++, table.title.charAt(0).toUpperCase() + table.title.slice(1) + (table.caption ? " (" + table.caption + ")" : ""))
    drawTable(table)
    y -= 20
  }

  // ── Signatories ──
  ensure(64)
  const prepared = report.preparedBy || ""
  ;[["Prepared by:", prepared], ["Noted by:", ""]].forEach(([label, name], index) => {
    const x = M + index * (INNER / 2)
    textAt(label, x, y, 9, { fill: ink })
    hline(x, x + 200, y - 36, ink, 0.6)
    if (name) textAt(name, x, y - 32, 9, { bold: true, fill: ink })
    textAt("Signature over printed name", x, y - 47, 7.5, { fill: muted })
  })
  y -= 60

  // ── Footer on every page ──
  const generated = report.meta?.find(([label]) => label === "Generated")?.[1] || ""
  pages.forEach((pageOps, index) => {
    ops = pageOps
    hline(M, W - M, M - 8, line, 0.6)
    textAt("CEMS - " + report.title, M, M - 22, 7.5, { fill: muted })
    const pageText = "Page " + (index + 1) + " of " + pages.length
    textAt(pageText, M, M - 22, 7.5, { fill: muted, align: "right", width: INNER / 2 + textWidth(pageText, 7.5) / 2 })
    if (generated) textAt("Generated " + generated, M, M - 22, 7.5, { fill: muted, align: "right", width: INNER })
  })

  savePdf(filename, assemblePdf(pages.map((page) => page.join('\n')), W, H))
}
