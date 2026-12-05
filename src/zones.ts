import { TEAM } from './tokens';
import { markerImage } from './markers';

export interface ZoneStyle {
  text?: string;
  muted?: string;
  bg?: string;
  family?: string;
}

export interface ZoneShape {
  cylinder: boolean;
  a: number;
  b: number;
  angle: number;
}

export type ZonePhase = 'on' | 'off' | 'countdown' | 'live' | 'controlled';

export interface ZoneNow {
  x: number;
  y: number;
  shape?: ZoneShape;
  label?: string;
  phase: ZonePhase;
  owner?: number;
  capturing?: number;
  progress?: number;
  contested?: boolean;
  inside?: Array<number | undefined>;
  countdownSeconds?: number;
  countdownFraction?: number;
  flash?: number;
  hill?: { toWin: number; teams: Array<{ team: number; points: number }> };
}

export type ToScreen = (x: number, y: number) => [number, number];

export interface ScreenBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function corners(
  zone: ZoneNow,
  toScreen: ToScreen,
): [number, number][] | undefined {
  const shape = zone.shape;
  if (!shape || shape.cylinder) return undefined;
  const forwardX = (Math.cos(shape.angle) * shape.a) / 2;
  const forwardY = (Math.sin(shape.angle) * shape.a) / 2;
  const rightX = (Math.sin(shape.angle) * shape.b) / 2;
  const rightY = (-Math.cos(shape.angle) * shape.b) / 2;
  return [
    toScreen(zone.x + forwardX + rightX, zone.y + forwardY + rightY),
    toScreen(zone.x + forwardX - rightX, zone.y + forwardY - rightY),
    toScreen(zone.x - forwardX - rightX, zone.y - forwardY - rightY),
    toScreen(zone.x - forwardX + rightX, zone.y - forwardY + rightY),
  ];
}

function outline(
  ctx: CanvasRenderingContext2D,
  points: [number, number][] | undefined,
  x: number,
  y: number,
  radius: number,
  progress = 1,
  radiusY = radius,
) {
  ctx.beginPath();
  if (!points) {
    if (radius === radiusY)
      ctx.arc(
        x,
        y,
        radius,
        -Math.PI / 2,
        -Math.PI / 2 + progress * Math.PI * 2,
      );
    else
      ctx.ellipse(
        x,
        y,
        radius,
        radiusY,
        0,
        -Math.PI / 2,
        -Math.PI / 2 + progress * Math.PI * 2,
      );
    return;
  }
  const edges = points.map((from, index) => {
    const to = points[(index + 1) % points.length];
    return { from, to, length: Math.hypot(to[0] - from[0], to[1] - from[1]) };
  });
  let remaining = progress * edges.reduce((sum, edge) => sum + edge.length, 0);
  ctx.moveTo(points[0][0], points[0][1]);
  for (const edge of edges) {
    const part = edge.length > 0 ? Math.min(1, remaining / edge.length) : 1;
    ctx.lineTo(
      edge.from[0] + (edge.to[0] - edge.from[0]) * part,
      edge.from[1] + (edge.to[1] - edge.from[1]) * part,
    );
    remaining -= edge.length;
    if (remaining <= 0) break;
  }
  if (progress === 1) ctx.closePath();
}

export function drawZones(
  ctx: CanvasRenderingContext2D,
  toScreen: ToScreen,
  scale: number,
  zones: readonly ZoneNow[],
  view: { width: number; height: number },
  style: ZoneStyle = {},
  avoid: readonly ScreenBox[] = [],
  xToYUnitRatio = 1,
): void {
  const text = style.text ?? '#ffffff';
  const muted = style.muted ?? '#d4d4d8';
  const background = style.bg ?? '#111111';
  const family = style.family ?? 'sans-serif';
  const ratio =
    Number.isFinite(xToYUnitRatio) && xToYUnitRatio > 0 ? xToYUnitRatio : 1;
  const scaleY = scale / ratio;
  const colorFor = (team: number | undefined) =>
    team !== undefined && team >= 0
      ? (TEAM[team % TEAM.length] ?? muted)
      : muted;
  ctx.save();
  try {
    for (const zone of zones) {
      const [x, y] = toScreen(zone.x, zone.y);
      const radius = zone.shape
        ? Math.max(zone.shape.a * Math.abs(scale), 4)
        : Math.max(16 * Math.abs(scale), 10);
      const radiusY = zone.shape
        ? Math.max(zone.shape.b * Math.abs(scaleY), 4)
        : radius;
      const reachX = zone.shape
        ? Math.max(zone.shape.a, zone.shape.b) * Math.abs(scale)
        : radius;
      const reachY = zone.shape
        ? Math.max(zone.shape.a, zone.shape.b) * Math.abs(scaleY)
        : radiusY;
      const reach = Math.max(reachX, reachY);
      if (
        x + reachX < 0 ||
        y + reachY < 0 ||
        x - reachX > view.width ||
        y - reachY > view.height
      )
        continue;
      const points = corners(zone, toScreen);
      const color = colorFor(zone.owner);
      const path = (progress = 1) =>
        outline(ctx, points, x, y, radius, progress, radiusY);
      ctx.setLineDash(
        zone.phase === 'off' || zone.phase === 'countdown' ? [4, 3] : [],
      );
      path();
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = zone.phase === 'off' ? 0.04 : 0.12;
      ctx.fill();
      ctx.globalAlpha = zone.phase === 'off' ? 0.25 : 0.7;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      if (zone.phase === 'off') continue;

      if (zone.contested) {
        ctx.save();
        path();
        ctx.clip();
        ctx.strokeStyle = text;
        ctx.globalAlpha = 0.3;
        ctx.beginPath();
        for (let offset = -reach * 2; offset <= reach * 2; offset += 8) {
          ctx.moveTo(x + offset - reach, y + reach);
          ctx.lineTo(x + offset + reach, y - reach);
        }
        ctx.stroke();
        ctx.restore();
      }
      const occupants = new Set(
        zone.inside?.filter((team) => team !== undefined) ?? [],
      );
      if (occupants.size === 1 && zone.capturing === undefined) {
        const [occupyingTeam] = occupants;
        path();
        ctx.strokeStyle = colorFor(occupyingTeam);
        ctx.lineWidth = 4;
        ctx.globalAlpha = 1;
        ctx.stroke();
      }
      const progress = Math.min(
        1,
        Math.max(
          0,
          zone.phase === 'countdown'
            ? (zone.countdownFraction ?? 0)
            : (zone.progress ?? 0),
        ),
      );
      if (progress > 0) {
        ctx.strokeStyle =
          zone.capturing === undefined ? text : colorFor(zone.capturing);
        ctx.lineWidth = 4;
        path(progress);
        ctx.stroke();
      }
      if (zone.flash !== undefined && zone.flash >= 0 && zone.flash < 1) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1 + zone.flash * 0.25, 1 + zone.flash * 0.25);
        ctx.translate(-x, -y);
        ctx.globalAlpha = 1 - zone.flash;
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        path();
        ctx.stroke();
        ctx.restore();
      }

      let labelY = y;
      const halfWidth = zone.hill || zone.label === 'H' ? 48 : 24;
      const bottom = zone.hill || zone.label === 'H' ? 60 : 24;
      for (let iteration = 0; iteration < 4; iteration++) {
        const overlaps = avoid.filter(
          (box) =>
            x + halfWidth > box.x - 2 &&
            x - halfWidth < box.x + box.w + 2 &&
            labelY + bottom > box.y - 2 &&
            labelY - 24 < box.y + box.h + 2,
        );
        if (overlaps.length === 0) break;
        labelY = Math.min(...overlaps.map((box) => box.y)) - bottom - 4;
      }
      if (zone.label) {
        ctx.beginPath();
        ctx.arc(x, labelY, 11, 0, Math.PI * 2);
        ctx.fillStyle = background;
        ctx.fill();
        ctx.fillStyle = text;
        ctx.font = `700 12px ${family}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const name =
          zone.label === 'H'
            ? 'hill'
            : zone.label === 'A'
              ? 'zoneA'
              : zone.label === 'B'
                ? 'zoneB'
                : zone.label === 'C'
                  ? 'zoneC'
                  : zone.label === 'D'
                    ? 'zoneD'
                    : zone.label === 'E'
                      ? 'zoneE'
                      : zone.label === 'F'
                        ? 'zoneF'
                        : undefined;
        const image = name ? markerImage(name, 12, text) : null;
        if (image)
          ctx.drawImage(
            image.canvas,
            x - image.w / 2,
            labelY - image.h / 2,
            image.w,
            image.h,
          );
        else ctx.fillText(zone.label, x, labelY);
      }
      const inside = zone.inside?.slice(0, 8) ?? [];
      inside.forEach((team, index) => {
        ctx.fillStyle = colorFor(team);
        ctx.fillRect(
          x - (inside.length * 6 - 2) / 2 + index * 6,
          labelY + 17,
          4,
          4,
        );
      });
      if (zone.contested) {
        ctx.fillStyle = text;
        ctx.font = `700 12px ${family}`;
        ctx.textAlign = 'center';
        ctx.fillText('!', x + 12, labelY - 12);
      }
      if (zone.phase === 'countdown' && zone.countdownSeconds !== undefined) {
        ctx.fillStyle = text;
        ctx.font = `600 11px ${family}`;
        ctx.textAlign = 'center';
        ctx.fillText(
          `Live in ${Math.max(0, Math.ceil(zone.countdownSeconds))} s`,
          x,
          labelY + 32,
        );
      }
      zone.hill?.teams.forEach((team, index) => {
        const fraction =
          zone.hill && zone.hill.toWin > 0
            ? Math.min(1, Math.max(0, team.points / zone.hill.toWin))
            : 0;
        ctx.fillStyle = background;
        const top =
          zone.phase === 'countdown' && zone.countdownSeconds !== undefined
            ? 42
            : 28;
        ctx.fillRect(x - 28, labelY + top + index * 11, 56, 5);
        ctx.fillStyle = colorFor(team.team);
        ctx.fillRect(x - 28, labelY + top + index * 11, 56 * fraction, 5);
      });
    }
  } finally {
    ctx.restore();
  }
}
