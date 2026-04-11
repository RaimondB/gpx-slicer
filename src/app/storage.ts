import { STORAGE_KEY } from './constants'
import { buildCumulativeKm } from './gpx'
import type { TrackData } from './types'
import { clamp } from './utils'

export function saveTracks(tracks: TrackData[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tracks))
}

export function clearStoredTracks() {
  localStorage.removeItem(STORAGE_KEY)
}

export function restoreTracks(): TrackData[] {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return []

  const parsed = JSON.parse(raw) as TrackData[]
  return parsed
    .filter((t) => Array.isArray(t.points) && t.points.length > 1)
    .map((t) => {
      const cum = buildCumulativeKm(t.points)
      const maxIdx = t.points.length - 1
      return {
        ...t,
        cumulativeKm: cum,
        selection: {
          startIndex: clamp(t.selection?.startIndex ?? 0, 0, maxIdx - 1),
          endIndex: clamp(t.selection?.endIndex ?? maxIdx, 1, maxIdx),
          includeInExport: t.selection?.includeInExport ?? true,
        },
      }
    })
}
