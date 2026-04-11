import L from 'leaflet'
import type { TrackData } from './types'

type MapViewOptions = {
  onTrackClick: (lat: number, lon: number) => void
}

export type MapView = ReturnType<typeof createMapView>

export function createMapView(options: MapViewOptions) {
  const layers = new Map<string, L.Polyline>()
  let map: L.Map
  let activeLayer: L.Polyline | null = null
  let selectedLayer: L.Polyline | null = null
  let startMarker: L.CircleMarker | null = null
  let endMarker: L.CircleMarker | null = null

  function init(containerId: string) {
    map = L.map(containerId, {
      zoomControl: true,
      wheelPxPerZoomLevel: 200,
      wheelDebounceTime: 300,
    }).setView([51.6, 5.5], 7)

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map)

    map.on('click', (event: L.LeafletMouseEvent) => {
      options.onTrackClick(event.latlng.lat, event.latlng.lng)
    })
  }

  function renderTracks(tracks: TrackData[], activeTrackId: string | null) {
    layers.forEach((layer) => layer.remove())
    layers.clear()

    for (const track of tracks) {
      if (!track.selection.includeInExport) continue
      const poly = L.polyline(
        track.points.map((p) => [p.lat, p.lon] as [number, number]),
        { color: track.color, weight: 3, opacity: 0.7 },
      ).addTo(map)
      layers.set(track.id, poly)
    }

    if (!activeTrackId) return
    const activePolyline = layers.get(activeTrackId)
    if (activePolyline) {
      map.fitBounds(activePolyline.getBounds(), { padding: [24, 24], maxZoom: 15 })
    }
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

  function clearSelection() {
    if (activeLayer) activeLayer.remove()
    if (selectedLayer) selectedLayer.remove()
    if (startMarker) startMarker.remove()
    if (endMarker) endMarker.remove()
    activeLayer = null
    selectedLayer = null
    startMarker = null
    endMarker = null
  }

  return {
    init,
    renderTracks,
    highlightSelection,
    clearSelection,
  }
}
