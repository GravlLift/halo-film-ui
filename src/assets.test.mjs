import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

let moduleId = 0;
const fresh = (name) => import(`./${name}.ts?case=${++moduleId}`);

function browser(context) {
  const calls = [];
  class ImageStub {
    hidden = false;
    style = {};
    set src(value) {
      this.url = value;
      queueMicrotask(() =>
        value.includes('missing') ? this.onerror?.() : this.onload?.(),
      );
    }
    get src() {
      return this.url;
    }
  }
  const ctx = {
    drawImage: (...args) => calls.push(['drawImage', ...args]),
    fillRect: (...args) => calls.push(['fillRect', ...args]),
  };
  const globals = {
    Image: ImageStub,
    window: { devicePixelRatio: 2 },
    document: {
      baseURI: 'https://example.test/replays/',
      createElement: (tag) =>
        tag === 'canvas'
          ? { style: {}, getContext: () => ctx }
          : new ImageStub(),
    },
  };
  for (const [name, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {
      configurable: true,
      value,
      writable: true,
    });
    context.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else delete globalThis[name];
    });
  }
  return { calls, ctx };
}

describe('local marker assets', () => {
  it('loads images and degrades to null when an image fails', async (context) => {
    browser(context);
    const markers = await fresh('markers');
    assert.equal((await markers.loadImage('good.png')).src, 'good.png');
    assert.equal(await markers.loadImage('missing.png'), null);
  });

  it('loads one atlas, validates it and caches icons by size, color and pixel ratio', async (context) => {
    const { ctx } = browser(context);
    let fetched = 0;
    context.mock.method(globalThis, 'fetch', async () => {
      fetched++;
      return {
        ok: true,
        json: async () => ({
          schemaVersion: 1,
          atlas: 'atlas.png',
          icons: { hill: { x: 2, y: 3, w: 40, h: 20 } },
        }),
      };
    });
    const markers = await fresh('markers');
    assert.equal(markers.markerImage('hill', 10, 'white'), null);
    const loading = markers.loadMarkers('/art/markers.json');
    assert.equal(markers.loadMarkers('/other.json'), loading);
    const atlas = await loading;
    assert.equal(atlas.image.src, 'https://example.test/art/atlas.png');
    assert.equal(fetched, 1);
    const icon = markers.markerImage('hill', 10, '#123456');
    assert.deepEqual(
      [icon.w, icon.h, icon.canvas.width, icon.canvas.height],
      [20, 10, 40, 20],
    );
    assert.equal(ctx.globalCompositeOperation, 'source-in');
    assert.equal(ctx.fillStyle, '#123456');
    assert.equal(markers.markerImage('hill', 10, '#123456'), icon);
    assert.notEqual(markers.markerImage('hill', 12, '#123456'), icon);
    assert.notEqual(markers.markerImage('hill', 10, '#654321'), icon);
    window.devicePixelRatio = 1;
    assert.notEqual(markers.markerImage('hill', 10, '#123456'), icon);
    assert.equal(markers.markerImage('flag', 10, '#123456'), null);
  });

  it('treats unavailable or malformed atlases as missing assets', async (context) => {
    browser(context);
    for (const response of [
      { ok: false },
      { ok: true, json: async () => ({ schemaVersion: 2 }) },
      {
        ok: true,
        json: async () => ({
          schemaVersion: 1,
          atlas: 'atlas.png',
          icons: { hill: { x: 0, y: 0, w: 10, h: 0 } },
        }),
      },
    ]) {
      context.mock.method(globalThis, 'fetch', async () => response);
      const markers = await fresh('markers');
      assert.equal(await markers.loadMarkers('/art/markers.json'), undefined);
      assert.equal(markers.markerImage('hill', 10, 'white'), null);
    }
  });
});

describe('local team emblems', () => {
  it('updates images made before or after loading without sharing another renderer state', async (context) => {
    browser(context);
    let fetched = 0;
    context.mock.method(globalThis, 'fetch', async () => {
      fetched++;
      return {
        ok: true,
        json: async () => ({
          schemaVersion: 1,
          teams: [{ index: 0, name: null, file: 'eagle.png' }],
        }),
      };
    });
    const emblems = await fresh('teamEmblems');
    const before = emblems.teamEmblem(0, 24);
    assert.equal(before.hidden, true);
    const loading = emblems.loadTeamEmblems('/art/teams.json');
    assert.equal(emblems.loadTeamEmblems('/other.json'), loading);
    const teams = await loading;
    assert.equal(teams.get(0), 'https://example.test/art/eagle.png');
    assert.equal(before.hidden, false);
    assert.equal(before.src, teams.get(0));
    assert.equal(before.alt, '');
    assert.equal(emblems.teamEmblem(0, 16).hidden, false);
    assert.equal(emblems.teamEmblem(1, 16).hidden, true);
    assert.equal(fetched, 1);
    const separate = await fresh('teamEmblems');
    assert.equal(separate.teamEmblem(0, 24).hidden, true);
  });

  it('keeps emblems hidden if the index or artwork is unavailable', async (context) => {
    browser(context);
    context.mock.method(globalThis, 'fetch', async () => ({ ok: false }));
    const unavailable = await fresh('teamEmblems');
    const image = unavailable.teamEmblem(0, 24);
    assert.equal(await unavailable.loadTeamEmblems('/teams.json'), undefined);
    assert.equal(image.hidden, true);
    context.mock.method(globalThis, 'fetch', async () => ({
      ok: true,
      json: async () => ({
        schemaVersion: 1,
        teams: [{ index: 0, file: 'missing.png' }],
      }),
    }));
    const missing = await fresh('teamEmblems');
    const missingImage = missing.teamEmblem(0, 24);
    await missing.loadTeamEmblems('/teams.json');
    assert.equal(missingImage.hidden, true);
  });
});
