import type { ToScreen } from './zones';

export interface ProjectilePoint {
  timeMs: number;
  x: number;
  y: number;
}

export interface MapProjectile {
  actor?: number;
  lingering?: { untilMs: number; radius: number };
  flight: {
    points: readonly ProjectilePoint[];
    explodes: boolean;
    detonation: ProjectilePoint;
  };
}

export function drawProjectiles(
  ctx: CanvasRenderingContext2D,
  flights: readonly MapProjectile[],
  timeMs: number,
  toScreen: ToScreen,
  colorOf: (actor: number | undefined) => string,
): void {
  for (const { flight, actor, lingering } of flights) {
    const start = flight.points[0]?.timeMs;
    if (start === undefined) continue;
    const { detonation } = flight;
    const sinceBlast = timeMs - detonation.timeMs;
    if (
      lingering &&
      timeMs >= detonation.timeMs &&
      timeMs < lingering.untilMs
    ) {
      const [centerX, centerY] = toScreen(detonation.x, detonation.y);
      const [edgeX] = toScreen(detonation.x + lingering.radius, detonation.y);
      const radius = Math.abs(edgeX - centerX);
      const fade = Math.min((lingering.untilMs - timeMs) / 1000, 1);
      ctx.fillStyle = '#7fb8ff';
      ctx.strokeStyle = '#bfdcff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
      ctx.globalAlpha = 0.3 * fade;
      ctx.fill();
      ctx.globalAlpha = 0.8 * fade;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (timeMs < start || sinceBlast > 600) continue;
    const color = colorOf(actor);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = sinceBlast > 0 ? 0.25 : 0.7;
    ctx.beginPath();
    let head: [number, number] | undefined;
    let previous: ProjectilePoint | undefined;
    for (const point of flight.points) {
      if (point.timeMs > timeMs) {
        if (previous && point.timeMs > previous.timeMs) {
          const progress =
            (timeMs - previous.timeMs) / (point.timeMs - previous.timeMs);
          const x = previous.x + (point.x - previous.x) * progress;
          const y = previous.y + (point.y - previous.y) * progress;
          const [horizontal, vertical] = toScreen(x, y);
          ctx.lineTo(horizontal, vertical);
          head = [horizontal, vertical];
        }
        break;
      }
      const [horizontal, vertical] = toScreen(point.x, point.y);
      if (head) ctx.lineTo(horizontal, vertical);
      else ctx.moveTo(horizontal, vertical);
      head = [horizontal, vertical];
      previous = point;
    }
    ctx.stroke();
    if (head && sinceBlast < 0) {
      ctx.fillStyle = color;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(head[0], head[1], 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (flight.explodes && sinceBlast >= 0) {
      const progress = sinceBlast / 600;
      const [centerX, centerY] = toScreen(detonation.x, detonation.y);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(centerX, centerY, 4 + progress * 10, 0, Math.PI * 2);
      ctx.globalAlpha = 0.35 * (1 - progress);
      ctx.fill();
      ctx.globalAlpha = 0.9 * (1 - progress);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
