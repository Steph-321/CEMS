import QRCode from 'qrcode'

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
))

/**
 * Opens a printable sheet of QR labels (3 per row on A4). Each QR code holds the asset code,
 * which is what the staff scanner looks up. Use the browser's print dialog to print or save as PDF.
 */
export async function printAssetLabels(assets) {
  // Open the window first, while still inside the click, so pop-up blockers allow it.
  const sheet = window.open('', '_blank')
  if (!sheet) throw new Error('Your browser blocked the label window. Allow pop-ups for this site, then try again.')
  sheet.document.title = 'Loading QR labels…'

  const labels = await Promise.all(assets.map(async (asset) => {
    const svg = await QRCode.toString(asset.assetCode, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' })
    return `<div class="label">
      <div class="qr">${svg}</div>
      <div class="text">
        <strong>${escapeHtml(asset.assetCode)}</strong>
        <span>${escapeHtml(asset.equipmentName)}</span>
        <small>${escapeHtml([asset.departmentCode, asset.location].filter(Boolean).join(' · '))}</small>
        ${asset.serialNumber ? `<small>S/N ${escapeHtml(asset.serialNumber)}</small>` : ''}
      </div>
    </div>`
  }))

  sheet.document.open()
  sheet.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>QR labels (${assets.length})</title>
<style>
  @page { size: A4; margin: 10mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, sans-serif; color: #111; }
  .hint { margin: 0 0 8mm; font-size: 12px; }
  .sheet { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; }
  .label { display: flex; gap: 3mm; align-items: center; height: 30mm; border: 1px dashed #999; padding: 2.5mm; break-inside: avoid; }
  .qr { width: 24mm; height: 24mm; flex: none; }
  .qr svg { width: 100%; height: 100%; }
  .text { display: grid; gap: 1mm; min-width: 0; font-size: 8pt; }
  .text strong { font-size: 9pt; }
  .text span, .text small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @media print { .hint { display: none; } }
</style></head><body>
<p class="hint">${assets.length} label(s). Use your browser's print dialog to print, or choose "Save as PDF".</p>
<div class="sheet">${labels.join('')}</div>
<script>window.onload = () => window.print()</script>
</body></html>`)
  sheet.document.close()
}
