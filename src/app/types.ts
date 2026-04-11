export type ClickTarget = 'start' | 'end'

export type TrackPoint = {
  lat: number
  lon: number
  ele?: number
  time?: string
}

export type TrackSelection = {
  startIndex: number
  endIndex: number
  includeInExport: boolean
}

export type TrackData = {
  id: string
  name: string
  sourceFile: string
  color: string
  points: TrackPoint[]
  cumulativeKm: number[]
  selection: TrackSelection
}

export type AppState = {
  tracks: TrackData[]
  activeTrackId: string | null
  clickTarget: ClickTarget
}

export type ElevationStats = {
  gain: number
  loss: number
}

export type ProfileElements = {
  svgContent: string
  note: string
}
