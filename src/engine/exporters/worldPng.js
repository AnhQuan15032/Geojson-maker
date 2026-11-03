import L from 'leaflet';
import { S } from '../state.js';
import { closeDrawers, showToast } from '../uiHelpers.js';
import { drawVectorLayerToCanvas } from './png.js';

const TILE_SIZE = 2048;
const MAX_DIMENSION = 65536;
const MAX_PIXEL_COUNT = 512 * 1024 * 1024;
const MAX_SINGLE_CANVAS_PIXELS = 4096 * 4096;
const TILE_LOAD_TIMEOUT_MS = 45000;

function numericInput(id, fallback) {
  const element = document.getElementById(id);
  const value = Number(element?.value);
  return Number.isFinite(value) ? value : fallback;
}

function rasterSources(layer, result = []) {
  if (!layer) return result;
  if (layer instanceof L.TileLayer) {
    result.push(layer);
  } else if (typeof layer.eachLayer === 'function') {
    layer.eachLayer((child) => rasterSources(child, result));
  }
  return result;
}

function cloneRasterSource(source) {
  if (!source?._url) return null;
  const nativeZoom = source.options.maxNativeZoom ?? source.options.maxZoom ?? 18;
  return L.tileLayer(source._url, {
    ...source.options,
    // Permit the offscreen map to upscale the provider's highest native tile
    // instead of silently dropping imagery when output zoom exceeds maxZoom.
    maxZoom: 30,
    maxNativeZoom: nativeZoom,
    crossOrigin: 'anonymous',
    detectRetina: false
  });
}

function activeRasterLayers() {
  const base = S.baseTileLayers[S.activeBaseKey];
  const sources = rasterSources(base);
  if (!sources.length) {
    throw new Error('The selected basemap is not a raster tile layer. Choose a raster basemap (for example Satellite, Dark, or Terrain) and try again.');
  }

  const activeOverlays = Object.values(S.borderOverlays || {})
    .filter((layer) => layer && S.map.hasLayer(layer))
    .flatMap((layer) => rasterSources(layer));
  const clones = [...sources, ...activeOverlays].map(cloneRasterSource).filter(Boolean);
  if (!clones.length) throw new Error('Could not prepare the selected basemap for export.');
  return clones;
}

function waitForTileLayer(layer, map) {
  return new Promise((resolve, reject) => {
    let tileError = null;
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('The basemap tiles took too long to load. Try a smaller export or a different basemap.'));
    }, TILE_LOAD_TIMEOUT_MS);

    const onLoad = () => {
      cleanup();
      if (tileError) reject(new Error('Some basemap tiles failed to load. Check the connection or choose another raster basemap.'));
      else resolve();
    };
    const onError = (event) => {
      tileError ||= event?.error || new Error('Tile request failed');
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      layer.off('load', onLoad);
      layer.off('tileerror', onError);
    };

    layer.on('load', onLoad);
    layer.on('tileerror', onError);
    map.addLayer(layer);
  });
}

function drawTileLayer(ctx, map, layer) {
  const container = layer.getContainer?.();
  if (!container) return;
  const mapRect = map.getContainer().getBoundingClientRect();
  const opacity = Math.max(0, Math.min(1, Number(layer.options.opacity ?? 1)));
  const images = container.querySelectorAll('img.leaflet-tile');
  ctx.globalAlpha = opacity;
  for (const image of images) {
    if (!image.complete || image.naturalWidth === 0) continue;
    const rect = image.getBoundingClientRect();
    try {
      ctx.drawImage(image, rect.left - mapRect.left, rect.top - mapRect.top, rect.width, rect.height);
    } catch (error) {
      throw new Error(`The basemap cannot be drawn to PNG (CORS): ${error.message}`);
    }
  }
  ctx.globalAlpha = 1;
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('The browser could not encode this PNG. Try a smaller export.'));
      }, 'image/png');
    } catch (error) {
      reject(new Error(`The browser blocked basemap export (CORS): ${error.message}`));
    }
  });
}

function nextPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

async function renderOutputTile({ x, y, width, height, fullWidth, fullHeight, zoom, center, tileLayers }) {
  const container = document.createElement('div');
  Object.assign(container.style, {
    position: 'fixed',
    left: '-100000px',
    top: '0',
    width: `${width}px`,
    height: `${height}px`,
    overflow: 'hidden',
    visibility: 'hidden',
    pointerEvents: 'none',
    zIndex: '-1'
  });
  document.body.appendChild(container);

  let exportMap;
  try {
    exportMap = L.map(container, {
      attributionControl: false,
      zoomControl: false,
      zoomSnap: 0,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
      worldCopyJump: false,
      preferCanvas: true,
      crs: S.map.options.crs
    });

    const centerPoint = S.map.project(center, zoom);
    const tileCenterPoint = L.point(
      centerPoint.x + x + width / 2 - fullWidth / 2,
      centerPoint.y + y + height / 2 - fullHeight / 2
    );
    const tileCenter = S.map.unproject(tileCenterPoint, zoom);
    exportMap.setView(tileCenter, zoom, { animate: false });

    const waiters = tileLayers.map((layer) => waitForTileLayer(layer, exportMap));
    const settled = await Promise.allSettled(waiters);
    const failed = settled.find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;
    await nextPaint();

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not create an export canvas.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;

    for (const layer of tileLayers) drawTileLayer(ctx, exportMap, layer);
    S.drawnItems?.eachLayer((layer) => {
      drawVectorLayerToCanvas(ctx, layer, 0, 0, 'both', exportMap, center.lng);
    });

    return await canvasToBlob(canvas);
  } finally {
    if (exportMap) exportMap.remove();
    container.remove();
  }
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  }
  return value >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zipParts(files) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let localOffset = 0;
  let centralSize = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const dosDate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = file.data instanceof Uint8Array ? file.data : new Uint8Array(file.data);
    const checksum = crc32(data);
    const local = new Uint8Array(30);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0x0800, true);
    localView.setUint16(8, 0, true);
    localView.setUint16(10, dosTime, true);
    localView.setUint16(12, dosDate, true);
    localView.setUint32(14, checksum, true);
    localView.setUint32(18, data.length, true);
    localView.setUint32(22, data.length, true);
    localView.setUint16(26, name.length, true);
    localView.setUint16(28, 0, true);
    localParts.push(local, name, data);

    const central = new Uint8Array(46);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0x0800, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint16(12, dosTime, true);
    centralView.setUint16(14, dosDate, true);
    centralView.setUint32(16, checksum, true);
    centralView.setUint32(20, data.length, true);
    centralView.setUint32(24, data.length, true);
    centralView.setUint16(28, name.length, true);
    centralView.setUint16(30, 0, true);
    centralView.setUint16(32, 0, true);
    centralView.setUint16(34, 0, true);
    centralView.setUint16(36, 0, true);
    centralView.setUint32(38, 0, true);
    centralView.setUint32(42, localOffset, true);
    centralParts.push(central, name);

    localOffset += local.length + name.length + data.length;
    centralSize += central.length + name.length;
  }

  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(4, 0, true);
  endView.setUint16(6, 0, true);
  endView.setUint16(8, files.length, true);
  endView.setUint16(10, files.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, localOffset, true);
  endView.setUint16(20, 0, true);
  return [...localParts, ...centralParts, end];
}

export function zipStoredFiles(files) {
  const chunks = zipParts(files);
  const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const archive = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    archive.set(chunk, offset);
    offset += chunk.length;
  }
  return archive;
}

function zipStoredBlob(files) {
  return new Blob(zipParts(files), { type: 'application/zip' });
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function manifestFor({ width, height, tileSize, columns, rows, zoom, center, baseMap }) {
  return {
    format: 'GeoJSON Maker tiled PNG export',
    width,
    height,
    tileSize,
    columns,
    rows,
    zoom,
    center: { latitude: center.lat, longitude: center.lng },
    seam: 'The export is centered on the requested longitude; the map view is unchanged.',
    baseMap,
    tiles: 'Tiles are named map_rNNN_cNNN.png. Row zero is the north/top edge; column zero is the west/left edge.'
  };
}

export async function downloadWorldPNG() {
  if (!S.map) {
    showToast('Map is not ready yet.');
    return;
  }

  const width = Math.round(numericInput('png-world-width', 4096));
  const height = Math.round(numericInput('png-world-height', 4096));
  const centerLongitude = numericInput('png-world-center', 180);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1
    || width > MAX_DIMENSION || height > MAX_DIMENSION) {
    showToast(`PNG dimensions must be between 1 and ${MAX_DIMENSION.toLocaleString()} pixels.`);
    return;
  }
  if (!Number.isFinite(centerLongitude) || centerLongitude < -180 || centerLongitude > 180) {
    showToast('Center longitude must be between -180° and 180°.');
    return;
  }
  const pixelCount = width * height;
  if (!Number.isSafeInteger(pixelCount) || pixelCount > MAX_PIXEL_COUNT) {
    showToast('This export is too large for the browser. Reduce the total to 512 million pixels or less.');
    return;
  }

  let tileLayers;
  try {
    tileLayers = activeRasterLayers();
  } catch (error) {
    showToast(error.message);
    return;
  }

  const viewSize = S.map.getSize();
  if (!viewSize.x || !viewSize.y) {
    showToast('The map has no visible size. Open the map and try again.');
    return;
  }

  const scale = Math.min(width / viewSize.x, height / viewSize.y);
  const zoom = Math.round(S.map.getZoom() + Math.log2(Math.max(scale, 1 / 64)));
  const center = L.latLng(S.map.getCenter().lat, centerLongitude);
  const tiled = pixelCount > MAX_SINGLE_CANVAS_PIXELS || width > 4096 || height > 4096;
  const tileSize = tiled ? TILE_SIZE : Math.max(width, height);
  const columns = Math.ceil(width / tileSize);
  const rows = Math.ceil(height / tileSize);
  const tileCount = columns * rows;
  if (tileCount > 4096) {
    showToast('This export would create too many tiles. Choose smaller dimensions.');
    return;
  }

  closeDrawers();
  showToast(tiled
    ? `Rendering ${tileCount} basemap PNG tiles…`
    : `Rendering ${width.toLocaleString()} × ${height.toLocaleString()} PNG…`);

  const files = [];
  try {
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const x = column * tileSize;
        const y = row * tileSize;
        const tileWidth = Math.min(tileSize, width - x);
        const tileHeight = Math.min(tileSize, height - y);
        const blob = await renderOutputTile({
          x,
          y,
          width: tileWidth,
          height: tileHeight,
          fullWidth: width,
          fullHeight: height,
          zoom,
          center,
          tileLayers
        });

        if (!tiled) {
          saveBlob(blob, `map_${width}x${height}.png`);
          showToast('Basemap PNG downloaded.');
          return;
        }

        const data = new Uint8Array(await blob.arrayBuffer());
        files.push({
          name: `map_r${String(row).padStart(3, '0')}_c${String(column).padStart(3, '0')}.png`,
          data
        });
        showToast(`Rendering PNG tile ${files.length} of ${tileCount}…`);
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }
    }

    const manifest = manifestFor({
      width,
      height,
      tileSize,
      columns,
      rows,
      zoom,
      center,
      baseMap: S.activeBaseKey
    });
    files.push({ name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify(manifest, null, 2)) });
    const archive = zipStoredBlob(files);
    files.length = 0;
    saveBlob(archive, `map_${width}x${height}_tiles.zip`);
    showToast(`Downloaded ${tileCount} PNG tiles in a ZIP.`);
  } catch (error) {
    console.error('Custom basemap PNG export failed:', error);
    showToast(error?.message || 'PNG export failed. Try a smaller size or a raster basemap.');
  }
}
