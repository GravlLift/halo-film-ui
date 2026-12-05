import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TEAM } from './tokens.ts';
import { drawZones } from './zones.ts';

function context() {
  const calls = [];
  const ctx = new Proxy(
    {},
    {
      get(target, name) {
        if (name in target) return target[name];
        return (...args) =>
          calls.push({
            name,
            args,
            fillStyle: target.fillStyle,
            strokeStyle: target.strokeStyle,
            globalAlpha: target.globalAlpha,
            lineWidth: target.lineWidth,
          });
      },
      set(target, name, value) {
        target[name] = value;
        return true;
      },
    },
  );
  return { ctx, calls };
}

describe('drawZones', () => {
  it('keeps countdown labels clear of hill progress bars', () => {
    const { ctx, calls } = context();
    drawZones(
      ctx,
      (x, y) => [x, y],
      1,
      [
        {
          x: 50,
          y: 50,
          phase: 'countdown',
          label: 'H',
          countdownSeconds: 4,
          hill: { toWin: 40, teams: [{ team: 0, points: 15 }] },
        },
      ],
      { width: 200, height: 200 },
    );
    const text = calls.find(
      ({ name, args }) => name === 'fillText' && args[0] === 'Live in 4 s',
    );
    const bars = calls.filter(({ name }) => name === 'fillRect');
    assert.ok(bars.every(({ args }) => args[1] > text.args[2] + 6));
  });

  it('draws a capture with the films-ui call signature and restores the context', () => {
    const { ctx, calls } = context();
    drawZones(
      ctx,
      (x, y) => [x * 10, y * 10],
      10,
      [
        {
          x: 5,
          y: 5,
          phase: 'controlled',
          owner: 0,
          capturing: 1,
          progress: 0.5,
          shape: { cylinder: true, a: 2, b: 2, angle: 0 },
        },
      ],
      { width: 100, height: 100 },
    );
    assert.equal(calls[0].name, 'save');
    assert.equal(calls.at(-1).name, 'restore');
    assert.ok(
      calls.some(
        ({ name, args }) =>
          name === 'arc' && args[2] === 20 && args[4] - args[3] === Math.PI,
      ),
    );
  });

  it('draws only the progressive outline when a capturing team occupies the zone', () => {
    const { ctx, calls } = context();
    drawZones(
      ctx,
      (x, y) => [x, y],
      1,
      [
        {
          x: 50,
          y: 50,
          phase: 'controlled',
          owner: 0,
          capturing: 1,
          progress: 0.5,
          inside: [1],
          shape: { cylinder: true, a: 10, b: 10, angle: 0 },
        },
      ],
      { width: 100, height: 100 },
    );
    const boldStrokes = calls.filter(
      ({ name, lineWidth }) => name === 'stroke' && lineWidth === 4,
    );
    assert.equal(boldStrokes.length, 1);
    assert.equal(boldStrokes[0].strokeStyle, TEAM[1]);
    const arcs = calls.filter(({ name }) => name === 'arc');
    assert.equal(arcs.at(-1).args[4] - arcs.at(-1).args[3], Math.PI);
  });

  it('scales elliptical zone geometry across calibrated axes', () => {
    const { ctx, calls } = context();
    drawZones(
      ctx,
      (x, y) => [x, y],
      40,
      [
        {
          x: 50,
          y: 50,
          phase: 'on',
          shape: { cylinder: true, a: 2, b: 2, angle: 0 },
        },
      ],
      { width: 200, height: 200 },
      {},
      [],
      2,
    );
    const ellipse = calls.find(({ name }) => name === 'ellipse');
    assert.equal(ellipse.args[2], 80);
    assert.equal(ellipse.args[3], 40);
  });

  it('highlights an occupied zone while retaining its contested hatch', () => {
    const { ctx, calls } = context();
    drawZones(
      ctx,
      (x, y) => [x, y],
      1,
      [
        {
          x: 50,
          y: 50,
          phase: 'live',
          owner: -1,
          contested: true,
          inside: [1, 1],
          shape: { cylinder: true, a: 10, b: 10, angle: 0 },
        },
      ],
      { width: 100, height: 100 },
    );

    assert.ok(
      calls.some(
        ({ name, strokeStyle, globalAlpha, lineWidth }) =>
          name === 'stroke' &&
          strokeStyle === TEAM[1] &&
          globalAlpha === 1 &&
          lineWidth === 4,
      ),
    );
    assert.ok(calls.some(({ name }) => name === 'clip'));
  });

  it('maps rotated box corners through the caller transform', () => {
    const { ctx, calls } = context();
    drawZones(
      ctx,
      (x, y) => [50 - y * 2, 50 + x * 2],
      2,
      [
        {
          x: 0,
          y: 0,
          phase: 'on',
          shape: { cylinder: false, a: 10, b: 4, angle: 0 },
        },
      ],
      { width: 100, height: 100 },
    );
    assert.ok(
      calls.some(
        ({ name, args }) =>
          name === 'moveTo' && args[0] === 54 && args[1] === 60,
      ),
    );
    assert.ok(calls.some(({ name }) => name === 'closePath'));
  });

  it('moves a badge clear of occupied screen boxes', () => {
    const { ctx, calls } = context();
    drawZones(
      ctx,
      (x, y) => [x, y],
      1,
      [{ x: 50, y: 50, phase: 'on', label: 'custom' }],
      { width: 100, height: 100 },
      {},
      [{ x: 40, y: 40, w: 20, h: 20 }],
    );
    const label = calls.find(({ name }) => name === 'fillText');
    assert.ok(label.args[2] < 40);
  });

  it('skips offscreen zones and restores state when drawing throws', () => {
    const { ctx, calls } = context();
    drawZones(ctx, (x, y) => [x, y], 1, [{ x: -100, y: -100, phase: 'on' }], {
      width: 10,
      height: 10,
    });
    assert.equal(calls.filter(({ name }) => name === 'fill').length, 0);
    assert.throws(
      () =>
        drawZones(
          ctx,
          () => {
            throw new Error('transform');
          },
          1,
          [{ x: 0, y: 0, phase: 'on' }],
          { width: 10, height: 10 },
        ),
      /transform/,
    );
    assert.equal(calls.at(-1).name, 'restore');
  });
});
