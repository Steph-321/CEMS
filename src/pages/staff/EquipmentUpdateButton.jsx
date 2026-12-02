import { useState } from 'react'
import { createPortal } from 'react-dom'
import { getStatusStyle, normalizeStatus, STATUS_CONFIG } from './staffStatusConfig.js'

// Staff cannot change an item's status directly (only administrators can, through the API);
// this sheet shows the item, its repair requests, and the actions staff can take.
function go(path) {
  window.history.pushState({}, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

function EquipmentUpdateButton({ asset, className, label = 'Details', relatedTasks, onOpenRepair }) {
  const [isOpen, setIsOpen] = useState(false)
  const status = normalizeStatus(asset.status) || asset.status

  const reportProblem = () => {
    sessionStorage.setItem('cems-scan-report-asset', asset.id)
    go('/staff/scan')
  }

  return (
    <>
      <button type="button" className={className} onClick={() => setIsOpen(true)}>
        {label}
      </button>
      {isOpen && createPortal(
        <div className="staff-inventory-update-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsOpen(false) }} onKeyDown={(event) => { if (event.key === 'Escape') setIsOpen(false) }}>
          <section className="staff-inventory-update-modal" role="dialog" aria-modal="true" aria-labelledby={`equipment-sheet-${asset.id}`}>
            <button type="button" className="staff-repair-modal-close" aria-label="Close" onClick={() => setIsOpen(false)} autoFocus>×</button>
            <h2 id={`equipment-sheet-${asset.id}`}>{asset.name}</h2>
            <p>{asset.id} · {asset.location}</p>
            <dl className="staff-item-sheet-facts">
              <div><dt>Status</dt><dd><span className="staff-item-sheet-status" style={getStatusStyle(status)}>{STATUS_CONFIG[status]?.label || status}</span></dd></div>
              <div><dt>Condition</dt><dd>{asset.condition || 'Not recorded'}</dd></div>
            </dl>
            <p className="staff-item-sheet-note">Your administrator updates the status. If something is wrong with this item, report a problem.</p>

            {relatedTasks && (
              <section className="staff-inventory-update-repairs" aria-label="Repair requests for this item">
                <div className="staff-inventory-update-repairs-heading">
                  <h3>Repair requests</h3>
                  <small>{relatedTasks.length} {relatedTasks.length === 1 ? 'request' : 'requests'}</small>
                </div>
                {relatedTasks.length ? relatedTasks.map((task) => {
                  const taskStatus = normalizeStatus(task.status) || task.status
                  const finished = ['For Review', 'Completed', 'Unserviceable'].includes(taskStatus)
                  const canOpen = task.actionable || finished
                  return (
                    <article className="staff-inventory-update-repair" key={task.id}>
                      <div className="staff-inventory-update-repair-heading">
                        <strong>{task.id} · {task.issue}</strong>
                        <span>{STATUS_CONFIG[taskStatus]?.label || taskStatus}</span>
                      </div>
                      <p>{task.description || 'No description given.'}</p>
                      {canOpen ? (
                        <button type="button" className="staff-inventory-update-repair-link" onClick={() => { setIsOpen(false); onOpenRepair?.(task.id) }}>
                          {finished ? 'View repair' : 'Record repair'}<span aria-hidden="true">→</span>
                        </button>
                      ) : (
                        <small className="staff-item-sheet-hint">{task.technician === 'Unassigned' ? 'Waiting for your administrator to assign it.' : `Assigned to ${task.technician}.`}</small>
                      )}
                    </article>
                  )
                }) : (
                  <p className="staff-inventory-update-repairs-empty">No repair requests for this item.</p>
                )}
              </section>
            )}

            <button type="button" className="staff-repair-primary" onClick={reportProblem}>Report a problem</button>
            <button type="button" className="staff-repair-secondary" onClick={() => go(`/staff/inventory/${asset.id}`)}>Item log</button>
          </section>
        </div>,
        document.body
      )}
    </>
  )
}

export default EquipmentUpdateButton
