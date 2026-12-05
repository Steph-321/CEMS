import { useState } from 'react'
import { parseCsv, toCsv } from '../../../utils/csv.js'
import { buildImportRows, templateExample, templateHeaders } from './importRows.js'
import { formatDate, formatPeso } from './equipmentForm.js'

function downloadTemplate(canChooseDepartment) {
  const headers = canChooseDepartment ? templateHeaders : templateHeaders.filter((header) => header !== 'Department')
  const example = canChooseDepartment ? templateExample : templateExample.filter((_, index) => templateHeaders[index] !== 'Department')
  // The leading byte-order mark makes Excel open the file as UTF-8 (so ₱ and ñ display correctly).
  const blob = new Blob([`\uFEFF${toCsv(headers, [example])}`], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'cems-equipment-import-template.csv'
  link.click()
  URL.revokeObjectURL(link.href)
}

/** Upload a CSV, preview every row with its problems, then save all rows in one all-or-nothing request. */
function ImportEquipment({ categories, departments, canChooseDepartment, saving, onSave, onCancel }) {
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState([])
  const [readError, setReadError] = useState('')
  const problemCount = rows.filter((row) => row.problems.length).length

  const readFile = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = '' // allow choosing the same file again after fixing it
    if (!file) return
    setFileName(file.name)
    setReadError('')
    try {
      const parsed = parseCsv(await file.text())
      if (!parsed.length) {
        setRows([])
        setReadError('The file has no data rows. Fill in the template below the header row.')
        return
      }
      setRows(buildImportRows(parsed, { categories, departments, canChooseDepartment }))
    } catch {
      setRows([])
      setReadError('Could not read this file. Save it as CSV (Comma delimited) and try again.')
    }
  }

  return (
    <>
      <div className="form-section-title">Import from a spreadsheet</div>
      <ol className="import-steps form-note">
        <li>Download the template and fill one row per unit. Different models and rooms can be mixed in one file.</li>
        <li>In Excel or Google Sheets, save it as <strong>CSV (Comma delimited)</strong>.</li>
        <li>Upload it below and check the preview. Nothing is saved until you confirm.</li>
      </ol>
      <div className="action-row">
        <button type="button" className="secondary-action" onClick={() => downloadTemplate(canChooseDepartment)}>Download template</button>
        <label className="primary-action import-file-button">
          Choose CSV file
          <input type="file" accept=".csv,text/csv" onChange={readFile} />
        </label>
        {fileName && <span className="form-note">{fileName}</span>}
      </div>
      {readError && <p className="save-error" role="alert">{readError}</p>}

      {rows.length > 0 && (
        <>
          <p className={problemCount ? 'save-error' : 'save-message'} role="status">
            {problemCount
              ? `${problemCount} of ${rows.length} rows need fixing. Correct them in the spreadsheet and upload it again.`
              : `All ${rows.length} rows look good and are ready to save.`}
          </p>
          <div className="data-table">
            <table>
              <thead><tr><th>ROW</th><th>EQUIPMENT</th><th>SERIAL</th><th>LOCATION</th><th>RECEIVED</th><th>COST</th><th>CHECK</th></tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.rowNumber}>
                    <td>{row.rowNumber}</td>
                    <td><strong>{row.input.equipmentName || '—'}</strong><br /><small>{[row.input.brand, row.input.model].filter(Boolean).join(' ')}</small></td>
                    <td>{row.input.serialNumber || 'Add later'}</td>
                    <td>{row.input.location || '—'}</td>
                    <td>{row.input.assetDate ? formatDate(row.input.assetDate) : '—'}</td>
                    <td>{formatPeso(row.input.acquisitionCost)}</td>
                    <td>
                      {row.problems.length
                        ? <ul className="import-problems">{row.problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>
                        : <span className="status-badge available">OK</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="form-actions">
        <button type="button" className="secondary-action" onClick={onCancel}>Cancel</button>
        <button
          type="button"
          className="primary-action"
          disabled={!rows.length || problemCount > 0 || saving}
          onClick={() => onSave(rows.map((row) => row.input))}
        >
          {saving ? 'Saving…' : `Save ${rows.length || ''} equipment item${rows.length === 1 ? '' : 's'}`}
        </button>
      </div>
    </>
  )
}

export default ImportEquipment
