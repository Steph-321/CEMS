/** Asks before signing out, so a stray click on Logout does not end the session. */
function LogoutConfirm({ onCancel, onConfirm }) {
  return (
    <div className="modal-scrim" role="presentation" onMouseDown={onCancel} onKeyDown={(event) => event.key === 'Escape' && onCancel()}>
      <section className="admin-dialog" role="alertdialog" aria-modal="true" aria-labelledby="logout-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="dialog-heading">
          <div><h2 id="logout-title">Log out?</h2><p>You will need to sign in again to continue.</p></div>
          <button className="dialog-close" onClick={onCancel} aria-label="Close">×</button>
        </div>
        <div className="form-actions">
          <button className="secondary-action" onClick={onCancel} autoFocus>Cancel</button>
          <button className="primary-action" onClick={onConfirm}>Log out</button>
        </div>
      </section>
    </div>
  )
}

export default LogoutConfirm
