import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  drawFloor,
  floorBands,
  floorHeights,
  floorPath,
  ringsAt,
} from './floor.ts';

class RecordedPath {
  rings = [];
  moveTo(x, y) {
    this.rings.push([[x, y]]);
  }
  lineTo(x, y) {
    this.rings.at(-1).push([x, y]);
  }
  closePath() {}
}

function pathContext(context) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'Path2D');
  Object.defineProperty(globalThis, 'Path2D', {
    configurable: true,
    value: RecordedPath,
  });
  context.after(() => {
    if (previous) Object.defineProperty(globalThis, 'Path2D', previous);
    else delete globalThis.Path2D;
  });
}

const rectangle = (low, high, min, max, hole = false) => ({
  z: [low, high],
  hole,
  p: [min, min, max, min, max, max, min, max],
});

describe('local floor rendering', () => {
  it('finds height ranges and slices without mutating input', () => {
    const rings = [rectangle(0, 5, 0, 10), rectangle(20, 25, 0, 10)];
    assert.equal(floorHeights([]), null);
    assert.deepEqual(floorHeights(rings), { min: 0, max: 25 });
    assert.deepEqual(ringsAt(rings, 0), [rings[0]]);
    assert.deepEqual(ringsAt(rings, 10, 0), []);
    assert.deepEqual(ringsAt(rings, null), rings);
    assert.notEqual(ringsAt(rings, null), rings);
  });

  it('gives holes the opposite winding for nonzero canvas fills', (context) => {
    pathContext(context);
    const path = floorPath([
      rectangle(0, 5, 0, 10),
      rectangle(0, 5, 2, 4, true),
    ]);
    const area = (points) =>
      points.reduce((sum, point, index) => {
        const next = points[(index + 1) % points.length];
        return sum + point[0] * next[1] - next[0] * point[1];
      }, 0);
    assert.equal(path.rings.length, 2);
    assert.ok(area(path.rings[0]) * area(path.rings[1]) < 0);
    assert.equal(
      floorPath([{ z: [0, 0], hole: false, p: [0, 0] }]).rings.length,
      0,
    );
  });

  it('groups a hole with its smallest containing floor, regardless of its height', (context) => {
    pathContext(context);
    const bands = floorBands(
      [
        rectangle(0, 5, 0, 10),
        rectangle(20, 25, 2, 8),
        rectangle(0, 5, 3, 4, true),
      ],
      0,
      25,
    );
    assert.deepEqual(
      bands.map((band) => band.t),
      [0, 1],
    );
    assert.deepEqual(
      bands.map((band) => band.path.rings.length),
      [1, 2],
    );
    assert.deepEqual(floorBands([], 0, 0), []);
    assert.equal(floorBands([rectangle(0, 5, 0, 10)], 0, 5, 1)[0].t, 0);
  });

  it('draws outside floors and height bands while restoring canvas state', () => {
    const calls = [];
    const ctx = {
      save: () => calls.push(['save']),
      restore: () => calls.push(['restore']),
      fill(path, rule) {
        calls.push(['fill', path, rule, this.fillStyle, this.globalAlpha]);
      },
      stroke(path) {
        calls.push(['stroke', path]);
      },
    };
    const lower = {};
    const upper = {};
    const outside = {};
    drawFloor(
      ctx,
      [
        { path: lower, t: 0 },
        { path: upper, t: 1 },
      ],
      outside,
      { low: '#000000', high: '#ffffff', edge: '#777777', away: '#111111' },
      { unit: 2, opacity: 0.8, glow: 2, ratio: 2 },
    );
    assert.equal(ctx.lineWidth, 0.5);
    assert.equal(ctx.shadowBlur, 4);
    assert.deepEqual(
      calls.filter(([kind]) => kind === 'fill').map((call) => call[3]),
      ['#111111', '#000000', '#ffffff'],
    );
    assert.equal(calls[0][0], 'save');
    assert.equal(calls.at(-1)[0], 'restore');
  });
});
