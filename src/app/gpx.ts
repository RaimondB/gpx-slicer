import { TRACK_COLORS } from './constants'
import type { TrackData, TrackPoint } from './types'
import { escapeXml, haversineKm } from './utils'

export function parseGpxFile(xmlText: string, sourceFile: string, trackIndex: number): TrackData[] {
  const parser = new DOMParser()
  const xml = parser.parseFromString(xmlText, 'text/xml')
  const parseError = xml.querySelector('parsererror')
  if (parseError) throw new Error('Invalid XML')

  const trkElements = Array.from(xml.getElementsByTagName('trk'))
  if (trkElements.length === 0) throw new Error('No tracks found')

  const allPoints = trkElements.flatMap((trk) =>
    Array.from(trk.getElementsByTagName('trkpt'))
      .map((node) => {
        const lat = Number(node.getAttribute('lat'))
        const lon = Number(node.getAttribute('lon'))
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
        const eleText = node.getElementsByTagName('ele')[0]?.textContent
        const timeText = node.getElementsByTagName('time')[0]?.textContent
        return {
          lat,
          lon,
          ele: eleText ? Number(eleText) : undefined,
          time: timeText || undefined,
        }
      })
      .filter((p): p is NonNullable<typeof p> => p !== null),
  )

  if (allPoints.length < 2) throw new Error('Too few points')

  const firstName = trkElements[0].getElementsByTagName('name')[0]?.textContent?.trim()
  const name = firstName || sourceFile.replace(/\.gpx$/i, '')
  const id = crypto.randomUUID()

  return [
    {
      id,
      name,
      sourceFile,
      color: TRACK_COLORS[trackIndex % TRACK_COLORS.length],
      points: allPoints,
      cumulativeKm: buildCumulativeKm(allPoints),
      selection: {
        startIndex: 0,
        endIndex: allPoints.length - 1,
        includeInExport: true,
      },
    },
  ]
}

export function buildCumulativeKm(points: TrackPoint[]): number[] {
  const cumulative: number[] = [0]
  for (let i = 1; i < points.length; i += 1) {
    cumulative[i] = cumulative[i - 1] + haversineKm(points[i - 1], points[i])
  }
  return cumulative
}

export function findNearestPointIndex(points: TrackPoint[], lat: number, lon: number): number {
  let nearest = 0
  let best = Number.POSITIVE_INFINITY

  for (let i = 0; i < points.length; i += 1) {
    const dLat = points[i].lat - lat
    const dLon = points[i].lon - lon
    const sq = dLat * dLat + dLon * dLon
    if (sq < best) {
      best = sq
      nearest = i
    }
  }
  return nearest
}

export function sortTracks(tracks: TrackData[]) {
  tracks.sort((a, b) => {
    const latDiff = b.points[0].lat - a.points[0].lat
    if (latDiff !== 0) return latDiff
    return b.points[0].lon - a.points[0].lon
  })
}

export function buildMergedSelectionGpx(tracks: TrackData[], exportName: string) {
  const segmentsXml = tracks
    .map((track) => {
      const slice = track.points.slice(track.selection.startIndex, track.selection.endIndex + 1)
      const pointsXml = slice
        .map((point) => {
          const eleXml = Number.isFinite(point.ele) ? `<ele>${(point.ele as number).toFixed(2)}</ele>` : ''
          const timeXml = point.time ? `<time>${escapeXml(point.time)}</time>` : ''
          return `<trkpt lat="${point.lat}" lon="${point.lon}">${eleXml}${timeXml}</trkpt>`
        })
        .join('')
      return `<trkseg>${pointsXml}</trkseg>`
    })
    .join('')

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="gpx-slicer" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>${escapeXml(exportName)}</name>
    ${segmentsXml}
  </trk>
</gpx>`
}
