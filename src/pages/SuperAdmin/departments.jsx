import { useEffect, useMemo, useState } from 'react'
import SuperAdminLayout from './superAdminLayout.jsx'
import { apiFetch } from '../../api/client.js'

const emptyDraft = { id: '', code: '', name: '', head: '', email: '', status: 'Active' }

/** API department -> the shape this page displays. */
function toView(department) {
  return {
    id: department.departmentId,
    code: department.code,
    name: department.name,
    head: department.departmentHead || '',
    email: department.contactEmail || '',
    status: department.isArchived ? 'Archived' : department.isActive ? 'Active' : 'Inactive',
  }
}

async function loadDepartments() {
  const [departments, users] = await Promise.all([apiFetch('/department'), apiFetch('/users')])
  return {
    departments: departments.map(toView),
    heads: users
      .filter((user) => user.role === 'Administrator')
      .sort((first, second) => first.fullName.localeCompare(second.fullName)),
  }
}

function Departments({ setPath }) {
  const [departments, setDepartments] = useState([])
  const [departmentHeadOptions, setDepartmentHeadOptions] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All Status')
  const [mode, setMode] = useState('list') // 'list' | 'detail' | 'add' | 'edit'
  const [selectedId, setSelectedId] = useState(null)
  const [draft, setDraft] = useState(emptyDraft)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [actionError, setActionError] = useState('')
  const [saving, setSaving] = useState(false)

  const applyLoaded = ({ departments: list, heads }) => {
    setDepartments(list)
    setDepartmentHeadOptions(heads)
  }

  useEffect(() => {
    let cancelled = false
    loadDepartments()
      .then((result) => { if (!cancelled) applyLoaded(result) })
      .catch((error) => { if (!cancelled) setActionError(error.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const selected = departments.find((d) => d.id === selectedId)
<<<<<<< HEAD
  const currentHeadUser = departmentHeadOptions.find((user) => user.name === draft.head)
  const departmentsWithHead = departments.filter(({ head }) => {
    const normalizedHead = String(head || '').trim().toLowerCase()
    return Boolean(normalizedHead && normalizedHead !== 'not assigned')
  }).length
=======
  const currentHeadUser = departmentHeadOptions.find((user) => user.fullName === draft.head)
>>>>>>> 1af88a7cee7ac1b835cdda0fc03ee6c8e77af45e

  const visible = useMemo(() => departments.filter((d) => {
    const matchesText = `${d.code} ${d.name} ${d.head} ${d.email}`
      .toLowerCase()
      .includes(search.toLowerCase())
    return matchesText && (statusFilter === 'All Status' || d.status === statusFilter)
  }), [departments, search, statusFilter])

  const startAdd = () => {
    setDraft(emptyDraft)
    setSelectedId(null)
    setActionError('')
    setMode('add')
  }

  const startEdit = (dept) => {
    setSelectedId(dept.id)
    setDraft({ ...dept })
    setActionError('')
    setMode('edit')
  }

  const viewDetail = (dept) => {
    setSelectedId(dept.id)
    setActionError('')
    setMode('detail')
  }

  const goBack = () => {
    setSelectedId(null)
    setMode('list')
    setActionError('')
  }

  const saveDraft = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const body = {
      code: String(form.get('code')).trim().toUpperCase(),
      name: String(form.get('name')).trim(),
      departmentHead: String(form.get('head')).trim() || null,
      contactEmail: String(form.get('email')).trim() || null,
      isActive: String(form.get('status')) === 'Active',
    }
    setSaving(true)
    try {
      if (mode === 'add') {
        const result = await apiFetch('/department', { method: 'POST', body })
        setSelectedId(result.departmentId)
      } else {
        await apiFetch(`/department/${selectedId}`, { method: 'PUT', body })
      }
      applyLoaded(await loadDepartments())
      setActionError('')
      setMode('detail')
    } catch (error) {
      setActionError(error.message)
    } finally {
      setSaving(false)
    }
  }

  // Records are never deleted: archiving only changes the status, and it can be restored.
  const setArchived = async (dept, archived) => {
    setConfirmArchive(false)
    try {
      await apiFetch(`/department/${dept.id}/${archived ? 'archive' : 'restore'}`, { method: 'PATCH' })
      applyLoaded(await loadDepartments())
      setActionError('')
    } catch (error) {
      setActionError(error.message)
    }
  }

  const header = {
    list: { title: 'Departments', subtitle: 'Colleges and departments across the campus' },
    detail: { title: selected?.name || 'Department', subtitle: selected ? `${selected.code} · ${selected.status}` : '', onBack: goBack },
    add: { title: 'Add Department', subtitle: 'Register a new college or department', onBack: goBack },
    edit: { title: `Edit ${selected?.code || 'department'}`, subtitle: selected?.name, onBack: () => setMode('detail') },
  }[mode]
  const headerActions = mode === 'list'
    ? <button className="primary-action" onClick={startAdd}>＋ Add Department</button>
    : mode === 'detail' && selected && selected.status !== 'Archived'
      ? <button className="primary-action" onClick={() => startEdit(selected)}>Edit</button>
      : null

  return (
    <SuperAdminLayout
      setPath={setPath}
      active="departments"
      title={header.title}
      subtitle={header.subtitle}
      onBack={header.onBack}
      actions={headerActions}
    >

      {/* ── LIST ─────────────────────────────────────────────── */}
      {mode === 'list' && (
        <>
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
<<<<<<< HEAD
              <span>Departments with Head</span>
              <strong>{departmentsWithHead}</strong>
              <small>Assigned department heads</small>
=======
              <span>Archived</span>
              <strong>{departments.filter((d) => d.status === 'Archived').length}</strong>
              <small>Kept for records</small>
>>>>>>> 1af88a7cee7ac1b835cdda0fc03ee6c8e77af45e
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
                <div className="empty-state" role={actionError ? 'alert' : undefined}>{loading ? 'Loading departments…' : actionError || 'No departments match your search.'}</div>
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
          <div className="detail-pairs">
            <div><span>Department ID</span><strong>{selected.id}</strong></div>
            <div><span>Code</span><strong>{selected.code}</strong></div>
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
          {actionError && <p className="login-error" role="alert">{actionError}</p>}

          <form className="admin-form" onSubmit={saveDraft}>
            <div className="admin-form-grid">
              <label>
                Department ID
                <input value={draft.id || 'Assigned when saved'} readOnly tabIndex={-1} />
              </label>
              <label>
                Department Code *
                <input
                  name="code"
                  defaultValue={draft.code}
                  placeholder="e.g. COTE"
                  required
                  maxLength={30}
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
                  {draft.head && (!currentHeadUser || currentHeadUser.accountStatus !== 'Active') && (
                    <option value={draft.head}>{draft.head} (current assignment)</option>
                  )}
                  {departmentHeadOptions
                    .filter((user) => user.accountStatus === 'Active' || user.fullName !== draft.head)
                    .map((user) => (
                    <option key={user.userId} value={user.fullName} disabled={user.accountStatus !== 'Active'}>
                      {user.fullName} — Administrator{user.departmentCode ? ` · ${user.departmentCode}` : ''}{user.accountStatus === 'Active' ? '' : ` · ${user.accountStatus}`}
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
              <button className="primary-action" type="submit" disabled={saving}>
                {saving ? 'Saving…' : mode === 'add' ? 'Save Department' : 'Save Changes'}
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
