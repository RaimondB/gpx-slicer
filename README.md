# GPX Slicer

A lightweight local-first web tool for slicing GPX tracks.

## Features

- Upload multiple `.gpx` files at once
- Render each track on an interactive map
- Select segment start/end by:
  - clicking on the map (nearest-point snap)
  - moving start/end range sliders
- Shift the selected segment window left/right along the track
- Live metrics for selected segment:
  - distance in km
  - elevation gain/loss
  - number of points
- Elevation profile with highlighted selected section
- Export one merged GPX containing all tracks marked for export
- Persist loaded tracks and selections in browser local storage

## Tech

- Vite + TypeScript
- Leaflet
- No backend

## Local Run

```bash
npm install
npm run dev
# or open browser automatically
npm run launch
```

Open the URL shown in the terminal (usually `http://localhost:5173`).

## Build

```bash
npm run build
npm run preview
```

## Notes

- Map tiles come from OpenStreetMap and require internet access.
- The app itself is fully client-side and does not upload GPX files to a server.

## License

This project is licensed under the GNU General Public License v3.0 (GPL-3.0).
