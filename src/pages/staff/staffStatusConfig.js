export const STATUS_CONFIG = {
  Unassigned: {
    label: 'Needs assignment',
    taskStatus: true,
    linkedAssetStatus: 'Out of Service',
    badgeText: '#c83d44',
    badgeBackground: '#fff0f1',
    badgeBorder: '#f1b3b6',
    cardTint: '#fff6f6',
    cardAccent: '#ef3b43',
    dot: '#ef3b43',
    needsAction: true,
  },
  Assigned: {
    label: 'Assigned',
    taskStatus: true,
    linkedAssetStatus: 'Under Maintenance',
    badgeText: '#5276a5',
    badgeBackground: '#edf4ff',
    badgeBorder: '#c7daf5',
    cardTint: '#f4f8ff',
    cardAccent: '#5686c5',
    dot: '#5686c5',
  },
  Completed: {
    label: 'Completed',
    taskStatus: true,
    linkedAssetStatus: 'Available',
    badgeText: '#398452',
    badgeBackground: '#eaf6ed',
    badgeBorder: '#c6e4ce',
    cardTint: '#f5fbf6',
    cardAccent: '#398452',
    dot: '#398452',
  },
  Unserviceable: {
    label: 'Unserviceable',
    taskStatus: true,
    linkedAssetStatus: 'Out of Service',
    badgeText: '#69778a',
    badgeBackground: '#f1f3f6',
    badgeBorder: '#d9dee5',
    cardTint: '#f7f8fa',
    cardAccent: '#8793a2',
    dot: '#8793a2',
  },
  Available: {
    label: 'Usable',
    assetAvailability: true,
    linkedReportStatus: 'Completed',
    badgeText: '#23805d',
    badgeBackground: '#eaf7f1',
    badgeBorder: '#bfe5d4',
    cardTint: '#f2faf6',
    cardAccent: '#10a477',
    dot: '#10a477',
  },
  'Under Maintenance': {
    label: 'Under Maintenance',
    assetAvailability: true,
    linkedReportStatus: 'Assigned',
    badgeText: '#bd6b0d',
    badgeBackground: '#fff8e6',
    badgeBorder: '#f0d99f',
    cardTint: '#fffaf0',
    cardAccent: '#e88a22',
    dot: '#e88a22',
  },
  'Out of Service': {
    label: 'Out of Service',
    assetAvailability: true,
    linkedReportStatus: 'Unassigned',
    badgeText: '#d9363e',
    badgeBackground: '#fff0f1',
    badgeBorder: '#f1b3b6',
    cardTint: '#fff6f6',
    cardAccent: '#ef3b43',
    dot: '#ef3b43',
  },
}

const STATUS_ALIASES = {
  'needs action': 'Unassigned',
  'needs assignment': 'Unassigned',
}

export function normalizeStatus(status) {
  if (typeof status !== 'string') return null
  const trimmedStatus = status.trim()
  const canonicalStatus = STATUS_ALIASES[trimmedStatus.toLowerCase()]
    || Object.keys(STATUS_CONFIG).find((configuredStatus) => configuredStatus.toLowerCase() === trimmedStatus.toLowerCase())
  return canonicalStatus || null
}

export function getReportStatusForAssetStatus(status) {
  const canonicalStatus = normalizeStatus(status)
  return canonicalStatus ? STATUS_CONFIG[canonicalStatus].linkedReportStatus || null : null
}

export function getAssetStatusForReportStatus(status) {
  const canonicalStatus = normalizeStatus(status)
  return canonicalStatus ? STATUS_CONFIG[canonicalStatus].linkedAssetStatus || null : null
}

export function getStatusStyle(status) {
  const config = STATUS_CONFIG[normalizeStatus(status)] || STATUS_CONFIG.Unserviceable
  return {
    '--status-text': config.badgeText,
    '--status-background': config.badgeBackground,
    '--status-border': config.badgeBorder,
    '--status-tint': config.cardTint,
    '--status-accent': config.cardAccent,
    '--status-dot': config.dot,
  }
}
