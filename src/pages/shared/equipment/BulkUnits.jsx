import { useRef, useState } from 'react'
import { findRepeatedSerials, formatAssetCode, formatPeso, maxUnitsPerSave } from './equipmentForm.js'

/**
 * Step 2 of bulk receiving: one row per unit. Asset codes are assigned by the server on save.
 * A USB barcode scanner types the serial and presses Enter, which moves to the next row.
 */
function BulkUnits({ serials, onChange, unitCost, nextCode }) {
  const inputs = useRef([])
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const repeated = findRepeatedSerials(serials)
  const filled = serials.filter((serial) => serial.trim()).length

  const setQuantity = (value) => {
    const quantity = Math.max(1, Math.min(maxUnitsPerSave, Number(value) || 1))
    onChange(Array.from({ length: quantity }, (_, index) => serials[index] ?? ''))
  }

  const setSerial = (index, value) => onChange(serials.map((serial, i) => (i === index ? value : serial)))

  const moveToNextRow = (event, index) => {
    if (event.key !== 'Enter') return
    event.preventDefault() // scanners press Enter after each code; do not submit the form
    if (index + 1 < serials.length) inputs.current[index + 1]?.focus()
  }

  const applyPaste = () => {
    const pasted = pasteText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, maxUnitsPerSave)
    if (!pasted.length) return
    // Fill empty rows first, then add rows if the list is longer than the quantity.
    const next = [...serials]
    let cursor = 0
    pasted.forEach((serial) => {
      while (cursor < next.length && next[cursor].trim()) cursor++
      if (cursor < maxUnitsPerSave) next[cursor] = serial
      cursor++
    })
    onChange(next.slice(0, maxUnitsPerSave).map((serial) => serial ?? ''))
    setPasteText('')
    setPasteOpen(false)
  }

  return (
    <>
      <div className="form-section-title">
        <span>2. Units</span>
        <span className="form-note">{filled} of {serials.length} serial numbers entered</span>
      </div>
      <div className="admin-form-grid">
        <label>Quantity received *
          <input type="number" min="1" max={maxUnitsPerSave} value={serials.length} onChange={(event) => setQuantity(event.target.value)} required />
        </label>
        <div className="bulk-units-total">
          <span>Total value</span>
          <strong>{formatPeso(Number(unitCost || 0) * serials.length)}</strong>
        </div>
      </div>
      <p className="form-note">
        Each unit gets the equipment code shown below automatically. That is what its QR label holds, so there is nothing to type.
        The manufacturer serial number (from the device's sticker) is optional and can be added later. To fill serials quickly,
        click the first box and scan each unit's barcode; the cursor moves down by itself.
      </p>

      <div className="action-row">
        <button type="button" className="secondary-action" onClick={() => setPasteOpen((open) => !open)} aria-expanded={pasteOpen}>
          {pasteOpen ? 'Close paste box' : 'Paste serial numbers'}
        </button>
      </div>
      {pasteOpen && (
        <div className="bulk-paste">
          <label>One serial number per line (for example, copied from the supplier's delivery list)
            <textarea value={pasteText} onChange={(event) => setPasteText(event.target.value)} rows={6} />
          </label>
          <button type="button" className="primary-action" onClick={applyPaste} disabled={!pasteText.trim()}>Fill serial numbers</button>
        </div>
      )}

      <div className="data-table bulk-units-table">
        <table>
          <thead><tr><th>#</th><th>EQUIPMENT CODE (QR)</th><th>MANUFACTURER SERIAL NO. (OPTIONAL)</th><th>CHECK</th></tr></thead>
          <tbody>
            {serials.map((serial, index) => {
              const isRepeated = repeated.has(serial.trim().toLowerCase())
              return (
                <tr key={index}>
                  <td>{index + 1}</td>
                  <td><strong>{nextCode ? formatAssetCode(nextCode, index) : 'Select department and date'}</strong></td>
                  <td>
                    <input
                      ref={(element) => { inputs.current[index] = element }}
                      value={serial}
                      onChange={(event) => setSerial(index, event.target.value)}
                      onKeyDown={(event) => moveToNextRow(event, index)}
                      maxLength={100}
                      aria-label={`Serial number for unit ${index + 1}`}
                      aria-invalid={isRepeated}
                      placeholder="Scan or type, or leave blank"
                    />
                  </td>
                  <td>
                    {isRepeated
                      ? <span className="status-badge inspection">Duplicate</span>
                      : serial.trim() ? <span className="status-badge available">OK</span> : <span className="form-note">No serial yet</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}

export default BulkUnits
