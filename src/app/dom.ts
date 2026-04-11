export function getRequiredElement<T extends Element>(selector: string) {
  const element = document.querySelector<T>(selector)
  if (!element) {
    throw new Error(`Element not found: ${selector}`)
  }
  return element
}

export function renderAppTemplate(root: HTMLDivElement) {
  root.innerHTML = `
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
}

export type AppElements = {
  fileInput: HTMLInputElement
  uploadStatus: HTMLParagraphElement
  trackList: HTMLDivElement
  clearStorageBtn: HTMLButtonElement
  startSlider: HTMLInputElement
  endSlider: HTMLInputElement
  totalKmEl: HTMLElement
  distanceKm: HTMLElement
  gainM: HTMLElement
  lossM: HTMLElement
  segmentPoints: HTMLElement
  profile: SVGElement
  profileNote: HTMLParagraphElement
  targetStartBtn: HTMLButtonElement
  targetEndBtn: HTMLButtonElement
  shiftLeftBtn: HTMLButtonElement
  shiftRightBtn: HTMLButtonElement
  exportBtn: HTMLButtonElement
}

export function queryAppElements(): AppElements {
  return {
    fileInput: getRequiredElement<HTMLInputElement>('#file-input'),
    uploadStatus: getRequiredElement<HTMLParagraphElement>('#upload-status'),
    trackList: getRequiredElement<HTMLDivElement>('#track-list'),
    clearStorageBtn: getRequiredElement<HTMLButtonElement>('#clear-storage'),
    startSlider: getRequiredElement<HTMLInputElement>('#start-slider'),
    endSlider: getRequiredElement<HTMLInputElement>('#end-slider'),
    totalKmEl: getRequiredElement<HTMLElement>('#total-km'),
    distanceKm: getRequiredElement<HTMLElement>('#distance-km'),
    gainM: getRequiredElement<HTMLElement>('#gain-m'),
    lossM: getRequiredElement<HTMLElement>('#loss-m'),
    segmentPoints: getRequiredElement<HTMLElement>('#segment-points'),
    profile: getRequiredElement<SVGElement>('#profile'),
    profileNote: getRequiredElement<HTMLParagraphElement>('#profile-note'),
    targetStartBtn: getRequiredElement<HTMLButtonElement>('#target-start'),
    targetEndBtn: getRequiredElement<HTMLButtonElement>('#target-end'),
    shiftLeftBtn: getRequiredElement<HTMLButtonElement>('#shift-left'),
    shiftRightBtn: getRequiredElement<HTMLButtonElement>('#shift-right'),
    exportBtn: getRequiredElement<HTMLButtonElement>('#export-btn'),
  }
}
