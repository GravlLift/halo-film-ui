import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_VIEW,
  MAX_ZOOM,
  MIN_ZOOM,
  mapTransform,
  paintedBounds,
  zoomAbout,
} from './view.ts';

describe('map viewport', () => {
  it('fits the same map bounds with padding and an overlay inset', () => {
    const { toScreen, scale } = mapTransform(
      { minX: 0, maxX: 1, minY: 0, maxY: 1 },
      { width: 600, height: 600, leftInset: 120 },
    );
    assert.equal(scale, 432);
    assert.deepEqual(toScreen(0, 0), [144, 516]);
    assert.deepEqual(toScreen(1, 1), [576, 84]);
  });

  it('uses the calibrated axis ratio when fitting normalized map bounds', () => {
    const { toScreen, scale, scaleX } = mapTransform(
      { minX: 0, maxX: 1, minY: 0, maxY: 1 },
      { width: 600, height: 600, leftInset: 0 },
      DEFAULT_VIEW,
      2,
    );
    assert.equal(scale, 276);
    assert.equal(scaleX, 552);
    assert.deepEqual(toScreen(0, 0), [24, 438]);
    assert.deepEqual(toScreen(1, 1), [576, 162]);
  });

  it('zooms around a fixed screen point and respects the existing limits', () => {
    assert.deepEqual(zoomAbout(DEFAULT_VIEW, 2, 100, 150), {
      zoom: 2,
      panX: -100,
      panY: -150,
    });
    assert.equal(zoomAbout(DEFAULT_VIEW, 100, 0, 0).zoom, MAX_ZOOM);
    assert.equal(zoomAbout(DEFAULT_VIEW, 0, 0, 0).zoom, MIN_ZOOM);
    assert.deepEqual(DEFAULT_VIEW, { zoom: 1, panX: 0, panY: 0 });
  });

  it('applies pan and zoom without changing the map coordinate convention', () => {
    const { toScreen, scale } = mapTransform(
      { minX: 0, maxX: 1, minY: 0, maxY: 1 },
      { width: 600, height: 600, leftInset: 0 },
      { zoom: 2, panX: 10, panY: 20 },
    );
    assert.deepEqual(toScreen(0, 1), [58, 68]);
    assert.equal(scale, 1104);
  });

  it('measures only painted pixels with the existing alpha threshold', (context) => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
    const pixels = new Uint8ClampedArray(4 * 4 * 4);
    pixels[(1 * 4 + 1) * 4 + 3] = 15;
    pixels[(2 * 4 + 2) * 4 + 3] = 16;
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        createElement: () => ({
          getContext: () => ({
            drawImage() {},
            getImageData: () => ({ data: pixels }),
          }),
        }),
      },
    });
    context.after(() => {
      if (previous) Object.defineProperty(globalThis, 'document', previous);
      else delete globalThis.document;
    });
    const extent = { minX: 0, maxX: 1, minY: 0, maxY: 1 };
    assert.deepEqual(
      paintedBounds({ naturalWidth: 4, naturalHeight: 4 }, extent),
      { minX: 0.5, maxX: 0.75, minY: 0.25, maxY: 0.5 },
    );
    pixels.fill(0);
    assert.equal(
      paintedBounds({ naturalWidth: 4, naturalHeight: 4 }, extent),
      undefined,
    );
  });
});
