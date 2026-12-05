import type { ToScreen } from './zones';

export interface PlayerPoint {
  actor: number;
  x: number;
  y: number;
  aimYawDeg?: number;
  facingYawDeg?: number;
  shield?: number;
  camouflaged?: boolean;
}

export interface PlayerGrave {
  actor: number;
  x: number;
  y: number;
}

export interface PlayerShot {
  timeMs: number;
  aimYawDeg?: number;
}

export interface PlayerKill {
  timeMs: number;
  killer?: { xuid: string };
  victim?: { xuid: string };
}

export interface PlayerSource {
  startMs: number;
  actorCount: number;
  players: readonly {
    actor: number;
    xuid?: string;
    gamertag?: string;
    team?: number;
  }[];
  at(timeMs: number): readonly PlayerPoint[];
  trail(
    actor: number,
    timeMs: number,
    windowMs: number,
  ): readonly PlayerPoint[];
  graves(timeMs: number): readonly PlayerGrave[];
  fires(actor: number, fromMs: number, toMs: number): readonly PlayerShot[];
}

export function playerColor(
  replay: Pick<PlayerSource, 'players'>,
  actor: number,
  teamColors: readonly string[],
): string {
  const team = replay.players[actor]?.team;
  return team !== undefined && team >= 0 && teamColors.length > 0
    ? teamColors[team % teamColors.length]
    : '#000000';
}

function screenHeading(heading: number, xToYUnitRatio: number): number {
  return Math.atan2(Math.sin(heading), Math.cos(heading) * xToYUnitRatio);
}

function drawKillLinks(
  ctx: CanvasRenderingContext2D,
  replay: PlayerSource,
  entries: readonly PlayerKill[],
  timeMs: number,
  toScreen: ToScreen,
  teamColors: readonly string[],
  shooterPoint: PlayerPoint,
  xToYUnitRatio: number,
): void {
  const shooter = replay.players[shooterPoint.actor];
  if (!shooter?.xuid) return;
  for (const entry of entries) {
    const age = timeMs - entry.timeMs;
    if (
      age < 0 ||
      age > 250 ||
      entry.killer?.xuid !== shooter.xuid ||
      !entry.victim
    )
      continue;
    const victim = replay.players.find(
      (player) => player.xuid === entry.victim?.xuid,
    );
    if (!victim) continue;
    const points = replay.at(Math.max(replay.startMs, entry.timeMs - 1));
    const target =
      points.find((point) => point.actor === victim.actor) ??
      replay
        .graves(entry.timeMs + 1)
        .find((grave) => grave.actor === victim.actor);
    if (!target) continue;
    const [centerX, centerY] = toScreen(shooterPoint.x, shooterPoint.y);
    const [endX, endY] = toScreen(target.x, target.y);
    const heading = screenHeading(
      (-(shooterPoint.aimYawDeg ?? shooterPoint.facingYawDeg ?? 0) * Math.PI) /
        180,
      xToYUnitRatio,
    );
    ctx.save();
    ctx.strokeStyle = playerColor(replay, shooterPoint.actor, teamColors);
    ctx.globalAlpha = 1 - age / 250;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(
      centerX + Math.cos(heading) * 10,
      centerY + Math.sin(heading) * 10,
    );
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawPlayers(
  ctx: CanvasRenderingContext2D,
  toScreen: ToScreen,
  replay: PlayerSource,
  points: readonly PlayerPoint[],
  timeMs: number,
  teamColors: readonly string[],
  killFeed: readonly PlayerKill[] = [],
  xToYUnitRatio = 1,
): void {
  const ratio =
    Number.isFinite(xToYUnitRatio) && xToYUnitRatio > 0 ? xToYUnitRatio : 1;
  for (let actor = 0; actor < replay.actorCount; actor++) {
    const trail = replay.trail(actor, timeMs, 500);
    if (trail.length < 2) continue;
    ctx.strokeStyle = playerColor(replay, actor, teamColors);
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 2;
    ctx.beginPath();
    trail.forEach((point, index) => {
      const [horizontal, vertical] = toScreen(point.x, point.y);
      if (index === 0) ctx.moveTo(horizontal, vertical);
      else ctx.lineTo(horizontal, vertical);
    });
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const grave of replay.graves(timeMs)) {
    const [horizontal, vertical] = toScreen(grave.x, grave.y);
    for (const stroke of [
      { color: '#000', width: 5 },
      { color: playerColor(replay, grave.actor, teamColors), width: 3 },
    ]) {
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(horizontal - 6, vertical - 6);
      ctx.lineTo(horizontal + 6, vertical + 6);
      ctx.moveTo(horizontal + 6, vertical - 6);
      ctx.lineTo(horizontal - 6, vertical + 6);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }
  for (const point of points) {
    const [horizontal, vertical] = toScreen(point.x, point.y);
    ctx.fillStyle = playerColor(replay, point.actor, teamColors);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const heading = screenHeading(
      (-(point.aimYawDeg ?? point.facingYawDeg ?? 0) * Math.PI) / 180,
      ratio,
    );
    const wing = (128 * Math.PI) / 180;
    ctx.moveTo(
      horizontal + Math.cos(heading) * 10,
      vertical + Math.sin(heading) * 10,
    );
    ctx.lineTo(
      horizontal + Math.cos(heading + wing) * 7.5,
      vertical + Math.sin(heading + wing) * 7.5,
    );
    ctx.lineTo(
      horizontal + Math.cos(heading - wing) * 7.5,
      vertical + Math.sin(heading - wing) * 7.5,
    );
    ctx.closePath();
    ctx.globalAlpha = point.camouflaged ? 0.4 : 1;
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
    for (const shot of replay.fires(point.actor, timeMs - 250, timeMs)) {
      const age = (timeMs - shot.timeMs) / 250;
      const shotHeading =
        shot.aimYawDeg === undefined
          ? heading
          : screenHeading((-shot.aimYawDeg * Math.PI) / 180, ratio);
      ctx.strokeStyle = playerColor(replay, point.actor, teamColors);
      ctx.globalAlpha = 1 - age;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(
        horizontal + Math.cos(shotHeading) * 10,
        vertical + Math.sin(shotHeading) * 10,
      );
      ctx.lineTo(
        horizontal + Math.cos(shotHeading) * 38,
        vertical + Math.sin(shotHeading) * 38,
      );
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    drawKillLinks(
      ctx,
      replay,
      killFeed,
      timeMs,
      toScreen,
      teamColors,
      point,
      ratio,
    );
    const name = replay.players[point.actor]?.gamertag;
    if (name) {
      ctx.fillStyle = '#fff';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(name, horizontal, vertical + 12);
      ctx.textBaseline = 'alphabetic';
    }
    const shield = point.shield ?? 1;
    const barX = horizontal - 10;
    const barY = vertical - 18;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(barX - 1, barY - 1, 22, 6);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(barX, barY, 20 * Math.min(Math.max(shield, 0), 1), 4);
    if (shield > 1) {
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(barX, barY, 20 * Math.min(shield - 1, 1), 4);
    }
  }
}
