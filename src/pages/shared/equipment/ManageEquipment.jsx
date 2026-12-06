import { useEffect, useMemo, useState } from 'react'
import { apiFetch, getApiToken } from '../../../api/client.js'
import { getCurrentUser } from '../../auth/localAuth.js'
import AssetDetailsFields from './AssetDetailsFields.jsx'
import BulkUnits from './BulkUnits.jsx'
import ImportEquipment from './ImportEquipment.jsx'
import { printAssetLabels } from './printLabels.js'
import {
  detailsFromDto, emptyDetails, findRepeatedSerials, formatAssetCode, formatDate, formatPeso, statusBadgeClass, statuses, toInput,
} from './equipmentForm.js'

function readSignedInUser() {
  try {
    return getCurrentUser()
  } catch {
    return null
  }
}

async function loadRegister() {
  const [assets, categories, departments] = await Promise.all([
    apiFetch('/equipment'),
    apiFetch('/equipmentcategory'),
    apiFetch('/department'),
  ])
  return { assets, categories, departments }
}

/**
 * Equipment register for Administrators (own department) and SuperAdmins (all departments).
 * Data comes from the API; nothing is deleted, only archived.
 */
function ManageEquipment({ Layout, setPath, basePath, equipmentId }) {
  const user = readSignedInUser()
  const canChooseDepartment = user?.role === 'SuperAdmin'

  const [data, setData] = useState({ assets: [], categories: [], departments: [] })
  const [loadState, setLoadState] = useState(() => (getApiToken() ? 'loading' : 'signed-out'))
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All status')
  const [categoryFilter, setCategoryFilter] = useState('All categories')
  const [departmentFilter, setDepartmentFilter] = useState('All departments')
  const [pageMode, setMode] = useState('list') // list | add | edit | saved
  // Each item has its own address (/admin/equipment/12), so Back, bookmarks and links work.
  const selectedId = equipmentId ? Number(equipmentId) : null
  const mode = selectedId ? (pageMode === 'edit' ? 'edit' : 'detail') : pageMode === 'edit' ? 'list' : pageMode
  const go = (path) => { window.history.pushState({}, '', path); setPath(path) }
  const [addTab, setAddTab] = useState('single') // single | bulk | import
  const [details, setDetails] = useState(emptyDetails())
  const [serials, setSerials] = useState(['', '', '', '', ''])
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [justSaved, setJustSaved] = useState([])
  const [history, setHistory] = useState([])
  const [assetRequests, setAssetRequests] = useState([])
  const [assetInspections, setAssetInspections] = useState([])
  const [detailVersion, setDetailVersion] = useState(0)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!getApiToken()) return undefined
    let cancelled = false
    loadRegister()
      .then((result) => {
        if (cancelled) return
        setData(result)
        setLoadState('ready')
      })
      .catch((error) => {
        if (cancelled) return
        setLoadError(error.message)
        setLoadState(error.status === 401 ? 'signed-out' : 'error')
      })
    return () => { cancelled = true }
  }, [])

  // Preview of the next asset code (what the QR label will hold) while adding equipment.
  const previewKey = mode === 'add' && addTab !== 'import' && details.assetDate && (details.departmentId || !canChooseDepartment)
    ? `${details.departmentId || 0}|${details.assetDate}`
    : ''
  const [codePreview, setCodePreview] = useState({ key: '', value: null })
  useEffect(() => {
    if (!previewKey) return undefined
    let cancelled = false
    const [departmentId, assetDate] = previewKey.split('|')
    apiFetch(`/equipment/next-code?departmentId=${departmentId}&assetDate=${assetDate}`)
      .then((value) => { if (!cancelled) setCodePreview({ key: previewKey, value }) })
      .catch(() => { if (!cancelled) setCodePreview({ key: previewKey, value: null }) })
    return () => { cancelled = true }
  }, [previewKey])
  const nextCode = codePreview.key === previewKey ? codePreview.value : null

  const { assets, categories, departments } = data
  const selected = assets.find((asset) => asset.equipmentId === selectedId)
  const ownDepartment = departments.find((department) => department.code === user?.department)
  const activeAssets = assets.filter((asset) => !asset.isArchived)
  // Rooms already used by the chosen department's equipment; a new room is typed once and offered from then on.
  const locationDepartmentId = canChooseDepartment ? Number(details.departmentId) : ownDepartment?.departmentId
  const locationOptions = useMemo(
    () => [...new Set(assets.filter((asset) => asset.departmentId === locationDepartmentId && asset.location).map((asset) => asset.location))].sort(),
    [assets, locationDepartmentId],
  )

  useEffect(() => {
    if (!selectedId) return undefined
    let cancelled = false
    Promise.all([
      apiFetch(`/equipment/${selectedId}/history`),
      apiFetch(`/maintenance?equipmentId=${selectedId}`).catch(() => []),
      apiFetch(`/inspections?equipmentId=${selectedId}`).catch(() => []),
    ])
      .then(([activity, requests, inspections]) => {
        if (cancelled) return
        setHistory(activity)
        setAssetRequests(requests)
        setAssetInspections(inspections)
      })
      .catch(() => { if (!cancelled) setHistory(null) }) // shown as "could not load"
    return () => { cancelled = true }
  }, [selectedId, detailVersion])

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase()
    return assets.filter((asset) => {
      const matchesText = !query || [asset.assetCode, asset.equipmentName, asset.brand, asset.model, asset.serialNumber,
        asset.categoryName, asset.location, asset.deliveryReference, asset.staffAssetTag]
        .some((value) => value?.toLowerCase().includes(query))
      const matchesCategory = categoryFilter === 'All categories' || asset.categoryName === categoryFilter
      const matchesDepartment = departmentFilter === 'All departments' || asset.departmentCode === departmentFilter
      if (statusFilter === 'Archived') return matchesText && matchesCategory && matchesDepartment && asset.isArchived
      return matchesText && matchesCategory && matchesDepartment && !asset.isArchived
        && (statusFilter === 'All status' || asset.availabilityStatus === statusFilter)
    })
  }, [assets, search, statusFilter, categoryFilter, departmentFilter])

  const refresh = async () => setData(await loadRegister())

  const openDetail = (asset) => {
    setMode('list')
    setNotice('')
    setFormError('')
    setHistory([])
    setAssetRequests([])
    setAssetInspections([])
    go(`${basePath}/equipment/${asset.equipmentId}`)
  }

  const startAdd = (tab = 'single') => {
    setDetails(emptyDetails(canChooseDepartment ? '' : ownDepartment?.departmentId ?? ''))
    setSerials(['', '', '', '', ''])
    setAddTab(tab)
    setFormError('')
    setMode('add')
  }

  const startEdit = (asset) => {
    setDetails(detailsFromDto(asset))
    setFormError('')
    setMode('edit')
  }

  const runSave = async (request) => {
    setSaving(true)
    setFormError('')
    try {
      const result = await request()
      await refresh()
      return result
    } catch (error) {
      setFormError(error.message)
      return null
    } finally {
      setSaving(false)
    }
  }

  const finishCreate = (created) => {
    if (!created) return
    setJustSaved(Array.isArray(created) ? created : [created])
    setMode('saved')
  }

  const submitSingle = async (event) => {
    event.preventDefault()
    finishCreate(await runSave(() => apiFetch('/equipment', { method: 'POST', body: toInput(details) })))
  }

  const submitBulk = async (event) => {
    event.preventDefault()
    if (findRepeatedSerials(serials).size) {
      setFormError('Some serial numbers are entered more than once. Fix the rows marked Duplicate.')
      return
    }
    const body = { details: { ...toInput(details), serialNumber: null }, serialNumbers: serials.map((serial) => serial.trim() || null) }
    finishCreate(await runSave(() => apiFetch('/equipment/bulk', { method: 'POST', body })))
  }

  const saveImport = async (items) => {
    finishCreate(await runSave(() => apiFetch('/equipment/import', { method: 'POST', body: { items } })))
  }

  const submitEdit = async (event) => {
    event.preventDefault()
    const updated = await runSave(() => apiFetch(`/equipment/${selectedId}`, { method: 'PUT', body: toInput(details) }))
    if (updated) {
      setNotice('Changes saved.')
      setMode('list')
      setDetailVersion((version) => version + 1)
    }
  }

  const setArchived = async (archived) => {
    setConfirmArchive(false)
    try {
      await apiFetch(`/equipment/${selectedId}/${archived ? 'archive' : 'restore'}`, { method: 'PATCH' })
      await refresh()
      setDetailVersion((version) => version + 1)
      setNotice(archived ? 'Equipment archived. Find it under the Archived filter.' : 'Equipment restored to the active register.')
    } catch (error) {
      setNotice('')
      setFormError(error.message)
    }
  }

  const printLabels = async (list) => {
    try {
      await printAssetLabels(list)
    } catch (error) {
      setFormError(error.message)
    }
  }


  if (loadState !== 'ready') {
    return (
      <Layout setPath={setPath} active="equipment" title="Equipment Inventory">
        <section className="admin-panel">
          {loadState === 'loading' && <p className="form-note" role="status">Loading equipment…</p>}
          {loadState === 'signed-out' && (
            <div className="info-callout">
              <strong>Your session has ended.</strong> Sign in again to manage equipment. {loadError}
            </div>
          )}
          {loadState === 'error' && <p className="save-error" role="alert">{loadError}</p>}
        </section>
      </Layout>
    )
  }

  const unitsTotal = addTab === 'bulk' ? serials.length : 1
  const backToList = () => {
    setMode('list')
    setNotice('')
    setFormError('')
    if (selectedId) go(`${basePath}/equipment`)
  }
  const header = {
    list: {
      title: 'Equipment Inventory',
      subtitle: canChooseDepartment ? 'Equipment across all departments' : `${ownDepartment?.code || 'Your department'} equipment`,
    },
    add: { title: 'Add Equipment', subtitle: 'One item, a bulk delivery of the same model, or a spreadsheet', onBack: backToList },
    saved: {
      title: `${justSaved.length} equipment item${justSaved.length === 1 ? '' : 's'} saved`,
      subtitle: 'Print the QR labels and stick one on each unit',
      onBack: backToList,
    },
    edit: { title: `Edit ${selected?.equipmentName || 'equipment'}`, subtitle: selected?.assetCode, onBack: () => setMode('list') },
    detail: { title: selected?.equipmentName || 'Equipment details', subtitle: selected ? `${selected.assetCode} · ${selected.categoryName}` : '', onBack: backToList },
  }[mode]

  return (
    <Layout
      setPath={setPath}
      active="equipment"
      title={header.title}
      subtitle={header.subtitle}
      onBack={header.onBack}
      // Registering equipment is the department Administrator's job; the SuperAdmin oversees.
      actions={mode === 'list' && !canChooseDepartment && (
        <>
          <button className="secondary-action" onClick={() => startAdd('import')}>Import file</button>
          <button className="secondary-action" onClick={() => startAdd('bulk')}>Receive bulk delivery</button>
          <button className="primary-action" onClick={() => startAdd('single')}>Add equipment</button>
        </>
      )}
    >
      {mode === 'list' && (
        <>
          <div className="inventory-summary">
            <article><span>Total Equipment</span><strong>{activeAssets.length}</strong><small>Active registered equipment</small></article>
            <article><span>Available</span><strong>{activeAssets.filter((asset) => asset.availabilityStatus === 'Available').length}</strong><small>Ready for use</small></article>
            <article><span>Under Maintenance</span><strong>{activeAssets.filter((asset) => asset.availabilityStatus === 'Under Maintenance').length}</strong><small>Currently being serviced</small></article>
            <article><span>Out of Service</span><strong>{activeAssets.filter((asset) => asset.availabilityStatus === 'Out of Service').length}</strong><small>Not available</small></article>
          </div>
          <section className="admin-panel asset-inventory-panel">
            {notice && <p className="save-message" role="status">{notice}</p>}
            {formError && <p className="save-error" role="alert">{formError}</p>}
            <div className="table-toolbar">
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search code, name, serial, PO no..." aria-label="Search equipment" />
              {canChooseDepartment && (
                <select value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} aria-label="Filter by department">
                  <option>All departments</option>
                  {departments.map((department) => <option key={department.departmentId} value={department.code}>{department.code} — {department.name}</option>)}
                </select>
              )}
              <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} aria-label="Filter by category">
                <option>All categories</option>
                {categories.map((category) => <option key={category.categoryId}>{category.categoryName}</option>)}
              </select>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status">
                <option>All status</option>
                {statuses.map((status) => <option key={status}>{status}</option>)}
                <option>Archived</option>
              </select>
            </div>
            <div className="data-table">
              <table>
                <thead><tr><th>EQUIPMENT CODE</th><th>EQUIPMENT</th><th>CATEGORY</th>{canChooseDepartment && <th>DEPT</th>}<th>LOCATION</th><th>RECEIVED</th><th>WARRANTY</th><th>STATUS</th><th></th></tr></thead>
                <tbody>{visible.map((asset) => (
                  <tr key={asset.equipmentId}>
                    <td>{asset.assetCode}</td>
                    <td><button className="table-action asset-name" onClick={() => openDetail(asset)}>{asset.equipmentName}</button><br /><small>{[asset.brand, asset.model].filter(Boolean).join(' ')}</small></td>
                    <td><span className="category-tag">{asset.categoryName}</span></td>
                    {canChooseDepartment && <td>{asset.departmentCode}</td>}
                    <td>{asset.location || '—'}</td>
                    <td>{formatDate(asset.assetDate)}</td>
                    <td>{asset.warrantyExpiry ? formatDate(asset.warrantyExpiry) : 'Not recorded'}</td>
                    <td><span className={`status-badge ${statusBadgeClass(asset)}`}>{asset.isArchived ? 'Archived' : asset.availabilityStatus}</span></td>
                    <td><button className="table-action" onClick={() => openDetail(asset)}>View</button></td>
                  </tr>
                ))}</tbody>
              </table>
              {!visible.length && <div className="empty-state">{assets.length ? 'No equipment matches your search.' : canChooseDepartment ? 'No equipment registered yet. Department Administrators register their equipment.' : 'No equipment registered yet. Use Add equipment or Receive bulk delivery.'}</div>}
            </div>
            <div className="table-footer"><span>Showing {visible.length} of {statusFilter === 'Archived' ? assets.length - activeAssets.length : activeAssets.length} equipment</span></div>
          </section>
        </>
      )}

      {mode === 'add' && (
        <section className="admin-panel">
          <div className="status-tabs" role="tablist" aria-label="How to add equipment">
            {[['single', 'Single item'], ['bulk', 'Bulk delivery (same model)'], ['import', 'Import file']].map(([tab, label]) => (
              <button key={tab} type="button" role="tab" aria-selected={addTab === tab} className={addTab === tab ? 'active' : ''} onClick={() => { setAddTab(tab); setFormError('') }}>{label}</button>
            ))}
          </div>
          {formError && <p className="save-error" role="alert">{formError}</p>}

          {addTab === 'import' ? (
            <ImportEquipment
              categories={categories}
              departments={departments}
              canChooseDepartment={canChooseDepartment}
              saving={saving}
              onSave={saveImport}
              onCancel={() => setMode('list')}
            />
          ) : (
            <form className="admin-form" onSubmit={addTab === 'bulk' ? submitBulk : submitSingle}>
              <AssetDetailsFields
                value={details}
                onChange={setDetails}
                categories={categories}
                departments={departments}
                canChooseDepartment={canChooseDepartment}
                ownDepartment={ownDepartment}
                locationOptions={locationOptions}
                showSerial={addTab === 'single'}
                bulk={addTab === 'bulk'}
                assetCodeText={addTab === 'single'
                  ? nextCode ? `${formatAssetCode(nextCode)} (assigned when you save)` : 'Select department and date received'
                  : undefined}
              />
              {addTab === 'bulk' && <BulkUnits serials={serials} onChange={setSerials} unitCost={details.acquisitionCost} nextCode={nextCode} />}
              <div className="form-actions">
                <button type="button" className="secondary-action" onClick={() => setMode('list')}>Cancel</button>
                <button className="primary-action" type="submit" disabled={saving}>
                  {saving ? 'Saving…' : unitsTotal > 1 ? `Save ${unitsTotal} units` : 'Save equipment'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {mode === 'saved' && (
        <section className="admin-panel">
          <div className="info-callout success-callout">
            Equipment codes {justSaved[0]?.assetCode}{justSaved.length > 1 ? ` to ${justSaved[justSaved.length - 1].assetCode}` : ''} were assigned.
            Print the QR labels and stick one on each unit so staff can scan them.
          </div>
          {formError && <p className="save-error" role="alert">{formError}</p>}
          <div className="action-row">
            <button className="primary-action" onClick={() => printLabels(justSaved)}>Print {justSaved.length} QR label{justSaved.length === 1 ? '' : 's'}</button>
            <button className="secondary-action" onClick={() => startAdd(addTab)}>Add more</button>
            <button className="secondary-action" onClick={() => setMode('list')}>Back to Equipment List</button>
          </div>
          <div className="data-table">
            <table>
              <thead><tr><th>EQUIPMENT CODE</th><th>EQUIPMENT</th><th>MANUFACTURER SERIAL NO.</th><th>LOCATION</th></tr></thead>
              <tbody>{justSaved.map((asset) => (
                <tr key={asset.equipmentId}><td>{asset.assetCode}</td><td>{asset.equipmentName}</td><td>{asset.serialNumber || 'Add later'}</td><td>{asset.location || '—'}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}

      {mode === 'edit' && selected && (
        <section className="admin-panel">
          {formError && <p className="save-error" role="alert">{formError}</p>}
          <form className="admin-form" onSubmit={submitEdit}>
            <AssetDetailsFields
              value={details}
              onChange={setDetails}
              categories={categories}
              departments={departments}
              canChooseDepartment={canChooseDepartment}
              ownDepartment={ownDepartment}
              locationOptions={locationOptions}
              showSerial
              assetCodeText={selected.assetCode}
            />
            <div className="form-actions">
              <button type="button" className="secondary-action" onClick={() => setMode('list')}>Cancel</button>
              <button className="primary-action" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
            </div>
          </form>
        </section>
      )}

      {mode === 'detail' && !selected && <section className="admin-panel"><div className="empty-state">That equipment is not in your register.</div></section>}
      {mode === 'detail' && selected && (
        <div className="two-column-layout">
          <section className="admin-panel">
            {notice && <p className="save-message" role="status">{notice}</p>}
            {formError && <p className="save-error" role="alert">{formError}</p>}
            <div className="detail-pairs">
              <div><span>Equipment code</span><strong>{selected.assetCode}</strong></div>
              <div><span>Status</span><strong>{selected.isArchived ? `Archived (${selected.availabilityStatus})` : selected.availabilityStatus}</strong></div>
              <div><span>Category</span><strong>{selected.categoryName}</strong></div>
              <div><span>Condition</span><strong>{selected.condition}</strong></div>
              <div><span>Brand / model</span><strong>{[selected.brand, selected.model].filter(Boolean).join(' ') || 'Not recorded'}</strong></div>
              <div><span>Manufacturer serial no.</span><strong>{selected.serialNumber || 'Not recorded'}</strong></div>
              <div><span>Department</span><strong>{selected.departmentCode}</strong></div>
              <div><span>Location</span><strong>{selected.location || 'Not recorded'}</strong></div>
              <div><span>Date received</span><strong>{formatDate(selected.assetDate)}</strong></div>
              <div><span>Acquisition cost</span><strong>{formatPeso(selected.acquisitionCost)}</strong></div>
              <div><span>Delivery receipt / PO no.</span><strong>{selected.deliveryReference || 'Not recorded'}</strong></div>
              <div><span>Staff equipment tag</span><strong>{selected.staffAssetTag || 'Not recorded'}</strong></div>
              <div><span>Useful life</span><strong>{selected.usefulLifeYears ? `${selected.usefulLifeYears} years` : 'Not recorded'}</strong></div>
              <div><span>Residual value</span><strong>{selected.residualValue != null ? formatPeso(selected.residualValue) : 'Not recorded'}</strong></div>
            </div>
            <div className="action-row">
              {selected.isArchived ? (
                <button className="secondary-action" onClick={() => setArchived(false)}>Restore equipment</button>
              ) : (
                <>
                  <button className="primary-action" onClick={() => startEdit(selected)}>Edit equipment</button>
                  <button className="secondary-action" onClick={() => printLabels([selected])}>Print QR label</button>
                  <button className="secondary-action" onClick={() => setConfirmArchive(true)}>Archive equipment</button>
                </>
              )}
            </div>
          </section>
          <section className="admin-panel">
            <div className="form-section-title">Warranty</div>
            <div className="detail-pairs single">
              <div><span>Warranty expiry</span><strong>{selected.warrantyExpiry ? formatDate(selected.warrantyExpiry) : 'Not recorded'}</strong></div>
              <div><span>Coverage</span><strong>{selected.warrantyCoverage || 'Not recorded'}</strong></div>
            </div>
            <hr className="admin-rule" />
            <div className="form-section-title">History</div>
            {history === null && <p className="form-note">Could not load the history.</p>}
            {history?.length === 0 && <p className="form-note">No history yet.</p>}
            {history?.map((entry, index) => (
              <div className="linked-ticket" key={index}>
                <strong>{entry.activityType}</strong>
                <span>{entry.activityDescription}<br /><small>{entry.performedBy || 'System'} · {new Date(entry.activityAt).toLocaleString()}</small></span>
              </div>
            ))}
            <hr className="admin-rule" />
            <div className="form-section-title">Maintenance requests</div>
            {assetRequests.map((ticket) => (
              <div className="linked-ticket" key={ticket.requestId}>
                <strong>{ticket.requestCode}</strong><span>{ticket.issueCategory} · {ticket.severity} · {ticket.requestStatus}</span>
                <button className="table-action" onClick={() => go(`${basePath}/maintenance/${ticket.requestId}`)}>View</button>
              </div>
            ))}
            {!assetRequests.length && <p className="form-note">No maintenance requests for this equipment.</p>}
            <hr className="admin-rule" />
            <div className="form-section-title">Inspections</div>
            {assetInspections.map((inspection) => (
              <div className="linked-ticket" key={inspection.inspectionId}>
                <strong>{inspection.outcome}</strong><span>{new Date(inspection.inspectedAt).toLocaleDateString()} · {inspection.inspector || 'Unknown'}{inspection.conditionFound ? ` · ${inspection.conditionFound}` : ''}</span>
                <button className="table-action" onClick={() => go(`${basePath}/inspections?inspection=${inspection.inspectionId}`)}>View</button>
              </div>
            ))}
            {!assetInspections.length && <p className="form-note">No inspection results for this equipment.</p>}
          </section>
        </div>
      )}

      {confirmArchive && selected && (
        <div className="modal-scrim" role="presentation" onMouseDown={() => setConfirmArchive(false)}>
          <section className="admin-dialog" role="dialog" aria-modal="true" aria-labelledby="archive-asset-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="dialog-heading">
              <div><h2 id="archive-asset-title">Archive this equipment?</h2><p>{selected.equipmentName} · {selected.assetCode}</p></div>
              <button className="dialog-close" data-dialog-close onClick={() => setConfirmArchive(false)} aria-label="Close">×</button>
            </div>
            <div className="info-callout"><strong>Nothing is deleted.</strong> The equipment leaves the active register and keeps its full history. Find it under the Archived filter and restore it at any time.</div>
            <div className="form-actions">
              <button className="secondary-action" onClick={() => setConfirmArchive(false)}>Cancel</button>
              <button className="primary-action" onClick={() => setArchived(true)}>Archive equipment</button>
            </div>
          </section>
        </div>
      )}
    </Layout>
  )
}

export default ManageEquipment
