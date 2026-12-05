import { useEffect, useState } from 'react'
import { apiFetch } from '../../api/client.js'

const emptyForm = { categoryId: null, categoryName: '', description: '' }

/** Campus-wide equipment categories (database). SuperAdmin adds, renames and archives; categories in use cannot be archived. */
function Categories({ Layout, setPath }) {
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState(null)
  const [showArchived, setShowArchived] = useState(false)
  const [busy, setBusy] = useState(false)

  const refresh = () => apiFetch('/equipmentcategory').then(setCategories)

  useEffect(() => {
    let cancelled = false
    apiFetch('/equipmentcategory')
      .then((list) => { if (!cancelled) setCategories(list) })
      .catch((loadError) => { if (!cancelled) setError(loadError.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const run = async (action, message) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
      await refresh()
      setNotice(message)
      return true
    } catch (actionError) {
      setError(actionError.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const save = async (event) => {
    event.preventDefault()
    const body = { categoryName: form.categoryName.trim(), description: form.description.trim() || null }
    const ok = await run(
      () => (form.categoryId
        ? apiFetch(`/equipmentcategory/${form.categoryId}`, { method: 'PUT', body })
        : apiFetch('/equipmentcategory', { method: 'POST', body })),
      form.categoryId ? `"${body.categoryName}" was updated.` : `"${body.categoryName}" was added.`,
    )
    if (ok) setForm(null)
  }

  const shown = categories.filter((category) => showArchived || !category.isArchived)

  return (
    <Layout setPath={setPath} active="categories" title="Equipment Categories" subtitle="Shared by every department"
      actions={!form && <button className="primary-action" onClick={() => { setForm(emptyForm); setNotice('') }}>＋ Add category</button>}>
      {notice && <p className="save-message" role="status">{notice}</p>}
      {error && <p className="save-error" role="alert">{error}</p>}

      {form && (
        <section className="admin-panel">
          <form className="admin-form" onSubmit={save}>
            <div className="panel-heading"><div><h2>{form.categoryId ? 'Edit category' : 'New category'}</h2></div></div>
            <div className="admin-form-grid">
              <label>Name *<input value={form.categoryName} onChange={(event) => setForm({ ...form, categoryName: event.target.value })} maxLength={100} required autoFocus /></label>
              <label>Description<input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} maxLength={255} /></label>
            </div>
            <div className="form-actions">
              <button type="button" className="secondary-action" onClick={() => setForm(null)}>Cancel</button>
              <button className="primary-action" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </section>
      )}

      <section className="admin-panel">
        <div className="table-toolbar">
          <label className="checkbox-label"><input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} /> Show archived</label>
        </div>
        <div className="data-table">
          <table>
            <thead><tr><th>CATEGORY</th><th>DESCRIPTION</th><th>ACTIVE EQUIPMENT</th><th>STATUS</th><th></th></tr></thead>
            <tbody>{shown.map((category) => (
              <tr key={category.categoryId}>
                <td><strong>{category.categoryName}</strong></td>
                <td>{category.description || '—'}</td>
                <td>{category.equipmentCount}</td>
                <td><span className={`status-badge ${category.isArchived ? 'user-inactive' : 'available'}`}>{category.isArchived ? 'Archived' : 'Active'}</span></td>
                <td>
                  <div className="row-actions">
                    {category.isArchived ? (
                      <button className="secondary-action" disabled={busy} onClick={() => run(() => apiFetch(`/equipmentcategory/${category.categoryId}/restore`, { method: 'PATCH' }), `"${category.categoryName}" was restored.`)}>Restore</button>
                    ) : (
                      <>
                        <button className="secondary-action" onClick={() => { setForm({ categoryId: category.categoryId, categoryName: category.categoryName, description: category.description || '' }); setNotice('') }}>Edit</button>
                        <button className="secondary-action" disabled={busy || category.equipmentCount > 0} title={category.equipmentCount > 0 ? 'Move or archive its equipment first' : ''}
                          onClick={() => run(() => apiFetch(`/equipmentcategory/${category.categoryId}/archive`, { method: 'PATCH' }), `"${category.categoryName}" was archived.`)}>Archive</button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}</tbody>
          </table>
          {!shown.length && <div className="empty-state">{loading ? 'Loading categories…' : 'No categories yet.'}</div>}
        </div>
      </section>
    </Layout>
  )
}

export default Categories
