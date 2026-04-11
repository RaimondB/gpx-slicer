import type { TrackData, TrackPoint } from './types'

export async function promptForExportName(tracks: TrackData[], activeTrackId: string | null) {
  const fallbackName = buildFallbackExportName(tracks)
  const locationHint = await suggestLocationName(tracks, activeTrackId)
  const suggestedName = locationHint ?? fallbackName
  const userValue = window.prompt('Export name', suggestedName)
  return userValue?.trim() || null
}

function buildFallbackExportName(tracks: TrackData[]) {
  const primary = tracks[0]
  const fromKm = primary.cumulativeKm[primary.selection.startIndex].toFixed(1)
  const toKm = primary.cumulativeKm[primary.selection.endIndex].toFixed(1)
  return `km-${fromKm}-km-${toKm}`
}

async function suggestLocationName(tracks: TrackData[], activeTrackId: string | null) {
  const referenceTrack =
    (activeTrackId ? tracks.find((track) => track.id === activeTrackId) : undefined) || tracks[0]
  if (!referenceTrack) return null

  const startPoint = referenceTrack.points[referenceTrack.selection.startIndex]
  const endPoint = referenceTrack.points[referenceTrack.selection.endIndex]
  if (!startPoint || !endPoint) return null

  const [startName, endName] = await Promise.all([reverseGeocodePoint(startPoint), reverseGeocodePoint(endPoint)])

  if (!startName && !endName) return null
  return `${startName ?? 'start'}-${endName ?? 'end'}`
}

async function reverseGeocodePoint(point: TrackPoint) {
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), 2500)

  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&lat=${point.lat}&lon=${point.lon}`,
      {
        headers: {
          Accept: 'application/json',
        },
        signal: controller.signal,
      },
    )

    if (!response.ok) return null
    const data = (await response.json()) as {
      name?: string
      display_name?: string
      address?: Record<string, string>
    }

    return extractPreferredLocationName(data)
  } catch {
    return null
  } finally {
    window.clearTimeout(timeoutId)
  }
}

function extractPreferredLocationName(data: {
  name?: string
  display_name?: string
  address?: Record<string, string>
}) {
  const address = data.address ?? {}

  return (
    address.city ||
    address.town ||
    address.village ||
    address.municipality ||
    address.suburb ||
    address.neighbourhood ||
    data.name ||
    address.hamlet ||
    address.county ||
    data.display_name?.split(',')[0] ||
    null
  )
}
