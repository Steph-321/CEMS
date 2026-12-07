import { useEffect, useState } from 'react'
import { photoTypes, photoUrl, uploadPhoto } from '../../api/client.js'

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
