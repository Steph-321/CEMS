/**
 * Parses CSV text (as saved by Excel or Google Sheets) into objects keyed by the header row.
 * Handles quoted fields with commas, doubled quotes and line breaks, CRLF endings, a UTF-8 BOM,
 * and skips blank lines. Header names are trimmed and lower-cased.
 */
export function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  const source = String(text).replace(/^\uFEFF/, '')

  for (let i = 0; i < source.length; i++) {
    const char = source[i]
    if (inQuotes) {
      if (char === '"' && source[i + 1] === '"') { field += '"'; i++ }
      else if (char === '"') inQuotes = false
      else field += char
    } else if (char === '"') inQuotes = true
    else if (char === ',') { row.push(field); field = '' }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += char
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row) }

  const [header = [], ...body] = rows.filter((cells) => cells.some((cell) => cell.trim() !== ''))
  const keys = header.map((name) => name.trim().toLowerCase())
  return body.map((cells) => Object.fromEntries(keys.map((key, index) => [key, (cells[index] ?? '').trim()])))
}

/** Builds CSV text from a header list and rows of values, quoting where needed. */
export function toCsv(headers, rows) {
  const quote = (value) => {
    const text = String(value ?? '')
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  return [headers, ...rows].map((cells) => cells.map(quote).join(',')).join('\r\n')
}
