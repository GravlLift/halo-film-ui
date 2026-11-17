import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { describe, it } from 'node:test';
import * as ui from './index.ts';

describe('independent map API', () => {
  it('updates and resets its own palette', () => {
    assert.equal(ui.MAP.floor, '#2d3748');
    assert.equal(ui.TEAM[0], '#3b82f6');
    const original = ui.TEAM[0];
    try {
      ui.setTeamColor(0, '#123456');
      assert.equal(ui.TEAM[0], '#123456');
      ui.setTeamColor(-1, '#ffffff');
      assert.equal(ui.TEAM[-1], undefined);
      ui.setTeamColor(0, null);
      assert.equal(ui.TEAM[0], original);
    } finally {
      ui.setTeamColor(0, null);
    }
  });

  const modules = {
    zones: ['drawZones'],
    floor: ['drawFloor', 'floorBands', 'floorHeights', 'floorPath', 'ringsAt'],
    markers: ['loadImage', 'loadMarkers', 'markerImage', 'paintIcon'],
    teamEmblems: ['loadTeamEmblems', 'teamEmblem'],
    scores: ['drawHillProgress', 'drawRoundScores'],
    projectiles: ['drawProjectiles'],
    players: ['drawPlayers', 'playerColor'],
    objectives: ['drawObjectives', 'drawReplayZones'],
    replay: ['drawReplay'],
    worldObjects: ['drawWorldObjects'],
  };
  for (const [name, exports] of Object.entries(modules)) {
    it(`exposes the ${name} contract`, async () => {
      const native = await import(`./${name}.ts`);
      assert.deepEqual(Object.keys(native).sort(), exports.sort());
      for (const key of exports) {
        assert.equal(typeof native[key], 'function');
        assert.equal(ui[key], native[key]);
      }
    });
  }

  it('has no upstream dependency and imports while upstream resolution is blocked', () => {
    const manifest = JSON.parse(
      readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    );
    assert.equal(manifest.dependencies?.['films-ui'], undefined);
    assert.equal(manifest.devDependencies?.['films-ui'], undefined);
    const probe = spawnSync(
      process.execPath,
      [
        '--import',
        'tsx',
        '--input-type=module',
        '-e',
        `
      import { registerHooks } from 'node:module';
      registerHooks({ resolve(specifier, context, next) {
        if (specifier === 'films-ui' || specifier.startsWith('films-ui/')) throw new Error('Upstream dependency requested');
        return next(specifier, context);
      }});
      await import(${JSON.stringify(new URL('./index.ts', import.meta.url).href)});
    `,
      ],
      { encoding: 'utf8' },
    );
    assert.equal(probe.status, 0, probe.stderr);
  });

  it('keeps floor slicing available through either implementation', () => {
    const rings = [
      { z: [0, 5], hole: false, p: [0, 0, 10, 0, 10, 10] },
      { z: [20, 25], hole: false, p: [0, 0, 10, 0, 10, 10] },
    ];
    assert.deepEqual(ui.floorHeights(rings), { min: 0, max: 25 });
    assert.deepEqual(ui.ringsAt(rings, 0), [rings[0]]);
    assert.deepEqual(ui.ringsAt(rings, null), rings);
  });
});
