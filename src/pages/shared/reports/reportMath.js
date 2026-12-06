// Calculations behind the Reports page. Inputs are the rows from GET /api/reports.

/** Repair spending above this share of the purchase cost flags an asset for retirement assessment. */
// Default only; the SuperAdmin sets the real value in Settings (GET /api/settings → repairRatioPercent).
export const repairRatioThreshold = 0.5

const round2 = (value) => Math.round(value * 100) / 100

/** Whole months from one ISO date (yyyy-mm-dd) to another; 0 if the end is earlier. */
export function monthsBetween(fromIso, toIso) {
  const [fy, fm, fd] = fromIso.split('-').map(Number)
  const [ty, tm, td] = toIso.split('-').map(Number)
  const months = (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0)
  return Math.max(0, months)
}

/**
 * Straight-line depreciation as of a date: (cost − residual) ÷ useful life per year, prorated by whole months,
 * never below the residual value. Residual defaults to 0. Without a useful life the asset cannot be depreciated.
 */
export function depreciation(asset, asOfIso) {
  const cost = Number(asset.acquisitionCost)
  const life = Number(asset.usefulLifeYears)
  const residual = Number(asset.residualValue ?? 0)
  if (!(life > 0) || !(cost >= 0) || residual > cost) return null
  const annual = (cost - residual) / life
  const months = Math.min(monthsBetween(asset.assetDate, asOfIso), life * 12)
  const accumulated = round2(annual * (months / 12))
  return { annual: round2(annual), accumulated, bookValue: round2(cost - accumulated), fullyDepreciated: months >= life * 12 }
}

/** Why an asset should be assessed for retirement, or an empty list. */
export function retirementReasons(asset, asOfIso, threshold = repairRatioThreshold) {
  const reasons = []
  const cost = Number(asset.acquisitionCost)
  if (cost > 0 && asset.repairCost / cost >= threshold) reasons.push(`Repairs at ${Math.round((asset.repairCost / cost) * 100)}% of cost`)
  const life = Number(asset.usefulLifeYears)
  if (life > 0 && monthsBetween(asset.assetDate, asOfIso) >= life * 12) reasons.push('Past useful life')
  if (asset.condition === 'Unserviceable' || asset.availabilityStatus === 'Out of Service') reasons.push('Unserviceable')
  return reasons
}

/** Average days from submission to closing, over closed requests; null when none closed. */
export function averageTurnaroundDays(requests) {
  const closed = requests.filter((request) => request.closedAt)
  if (!closed.length) return null
  const totalDays = closed.reduce((sum, request) => sum + (new Date(request.closedAt) - new Date(request.submittedAt)) / 86400000, 0)
  return Math.round((totalDays / closed.length) * 10) / 10
}

/** Groups rows by a key and sums with the given reducer: [[key, value], ...] sorted by key. */
export function groupBy(rows, keyOf, valueOf) {
  const groups = new Map()
  rows.forEach((row) => {
    const key = keyOf(row)
    groups.set(key, [...(groups.get(key) || []), row])
  })
  return [...groups.entries()].sort(([a], [b]) => String(a).localeCompare(String(b))).map(([key, items]) => [key, valueOf(items)])
}
