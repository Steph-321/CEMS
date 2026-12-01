import { useMemo, useState } from 'react'
import SuperAdminLayout from './superAdminLayout.jsx'
import { readDepartments, saveDepartments } from './departmentData.js'
import { readUsers } from './userData.js'

function nextId(departments) {
  const nums = departments
    .map((d) => parseInt(d.id.replace('DEPT-', ''), 10))
    .filter((n) => !isNaN(n))
  return `DEPT-${String(Math.max(0, ...nums) + 1).padStart(3, '0')}`
}

const emptyDraft = { id: '', code: '', name: '', head: '', email: '', status: 'Active' }

function Departments({ setPath }) {
  const [departments, setDepartments] = useState(readDepartments)
  const departmentHeadOptions = useMemo(() => readUsers()
    .filter((user) => user.role === 'Administrator')
    .sort((first, second) => first.name.localeCompare(second.name)), [])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All Status')
  const [mode, setMode] = useState('list') // 'list' | 'detail' | 'add' | 'edit'
  const [selectedId, setSelectedId] = useState(null)
  const [draft, setDraft] = useState(emptyDraft)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [actionError, setActionError] = useState('')

  const selected = departments.find((d) => d.id === selectedId)
  const currentHeadUser = departmentHeadOptions.find((user) => user.name === draft.head)

  const visible = useMemo(() => departments.filter((d) => {
    const matchesText = `${d.id} ${d.code} ${d.name} ${d.head} ${d.email}`
      .toLowerCase()
      .includes(search.toLowerCase())
    return matchesText && (statusFilter === 'All Status' || d.status === statusFilter)
  }), [departments, search, statusFilter])

  const startAdd = () => {
    setDraft({ ...emptyDraft, id: nextId(departments) })
    setActionError('')
    setMode('add')
  }

  const startEdit = (dept) => {
    setSelectedId(dept.id)
    setDraft({ ...dept, head: dept.head === 'Not assigned' ? '' : dept.head })
    setActionError('')
    setMode('edit')
  }

  const viewDetail = (dept) => {
    setSelectedId(dept.id)
    setMode('detail')
  }

  const goBack = () => {
    setSelectedId(null)
    setMode('list')
    setActionError('')
  }

  const saveDraft = (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const code = String(form.get('code')).trim().toUpperCase()
    const name = String(form.get('name')).trim()
    const head = String(form.get('head')).trim()
    const email = String(form.get('email')).trim()
    const status = String(form.get('status'))

    // Code uniqueness check
    const duplicate = departments.find(
      (d) => d.code === code && d.id !== (mode === 'edit' ? selectedId : null),
    )
    if (duplicate) {
      setActionError(`Department code "${code}" is already in use by "${duplicate.name}".`)
      return
    }

    const updated = { ...draft, code, name, head, email, status }

    let next
    if (mode === 'add') {
      next = [...departments, updated]
      setSelectedId(updated.id)
    } else {
      next = departments.map((d) => (d.id === selectedId ? updated : d))
    }

    try {
      saveDepartments(next)
    } catch {
      setActionError('Could not save the department. Please try again.')
      return
    }
    setDepartments(next)
    setActionError('')
    setMode('detail')
  }

  // Records are never deleted: archiving only changes the status, and it can be restored.
  const setArchived = (dept, archived) => {
    const updated = archived
      ? { ...dept, status: 'Archived', statusBeforeArchive: dept.status, archivedAt: new Date().toISOString() }
      : { ...dept, status: dept.statusBeforeArchive || 'Active', archivedAt: null }
    const next = departments.map((d) => (d.id === dept.id ? updated : d))
    try {
      saveDepartments(next)
    } catch {
      setActionError(`Could not ${archived ? 'archive' : 'restore'} the department. Please try again.`)
      setConfirmArchive(false)
      return
    }
    setDepartments(next)
    setActionError('')
    setConfirmArchive(false)
  }

  const pageTitle = mode === 'list'
    ? 'Departments'
    : mode === 'add'
      ? 'Add Department'
      : mode === 'edit'
        ? 'Edit Department'
        : selected?.name || 'Department Details'

  return (
    <SuperAdminLayout setPath={setPath} active="departments" title={pageTitle}>

      {/* ── LIST ─────────────────────────────────────────────── */}
      {mode === 'list' && (
        <>
          <div className="page-toolbar">
            <div>
              <h2>Departments</h2>
              <p>Manage the colleges and departments across the campus.</p>
            </div>
            <button className="primary-action" onClick={startAdd}>＋ Add Department</button>
          </div>

          <div className="inventory-summary">
            <article>
              <span>Total Departments</span>
              <strong>{departments.length}</strong>
              <small>Registered colleges</small>
            </article>
            <article>
              <span>Active</span>
              <strong>{departments.filter((d) => d.status === 'Active').length}</strong>
              <small>Currently operational</small>
            </article>
            <article>
              <span>Inactive</span>
              <strong>{departments.filter((d) => d.status === 'Inactive').length}</strong>
              <small>Deactivated units</small>
            </article>
            <article>
              <span>Archived</span>
              <strong>{departments.filter((d) => d.status === 'Archived').length}</strong>
              <small>Kept for records</small>
            </article>
          </div>

          <section className="admin-panel departments-panel">
            <div className="user-filter-bar">
              <label>
                SEARCH
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by code, name, or department head..."
                />
              </label>
              <label>
                STATUS
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option>All Status</option>
                  <option>Active</option>
                  <option>Inactive</option>
                  <option>Archived</option>
                </select>
              </label>
              <button
                className="secondary-action"
                onClick={() => { setSearch(''); setStatusFilter('All Status') }}
              >
                ⟳ Reset Filters
              </button>
            </div>

            <div className="data-table">
              <table>
                <thead>
                  <tr>
                    <th>DEPT ID</th>
                    <th>CODE</th>
                    <th>DEPARTMENT NAME</th>
                    <th>DEPARTMENT HEAD</th>
                    <th>EMAIL</th>
                    <th>STATUS</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((dept) => (
                    <tr key={dept.id}>
                      <td>{dept.id}</td>
                      <td><strong>{dept.code}</strong></td>
                      <td>
                        <button
                          className="table-action asset-name department-name"
                          title={dept.name}
                          onClick={() => viewDetail(dept)}
                        >
                          {dept.name}
                        </button>
                      </td>
                      <td>
                        <span className="department-head" title={dept.head || 'Not assigned'}>
                          {dept.head || '—'}
                        </span>
                      </td>
                      <td>{dept.email || '—'}</td>
                      <td>
                        <span className={`status-badge ${dept.status === 'Active' ? 'user-active' : 'user-inactive'}`}>
                          {dept.status}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          {dept.status === 'Archived' ? (
                            <button
                              className="icon-button"
                              aria-label={`Restore ${dept.name}`}
                              title="Restore"
                              onClick={() => setArchived(dept, false)}
                            >
                              <RestoreIcon />
                            </button>
                          ) : (
                            <>
                              <button
                                className="icon-button"
                                aria-label={`Edit ${dept.name}`}
                                onClick={() => startEdit(dept)}
                              >
                                <EditIcon />
                              </button>
                              <button
                                className="icon-button danger"
                                aria-label={`Archive ${dept.name}`}
                                title="Archive"
                                onClick={() => { setSelectedId(dept.id); setConfirmArchive(true) }}
                              >
                                <ArchiveIcon />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!visible.length && (
                <div className="empty-state">No departments match your search.</div>
              )}
            </div>
            <div className="table-footer">
              <span>Showing 1 – {visible.length} of {departments.length} departments</span>
            </div>
          </section>
        </>
      )}

      {/* ── DETAIL ───────────────────────────────────────────── */}
      {mode === 'detail' && selected && (
        <section className="admin-panel">
          <div className="page-toolbar">
            <div>
              <h2>{selected.name}</h2>
              <p>Departments / {selected.code} · {selected.id}</p>
            </div>
            <div className="header-actions" style={{ gap: '0.5rem', display: 'flex' }}>
              <button className="secondary-action" onClick={goBack}>← Back</button>
              {selected.status !== 'Archived' && (
                <button className="primary-action" onClick={() => startEdit(selected)}>Edit</button>
              )}
            </div>
          </div>
          <div className="detail-pairs">
            <div><span>Department ID</span><strong>{selected.id}</strong></div>
            <div><span>Code</span><strong>{selected.code}</strong></div>
            <div><span>Full Name</span><strong>{selected.name}</strong></div>
            <div><span>Department Head</span><strong>{selected.head || 'Not assigned'}</strong></div>
            <div><span>Email</span><strong>{selected.email || 'Not recorded'}</strong></div>
            <div>
              <span>Status</span>
              <strong>
                <span className={`status-badge ${selected.status === 'Active' ? 'user-active' : 'user-inactive'}`}>
                  {selected.status}
                </span>
              </strong>
            </div>
          </div>
          {actionError && <p className="login-error" role="alert">{actionError}</p>}
          <div className="action-row">
            {selected.status === 'Archived' ? (
              <button className="secondary-action" onClick={() => setArchived(selected, false)}>
                Restore Department
              </button>
            ) : (
              <button className="secondary-action" onClick={() => setConfirmArchive(true)}>
                Archive Department
              </button>
            )}
          </div>
        </section>
      )}

      {/* ── ADD / EDIT ────────────────────────────────────────── */}
      {(mode === 'add' || mode === 'edit') && (
        <section className="admin-panel">
          <div className="page-toolbar">
            <div>
              <h2>{mode === 'add' ? 'Add Department' : 'Edit Department'}</h2>
              <p>Departments / {mode === 'add' ? 'New' : `${draft.code} · ${draft.id}`}</p>
            </div>
            <button
              className="secondary-action"
              onClick={() => mode === 'edit' && selected ? setMode('detail') : goBack()}
            >
              ← Back
            </button>
          </div>

          {actionError && <p className="login-error" role="alert">{actionError}</p>}

          <form className="admin-form" onSubmit={saveDraft}>
            <div className="admin-form-grid">
              <label>
                Department ID
                <input value={draft.id} readOnly tabIndex={-1} />
              </label>
              <label>
                Department Code *
                <input
                  name="code"
                  defaultValue={draft.code}
                  placeholder="e.g. COTE"
                  required
                  maxLength={20}
                  style={{ textTransform: 'uppercase' }}
                />
              </label>
              <label className="form-span-2">
                Full Department Name *
                <input
                  name="name"
                  defaultValue={draft.name}
                  placeholder="e.g. College of Technology and Engineering"
                  required
                  maxLength={150}
                />
              </label>
              <label>
                Department Head
                <select
                  name="head"
                  defaultValue={draft.head || ''}
                >
                  <option value="">Not assigned</option>
                  {draft.head && (!currentHeadUser || currentHeadUser.status !== 'Active') && (
                    <option value={draft.head}>{draft.head} (current assignment)</option>
                  )}
                  {departmentHeadOptions
                    .filter((user) => user.status === 'Active' || user.name !== draft.head)
                    .map((user) => (
                    <option key={user.id} value={user.name} disabled={user.status !== 'Active'}>
                      {user.name} — Administrator{user.department ? ` · ${user.department}` : ''}{user.status === 'Active' ? '' : ` · ${user.status}`}
                    </option>
                    ))}
                </select>
              </label>
              <label>
                Email Address
                <input
                  name="email"
                  type="email"
                  defaultValue={draft.email}
                  placeholder="e.g. dept@ctu.edu.ph"
                />
              </label>
              <label>
                Status *
                <select name="status" defaultValue={draft.status} required>
                  <option>Active</option>
                  <option>Inactive</option>
                </select>
              </label>
            </div>
            <p className="form-note">
              The department code must be unique. It is used to assign users and filter assets by department.
            </p>
            <div className="form-actions">
              <button
                type="button"
                className="secondary-action"
                onClick={() => mode === 'edit' && selected ? setMode('detail') : goBack()}
              >
                Cancel
              </button>
              <button className="primary-action" type="submit">
                {mode === 'add' ? 'Save Department' : 'Save Changes'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* ── CONFIRM ARCHIVE ───────────────────────────────────── */}
      {confirmArchive && selected && (
        <div className="modal-scrim" role="presentation" onMouseDown={() => setConfirmArchive(false)}>
          <section
            className="admin-dialog"
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="dialog-heading">
              <div>
                <h2>Archive {selected.name}?</h2>
                <p>Departments / {selected.code}</p>
              </div>
              <button className="dialog-close" onClick={() => setConfirmArchive(false)}>×</button>
            </div>
            <div className="info-callout">
              The department will be marked as Archived and kept for records. Nothing is deleted:
              its users and equipment history stay intact, and you can restore it at any time.
            </div>
            {actionError && <p className="login-error" role="alert">{actionError}</p>}
            <div className="form-actions">
              <button className="secondary-action" onClick={() => setConfirmArchive(false)}>Cancel</button>
              <button className="primary-action" onClick={() => setArchived(selected, true)}>Archive Department</button>
            </div>
          </section>
        </div>
      )}

    </SuperAdminLayout>
  )
}

function EditIcon() {
  return (
    <svg className="row-action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9.8 3.2 12.8 6.2M2.5 13.5l3.2-.7 7.1-7.1a1.6 1.6 0 0 0-2.3-2.3l-7.1 7.1-.9 3z" />
      <path d="M8.5 13.5h5" />
    </svg>
  )
}

function ArchiveIcon() {
  return (
    <svg className="row-action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 3h11v3h-11zM3.5 6v7h9V6M6.5 8.5h3" />
    </svg>
  )
}

function RestoreIcon() {
  return (
    <svg className="row-action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 8a5 5 0 1 0 1.5-3.5M3 2.5v2.5h2.5" />
    </svg>
  )
}

export default Departments
