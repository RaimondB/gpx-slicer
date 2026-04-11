import './style.css'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

type TrackPoint = {
  lat: number
  lon: number
  ele?: number
  time?: string
}

type TrackSelection = {
  startIndex: number
  endIndex: number
  includeInExport: boolean
}

type TrackData = {
  id: string
  name: string
  sourceFile: string
  color: string
  points: TrackPoint[]
  cumulativeKm: number[]
  selection: TrackSelection
}

const STORAGE_KEY = 'gpx-slicer.v2.tracks'
const TRACK_COLORS = ['#d9480f', '#1971c2', '#2b8a3e', '#c2255c', '#5f3dc4', '#0b7285']

const state: {
  tracks: TrackData[]
  activeTrackId: string | null
  clickTarget: 'start' | 'end'
} = {
  tracks: [],
  activeTrackId: null,
  clickTarget: 'start',
}

const layers = new Map<string, L.Polyline>()
let map: L.Map
let activeLayer: L.Polyline | null = null
let selectedLayer: L.Polyline | null = null
let startMarker: L.CircleMarker | null = null
let endMarker: L.CircleMarker | null = null

const app = document.querySelector<HTMLDivElement>('#app')
if (!app) throw new Error('App root not found')

app.innerHTML = `
  <div class="shell">
    <aside class="panel">
      <h1>GPX Segment Tool</h1>
      <p class="sub">Upload GPX files, select highlighted sections, inspect stats, and export one merged GPX.</p>

      <label class="upload">
        <input id="file-input" type="file" accept=".gpx" multiple />
        <span>Upload GPX Files</span>
      </label>
      <button id="clear-storage" class="ghost" type="button">Clear Stored Tracks</button>
      <p id="upload-status" class="status"></p>

      <h2>Tracks</h2>
      <div id="track-list" class="track-list"></div>
    </aside>

    <main class="workspace">
      <div id="map"></div>

      <section class="controls">
        <div class="control-row">
          <div class="target-toggle">
            <button id="target-start" type="button" class="active">Map click sets start</button>
            <button id="target-end" type="button">Map click sets end</button>
          </div>
          <div class="shift-tools">
            <button id="shift-left" type="button" class="ghost">Shift Window Left</button>
            <button id="shift-right" type="button" class="ghost">Shift Window Right</button>
          </div>
        </div>

        <div class="slider-wrap">
          <label for="start-slider">Start Point</label>
          <input id="start-slider" type="range" min="0" max="1" value="0" step="1" />
        </div>
        <div class="slider-wrap">
          <label for="end-slider">End Point</label>
          <input id="end-slider" type="range" min="0" max="1" value="1" step="1" />
        </div>

        <div class="stats">
          <div><span>Total Track Length</span><strong id="total-km">0.00 km</strong></div>
          <div><span>Selected Distance</span><strong id="distance-km">0.00 km</strong></div>
          <div><span>Elevation Gain</span><strong id="gain-m">0 m</strong></div>
          <div><span>Elevation Loss</span><strong id="loss-m">0 m</strong></div>
          <div><span>Points in Segment</span><strong id="segment-points">0</strong></div>
        </div>

        <div class="profile-card">
          <h2>Elevation Profile</h2>
          <svg id="profile" viewBox="0 0 1000 240" preserveAspectRatio="none"></svg>
          <p id="profile-note" class="status"></p>
        </div>

        <button id="export-btn" type="button" class="export">Export Merged Selection GPX</button>
      </section>
    </main>
  </div>
`

const fileInput = document.querySelector<HTMLInputElement>('#file-input')!
const uploadStatus = document.querySelector<HTMLParagraphElement>('#upload-status')!
const trackList = document.querySelector<HTMLDivElement>('#track-list')!
const clearStorageBtn = document.querySelector<HTMLButtonElement>('#clear-storage')!
const startSlider = document.querySelector<HTMLInputElement>('#start-slider')!
const endSlider = document.querySelector<HTMLInputElement>('#end-slider')!
const totalKmEl = document.querySelector<HTMLElement>('#total-km')!
const distanceKm = document.querySelector<HTMLElement>('#distance-km')!
const gainM = document.querySelector<HTMLElement>('#gain-m')!
const lossM = document.querySelector<HTMLElement>('#loss-m')!
const segmentPoints = document.querySelector<HTMLElement>('#segment-points')!
const profile = document.querySelector<SVGElement>('#profile')!
const profileNote = document.querySelector<HTMLParagraphElement>('#profile-note')!
const targetStartBtn = document.querySelector<HTMLButtonElement>('#target-start')!
const targetEndBtn = document.querySelector<HTMLButtonElement>('#target-end')!
const shiftLeftBtn = document.querySelector<HTMLButtonElement>('#shift-left')!
const shiftRightBtn = document.querySelector<HTMLButtonElement>('#shift-right')!
const exportBtn = document.querySelector<HTMLButtonElement>('#export-btn')!

initMap()
restoreStoredTracks()
renderAll()

fileInput.addEventListener('change', async () => {
  const files = fileInput.files
  if (!files || files.length === 0) return

  uploadStatus.textContent = 'Parsing GPX files...'
  let added = 0
  let failed = 0

  for (const file of Array.from(files)) {
    try {
      const text = await file.text()
      const parsedTracks = parseGpxFile(text, file.name)
      for (const parsed of parsedTracks) {
        state.tracks.push(parsed)
        added += 1
      }
    } catch {
      failed += 1
    }
  }

  if (!state.activeTrackId && state.tracks[0]) {
    state.activeTrackId = state.tracks[0].id
  }

  sortTracks()
  uploadStatus.textContent = `Added ${added} track(s). Failed ${failed}.`
  fileInput.value = ''
  persistTracks()
  renderAll()
})

clearStorageBtn.addEventListener('click', () => {
  localStorage.removeItem(STORAGE_KEY)
  state.tracks = []
  state.activeTrackId = null
  uploadStatus.textContent = 'Cleared stored tracks.'
  renderAll()
})

trackList.addEventListener('change', (event) => {
  const target = event.target as HTMLInputElement
  if (target.matches('input[name="active-track"]')) {
    state.activeTrackId = target.value
    renderAll()
    return
  }
  if (target.matches('input[data-export-track]')) {
    const track = getTrack(target.dataset.exportTrack)
    if (!track) return
    track.selection.includeInExport = target.checked
    // If the active track was just hidden, switch to the first visible one
    if (!target.checked && track.id === state.activeTrackId) {
      const first = state.tracks.find((t) => t.selection.includeInExport)
      state.activeTrackId = first?.id ?? null
    }
    persistTracks()
    renderAll()
  }
})

targetStartBtn.addEventListener('click', () => setClickTarget('start'))
targetEndBtn.addEventListener('click', () => setClickTarget('end'))

startSlider.addEventListener('input', () => {
  const track = getActiveTrack()
  if (!track) return
  const value = clamp(Math.round(Number(startSlider.value)), 0, track.points.length - 2)
  track.selection.startIndex = Math.min(value, track.selection.endIndex - 1)
  refreshDerivedViews()
})

endSlider.addEventListener('input', () => {
  const track = getActiveTrack()
  if (!track) return
  const value = clamp(Math.round(Number(endSlider.value)), 1, track.points.length - 1)
  track.selection.endIndex = Math.max(value, track.selection.startIndex + 1)
  refreshDerivedViews()
})

shiftLeftBtn.addEventListener('click', () => shiftSelection(-1))
shiftRightBtn.addEventListener('click', () => shiftSelection(1))
exportBtn.addEventListener('click', () => {
  void exportMergedSelection()
})

function initMap() {
  map = L.map('map', {
    zoomControl: true,
    wheelPxPerZoomLevel: 300,
    wheelDebounceTime: 300,
  }).setView([51.6, 5.5], 7)
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(map)

  map.on('click', (event: L.LeafletMouseEvent) => {
    const track = getActiveTrack()
    if (!track) return

    const nearest = findNearestPointIndex(track.points, event.latlng.lat, event.latlng.lng)
    if (state.clickTarget === 'start') {
      track.selection.startIndex = Math.min(nearest, track.selection.endIndex - 1)
    } else {
      track.selection.endIndex = Math.max(nearest, track.selection.startIndex + 1)
    }
    refreshDerivedViews()
  })
}

function parseGpxFile(xmlText: string, sourceFile: string): TrackData[] {
  const parser = new DOMParser()
  const xml = parser.parseFromString(xmlText, 'text/xml')
  const parseError = xml.querySelector('parsererror')
  if (parseError) throw new Error('Invalid XML')

  const trkElements = Array.from(xml.getElementsByTagName('trk'))
  if (trkElements.length === 0) throw new Error('No tracks found')

  // Merge ALL <trk> and their <trkseg> into one flat point sequence per file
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
          time: timeText ? timeText : undefined,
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
      color: TRACK_COLORS[state.tracks.length % TRACK_COLORS.length],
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

function buildCumulativeKm(points: TrackPoint[]): number[] {
  const cumulative: number[] = [0]
  for (let i = 1; i < points.length; i += 1) {
    cumulative[i] = cumulative[i - 1] + haversineKm(points[i - 1], points[i])
  }
  return cumulative
}

function haversineKm(a: TrackPoint, b: TrackPoint): number {
  const r = 6371
  const dLat = toRadians(b.lat - a.lat)
  const dLon = toRadians(b.lon - a.lon)
  const c1 = Math.sin(dLat / 2)
  const c2 = Math.sin(dLon / 2)
  const aa = c1 * c1 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * c2 * c2
  const c = 2 * Math.atan2(Math.sqrt(aa), Math.sqrt(1 - aa))
  return r * c
}

function toRadians(value: number) {
  return (value * Math.PI) / 180
}

function findNearestPointIndex(points: TrackPoint[], lat: number, lon: number): number {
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

function setClickTarget(target: 'start' | 'end') {
  state.clickTarget = target
  targetStartBtn.classList.toggle('active', target === 'start')
  targetEndBtn.classList.toggle('active', target === 'end')
}

function shiftSelection(direction: -1 | 1) {
  const track = getActiveTrack()
  if (!track) return

  const span = track.selection.endIndex - track.selection.startIndex
  const proposedStart = clamp(track.selection.startIndex + direction, 0, track.points.length - span - 1)
  track.selection.startIndex = proposedStart
  track.selection.endIndex = proposedStart + span
  refreshDerivedViews()
}

function sortTracks() {
  state.tracks.sort((a, b) => {
    const latDiff = b.points[0].lat - a.points[0].lat
    if (latDiff !== 0) return latDiff // north (high lat) first
    return b.points[0].lon - a.points[0].lon // east (high lon) first
  })
}

function renderAll() {
  renderTrackList()
  renderMapTracks()
  refreshDerivedViews()
}

function renderTrackList() {
  if (state.tracks.length === 0) {
    trackList.innerHTML = '<p class="status">No tracks loaded yet.</p>'
    return
  }

  trackList.innerHTML = state.tracks
    .map((track) => {
      const totalKm = track.cumulativeKm[track.cumulativeKm.length - 1]
      return `
      <label class="track-item">
        <input type="radio" name="active-track" value="${track.id}" ${track.id === state.activeTrackId ? 'checked' : ''}>
        <span class="swatch" style="background:${track.color}"></span>
        <span>
          <strong>${escapeXml(track.name)}</strong>
          <small>${escapeXml(track.sourceFile)} | ${totalKm.toFixed(2)} km</small>
        </span>
        <input type="checkbox" data-export-track="${track.id}" ${track.selection.includeInExport ? 'checked' : ''} title="Include this selection in merged export" />
      </label>
    `
    })
    .join('')
}

function renderMapTracks() {
  layers.forEach((layer) => layer.remove())
  layers.clear()

  for (const track of state.tracks) {
    if (!track.selection.includeInExport) continue
    const poly = L.polyline(
      track.points.map((p) => [p.lat, p.lon] as [number, number]),
      { color: track.color, weight: 3, opacity: 0.7 },
    ).addTo(map)
    layers.set(track.id, poly)
  }

  const active = getActiveTrack()
  if (!active) return
  const activePolyline = layers.get(active.id)
  if (activePolyline) {
    map.fitBounds(activePolyline.getBounds(), { padding: [24, 24], maxZoom: 15 })
  }
}

function refreshDerivedViews() {
  const track = getActiveTrack()
  if (!track) {
    totalKmEl.textContent = '0.00 km'
    distanceKm.textContent = '0.00 km'
    gainM.textContent = '0 m'
    lossM.textContent = '0 m'
    segmentPoints.textContent = '0'
    profile.innerHTML = ''
    profileNote.textContent = 'Upload and select a track to see profile data.'
    return
  }

  const selection = track.selection
  const start = selection.startIndex
  const end = selection.endIndex

  startSlider.max = String(track.points.length - 2)
  endSlider.max = String(track.points.length - 1)
  startSlider.value = String(start)
  endSlider.value = String(end)

  const trackTotalKm = track.cumulativeKm[track.cumulativeKm.length - 1]
  const selectedKm = track.cumulativeKm[end] - track.cumulativeKm[start]
  const elevation = computeElevationStats(track.points, start, end)

  totalKmEl.textContent = `${trackTotalKm.toFixed(2)} km`
  distanceKm.textContent = `${selectedKm.toFixed(2)} km`
  gainM.textContent = `${Math.round(elevation.gain)} m`
  lossM.textContent = `${Math.round(elevation.loss)} m`
  segmentPoints.textContent = String(end - start + 1)

  drawProfile(track)
  highlightSelection(track)
  persistTracks()
}

function computeElevationStats(points: TrackPoint[], start: number, end: number) {
  let gain = 0
  let loss = 0
  for (let i = start + 1; i <= end; i += 1) {
    const prev = points[i - 1].ele
    const curr = points[i].ele
    if (!Number.isFinite(prev) || !Number.isFinite(curr)) continue
    const delta = (curr as number) - (prev as number)
    if (delta > 0) gain += delta
    if (delta < 0) loss += Math.abs(delta)
  }
  return { gain, loss }
}

function drawProfile(track: TrackData) {
  const withEle = track.points.filter((p) => Number.isFinite(p.ele))
  if (withEle.length < 2) {
    profile.innerHTML = ''
    profileNote.textContent = 'This track has no usable elevation data.'
    return
  }

  profileNote.textContent = ''
  const width = 1000
  const height = 240
  const pad = 16
  const minEle = Math.min(...withEle.map((p) => p.ele as number))
  const maxEle = Math.max(...withEle.map((p) => p.ele as number))
  const spread = Math.max(maxEle - minEle, 1)
  const totalKm = track.cumulativeKm[track.cumulativeKm.length - 1] || 1

  const pointsLine = track.points
    .map((point, idx) => {
      const x = pad + (track.cumulativeKm[idx] / totalKm) * (width - pad * 2)
      const y = height - pad - (((point.ele ?? minEle) - minEle) / spread) * (height - pad * 2)
      return `${x},${y}`
    })
    .join(' ')

  const selection = track.selection
  const selectedLine = track.points
    .slice(selection.startIndex, selection.endIndex + 1)
    .map((point, localIdx) => {
      const idx = selection.startIndex + localIdx
      const x = pad + (track.cumulativeKm[idx] / totalKm) * (width - pad * 2)
      const y = height - pad - (((point.ele ?? minEle) - minEle) / spread) * (height - pad * 2)
      return `${x},${y}`
    })
    .join(' ')

  profile.innerHTML = `
    <polyline points="${pointsLine}" fill="none" stroke="#b8c5cf" stroke-width="2" />
    <polyline points="${selectedLine}" fill="none" stroke="#d9480f" stroke-width="4" />
  `
}

function highlightSelection(track: TrackData) {
  if (activeLayer) activeLayer.remove()
  if (selectedLayer) selectedLayer.remove()
  if (startMarker) startMarker.remove()
  if (endMarker) endMarker.remove()

  const base = layers.get(track.id)
  if (base) {
    activeLayer = L.polyline(track.points.map((p) => [p.lat, p.lon] as [number, number]), {
      color: '#111827',
      weight: 5,
      opacity: 0.25,
    }).addTo(map)
    base.bringToFront()
  }

  const selectedPoints = track.points.slice(track.selection.startIndex, track.selection.endIndex + 1)
  selectedLayer = L.polyline(selectedPoints.map((p) => [p.lat, p.lon] as [number, number]), {
    color: '#d9480f',
    weight: 6,
    opacity: 0.95,
  }).addTo(map)

  const startPoint = track.points[track.selection.startIndex]
  const endPoint = track.points[track.selection.endIndex]
  startMarker = L.circleMarker([startPoint.lat, startPoint.lon], {
    radius: 7,
    color: '#2b8a3e',
    fillColor: '#2b8a3e',
    fillOpacity: 0.95,
  }).addTo(map)
  endMarker = L.circleMarker([endPoint.lat, endPoint.lon], {
    radius: 7,
    color: '#c2255c',
    fillColor: '#c2255c',
    fillOpacity: 0.95,
  }).addTo(map)
}

async function exportMergedSelection() {
  const selectedTracks = state.tracks.filter((track) => track.selection.includeInExport)
  if (selectedTracks.length === 0) {
    uploadStatus.textContent = 'Select at least one track for export.'
    return
  }

  uploadStatus.textContent = 'Preparing export name suggestion...'
  const exportName = await promptForExportName(selectedTracks)
  if (!exportName) {
    uploadStatus.textContent = 'Export cancelled.'
    return
  }

  const segmentsXml = selectedTracks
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

  const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="gpx-slicer" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>${escapeXml(exportName)}</name>
    ${segmentsXml}
  </trk>
</gpx>`

  const blob = new Blob([gpx], { type: 'application/gpx+xml' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${toFileSafeName(exportName)}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.gpx`
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)

  const summary = selectedTracks
    .map((t) => {
      const fromKm = t.cumulativeKm[t.selection.startIndex].toFixed(2)
      const toKm = t.cumulativeKm[t.selection.endIndex].toFixed(2)
      return `${t.name} (${fromKm}–${toKm} km)`
    })
    .join(', ')
  uploadStatus.textContent = `Exported ${exportName}: ${summary}`
}

async function promptForExportName(tracks: TrackData[]) {
  const fallbackName = buildFallbackExportName(tracks)
  const locationHint = await suggestLocationName(tracks)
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

async function suggestLocationName(tracks: TrackData[]) {
  const referenceTrack = getActiveTrack() && tracks.some((track) => track.id === state.activeTrackId) ? getActiveTrack() : tracks[0]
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

function persistTracks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tracks))
  } catch {
    uploadStatus.textContent = 'Could not persist tracks. Local storage may be full.'
  }
}

function restoreStoredTracks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as TrackData[]
    state.tracks = parsed
      .filter((t) => Array.isArray(t.points) && t.points.length > 1)
      .map((t) => {
        // Rebuild cumulative distances so stale stored values never cause wrong slices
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
    sortTracks()
    if (state.tracks[0]) {
      state.activeTrackId = state.tracks[0].id
      uploadStatus.textContent = `Restored ${state.tracks.length} track(s) from local storage.`
    }
  } catch {
    localStorage.removeItem(STORAGE_KEY)
  }
}

function getTrack(id?: string) {
  if (!id) return null
  return state.tracks.find((track) => track.id === id) ?? null
}

function getActiveTrack() {
  return getTrack(state.activeTrackId ?? undefined)
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function escapeXml(input: string) {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function toFileSafeName(input: string) {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'gpx-export'
}
