import { Icon } from '../../lib/icons';
import actions from '../../engine/actions';
export function ExportDrawer() {
  return (
    <div id="export-drawer" className="sheet-drawer fixed bottom-0 left-0 right-0 z-40 bg-slate-900/98 backdrop-blur-xl border-t border-slate-700/80 rounded-t-3xl p-5 max-h-[88vh] overflow-y-auto">
      <div className="flex justify-between items-center mb-3">
        <h3 className="text-sm font-bold tracking-wide uppercase text-emerald-400 flex items-center gap-2">
          <Icon name="download" className="w-4 h-4" />
          {' Export Vector, Video & Data '}
        </h3>
        <button onClick={() => { actions.closeDrawers() }} className="text-slate-400 hover:text-white p-1">
          <Icon name="x" className="w-5 h-5" />
        </button>
      </div>
      {/* Multi-Format Export Buttons Grid */}
      <div className="grid grid-cols-2 gap-2.5 mb-3.5">
        {/* Alight Motion XML Project */}
        <button onClick={() => { actions.downloadAlightMotionXML() }} className="col-span-2 p-3.5 bg-gradient-to-r from-rose-600 via-pink-600 to-purple-600 hover:from-rose-500 hover:to-purple-500 active:scale-[0.98] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-rose-950/50 transition">
          <Icon name="film" className="w-4 h-4" />
          {' Export Alight Motion Project (.xml) '}
        </button>
        {/* GeoJSON */}
        <button onClick={() => { actions.downloadGeoJSON() }} className="p-3 bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-950/40">
          <Icon name="code-2" className="w-4 h-4" />
          {' Save .geojson '}
        </button>
        {/* SVG Vector */}
        <button onClick={() => { actions.downloadSVG() }} className="p-3 bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-950/40">
          <Icon name="shapes" className="w-4 h-4" />
          {' Export .svg '}
        </button>
        {/* GIS XML / KML */}
        <button onClick={() => { actions.downloadXML() }} className="p-3 bg-amber-600 hover:bg-amber-500 active:scale-[0.98] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-lg shadow-amber-950/40">
          <Icon name="file-code" className="w-4 h-4" />
          {' GIS .xml (KML) '}
        </button>
        {/* Transparent PNG */}
        <button onClick={() => { actions.downloadTransparentPNG(true) }} className="p-3 bg-cyan-600 hover:bg-cyan-500 active:scale-[0.98] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-lg shadow-cyan-950/40">
          <Icon name="sparkles" className="w-4 h-4" />
          {' PNG (Transparent) '}
        </button>
        {/* Hard-edge export: one output pixel per map pixel, with antialias coverage removed. */}
        <button
          id="btn-export-pixel-perfect-png"
          type="button"
          title="Hard pixel edges with no antialiasing; diagonals can look stepped"
          onClick={() => { actions.downloadTransparentPNG(true, { pixelPerfect: true }) }}
          className="p-3 bg-slate-700 hover:bg-slate-600 active:scale-[0.98] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 border border-cyan-500/40 transition"
        >
          <Icon name="scan-line" className="w-4 h-4 text-cyan-300" />
          {' PNG (Pixel Perfect) '}
        </button>
        <p className="col-span-2 -mt-1 text-[9px] text-slate-500 text-center">
          Pixel Perfect removes soft edge pixels; diagonals may appear stepped.
        </p>
      </div>
      <section className="mb-4 rounded-xl border border-cyan-500/25 bg-slate-800/75 p-3">
        <div className="mb-2 flex items-center gap-2 text-xs font-bold text-cyan-200">
          <Icon name="map" className="h-4 w-4" />
          {' Full Map PNG (basemap + shapes) '}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <label className="text-[10px] text-slate-400">
            Width (px)
            <input id="png-world-width" type="number" min="1" max="65536" step="1" defaultValue="4096" className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-950 px-2 py-1.5 text-xs text-white" />
          </label>
          <label className="text-[10px] text-slate-400">
            Height (px)
            <input id="png-world-height" type="number" min="1" max="65536" step="1" defaultValue="4096" className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-950 px-2 py-1.5 text-xs text-white" />
          </label>
          <label className="text-[10px] text-slate-400">
            Center longitude (°)
            <input id="png-world-center" type="number" min="-180" max="180" step="1" defaultValue="180" className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-950 px-2 py-1.5 text-xs text-white" />
          </label>
          <button id="btn-export-world-png" type="button" onClick={() => { actions.downloadWorldPNG() }} className="col-span-3 p-3 bg-cyan-700 hover:bg-cyan-600 active:scale-[0.98] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-cyan-950/40 transition">
            <Icon name="image" className="h-4 w-4" />
            {' Export Full Map PNG '}
          </button>
        </div>
        <p className="mt-2 text-[9px] leading-relaxed text-slate-400">
          Uses the current basemap, visible tile overlays, and drawn shapes. Zoom/pan to frame the region; this seam shift affects the export only. Centering at 180° keeps Russia together. Large outputs download as a ZIP of PNG tiles (up to 512 million pixels total). Choose a raster basemap; its provider must allow CORS.
        </p>
      </section>
      {/* Quick Stats */}
      <div className="grid grid-cols-2 gap-2 mb-3 text-xs">
        <div className="bg-slate-800/90 p-2.5 rounded-xl border border-slate-700">
          <span className="text-slate-400 block text-[10px]">
            Total Land Area
          </span>
          <span id="stat-total-area" className="font-bold text-emerald-400">
            0.00 km²
          </span>
        </div>
        <div className="bg-slate-800/90 p-2.5 rounded-xl border border-slate-700">
          <span className="text-slate-400 block text-[10px]">
            Total Shapes
          </span>
          <span id="stat-feature-count" className="font-bold text-emerald-400">
            0 Items
          </span>
        </div>
      </div>
      {/* GeoJSON Viewer */}
      <textarea id="geojson-textarea" rows="4" className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-[11px] text-emerald-300/90 focus:outline-none focus:border-emerald-500/80 resize-none mb-3" placeholder="GeoJSON output will appear here..."></textarea>
      {/* Copy & Load */}
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => { actions.copyGeoJSONToClipboard() }} className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs rounded-xl border border-slate-700 flex items-center justify-center gap-1.5">
          <Icon name="copy" className="w-3.5 h-3.5" />
          {' Copy Text '}
        </button>
        <label className="p-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-center cursor-pointer text-xs text-emerald-300 font-bold flex items-center justify-center gap-1.5 transition">
          <Icon name="file-up" className="w-3.5 h-3.5" />
          {' Load File '}
          <input type="file" id="import-geojson-input" accept=".geojson,.json" className="hidden" onChange={(e) => { actions.importGeoJSONFile(e) }} />
        </label>
      </div>
    </div>
  );
}
