import { describe, expect, it } from 'vitest';
import './setup.js';
import './dom-stubs.js';
import L from 'leaflet';
import { drawVectorLayerToCanvas, wrapLongitudeNear } from '../engine/exporters/png.js';
import { zipStoredFiles } from '../engine/exporters/worldPng.js';

function pathContext() {
  return {
    globalAlpha: 1,
    moveToCalls: [],
    lineToCalls: [],
    save() {},
    restore() {},
    beginPath() {},
    moveTo(x, y) { this.moveToCalls.push([x, y]); },
    lineTo(x, y) { this.lineToCalls.push([x, y]); },
    setLineDash() {},
    stroke() {},
  };
}

describe('full-map PNG export helpers', () => {
  it('wraps longitudes to the nearest world copy around the selected export center', () => {
    expect(wrapLongitudeNear(-179, 180)).toBe(181);
    expect(wrapLongitudeNear(179, 180)).toBe(179);
    expect(wrapLongitudeNear(181, 0)).toBe(-179);
  });

  it('keeps a dateline-crossing line continuous when the export seam is shifted', () => {
    const ctx = pathContext();
    const exportMap = {
      // Tile maps on the far side of an export can be beyond the central world copy.
      getCenter: () => ({ lng: 350 }),
      latLngToContainerPoint: (point) => ({ x: point.lng, y: point.lat }),
    };
    const line = L.polyline([[0, 179], [0, -179]], { color: '#123456' });

    drawVectorLayerToCanvas(ctx, line, 0, 0, 'both', exportMap, 180);

    expect(ctx.moveToCalls).toEqual([[179, 0]]);
    expect(ctx.lineToCalls).toEqual([[181, 0]]);
  });

  it('writes a valid ZIP stored entry for tiled PNG delivery', () => {
    const name = new TextEncoder().encode('tile.png');
    const payload = new TextEncoder().encode('png-bytes');
    const archive = zipStoredFiles([{ name: 'tile.png', data: payload }]);
    const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);

    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint32(14, true)).toBe(0x5153b5a2); // CRC-32 of "png-bytes"
    expect(view.getUint16(8, true)).toBe(0); // already-compressed PNGs use ZIP's stored method
    expect(view.getUint16(26, true)).toBe(name.length);
    expect(new TextDecoder().decode(archive.slice(30, 30 + name.length))).toBe('tile.png');
    expect(Array.from(archive.slice(30 + name.length, 30 + name.length + payload.length))).toEqual(Array.from(payload));
    expect(view.getUint32(30 + name.length + payload.length, true)).toBe(0x02014b50);
    expect(view.getUint32(archive.length - 22, true)).toBe(0x06054b50);
  });
});
