import {
  drawPlayers,
  playerColor,
  type PlayerKill,
  type PlayerPoint,
  type PlayerSource,
} from './players';
import { drawProjectiles, type MapProjectile } from './projectiles';
import {
  drawObjectives,
  drawReplayZones,
  type MapObjective,
  type MapRenderer,
  type MapZoneState,
  type ObjectiveNow,
} from './objectives';
import { drawHillProgress, drawRoundScores, type HillProgress } from './scores';
import { drawWorldObjects, type WorldObjectNow } from './worldObjects';
import {
  mapTransform,
  type MapBackground,
  type MapBounds,
  type MapSize,
  type MapView,
} from './view';

export interface ReplayMapSource extends PlayerSource {
  worldObjects?(timeMs: number): readonly WorldObjectNow[];
  bounds: MapBounds;
  hills(timeMs: number): HillProgress | undefined;
  zones(timeMs: number): readonly MapZoneState[];
  objectives(timeMs: number): readonly ObjectiveNow[];
  scores(timeMs: number): readonly { team?: number; roundScore?: number }[];
}

export function drawReplay(
  canvas: HTMLCanvasElement,
  replay: ReplayMapSource,
  projectiles: readonly MapProjectile[],
  killFeed: readonly PlayerKill[],
  points: readonly PlayerPoint[],
  timeMs: number,
  teamColors: readonly string[],
  view: MapView,
  objectives: readonly MapObjective[],
  size: MapSize,
  pixelRatio = 1,
  background?: MapBackground,
  renderer?: MapRenderer,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx || size.width <= 0 || size.height <= 0) return;
  const { width, height } = size;
  const backingWidth = Math.ceil(width * pixelRatio);
  const backingHeight = Math.ceil(height * pixelRatio);
  if (canvas.width !== backingWidth) canvas.width = backingWidth;
  if (canvas.height !== backingHeight) canvas.height = backingHeight;
  ctx.setTransform(backingWidth / width, 0, 0, backingHeight / height, 0, 0);
  const { toScreen, scaleX } = mapTransform(
    background?.content ?? replay.bounds,
    size,
    view,
    background?.xToYUnitRatio,
  );
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, width, height);
  if (background) {
    const [left, top] = toScreen(background.minX, background.maxY);
    const [right, bottom] = toScreen(background.maxX, background.minY);
    ctx.globalAlpha = 0.8;
    ctx.drawImage(background.element, left, top, right - left, bottom - top);
    ctx.globalAlpha = 1;
  }
  const world = replay.worldObjects?.(timeMs) ?? [];
  if (world.length)
    drawWorldObjects(
      ctx,
      toScreen,
      world,
      { width, height },
      [
        { x: 0, y: 0, w: size.leftInset, h: height },
        {
          x: width - (size.rightInset ?? 0),
          y: 0,
          w: size.rightInset ?? 0,
          h: height,
        },
        { x: 0, y: 0, w: width, h: size.topInset ?? 0 },
        { x: width / 2 - 160, y: size.topInset ?? 0, w: 320, h: 40 },
        ...points.map((point) => {
          const [horizontal, vertical] = toScreen(point.x, point.y);
          return { x: horizontal - 50, y: vertical - 30, w: 100, h: 60 };
        }),
      ],
      teamColors,
    );
  const hill = replay.hills(timeMs);
  drawReplayZones(
    ctx,
    objectives,
    teamColors,
    toScreen,
    scaleX,
    replay.zones(timeMs),
    { width, height },
    hill,
    renderer,
    background?.xToYUnitRatio,
  );
  drawProjectiles(ctx, projectiles, timeMs, toScreen, (actor) =>
    actor === undefined ? '#d4d4d8' : playerColor(replay, actor, teamColors),
  );
  drawPlayers(
    ctx,
    toScreen,
    replay,
    points,
    timeMs,
    teamColors,
    killFeed,
    background?.xToYUnitRatio,
  );
  drawObjectives(ctx, toScreen, replay.objectives(timeMs), teamColors);
  const overlayTop = (size.topInset ?? 0) + 10;
  if (hill) drawHillProgress(ctx, hill, teamColors, width, overlayTop);
  const roundScores = replay
    .scores(timeMs)
    .flatMap(({ team, roundScore }) =>
      team !== undefined && roundScore !== undefined
        ? [{ team, roundScore }]
        : [],
    );
  if (roundScores.length > 0)
    drawRoundScores(ctx, roundScores, teamColors, width, overlayTop);
}
