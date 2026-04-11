export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function escapeXml(input: string) {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

export function toFileSafeName(input: string) {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'gpx-export'
}

function toRadians(value: number) {
  return (value * Math.PI) / 180
}

export function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = 6371
  const dLat = toRadians(b.lat - a.lat)
  const dLon = toRadians(b.lon - a.lon)
  const c1 = Math.sin(dLat / 2)
  const c2 = Math.sin(dLon / 2)
  const aa = c1 * c1 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * c2 * c2
  const c = 2 * Math.atan2(Math.sqrt(aa), Math.sqrt(1 - aa))
  return r * c
}
