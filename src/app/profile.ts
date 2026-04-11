import type { ElevationStats, ProfileElements, TrackData, TrackPoint } from './types'

export function computeElevationStats(points: TrackPoint[], start: number, end: number): ElevationStats {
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

function niceStep(range: number, targetTicks: number): number {
  const rough = range / targetTicks
  const mag = Math.pow(10, Math.floor(Math.log10(rough)))
  const norm = rough / mag
  let step: number
  if (norm < 1.5) step = 1
  else if (norm < 3.5) step = 2
  else if (norm < 7.5) step = 5
  else step = 10
  return step * mag
}

export function buildProfile(track: TrackData): ProfileElements {
  const withEle = track.points.filter((p) => Number.isFinite(p.ele))
  if (withEle.length < 2) {
    return {
      svgContent: '',
      note: 'This track has no usable elevation data.',
    }
  }

  const width = 1000
  const height = 240
  const padLeft = 50
  const padRight = 16
  const padTop = 16
  const padBottom = 50
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom

  const minEle = Math.min(...withEle.map((p) => p.ele as number))
  const maxEle = Math.max(...withEle.map((p) => p.ele as number))
  const spread = Math.max(maxEle - minEle, 1)
  const totalKm = track.cumulativeKm[track.cumulativeKm.length - 1] || 1

  const toX = (km: number) => padLeft + (km / totalKm) * plotW
  const toY = (ele: number) => height - padBottom - ((ele - minEle) / spread) * plotH

  const pointsLine = track.points
    .map((point, idx) => `${toX(track.cumulativeKm[idx])},${toY(point.ele ?? minEle)}`)
    .join(' ')

  const selection = track.selection
  const selectedLine = track.points
    .slice(selection.startIndex, selection.endIndex + 1)
    .map((point, localIdx) => {
      const idx = selection.startIndex + localIdx
      return `${toX(track.cumulativeKm[idx])},${toY(point.ele ?? minEle)}`
    })
    .join(' ')

  // Y-axis: elevation ticks and horizontal grid lines
  const eleStep = niceStep(spread, 5)
  const eleStart = Math.ceil(minEle / eleStep) * eleStep
  let yAxisSvg = ''
  for (let e = eleStart; e <= maxEle; e += eleStep) {
    const y = toY(e)
    yAxisSvg += `<line x1="${padLeft}" y1="${y}" x2="${padLeft + plotW}" y2="${y}" stroke="#ddd" stroke-width="1" stroke-dasharray="4 4" />`
    yAxisSvg += `<line x1="${padLeft - 4}" y1="${y}" x2="${padLeft}" y2="${y}" stroke="#888" stroke-width="1" />`
    yAxisSvg += `<text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#666">${Math.round(e)} m</text>`
  }

  // X-axis: distance ticks
  const kmStep = niceStep(totalKm, 8)
  const kmStart = Math.ceil(0 / kmStep) * kmStep || kmStep
  let xAxisSvg = ''
  for (let k = kmStart; k <= totalKm; k += kmStep) {
    const x = toX(k)
    xAxisSvg += `<line x1="${x}" y1="${height - padBottom}" x2="${x}" y2="${height - padBottom + 4}" stroke="#888" stroke-width="1" />`
    xAxisSvg += `<text x="${x}" y="${height - padBottom + 16}" text-anchor="middle" font-size="11" fill="#666">${Math.round(k)} km</text>`
  }

  // Axis lines
  const axes = `<line x1="${padLeft}" y1="${padTop}" x2="${padLeft}" y2="${height - padBottom}" stroke="#888" stroke-width="1" />` +
    `<line x1="${padLeft}" y1="${height - padBottom}" x2="${padLeft + plotW}" y2="${height - padBottom}" stroke="#888" stroke-width="1" />`

  return {
    note: '',
    svgContent: `
    ${axes}
    ${yAxisSvg}
    ${xAxisSvg}
    <polyline points="${pointsLine}" fill="none" stroke="#b8c5cf" stroke-width="2" />
    <polyline points="${selectedLine}" fill="none" stroke="#d9480f" stroke-width="4" />
  `,
  }
}
