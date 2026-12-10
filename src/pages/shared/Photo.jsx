import { useEffect, useState } from 'react'
import { photoTypes, photoUrl, uploadPhoto } from '../../api/client.js'
import { getCurrentUser, profileChangedEvent, updateMyProfilePhoto } from '../auth/localAuth.js'

/** Shows a stored photo. The file is fetched with the session token because /api/files requires sign-in. */
export function StoredPhoto({ fileName, alt }) {
  const [state, setState] = useState({ url: '', failed: false })

  useEffect(() => {
    let url = ''
    let cancelled = false
    photoUrl(fileName)
      .then((objectUrl) => { url = objectUrl; if (!cancelled) setState({ url: objectUrl, failed: false }) })
      .catch(() => { if (!cancelled) setState({ url: '', failed: true }) })
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url) }
  }, [fileName])

  if (state.failed) return <p className="form-note">The photo could not be loaded.</p>
  if (!state.url) return <p className="form-note">Loading photo…</p>
  return <a href={state.url} target="_blank" rel="noreferrer"><img className="stored-photo" src={state.url} alt={alt} /></a>
}

/** File picker that uploads at once and reports the stored file name (or '' when cleared). */
export function PhotoInput({ label = 'Photo (optional)', onChange, className }) {
  const [status, setStatus] = useState('')

  const pick = async (event) => {
    const file = event.target.files?.[0]
    if (!file) { onChange(''); setStatus(''); return }
    setStatus('Uploading…')
    onChange('')
    try {
      onChange(await uploadPhoto(file))
      setStatus('Photo attached.')
    } catch (uploadError) {
      event.target.value = ''
      setStatus(uploadError.message)
    }
  }

  return (
    <label className={className}>{label}
      <input type="file" accept={photoTypes} onChange={pick} />
      <small className="form-note" role="status">{status || 'JPG, PNG or WEBP, up to 5 MB.'}</small>
    </label>
  )
}

/** The signed-in user's picture, or their initials when they have none. Updates when the picture changes. */
export function ProfileAvatar({ initials, className }) {
  const [fileName, setFileName] = useState(() => getCurrentUser()?.profilePhoto || '')
  const [loaded, setLoaded] = useState({ fileName: '', url: '' })
  const url = fileName && loaded.fileName === fileName ? loaded.url : ''

  useEffect(() => {
    const sync = () => setFileName(getCurrentUser()?.profilePhoto || '')
    window.addEventListener(profileChangedEvent, sync)
    return () => window.removeEventListener(profileChangedEvent, sync)
  }, [])

  useEffect(() => {
    if (!fileName) return undefined
    let objectUrl = ''
    let cancelled = false
    photoUrl(fileName)
      .then((created) => { objectUrl = created; if (!cancelled) setLoaded({ fileName, url: created }) })
      .catch(() => {}) // a missing photo falls back to the initials
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [fileName])

  return (
    <span className={`${className} profile-avatar`}>
      {url ? <img src={url} alt="" /> : initials}
    </span>
  )
}

const iconProps = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }

/**
 * "Change photo" / "Remove photo" buttons for the signed-in user's own profile picture.
 * iconOnly (Admin and SuperAdmin profile cards) shows a camera and a bin icon instead of text, with no file-type hint.
 */
export function ProfilePhotoPicker({ className = '', iconOnly = false }) {
  const [hasPhoto, setHasPhoto] = useState(() => Boolean(getCurrentUser()?.profilePhoto))
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async (getFileName, doneMessage) => {
    setBusy(true)
    setStatus('Saving…')
    try {
      const user = await updateMyProfilePhoto(await getFileName())
      setHasPhoto(Boolean(user.profilePhoto))
      setStatus(doneMessage)
    } catch (saveError) {
      setStatus(saveError.message)
    } finally {
      setBusy(false)
    }
  }

  const pick = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) save(() => uploadPhoto(file), 'Profile picture updated.')
  }

  const pickLabel = hasPhoto ? 'Change photo' : 'Upload photo'
  const hint = iconOnly ? '' : 'JPG, PNG or WEBP, up to 5 MB.'

  return (
    <div className={`profile-photo-picker${iconOnly ? ' icon-only' : ''} ${className}`}>
      <label className={`secondary-action${busy ? ' disabled' : ''}`} title={iconOnly ? pickLabel : undefined}>
        {iconOnly ? (
          <>
            <svg {...iconProps}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
            <span className="visually-hidden">{pickLabel}</span>
          </>
        ) : pickLabel}
        <input type="file" accept={photoTypes} onChange={pick} disabled={busy} className="visually-hidden" />
      </label>
      {hasPhoto && (
        <button type="button" className="secondary-action" disabled={busy} title={iconOnly ? 'Remove photo' : undefined} aria-label={iconOnly ? 'Remove photo' : undefined} onClick={() => save(() => '', 'Profile picture removed.')}>
          {iconOnly ? <svg {...iconProps}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg> : 'Remove photo'}
        </button>
      )}
      {(status || hint) && <small className="form-note" role="status">{status || hint}</small>}
    </div>
  )
}
