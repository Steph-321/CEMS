import { useMemo, useState } from 'react'
import SuperAdminLayout from './superAdminLayout.jsx'
import { initialTickets } from './adminData.jsx'
import { readEquipment, saveEquipment } from './assetData.js'
import { readDepartments } from './departmentData.js'

const emptyAsset = {
  id: '', name: '', category: 'Computer Equipment', department: '', location: '', condition: '',
  status: 'Available', date: new Date().toISOString().slice(0, 10), cost: '',
  model: '', serial: '', warranty: '', warrantyExpiry: '', acquisitionDate: '',
  usefulLifeYears: '', residualValue: '', depreciationMethod: '',
}

function ManageEquipment({ setPath }) {
  const [assets, setAssets] = useState(readEquipment)
  const [departments] = useState(readDepartments)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All status')
  const [mode, setMode] = useState('list')
  const [selectedId, setSelectedId] = useState(null)
  const [draft, setDraft] = useState(emptyAsset)
  const [showArchive, setShowArchive] = useState(false)
  const [saveError, setSaveError] = useState('')

  const selected = assets.find((asset) => asset.id === selectedId)
  const activeAssets = assets.filter((asset) => !asset.archived)
  const visible = useMemo(() => assets.filter((asset) => {
    const matchesText = `${asset.id} ${asset.name} ${asset.category} ${asset.location}`.toLowerCase().includes(search.toLowerCase())
    if (statusFilter === 'Archived') return matchesText && asset.archived
    return matchesText && !asset.archived && (statusFilter === 'All status' || asset.status === statusFilter)
  }), [assets, search, statusFilter])

  const startAdd = () => {
    setSaveError('')
    setDraft({ ...emptyAsset, id: `AST-${String(assets.length + 1).padStart(3, '0')}` })
    setMode('add')
  }

  const startEdit = (asset) => {
    setSaveError('')
    setSelectedId(asset.id)
    setDraft({ ...asset })
    setMode('edit')
  }

  const saveAsset = (event) => {
    event.preventDefault()
    const nextAssets = mode === 'add'
      ? [...assets, draft]
      : assets.map((asset) => asset.id === selectedId ? draft : asset)

    try {
      saveEquipment(nextAssets)
      setAssets(nextAssets)
      setSelectedId(draft.id)
      setMode('detail')
      setSaveError('')
    } catch (error) {
      console.error('Unable to save equipment.', error)
      setSaveError('Could not save this asset. Please try again.')
    }
  }

  // Assets are never deleted: archiving hides them from the active list and can be undone.
  const setArchived = (asset, archived) => {
    const nextAssets = assets.map((item) => item.id === asset.id
      ? { ...item, archived, archivedAt: archived ? new Date().toISOString() : null }
      : item)
    try {
      saveEquipment(nextAssets)
      setAssets(nextAssets)
      setSaveError('')
    } catch (error) {
      console.error('Unable to update archive status.', error)
      setSaveError(`Could not ${archived ? 'archive' : 'restore'} this asset. Please try again.`)
    }
    setShowArchive(false)
  }

  return (
    <SuperAdminLayout setPath={setPath} active="equipment" title={mode === 'list' ? 'Asset Inventory' : mode === 'detail' ? 'Asset Details' : `${mode === 'add' ? 'Add' : 'Edit'} Equipment`}>
      {mode === 'list' && (
        <>
          <div className="inventory-summary">
            <article><span>Total Assets</span><strong>{activeAssets.length}</strong><small>Active registered equipment</small></article>
            <article><span>Available</span><strong>{activeAssets.filter((asset) => asset.status === 'Available').length}</strong><small>Ready for use</small></article>
            <article><span>Under Maintenance</span><strong>{activeAssets.filter((asset) => asset.status === 'Under Maintenance').length}</strong><small>Currently being serviced</small></article>
            <article><span>Out of Service</span><strong>{activeAssets.filter((asset) => asset.status === 'Out of Service').length}</strong><small>Not available</small></article>
          </div>
          <section className="admin-panel asset-inventory-panel">
            <div className="page-toolbar">
              <div><h2>Asset List</h2><p>Manage and view all equipment and assets in the system</p></div>
              <button className="primary-action" onClick={startAdd}>Add New Equipment</button>
            </div>
            <div className="table-toolbar">
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search assets..." />
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option>All status</option><option>Available</option><option>Under Maintenance</option><option>Out of Service</option><option>Archived</option>
              </select>
            </div>
            <div className="data-table">
              <table>
                <thead><tr><th>ASSET ID</th><th>ASSET NAME</th><th>CATEGORY</th><th>ADDED ASSET DATE</th><th>LOCATION</th><th>WARRANTY EXPIRY</th><th>STATUS</th><th></th></tr></thead>
                <tbody>{visible.map((asset) => (
                  <tr key={asset.id}>
                    <td>{asset.id}</td><td><button className="table-action asset-name" onClick={() => { setSelectedId(asset.id); setMode('detail') }}>{asset.name}</button></td>
                    <td><span className="category-tag">{asset.category}</span></td><td>{asset.date}</td><td>{asset.location}</td><td>{asset.warrantyExpiry || 'Not recorded'}</td>
                    <td><span className={`status-badge ${asset.status === 'Available' ? 'available' : asset.status === 'Under Maintenance' ? 'maintenance' : 'inspection'}`}>{asset.status}</span></td>
                    <td><button className="table-action" onClick={() => { setSelectedId(asset.id); setMode('detail') }}>View</button></td>
                  </tr>
                ))}</tbody>
              </table>
              {!visible.length && <div className="empty-state">No assets match your search.</div>}
            </div>
          </section>
        </>
      )}

      {(mode === 'add' || mode === 'edit') && (
        <section className="admin-panel">
          <div className="page-toolbar"><div><h2>{mode === 'add' ? 'Add Equipment' : 'Edit Equipment'}</h2><p>Asset Inventory / {draft.name || draft.id}</p></div><button className="secondary-action" onClick={() => setMode(selected ? 'detail' : 'list')}>← Back</button></div>
          <form className="admin-form" onSubmit={saveAsset}>
            <div className="form-section-title">{mode === 'add' ? 'Equipment information' : 'Asset information'}</div>
            <div className="admin-form-grid">
              <label>Draft asset ID <input value={draft.id} onChange={(event) => setDraft({ ...draft, id: event.target.value })} required /></label>
              <label>Equipment name * <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} required /></label>
              <label>Category * <select value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })}><option>Computer Equipment</option><option>Networking Equipment</option><option>Presentation Equipment</option><option>Printing Equipment</option><option>Storage Device</option></select></label>
              <label>Asset date * <input type="date" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} required /></label>
              <label>Department * <select value={draft.department} onChange={(event) => setDraft({ ...draft, department: event.target.value })} required><option value="">Select department</option>{departments.map(({ code, name }) => <option key={code} value={code}>{code} — {name}</option>)}</select></label>
              <label>Location * <select value={draft.location} onChange={(event) => setDraft({ ...draft, location: event.target.value })} required><option value="">Select location</option><option>BSIT Department / Faculty</option><option>Computer Laboratory 1</option><option>Computer Laboratory 2</option><option>Computer Laboratory 3</option><option>Office</option></select></label>
              <label>Condition * <select value={draft.condition} onChange={(event) => setDraft({ ...draft, condition: event.target.value })} required><option value="">Select condition</option><option>Good / Working</option><option>Fair</option><option>Needs Repair</option></select></label>
              <label>Original cost (₱) * <input type="number" min="0" value={draft.cost} onChange={(event) => setDraft({ ...draft, cost: event.target.value })} required /></label>
              <label>Acquisition date <input type="date" value={draft.acquisitionDate || ''} onChange={(event) => setDraft({ ...draft, acquisitionDate: event.target.value })} /></label>
              <label>Useful life (years) <input type="number" min="1" step="1" value={draft.usefulLifeYears || ''} onChange={(event) => setDraft({ ...draft, usefulLifeYears: event.target.value })} /></label>
              <label>Residual value (₱) <input type="number" min="0" value={draft.residualValue || ''} onChange={(event) => setDraft({ ...draft, residualValue: event.target.value })} /></label>
              <label>Depreciation method <select value={draft.depreciationMethod || ''} onChange={(event) => setDraft({ ...draft, depreciationMethod: event.target.value })}><option value="">Not selected</option><option>Straight-line</option><option>Declining balance</option><option>Units of production</option></select></label>
              <label>Availability status <select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}><option>Available</option><option>Under Maintenance</option><option>Out of Service</option></select></label>
              <label>Model (optional) <input value={draft.model || ''} onChange={(event) => setDraft({ ...draft, model: event.target.value })} /></label>
              <label>Serial number (optional) <input value={draft.serial || ''} onChange={(event) => setDraft({ ...draft, serial: event.target.value })} /></label>
              <label>Warranty expiry (if covered) <input type="date" value={draft.warrantyExpiry || ''} onChange={(event) => setDraft({ ...draft, warrantyExpiry: event.target.value })} /></label>
              <label>Warranty coverage <select value={draft.warranty || ''} onChange={(event) => setDraft({ ...draft, warranty: event.target.value })}><option value="">Select coverage / No warranty / Unknown</option><option>1 year</option><option>2 years</option><option>No warranty</option><option>Unknown</option></select></label>
            </div>
            <p className="form-note">Depreciation details are optional until verified. Financial calculations are not made by this form.</p>
            {saveError && <p className="save-error" role="alert">{saveError}</p>}
            <div className="form-actions"><button type="button" className="secondary-action" onClick={() => setMode(selected ? 'detail' : 'list')}>Cancel</button><button className="primary-action" type="submit">{mode === 'add' ? 'Save Equipment' : 'Save Changes'}</button></div>
          </form>
        </section>
      )}

      {mode === 'detail' && selected && (
        <div className="two-column-layout">
          <section className="admin-panel">
            <div className="page-toolbar"><div><h2>{selected.name}</h2><p>Asset Inventory / Staff asset reference / {selected.id}</p></div><button className="secondary-action" onClick={() => setMode('list')}>← Back</button></div>
            <div className="detail-pairs">
              <div><span>Staff asset tag</span><strong>{selected.id}</strong></div><div><span>Category</span><strong>{selected.category}</strong></div>
              <div><span>Department</span><strong>{selected.department || 'Not assigned'}</strong></div><div><span>Location</span><strong>{selected.location}</strong></div><div><span>Recorded condition</span><strong>{selected.condition}</strong></div>
              <div><span>Model</span><strong>{selected.model || 'Not recorded'}</strong></div><div><span>Serial number</span><strong>{selected.serial || 'Not recorded'}</strong></div>
              <div><span>Acquisition cost</span><strong>₱{Number(selected.cost).toLocaleString()}</strong></div><div><span>Availability</span><strong>{selected.status}</strong></div>
              <div><span>Acquisition date</span><strong>{selected.acquisitionDate || 'Not recorded'}</strong></div><div><span>Useful life</span><strong>{selected.usefulLifeYears ? `${selected.usefulLifeYears} years` : 'Not recorded'}</strong></div>
              <div><span>Residual value</span><strong>{selected.residualValue !== '' && selected.residualValue != null ? `₱${Number(selected.residualValue).toLocaleString()}` : 'Not recorded'}</strong></div><div><span>Depreciation method</span><strong>{selected.depreciationMethod || 'Not recorded'}</strong></div>
            </div>
            {saveError && <p className="save-error" role="alert">{saveError}</p>}
            <div className="action-row">{selected.archived
              ? <button className="secondary-action" onClick={() => setArchived(selected, false)}>Restore Asset</button>
              : <><button className="primary-action" onClick={() => startEdit(selected)}>Edit Asset</button><button className="secondary-action" onClick={() => setShowArchive(true)}>Archive Asset</button></>}</div>
          </section>
          <section className="admin-panel"><div className="form-section-title">Warranty record</div><div className="detail-pairs single"><div><span>Warranty expiry</span><strong>{selected.warrantyExpiry || 'Not supplied'}</strong></div><div><span>Warranty status</span><strong>{selected.warranty || 'Not established'}</strong></div></div><hr className="admin-rule" /><div className="form-section-title">Existing maintenance history</div>{initialTickets.filter((ticket) => ticket.assetId === selected.id).length ? initialTickets.filter((ticket) => ticket.assetId === selected.id).map((ticket) => <div className="linked-ticket" key={ticket.id}><strong>{ticket.id}</strong><span>{ticket.issue} · {ticket.severity}</span><button className="table-action" onClick={() => setPath('/superadmin/maintenance')}>View Ticket</button></div>) : <p className="form-note">No linked maintenance requests.</p>}</section>
        </div>
      )}

      {showArchive && selected && (
        <div className="modal-scrim" role="presentation" onMouseDown={() => setShowArchive(false)}>
          <section className="admin-dialog" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <div className="dialog-heading"><div><h2>Archive this asset?</h2><p>{selected.name} · {selected.id}</p></div><button className="dialog-close" onClick={() => setShowArchive(false)}>×</button></div>
            <div className="info-callout"><strong>Nothing is deleted.</strong> The asset is moved out of the active inventory and kept with its maintenance history. Find it under the Archived filter and restore it at any time.</div>
            <div className="form-actions"><button className="secondary-action" onClick={() => setShowArchive(false)}>Cancel</button><button className="primary-action" onClick={() => setArchived(selected, true)}>Archive Asset</button></div>
          </section>
        </div>
      )}
    </SuperAdminLayout>
  )
}

export default ManageEquipment
