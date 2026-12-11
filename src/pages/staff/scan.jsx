import { useEffect, useRef, useState } from 'react'
import { PhotoInput } from '../shared/Photo.jsx'
import StaffLayout, { StaffIcon } from './StaffLayout.jsx'
import { useStaffData } from './useStaffData.js'
import { STATUS_CONFIG } from './staffStatusConfig.js'

const severityOptions = ['Low', 'Medium', 'High', 'Critical']
const reportTransitionDuration = 300

function findEquipment(value, equipmentList) {
  const candidates = value.trim().toLowerCase().split(/[^a-z0-9_-]+/).filter(Boolean)
  return equipmentList.find((item) => (
    candidates.includes(item.id.toLowerCase()) || candidates.includes(item.serial.toLowerCase())
  ))
}

// Prefer the laptop's built-in webcam so a virtual camera (OBS, Camo, etc.) isn't picked by default.
// Returns undefined (browser default / back camera on phones) when no built-in camera is named.
async function findIntegratedCameraId() {
  const listCameras = async () => (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput')
  let cameras = await listCameras()
  if (cameras.length && !cameras.some((d) => d.label)) {
    // Camera names stay hidden until permission is granted once.
    const stream = await navigator.mediaDevices.getUserMedia({ video: true })
    stream.getTracks().forEach((track) => track.stop())
    cameras = await listCameras()
  }
  return cameras.find((d) => /integrated|built-in|internal|facetime/i.test(d.label))?.deviceId
}

function equipmentTypeLabel(asset) {
  if (/laptop/i.test(asset.name)) return 'Laptop'
  if (asset.category === 'Computer Equipment' || /\bcomputer\b|\bpc\b/i.test(asset.name)) return 'Computer'
  return asset.category
}

function Scan({ setPath }) {
  const { assets: equipmentList, createTask } = useStaffData()
  const [prefillCode] = useState(() => sessionStorage.getItem('cems-scan-report-asset') || '')
  const [manualReportOnMount] = useState(() => sessionStorage.getItem('cems-scan-open-report') === 'true')
  const videoRef = useRef(null)
  const reportPanelRef = useRef(null)
  const reportCloseTimeoutRef = useRef(null)
  const reportScrollTopRef = useRef(0)
  const scannerControlsRef = useRef(null)
  const scanSessionRef = useRef(0)
  const lastReadRef = useRef({ code: '', at: 0 })
  const [assetTag, setAssetTag] = useState('')
  const [asset, setAsset] = useState(null)
  const [lookupMessage, setLookupMessage] = useState('')
  const [reportOpen, setReportOpen] = useState(manualReportOnMount)
  const [reportMounted, setReportMounted] = useState(manualReportOnMount)
  const [reportClosing, setReportClosing] = useState(false)
  const [reportFabVisible, setReportFabVisible] = useState(true)
  const [cameraState, setCameraState] = useState('idle')
  const [cameraMessage, setCameraMessage] = useState('')
  const [issue, setIssue] = useState('Hardware Failure')
  const [severity, setSeverity] = useState('Medium')
  const [description, setDescription] = useState('')
  const [additionalDetails, setAdditionalDetails] = useState('')
  const [photoFileName, setPhotoFileName] = useState('')
  const [manualAssetName, setManualAssetName] = useState('')
  const [manualAssetTag, setManualAssetTag] = useState('')
  const [manualSerialNumber, setManualSerialNumber] = useState('')
  const [manualLocation, setManualLocation] = useState('')
  const [additionalOpen, setAdditionalOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [reportError, setReportError] = useState('')
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)
  const [activeSuggestion, setActiveSuggestion] = useState(-1)

  const serialSuggestions = assetTag.trim()
    ? equipmentList.filter((item) => item.serial?.toLowerCase().includes(assetTag.trim().toLowerCase()))
    : []

  useEffect(() => {
    if (manualReportOnMount) sessionStorage.removeItem('cems-scan-open-report')
  }, [manualReportOnMount])

  useEffect(() => () => {
    scannerControlsRef.current?.stop()
    if (reportCloseTimeoutRef.current !== null) {
      window.clearTimeout(reportCloseTimeoutRef.current)
    }
  }, [])

  useEffect(() => {
    if (!reportOpen) return
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    reportPanelRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    })
  }, [reportOpen])

  useEffect(() => {
    const notifications = document.querySelector('.staff-notifications')
    if (!notifications) return undefined
    const handleScroll = () => setReportFabVisible(notifications.scrollTop <= 8)
    handleScroll()
    notifications.addEventListener('scroll', handleScroll, { passive: true })
    return () => notifications.removeEventListener('scroll', handleScroll)
  }, [])

  const navigate = (path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }

  // "Report a problem" from Inventory opens this screen with that item chosen (applied once the inventory has loaded).
  const [prefillDone, setPrefillDone] = useState(!prefillCode)
  if (!prefillDone && equipmentList.length) {
    setPrefillDone(true)
    const match = findEquipment(prefillCode, equipmentList)
    if (match) {
      setAsset(match)
      setAssetTag(match.id)
      setReportMounted(true)
      setReportOpen(true)
    }
  }
  useEffect(() => { if (prefillCode) sessionStorage.removeItem('cems-scan-report-asset') }, [prefillCode])

  const openReport = () => {
    if (reportCloseTimeoutRef.current !== null) {
      window.clearTimeout(reportCloseTimeoutRef.current)
      reportCloseTimeoutRef.current = null
    }
    reportScrollTopRef.current = document.querySelector('.staff-notifications')?.scrollTop || 0
    setReportMounted(true)
    setReportClosing(false)
    setReportOpen(true)
  }

  const closeReport = () => {
    setReportOpen(false)
    setReportClosing(true)
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const notifications = document.querySelector('.staff-notifications')
    notifications?.scrollTo({
      top: reportScrollTopRef.current,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    })
    if (prefersReducedMotion) {
      setReportMounted(false)
      setReportClosing(false)
      return
    }
    reportCloseTimeoutRef.current = window.setTimeout(() => {
      setReportMounted(false)
      setReportClosing(false)
      reportCloseTimeoutRef.current = null
    }, reportTransitionDuration)
  }

  const applyScannedCode = (value, keepScanning = false) => {
    const code = value.trim()
    const match = findEquipment(code, equipmentList)
    setAsset(match || null)
    setAssetTag(match?.id || code)
    setLookupMessage(match
      ? `${match.name} found in ${match.location}.`
      : `Label “${code}” is not in your department's inventory. Scan again, or ask your administrator to register it.`)
    setReportError('')
    setCameraState(keepScanning ? 'scanning' : 'detected')
    setCameraMessage(match
      ? keepScanning ? `${match.name} found. Keep scanning the next label, or choose an action below.` : 'Item found. Choose what to do below.'
      : `Read “${code}”, but no item matches it.`)
  }

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('error')
      setCameraMessage('Camera access requires HTTPS or localhost. Open this site securely, or use manual equipment lookup.')
      return
    }

    const session = scanSessionRef.current + 1
    scanSessionRef.current = session
    setCameraState('starting')
    setCameraMessage('Connecting to your camera…')

    try {
      const { BrowserQRCodeReader } = await import('@zxing/browser')
      const reader = new BrowserQRCodeReader()
      const cameraId = await findIntegratedCameraId()
      if (session !== scanSessionRef.current) return
      const controls = await reader.decodeFromVideoDevice(
        cameraId,
        videoRef.current,
        (result, error, callbackControls) => {
          if (session !== scanSessionRef.current) {
            callbackControls?.stop()
            return
          }

          if (result) {
            const code = result.getText()
            const last = lastReadRef.current
            if (code === last.code && Date.now() - last.at < 2500) return
            lastReadRef.current = { code, at: Date.now() }
            navigator.vibrate?.(60)
            applyScannedCode(code, true)
          // zxing's error.name is the class name, which minification mangles; the static `kind` survives.
          } else if (error && !['NotFoundException', 'ChecksumException', 'FormatException'].includes(error.getKind?.())) {
            scanSessionRef.current += 1
            callbackControls?.stop()
            scannerControlsRef.current = null
            setCameraState('error')
            setCameraMessage('QR scanning stopped unexpectedly. Try again or use manual equipment lookup.')
          }
        },
      )

      if (session !== scanSessionRef.current) {
        controls.stop()
        return
      }

      scannerControlsRef.current = controls
      setCameraState('scanning')
      setCameraMessage('Point your camera at an equipment QR code.')
    } catch (error) {
      if (session !== scanSessionRef.current) return
      scannerControlsRef.current?.stop()
      scannerControlsRef.current = null
      setCameraState('error')
      if (error instanceof Error && (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError')) {
        setCameraMessage('Camera access was denied. Allow camera access in your browser settings, or use manual equipment lookup.')
      } else if (error instanceof Error && error.name === 'NotFoundError') {
        setCameraMessage('No camera was found. Use manual equipment lookup instead.')
      } else if (error instanceof Error && error.name === 'NotReadableError') {
        setCameraMessage('Your camera is already in use by another app. Close it and try again.')
      } else {
        setCameraMessage('Unable to start the camera. Check your camera connection and try again.')
      }
    }
  }

  const stopCamera = () => {
    scanSessionRef.current += 1
    scannerControlsRef.current?.stop()
    scannerControlsRef.current = null
    setCameraState('idle')
    setCameraMessage('')
  }

  const lookupAsset = (event) => {
    event.preventDefault()
    const query = assetTag.trim()
    if (!query) {
      setLookupMessage('Enter an equipment ID or serial number to search.')
      return
    }

    const match = findEquipment(query, equipmentList)
    setAsset(match || null)
    setAssetTag(match?.id || query)
    setLookupMessage(match
      ? `${match.name} found in ${match.location}.`
      : `No item matches “${query}” in your department. Check the equipment ID or serial number.`)
    setReportError('')
    setSuggestionsOpen(false)
  }

  const chooseSuggestion = (suggestion) => {
    setAssetTag(suggestion.serial)
    setAsset(null)
    setLookupMessage('')
    setActiveSuggestion(-1)
    setSuggestionsOpen(false)
  }

  const handleSuggestionKeyDown = (event) => {
    if (!serialSuggestions.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setSuggestionsOpen(true)
      setActiveSuggestion((current) => Math.min(current + 1, serialSuggestions.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveSuggestion((current) => Math.max(current - 1, -1))
    } else if (event.key === 'Escape') {
      setSuggestionsOpen(false)
      setActiveSuggestion(-1)
    } else if (event.key === 'Enter' && suggestionsOpen && activeSuggestion >= 0) {
      event.preventDefault()
      chooseSuggestion(serialSuggestions[activeSuggestion])
    }
  }

  const saveReport = async (event) => {
    event.preventDefault()
    setReportError('')
    setSending(true)
    try {
      const ticket = await createTask({
        assetId: asset?.id || assetTag,
        manualAsset: !asset ? {
          name: manualAssetName,
          assetTag: manualAssetTag,
          serialNumber: manualSerialNumber,
          location: manualLocation,
        } : null,
        issue,
        severity,
        photoFileName,
        description: [description.trim(), additionalDetails.trim()].filter(Boolean).join('\n\n'),
      })
      navigate(`/staff/notifications/${ticket.id}`)
    } catch (error) {
      setReportError(`${error instanceof Error ? error.message : 'The report could not be sent.'} Your entries are kept.`)
    } finally {
      setSending(false)
    }
  }

  const cameraIsActive = cameraState === 'starting' || cameraState === 'scanning'
  const cameraTitle = {
    idle: 'Ready to scan',
    starting: 'Connecting to camera',
    scanning: 'Camera is active',
    detected: 'QR code detected',
    error: 'Camera unavailable',
  }[cameraState]
  const cameraDescription = cameraMessage || 'Allow camera access, then point your camera at an equipment QR code.'
  return (
    <StaffLayout
      setPath={setPath}
      activePath="scan"
    >
      <div className="staff-view-heading">
        <div><h1>Scan equipment</h1><p>Scan a label or type an equipment ID to see the item.</p></div>
      </div>

      <button
        type="button"
        className={`staff-scan-fab${reportFabVisible && !reportOpen && !reportClosing ? ' visible' : ''}`}
        onClick={openReport}
        aria-label="Add equipment report"
        aria-hidden={reportOpen}
        tabIndex={reportOpen ? -1 : 0}
      >
        <span aria-hidden="true">+</span>
        <strong>Report</strong>
      </button>

      <section className="staff-scan-camera-card" aria-label="QR code scanner">
        <div className={`staff-scan-camera-stage ${cameraIsActive ? 'active' : ''} state-${cameraState}`}>
          <video ref={videoRef} className="staff-scan-camera-video" autoPlay muted playsInline aria-label="Live camera preview" />
          {cameraIsActive ? (
            <span className="staff-scan-target" aria-hidden="true" />
          ) : (
            <div className="staff-scan-camera-placeholder">
              <span className="staff-scan-viewfinder" aria-hidden="true">
                <i className="staff-scan-viewfinder-corner top-left" />
                <i className="staff-scan-viewfinder-corner top-right" />
                <i className="staff-scan-viewfinder-corner bottom-left" />
                <i className="staff-scan-viewfinder-corner bottom-right" />
                <StaffIcon name="scan" />
              </span>
              <strong>Position a QR code in view</strong>
            </div>
          )}
        </div>
        <div className="staff-scan-camera-copy">
          <h2>{cameraTitle}</h2>
          <p role={cameraState === 'error' ? 'alert' : 'status'}>{cameraDescription}</p>
          <button
            type="button"
            className={`staff-scan-camera-button ${cameraIsActive ? 'secondary' : ''}`}
            onClick={cameraIsActive ? stopCamera : startCamera}
          >
            {cameraIsActive
              ? 'Stop scanning'
              : cameraState === 'detected'
                ? 'Scan another QR code'
                : cameraState === 'error'
                  ? 'Try camera again'
                  : 'Start camera scan'}
          </button>
        </div>
      </section>

      <form className="staff-report-form staff-scan-form" onSubmit={lookupAsset}>
        <label>Find by equipment ID or serial number
          <div
            className="staff-scan-lookup-wrap"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setSuggestionsOpen(false)
                setActiveSuggestion(-1)
              }
            }}
          >
            <div className="staff-scan-lookup">
              <input
                value={assetTag}
                onChange={(event) => {
                  setAssetTag(event.target.value)
                  setLookupMessage('')
                  setAsset(null)
                  setActiveSuggestion(-1)
                  setSuggestionsOpen(true)
                }}
                placeholder="e.g. AST-001 or serial number"
                aria-label="Equipment ID or serial number"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={suggestionsOpen && serialSuggestions.length > 0}
                aria-controls="staff-scan-serial-suggestions"
                aria-activedescendant={suggestionsOpen && activeSuggestion >= 0
                  ? `staff-scan-suggestion-${serialSuggestions[activeSuggestion].id}`
                  : undefined}
                onFocus={() => setSuggestionsOpen(true)}
                onKeyDown={handleSuggestionKeyDown}
              />
              <button type="submit">Look up</button>
            </div>
            {suggestionsOpen && serialSuggestions.length > 0 && (
              <div
                id="staff-scan-serial-suggestions"
                className="staff-scan-suggestions"
                role="listbox"
                aria-label="Matching inventory serial numbers"
              >
                {serialSuggestions.map((suggestion, index) => (
                  <button
                    id={`staff-scan-suggestion-${suggestion.id}`}
                    key={suggestion.id}
                    type="button"
                    role="option"
                    aria-selected={activeSuggestion === index}
                    className={activeSuggestion === index ? 'active' : ''}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => chooseSuggestion(suggestion)}
                  >
                    <span>{suggestion.serial}</span>
                    <small>{equipmentTypeLabel(suggestion)} · {suggestion.name}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        </label>
      </form>
      {lookupMessage && <p className="staff-scan-message" role="status">{lookupMessage}</p>}

      {asset && (
        <section className="staff-scan-asset-card" aria-label="Equipment found">
          <span className="staff-scan-asset-icon"><StaffIcon name="computer" /></span>
          <div><strong>{asset.name}</strong><small>{asset.id} · {asset.location}</small></div>
          <span className={`staff-inventory-status status-${asset.status.toLowerCase().replaceAll(' ', '-')}`}>{STATUS_CONFIG[asset.status]?.label || asset.status}</span>
          <div className="staff-scan-asset-actions">
            <button type="button" className="staff-scan-asset-primary" onClick={openReport}>Report a problem</button>
            <button type="button" className="staff-scan-asset-secondary" onClick={() => navigate(`/staff/inventory/${asset.id}`)}>Item log</button>
          </div>
        </section>
      )}

      {reportMounted && (
        <div className={`staff-scan-modal-backdrop ${reportClosing ? 'closing' : ''}`} onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeReport()
        }}>
          <section
            ref={reportPanelRef}
            className={`staff-scan-report ${reportClosing ? 'closing' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-scan-report-title"
            aria-hidden={reportClosing}
            inert={reportClosing}
          >
          <form className="staff-report-form" onSubmit={saveReport}>
            <div className="staff-scan-form-heading">
              <span><strong id="staff-scan-report-title">Report an issue</strong><small>Required fields are marked with *</small></span>
              <button type="button" className="staff-scan-modal-close" onClick={closeReport} aria-label="Close report form">×</button>
            </div>
            {asset ? (
              <p className="staff-scan-report-asset"><strong>{asset.name}</strong><small>{asset.id} · {asset.location}</small></p>
            ) : (
              <div className="staff-scan-manual-asset">
                <p className="staff-scan-manual-note">This equipment is not in the system yet. Add its details so your administrator can identify it.</p>
                <div className="staff-scan-manual-grid">
                  <label>Equipment name *
                    <input value={manualAssetName} onChange={(event) => setManualAssetName(event.target.value)} placeholder="e.g. Dell Latitude laptop" required />
                  </label>
                  <label>Asset/tag ID *
                    <input value={manualAssetTag} onChange={(event) => setManualAssetTag(event.target.value)} placeholder="e.g. PC-UNREGISTERED-01" required />
                  </label>
                  <label>Serial number
                    <input value={manualSerialNumber} onChange={(event) => setManualSerialNumber(event.target.value)} placeholder="From the device label" />
                  </label>
                  <label>Location
                    <input value={manualLocation} onChange={(event) => setManualLocation(event.target.value)} placeholder="e.g. Computer Laboratory 1" />
                  </label>
                </div>
              </div>
            )}
            <label>Issue category *
              <select value={issue} onChange={(event) => setIssue(event.target.value)}>
                <option>Hardware Failure</option><option>Damage</option><option>Software Issue</option><option>Preventive Maintenance</option><option>Other</option>
              </select>
            </label>
            <fieldset className="staff-scan-severity">
              <legend>Severity level *</legend>
              <div role="radiogroup" aria-label="Severity level">
                {severityOptions.map((option) => (
                  <button
                    type="button"
                    key={option}
                    role="radio"
                    aria-checked={severity === option}
                    className={`severity-${option.toLowerCase()} ${severity === option ? 'selected' : ''}`}
                    onClick={() => setSeverity(option)}
                  >{option}</button>
                ))}
              </div>
            </fieldset>
            <label>Describe the issue *
              <textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe what happened and any visible damage" required />
            </label>
            {additionalOpen && (
              <label>Additional details
                <textarea value={additionalDetails} onChange={(event) => setAdditionalDetails(event.target.value)} placeholder="Add any other useful information" />
              </label>
            )}
            <PhotoInput label="Photo of the problem (optional)" onChange={setPhotoFileName} />
            {reportError && <p className="staff-scan-error" role="alert">{reportError}</p>}
            <button type="submit" disabled={(!asset && (!manualAssetName.trim() || !manualAssetTag.trim())) || sending}>{sending ? 'Sending…' : 'Send report'}</button>
            <button type="button" className="staff-scan-more-details" onClick={closeReport}>Cancel</button>
            <button type="button" className="staff-scan-more-details" onClick={() => setAdditionalOpen((open) => !open)}>
              {additionalOpen ? 'Hide additional details' : 'Provide further details'}
            </button>
          </form>
          </section>
        </div>
      )}
    </StaffLayout>
  )
}

export default Scan
