import type { ToScreen, ScreenBox } from './zones';
import { TEAM } from './tokens';

export interface WorldObjectNow {
  id: string;
  kind: 'weapon' | 'equipment' | 'grenade' | 'vehicle' | 'object';
  tag: number;
  x: number;
  y: number;
  label?: string;
  team?: number;
  riders?: readonly number[];
  dropped?: boolean;
  spawnInMs?: number;
}

export function drawWorldObjects(
  ctx: CanvasRenderingContext2D,
  toScreen: ToScreen,
  objects: readonly WorldObjectNow[],
  view?: { width: number; height: number },
  avoid: readonly ScreenBox[] = [],
  teamColors: readonly string[] = TEAM,
): void {
  const labels: ScreenBox[] = [...avoid];
  ctx.save();
  try {
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (const object of objects) {
      const [horizontal, vertical] = toScreen(object.x, object.y);
      if (
        view &&
        (horizontal < -30 ||
          horizontal > view.width + 30 ||
          vertical < -30 ||
          vertical > view.height + 30)
      )
        continue;
      const spawnInMs = object.spawnInMs ?? 0;
      const spawning = spawnInMs > 0;
      ctx.globalAlpha = spawning || object.kind === 'object' ? 0.4 : 0.9;
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 2;
      ctx.fillStyle =
        object.kind === 'equipment'
          ? '#38bdf8'
          : object.kind === 'grenade'
            ? '#facc15'
            : '#f4f4f5';
      ctx.beginPath();
      if (object.kind === 'vehicle') {
        ctx.fillStyle =
          object.team === undefined || !teamColors.length
            ? '#d4d4d8'
            : (teamColors[object.team % teamColors.length] ?? '#d4d4d8');
        ctx.rect(horizontal - 8, vertical - 5, 16, 10);
      } else if (object.kind === 'weapon') {
        ctx.moveTo(horizontal, vertical - 5);
        ctx.lineTo(horizontal + 5, vertical);
        ctx.lineTo(horizontal, vertical + 5);
        ctx.lineTo(horizontal - 5, vertical);
        ctx.closePath();
      } else if (object.kind === 'equipment')
        ctx.rect(horizontal - 4, vertical - 4, 8, 8);
      else
        ctx.arc(
          horizontal,
          vertical,
          object.kind === 'object' ? 2 : 3.5,
          0,
          Math.PI * 2,
        );
      ctx.fill();
      ctx.stroke();
      if (spawning) {
        const countdown = `${Math.ceil(spawnInMs / 1000)}s`;
        const width = ctx.measureText(countdown).width + 4;
        labels.push({
          x: horizontal - width / 2,
          y: vertical + 8,
          w: width,
          h: 13,
        });
        ctx.globalAlpha = 1;
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#111111';
        ctx.fillStyle = '#f4f4f5';
        ctx.strokeText(countdown, horizontal, vertical + 21);
        ctx.fillText(countdown, horizontal, vertical + 21);
      }
      if (!object.label || object.kind === 'object') continue;
      const text = object.riders?.length
        ? `${object.label} (${object.riders.length})`
        : object.label;
      const width = ctx.measureText(text).width + 4;
      const box = {
        x: horizontal - width / 2,
        y: vertical - 21,
        w: width,
        h: 13,
      };
      if (
        labels.some(
          (other) =>
            box.x < other.x + other.w &&
            box.x + box.w > other.x &&
            box.y < other.y + other.h &&
            box.y + box.h > other.y,
        )
      )
        continue;
      labels.push(box);
      ctx.globalAlpha = 1;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#111111';
      ctx.fillStyle = '#f4f4f5';
      ctx.strokeText(text, horizontal, vertical - 8);
      ctx.fillText(text, horizontal, vertical - 8);
    }
  } finally {
    ctx.restore();
  }
}
