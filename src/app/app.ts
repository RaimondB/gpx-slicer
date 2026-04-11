import { renderAppTemplate, queryAppElements, type AppElements } from './dom'
import { parseGpxFile, findNearestPointIndex, sortTracks, buildMergedSelectionGpx } from './gpx'
import { createMapView } from './mapView'
import { promptForExportName } from './naming'
import { buildProfile, computeElevationStats } from './profile'
import { clearStoredTracks, restoreTracks, saveTracks } from './storage'
import type { AppState, ClickTarget } from './types'
import { clamp, escapeXml, toFileSafeName } from './utils'

export function startApp() {
  const root = document.querySelector<HTMLDivElement>('#app')
  if (!root) throw new Error('App root not found')

  renderAppTemplate(root)
  const elements = queryAppElements()

  const state: AppState = {
    tracks: [],
    activeTrackId: null,
    clickTarget: 'start',
  }

  const mapView = createMapView({
    onTrackClick: (lat, lon) => {
      const track = getActiveTrack(state)
      if (!track) return

      const nearest = findNearestPointIndex(track.points, lat, lon)
      if (state.clickTarget === 'start') {
        track.selection.startIndex = Math.min(nearest, track.selection.endIndex - 1)
      } else {
        track.selection.endIndex = Math.max(nearest, track.selection.startIndex + 1)
      }
      refreshDerivedViews(state, elements, mapView)
    },
  })

  mapView.init('map')

  restoreState(state, elements)
  renderAll(state, elements, mapView)
  bindEvents(state, elements, mapView)
}

function bindEvents(state: AppState, elements: AppElements, mapView: ReturnType<typeof createMapView>) {
  elements.fileInput.addEventListener('change', async () => {
    const files = elements.fileInput.files
    if (!files || files.length === 0) return

    elements.uploadStatus.textContent = 'Parsing GPX files...'
    let added = 0
    let failed = 0

    for (const file of Array.from(files)) {
      try {
        const text = await file.text()
        const parsedTracks = parseGpxFile(text, file.name, state.tracks.length)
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

    sortTracks(state.tracks)
    elements.uploadStatus.textContent = `Added ${added} track(s). Failed ${failed}.`
    elements.fileInput.value = ''
    persistState(state, elements)
    renderAll(state, elements, mapView)
  })

  elements.clearStorageBtn.addEventListener('click', () => {
    clearStoredTracks()
    state.tracks = []
    state.activeTrackId = null
    elements.uploadStatus.textContent = 'Cleared stored tracks.'
    renderAll(state, elements, mapView)
  })

  elements.trackList.addEventListener('change', (event) => {
    const target = event.target as HTMLInputElement
    if (target.matches('input[name="active-track"]')) {
      state.activeTrackId = target.value
      renderAll(state, elements, mapView)
      return
    }

    if (target.matches('input[data-export-track]')) {
      const track = getTrack(state, target.dataset.exportTrack)
      if (!track) return
      track.selection.includeInExport = target.checked
      if (!target.checked && track.id === state.activeTrackId) {
        const first = state.tracks.find((t) => t.selection.includeInExport)
        state.activeTrackId = first?.id ?? null
      }
      persistState(state, elements)
      renderAll(state, elements, mapView)
    }
  })

  elements.targetStartBtn.addEventListener('click', () => setClickTarget(state, elements, 'start'))
  elements.targetEndBtn.addEventListener('click', () => setClickTarget(state, elements, 'end'))

  elements.startSlider.addEventListener('input', () => {
    const track = getActiveTrack(state)
    if (!track) return
    const value = clamp(Math.round(Number(elements.startSlider.value)), 0, track.points.length - 2)
    track.selection.startIndex = Math.min(value, track.selection.endIndex - 1)
    refreshDerivedViews(state, elements, mapView)
  })

  elements.endSlider.addEventListener('input', () => {
    const track = getActiveTrack(state)
    if (!track) return
    const value = clamp(Math.round(Number(elements.endSlider.value)), 1, track.points.length - 1)
    track.selection.endIndex = Math.max(value, track.selection.startIndex + 1)
    refreshDerivedViews(state, elements, mapView)
  })

  elements.shiftLeftBtn.addEventListener('click', () => shiftSelection(state, elements, mapView, -1))
  elements.shiftRightBtn.addEventListener('click', () => shiftSelection(state, elements, mapView, 1))

  elements.exportBtn.addEventListener('click', () => {
    void exportMergedSelection(state, elements)
  })
}

function setClickTarget(state: AppState, elements: AppElements, target: ClickTarget) {
  state.clickTarget = target
  elements.targetStartBtn.classList.toggle('active', target === 'start')
  elements.targetEndBtn.classList.toggle('active', target === 'end')
}

function shiftSelection(
  state: AppState,
  elements: AppElements,
  mapView: ReturnType<typeof createMapView>,
  direction: -1 | 1,
) {
  const track = getActiveTrack(state)
  if (!track) return

  const span = track.selection.endIndex - track.selection.startIndex
  const proposedStart = clamp(track.selection.startIndex + direction, 0, track.points.length - span - 1)
  track.selection.startIndex = proposedStart
  track.selection.endIndex = proposedStart + span
  refreshDerivedViews(state, elements, mapView)
}

function renderAll(state: AppState, elements: AppElements, mapView: ReturnType<typeof createMapView>) {
  renderTrackList(state, elements)
  mapView.renderTracks(state.tracks, state.activeTrackId)
  refreshDerivedViews(state, elements, mapView)
}

function renderTrackList(state: AppState, elements: AppElements) {
  if (state.tracks.length === 0) {
    elements.trackList.innerHTML = '<p class="status">No tracks loaded yet.</p>'
    return
  }

  elements.trackList.innerHTML = state.tracks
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

function refreshDerivedViews(state: AppState, elements: AppElements, mapView: ReturnType<typeof createMapView>) {
  const track = getActiveTrack(state)
  if (!track) {
    elements.totalKmEl.textContent = '0.00 km'
    elements.distanceKm.textContent = '0.00 km'
    elements.gainM.textContent = '0 m'
    elements.lossM.textContent = '0 m'
    elements.segmentPoints.textContent = '0'
    elements.profile.innerHTML = ''
    elements.profileNote.textContent = 'Upload and select a track to see profile data.'
    mapView.clearSelection()
    return
  }

  const start = track.selection.startIndex
  const end = track.selection.endIndex

  elements.startSlider.max = String(track.points.length - 2)
  elements.endSlider.max = String(track.points.length - 1)
  elements.startSlider.value = String(start)
  elements.endSlider.value = String(end)

  const trackTotalKm = track.cumulativeKm[track.cumulativeKm.length - 1]
  const selectedKm = track.cumulativeKm[end] - track.cumulativeKm[start]
  const elevation = computeElevationStats(track.points, start, end)

  elements.totalKmEl.textContent = `${trackTotalKm.toFixed(2)} km`
  elements.distanceKm.textContent = `${selectedKm.toFixed(2)} km`
  elements.gainM.textContent = `${Math.round(elevation.gain)} m`
  elements.lossM.textContent = `${Math.round(elevation.loss)} m`
  elements.segmentPoints.textContent = String(end - start + 1)

  const profileView = buildProfile(track)
  elements.profile.innerHTML = profileView.svgContent
  elements.profileNote.textContent = profileView.note

  mapView.highlightSelection(track)
  persistState(state, elements)
}

async function exportMergedSelection(state: AppState, elements: AppElements) {
  const selectedTracks = state.tracks.filter((track) => track.selection.includeInExport)
  if (selectedTracks.length === 0) {
    elements.uploadStatus.textContent = 'Select at least one track for export.'
    return
  }

  elements.uploadStatus.textContent = 'Preparing export name suggestion...'
  const exportName = await promptForExportName(selectedTracks, state.activeTrackId)
  if (!exportName) {
    elements.uploadStatus.textContent = 'Export cancelled.'
    return
  }

  const gpx = buildMergedSelectionGpx(selectedTracks, exportName)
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
  elements.uploadStatus.textContent = `Exported ${exportName}: ${summary}`
}

function persistState(state: AppState, elements: AppElements) {
  try {
    saveTracks(state.tracks)
  } catch {
    elements.uploadStatus.textContent = 'Could not persist tracks. Local storage may be full.'
  }
}

function restoreState(state: AppState, elements: AppElements) {
  try {
    state.tracks = restoreTracks()
    sortTracks(state.tracks)
    if (state.tracks[0]) {
      state.activeTrackId = state.tracks[0].id
      elements.uploadStatus.textContent = `Restored ${state.tracks.length} track(s) from local storage.`
    }
  } catch {
    clearStoredTracks()
  }
}

function getTrack(state: AppState, id?: string) {
  if (!id) return null
  return state.tracks.find((track) => track.id === id) ?? null
}

function getActiveTrack(state: AppState) {
  return getTrack(state, state.activeTrackId ?? undefined)
}
