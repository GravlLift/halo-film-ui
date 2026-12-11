import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { drawHillProgress, drawRoundScores } from './scores.ts';
import { drawProjectiles } from './projectiles.ts';
import { drawPlayers } from './players.ts';
import { drawObjectives, drawReplayZones } from './objectives.ts';
import { drawReplay } from './replay.ts';
import { DEFAULT_VIEW } from './view.ts';
import { drawWorldObjects } from './worldObjects.ts';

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
            alpha: target.globalAlpha,
            color: target.fillStyle,
            stroke: target.strokeStyle,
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

describe('replay map layers', () => {
  it('dims incoming pickups and draws a countdown below their unchanged icon', () => {
    for (const spawnInMs of [30000, 1001, 1, undefined]) {
      const { ctx, calls } = context();
      ctx.measureText = (text) => ({ width: text.length * 5 });
      drawWorldObjects(ctx, (x, y) => [x, y], [
        {
          id: 'camo',
          tag: 0xe7be9f5c,
          kind: 'equipment',
          x: 50,
          y: 50,
          label: 'Active Camo',
          spawnInMs,
        },
      ]);
      assert.deepEqual(
        calls.find(({ name }) => name === 'rect').args,
        [46, 46, 8, 8],
      );
      assert.equal(
        calls.find(({ name }) => name === 'fill').alpha,
        spawnInMs ? 0.4 : 0.9,
      );
      const countdown = calls.filter(
        ({ name, args }) => name === 'fillText' && args[2] > 50,
      );
      assert.deepEqual(
        countdown.map(({ args }) => args),
        spawnInMs ? [[`${Math.ceil(spawnInMs / 1000)}s`, 50, 71]] : [],
      );
      assert.ok(
        calls.some(
          ({ name, args }) => name === 'fillText' && args[0] === 'Active Camo',
        ),
      );
    }
  });

  it('draws a Shroud Screen circle after landing until its expiry', () => {
    const projectile = {
      lingering: { untilMs: 8000, radius: 0.035 },
      flight: {
        points: [{ timeMs: 0, x: 0.2, y: 0.3 }],
        explodes: false,
        detonation: { timeMs: 1000, x: 0.4, y: 0.5 },
      },
    };
    for (const [timeMs, visible] of [
      [2000, true],
      [7500, true],
      [8000, false],
    ]) {
      const { ctx, calls } = context();
      ctx.globalAlpha = 1;
      drawProjectiles(
        ctx,
        [projectile],
        timeMs,
        (x, y) => [x * 100, y * 100],
        () => 'red',
      );
      const circles = calls.filter(({ name }) => name === 'arc');
      assert.equal(circles.length, visible ? 1 : 0);
      if (visible) {
        assert.equal(circles[0].args[0], 40);
        assert.equal(circles[0].args[1], 50);
        assert.ok(Math.abs(circles[0].args[2] - 3.5) < 1e-10);
        assert.ok(
          calls.some(
            ({ name, color, alpha }) =>
              name === 'fill' && color === '#7fb8ff' && alpha > 0,
          ),
        );
      }
      assert.equal(ctx.globalAlpha, 1);
    }
  });

  it('draws visible world items and riders while avoiding overlapping labels', () => {
    const { ctx, calls } = context();
    ctx.measureText = (text) => ({ width: text.length * 5 });
    drawWorldObjects(
      ctx,
      (x, y) => [x, y],
      [
        { id: 'weapon', tag: 1, kind: 'weapon', x: 10, y: 20, label: 'BR75' },
        {
          id: 'equipment',
          tag: 2,
          kind: 'equipment',
          x: 10000,
          y: 10000,
          label: 'Equipment',
        },
        {
          id: 'vehicle',
          tag: 3,
          kind: 'vehicle',
          x: 60,
          y: 70,
          label: 'Vehicle',
          riders: [0],
          team: 0,
        },
        { id: 'unknown', tag: 4, kind: 'object', x: 30, y: 80 },
      ],
      { width: 100, height: 100 },
      [{ x: 0, y: 0, w: 50, h: 30 }],
      ['cyan'],
    );
    assert.ok(
      !calls.some(
        ({ name, args }) => name === 'fillText' && args[0] === 'BR75',
      ),
    );
    assert.ok(
      calls.some(
        ({ name, args }) => name === 'fillText' && args[0] === 'Vehicle (1)',
      ),
    );
    assert.ok(
      !calls.some(
        ({ name, args }) => name === 'fillText' && args[0] === 'Equipment',
      ),
    );
    assert.ok(
      calls.some(({ name, color }) => name === 'fill' && color === 'cyan'),
    );
    assert.equal(calls.at(-1).name, 'restore');
  });

  it('retains trails, grave underlays and short-lived kill links', () => {
    const { ctx, calls } = context();
    const atTimes = [];
    const trailWindows = [];
    const point = { actor: 0, x: 0.5, y: 0.2, aimYawDeg: 0 };
    const replay = {
      startMs: 0,
      actorCount: 2,
      players: [
        { actor: 0, xuid: 'shooter', team: 0 },
        { actor: 1, xuid: 'victim', team: 1 },
      ],
      at: (timeMs) => {
        atTimes.push(timeMs);
        return [];
      },
      trail: (actor, _timeMs, windowMs) => {
        trailWindows.push(windowMs);
        return actor === 0 ? [{ ...point, x: 0.4 }, point] : [];
      },
      graves: () => [{ actor: 1, x: 0.8, y: 0.6 }],
      fires: () => [],
    };
    const kills = [
      { timeMs: 950, killer: { xuid: 'shooter' }, victim: { xuid: 'victim' } },
    ];
    drawPlayers(
      ctx,
      (x, y) => [x * 100, y * 100],
      replay,
      [point],
      1000,
      ['blue', 'red'],
      kills,
    );
    assert.ok(trailWindows.every((windowMs) => windowMs === 500));
    assert.ok(
      calls.some(({ name, alpha }) => name === 'stroke' && alpha === 0.4),
    );
    assert.ok(
      calls.some(({ name, stroke }) => name === 'stroke' && stroke === '#000'),
    );
    assert.ok(
      calls.some(
        ({ name, args, alpha, stroke }) =>
          name === 'lineTo' &&
          args[0] === 80 &&
          args[1] === 60 &&
          alpha === 0.8 &&
          stroke === 'blue',
      ),
    );
    assert.deepEqual(atTimes, [949]);
    calls.length = 0;
    drawPlayers(
      ctx,
      (x, y) => [x * 100, y * 100],
      replay,
      [point],
      1500,
      ['blue', 'red'],
      kills,
    );
    assert.ok(
      !calls.some(
        ({ name, args }) =>
          name === 'lineTo' && args[0] === 80 && args[1] === 60,
      ),
    );
  });

  it('projects replay ownership and capture into the common zone renderer', () => {
    const draws = [];
    const colors = [];
    const renderer = {
      setTeamColor: (...args) => colors.push(args),
      drawZones: (...args) => draws.push(args),
    };
    drawReplayZones(
      {},
      [
        {
          role: 'strongholds_zone',
          point: false,
          x: 0.5,
          y: 0.5,
          team: -1,
          radius: 0.1,
        },
      ],
      ['red', 'blue'],
      (x, y) => [x * 100, y * 100],
      100,
      [{ zone: 0, owner: 1, capturingTeam: 0, progress: 0.5 }],
      { width: 100, height: 100 },
      undefined,
      renderer,
      2,
    );
    assert.equal(draws[0][3][0].owner, 1);
    assert.equal(draws[0][3][0].capturing, 0);
    assert.equal(draws[0][3][0].progress, 0.5);
    assert.equal(draws[0][3][0].phase, 'controlled');
    assert.equal(draws[0][3][0].shape.b, 0.2);
    assert.equal(draws[0][7], 2);
    assert.deepEqual(colors.slice(0, 2), [
      [0, 'red'],
      [1, 'blue'],
    ]);
  });

  it('keeps flag delivery point markers circular with calibrated axes', () => {
    const { ctx, calls } = context();
    drawReplayZones(
      ctx,
      [{ role: 'flag_delivery', point: true, x: 0.5, y: 0.5, team: 0 }],
      [],
      (x, y) => [x * 100, y * 100],
      100,
      [],
      { width: 100, height: 100 },
      undefined,
      undefined,
      2,
    );
    assert.ok(calls.some(({ name, args }) => name === 'arc' && args[2] === 9));
    assert.ok(!calls.some(({ name }) => name === 'ellipse'));
  });

  it('keeps film-owned flags and skulls out of static map layers', () => {
    const draws = [];
    const renderer = {
      setTeamColor() {},
      drawZones: (...args) => draws.push(args),
    };
    const objective = { point: false, team: -1, x: 0.5, y: 0.5 };
    drawReplayZones(
      {},
      [
        { ...objective, role: 'flag_spawn' },
        { ...objective, role: 'oddball_spawn' },
      ],
      [],
      (x, y) => [x, y],
      1,
      [],
      { width: 100, height: 100 },
      undefined,
      renderer,
    );
    assert.equal(draws.length, 0);
  });

  it('projects active and inactive hills into the common zone contract', () => {
    const draws = [];
    const renderer = {
      setTeamColor() {},
      drawZones: (...args) => draws.push(args),
    };
    const objective = { role: 'hill', point: false, team: -1, x: 0.5, y: 0.5 };
    drawReplayZones(
      {},
      [objective, objective],
      [],
      (x, y) => [x, y],
      1,
      [
        { zone: 0, owner: 0, progress: 0, inside: [0] },
        { zone: 1, owner: 1, progress: 0, inside: [1] },
      ],
      { width: 100, height: 100 },
      { activeHill: 1, controllingTeam: 0, progress: [] },
      renderer,
    );
    assert.equal(draws[0][3][0].phase, 'off');
    assert.equal(draws[1][3][0].phase, 'controlled');
    assert.equal(draws[1][3][0].capturing, 0);
    assert.equal(draws[1][3][0].progress, 1);
    assert.deepEqual(draws[1][3][0].inside, [1]);
  });

  it('composes the map at device resolution while keeping CSS-pixel framing', () => {
    const { ctx, calls } = context();
    const canvas = { width: 0, height: 0, getContext: () => ctx };
    const point = { actor: 0, x: 0.5, y: 0.5 };
    const replay = {
      startMs: 0,
      actorCount: 1,
      players: [{ actor: 0, gamertag: 'Spartan', team: 0 }],
      bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
      at: () => [point],
      trail: () => [],
      graves: () => [],
      fires: () => [],
      hills: () => undefined,
      zones: () => [],
      objectives: () => [{ kind: 'skull', state: 'home', x: 0.5, y: 0.5 }],
      scores: () => [{ team: 0, roundScore: 7 }],
    };
    drawReplay(
      canvas,
      replay,
      [],
      [],
      [point],
      1000,
      ['blue'],
      DEFAULT_VIEW,
      [],
      { width: 600, height: 400, leftInset: 120 },
      2,
    );
    assert.deepEqual([canvas.width, canvas.height], [1200, 800]);
    assert.deepEqual(calls[0].args, [2, 0, 0, 2, 0, 0]);
    const player = calls.find(
      ({ name, args }) => name === 'fillText' && args[0] === 'Spartan',
    );
    assert.deepEqual(player.args, ['Spartan', 360, 212]);
    assert.equal(
      calls.filter(({ name }) => name === 'fillText').at(-1).args[0],
      '7',
    );
  });

  it('fits a background using its painted bounds, not transparent margins', () => {
    const { ctx, calls } = context();
    const canvas = { width: 0, height: 0, getContext: () => ctx };
    const replay = {
      startMs: 0,
      actorCount: 0,
      players: [],
      bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
      at: () => [],
      trail: () => [],
      graves: () => [],
      fires: () => [],
      hills: () => undefined,
      zones: () => [],
      objectives: () => [],
      scores: () => [],
    };
    const element = {};
    const background = {
      minX: 0,
      maxX: 1,
      minY: 0,
      maxY: 1,
      element,
      content: { minX: 0.25, maxX: 0.75, minY: 0.25, maxY: 0.75 },
      xToYUnitRatio: 2,
    };
    drawReplay(
      canvas,
      replay,
      [],
      [],
      [],
      0,
      [],
      DEFAULT_VIEW,
      [],
      { width: 600, height: 600, leftInset: 0 },
      1,
      background,
    );
    assert.deepEqual(calls.find(({ name }) => name === 'drawImage').args, [
      element,
      -252,
      24,
      1104,
      552,
    ]);
  });

  it('retains player arrows, names, shots and overshield bars', () => {
    const { ctx, calls } = context();
    const point = { actor: 0, x: 10, y: 20, aimYawDeg: 0, shield: 1.5 };
    const replay = {
      startMs: 0,
      actorCount: 1,
      players: [{ actor: 0, team: 0, gamertag: 'Spartan' }],
      at: () => [point],
      trail: () => [],
      graves: () => [],
      fires: () => [{ timeMs: 900, aimYawDeg: 0, hit: { x: 80, y: 90 } }],
    };
    drawPlayers(ctx, (x, y) => [x, y], replay, [point], 1000, ['blue']);
    assert.ok(
      calls.some(
        ({ name, args }) =>
          name === 'fillText' && args[0] === 'Spartan' && args[2] === 32,
      ),
    );
    assert.ok(
      calls.some(
        ({ name, args }) =>
          name === 'lineTo' && args[0] === 48 && args[1] === 20,
      ),
    );
    assert.ok(
      calls.some(
        ({ name, args, color }) =>
          name === 'fillRect' && color === '#c084fc' && args[2] === 10,
      ),
    );
  });

  it('dims only the triangle of a camouflaged player', () => {
    const { ctx, calls } = context();
    const point = { actor: 0, x: 10, y: 20, shield: 1, camouflaged: true };
    const replay = {
      startMs: 0,
      actorCount: 1,
      players: [{ actor: 0, team: 0, gamertag: 'Spartan' }],
      at: () => [point],
      trail: () => [],
      graves: () => [],
      fires: () => [],
    };
    drawPlayers(ctx, (x, y) => [x, y], replay, [point], 1000, ['blue']);
    assert.equal(calls.find(({ name }) => name === 'fill').alpha, 0.4);
    assert.equal(calls.find(({ name }) => name === 'stroke').alpha, 0.4);
    assert.equal(calls.find(({ name }) => name === 'fillText').alpha, 1);
    assert.ok(
      !calls.some(
        ({ name, color }) => name === 'fillRect' && color === '#c084fc',
      ),
    );
    assert.equal(
      calls.find(
        ({ name, color }) => name === 'fillRect' && color === '#38bdf8',
      ).alpha,
      1,
    );
  });

  it('still displays a real overshield while camouflaged', () => {
    const { ctx, calls } = context();
    const point = { actor: 0, x: 10, y: 20, shield: 1.5, camouflaged: true };
    const replay = {
      startMs: 0,
      actorCount: 1,
      players: [{ actor: 0, team: 0 }],
      at: () => [point],
      trail: () => [],
      graves: () => [],
      fires: () => [],
    };
    drawPlayers(ctx, (x, y) => [x, y], replay, [point], 1000, ['blue']);
    assert.ok(
      calls.some(
        ({ name, color, args, alpha }) =>
          name === 'fillRect' &&
          color === '#c084fc' &&
          args[2] === 10 &&
          alpha === 1,
      ),
    );
  });

  it('draws shot rays along the aim recorded at the shot instead of a nearby target', () => {
    const { ctx, calls } = context();
    const point = { actor: 0, x: 50, y: 50, aimYawDeg: 0 };
    const replay = {
      startMs: 0,
      actorCount: 1,
      players: [{ actor: 0, team: 0 }],
      at: () => [point],
      trail: () => [],
      graves: () => [],
      fires: () => [{ timeMs: 1000, aimYawDeg: 90, hit: { x: 400, y: 400 } }],
    };
    drawPlayers(ctx, (x, y) => [x, y], replay, [point], 1000, ['blue']);
    assert.ok(
      calls.some(
        ({ name, args }) =>
          name === 'lineTo' && Math.abs(args[0] - 50) < 1e-8 && args[1] === 12,
      ),
    );
    assert.ok(
      !calls.some(
        ({ name, args }) =>
          name === 'lineTo' && args[0] === 400 && args[1] === 400,
      ),
    );
  });

  it('adjusts aim direction to the calibrated X/Y screen scale', () => {
    const { ctx, calls } = context();
    const point = { actor: 0, x: 50, y: 50, aimYawDeg: 45 };
    const replay = {
      startMs: 0,
      actorCount: 1,
      players: [{ actor: 0, team: 0 }],
      at: () => [point],
      trail: () => [],
      graves: () => [],
      fires: () => [],
    };
    drawPlayers(ctx, (x, y) => [x, y], replay, [point], 1000, ['blue'], [], 2);
    const tip = calls.find(({ name }) => name === 'moveTo');
    assert.ok(Math.abs(tip.args[0] - 58.94427191) < 1e-6);
    assert.ok(Math.abs(tip.args[1] - 45.52786405) < 1e-6);
  });

  it('offsets carried flags and dims dropped skulls', () => {
    const { ctx, calls } = context();
    drawObjectives(
      ctx,
      (x, y) => [x, y],
      [
        { kind: 'flag', state: 'carried', team: 0, x: 10, y: 20 },
        { kind: 'skull', state: 'dropped', x: 40, y: 50 },
      ],
      ['blue'],
    );
    assert.ok(
      calls.some(
        ({ name, args }) =>
          name === 'moveTo' && args[0] === 22 && args[1] === 16,
      ),
    );
    assert.ok(
      calls.some(({ name, alpha }) => name === 'arc' && alpha === 0.85),
    );
    assert.equal(ctx.globalAlpha, 1);
  });

  it('keeps normalized objective polygons intact through either zone renderer', () => {
    const draws = [];
    const renderer = {
      setTeamColor() {},
      drawZones: (...args) => draws.push(args),
    };
    drawReplayZones(
      {},
      [
        {
          role: 'strongholds_zone',
          point: false,
          team: -1,
          x: 0.5,
          y: 0.5,
          polygon: [
            [0.1, 0.2],
            [0.8, 0.3],
            [0.9, 0.8],
            [0.2, 0.7],
          ],
        },
      ],
      [],
      (x, y) => [x * 100, y * 100],
      100,
      [],
      { width: 100, height: 100 },
      undefined,
      renderer,
    );
    const [, transform] = draws[0];
    assert.deepEqual(transform(-0.5, -0.5), [10, 20]);
    const corner = transform(0.5, 0.5);
    assert.ok(
      Math.abs(corner[0] - 90) < 1e-8 && Math.abs(corner[1] - 80) < 1e-8,
    );
  });

  it('retains the score overlay positions and sorted team colors', () => {
    const { ctx, calls } = context();
    const scores = [
      { team: 1, roundScore: 4 },
      { team: 0, roundScore: 7 },
    ];
    drawRoundScores(ctx, scores, ['blue', 'red'], 600);
    assert.deepEqual(
      calls
        .filter((call) => call.name === 'fillText')
        .map(({ args, color }) => [args, color]),
      [
        [['7', 264, 10], 'blue'],
        [['4', 336, 10], 'red'],
      ],
    );
    assert.equal(scores[0].team, 1);
    calls.length = 0;
    drawHillProgress(
      ctx,
      { progress: [{ team: 0, progress: 0.5 }] },
      ['blue'],
      600,
    );
    assert.deepEqual(calls.at(-1).args, [240, 10, 60, 8]);
  });

  it('draws only the already travelled projectile path', () => {
    const { ctx, calls } = context();
    const flight = {
      points: [
        { timeMs: 0, x: 1, y: 1 },
        { timeMs: 100, x: 2, y: 2 },
        { timeMs: 200, x: 3, y: 3 },
      ],
      detonation: { timeMs: 200, x: 3, y: 3 },
      explodes: true,
    };
    drawProjectiles(
      ctx,
      [{ flight }],
      150,
      (x, y) => [x * 10, y * 10],
      () => 'blue',
    );
    assert.ok(
      calls.some(({ name, args }) => name === 'lineTo' && args[0] === 20),
    );
    assert.ok(
      calls.some(
        ({ name, args }) =>
          name === 'lineTo' && args[0] === 25 && args[1] === 25,
      ),
    );
    assert.ok(
      calls.some(
        ({ name, args }) => name === 'arc' && args[0] === 25 && args[1] === 25,
      ),
    );
    assert.ok(
      !calls.some(({ name, args }) => name === 'lineTo' && args[0] === 30),
    );
    assert.equal(ctx.globalAlpha, 1);
  });

  it('keeps lingering fields visible after the detonation flash expires', () => {
    const { ctx, calls } = context();
    const flight = {
      points: [{ timeMs: 0, x: 1, y: 1 }],
      detonation: { timeMs: 100, x: 1, y: 1 },
      explodes: true,
    };
    drawProjectiles(
      ctx,
      [{ flight, lingering: { radius: 2, untilMs: 5000 } }],
      1000,
      (x, y) => [x * 10, y * 10],
      () => 'blue',
    );
    assert.equal(calls.filter(({ name }) => name === 'arc').length, 1);
    assert.equal(calls.find(({ name }) => name === 'arc').args[2], 20);
  });
});
