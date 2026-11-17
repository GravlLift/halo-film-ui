export interface FloorRing {
  z: readonly [number, number];
  hole: boolean;
  p: readonly number[];
}

export interface FloorBand {
  path: Path2D;
  t: number;
}

export interface FloorStyle {
  low: string;
  high: string;
  edge: string;
  away: string;
}

export function floorHeights(
  rings: readonly FloorRing[],
): { min: number; max: number } | null {
  if (rings.length === 0) return null;
  let min = Infinity;
  let max = -Infinity;
  for (const ring of rings) {
    min = Math.min(min, ring.z[0]);
    max = Math.max(max, ring.z[1]);
  }
  return min <= max ? { min, max } : null;
}

export function ringsAt(
  rings: readonly FloorRing[],
  height: number | null,
  reach = 8,
): FloorRing[] {
  return rings.filter(
    (ring) =>
      height === null ||
      (ring.z[0] <= height + reach && ring.z[1] >= height - reach),
  );
}

function signedArea(points: readonly number[]): number {
  let twiceArea = 0;
  for (let index = 0; index < points.length; index += 2) {
    const next = (index + 2) % points.length;
    twiceArea +=
      points[index] * points[next + 1] - points[next] * points[index + 1];
  }
  return twiceArea / 2;
}

export function floorPath(rings: readonly FloorRing[]): Path2D {
  const path = new Path2D();
  for (const ring of rings) {
    if (ring.p.length < 6 || ring.p.length % 2 !== 0) continue;
    const reverse = signedArea(ring.p) < 0 !== ring.hole;
    const count = ring.p.length / 2;
    for (let index = 0; index < count; index++) {
      const offset = (reverse ? count - 1 - index : index) * 2;
      if (index === 0) path.moveTo(ring.p[offset], ring.p[offset + 1]);
      else path.lineTo(ring.p[offset], ring.p[offset + 1]);
    }
    path.closePath();
  }
  return path;
}

function contains(
  ring: FloorRing,
  horizontal: number,
  vertical: number,
): boolean {
  let inside = false;
  for (
    let offset = 0, previous = ring.p.length - 2;
    offset < ring.p.length;
    previous = offset, offset += 2
  ) {
    const fromX = ring.p[previous];
    const fromY = ring.p[previous + 1];
    const toX = ring.p[offset];
    const toY = ring.p[offset + 1];
    if (
      fromY > vertical !== toY > vertical &&
      horizontal < fromX + ((toX - fromX) * (vertical - fromY)) / (toY - fromY)
    )
      inside = !inside;
  }
  return inside;
}

export function floorBands(
  rings: readonly FloorRing[],
  low: number,
  high: number,
  count = 4,
): FloorBand[] {
  const bandCount = Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 4;
  const outer = rings.filter(
    (ring) => !ring.hole && ring.p.length >= 6 && ring.p.length % 2 === 0,
  );
  const groups = new Map<number, FloorRing[]>();
  const bandFor = (ring: FloorRing) =>
    high > low
      ? Math.max(
          0,
          Math.min(
            bandCount - 1,
            Math.floor(
              (((ring.z[0] + ring.z[1]) / 2 - low) / (high - low)) * bandCount,
            ),
          ),
        )
      : 0;
  for (const ring of outer) {
    const index = bandFor(ring);
    const group = groups.get(index) ?? [];
    group.push(ring);
    groups.set(index, group);
  }
  for (const hole of rings) {
    if (!hole.hole || hole.p.length < 6 || hole.p.length % 2 !== 0) continue;
    const containing = outer.filter((ring) =>
      contains(ring, hole.p[0], hole.p[1]),
    );
    containing.sort(
      (first, second) =>
        Math.abs(signedArea(first.p)) - Math.abs(signedArea(second.p)),
    );
    if (containing[0]) groups.get(bandFor(containing[0]))?.push(hole);
  }
  return [...groups]
    .sort(([first], [second]) => first - second)
    .map(([index, group]) => ({
      path: floorPath(group),
      t: bandCount > 1 ? index / (bandCount - 1) : 0,
    }));
}

function mixColors(low: string, high: string, fraction: number): string {
  const channels = [1, 3, 5].map((offset) => {
    const start = Number.parseInt(low.slice(offset, offset + 2), 16);
    const end = Number.parseInt(high.slice(offset, offset + 2), 16);
    return Math.round(start + (end - start) * fraction)
      .toString(16)
      .padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

export function drawFloor(
  ctx: CanvasRenderingContext2D,
  bands: readonly FloorBand[],
  outside: Path2D | null,
  style: FloorStyle,
  options: { unit: number; opacity?: number; glow?: number; ratio?: number },
): void {
  const opacity = options.opacity ?? 1;
  ctx.save();
  try {
    ctx.lineWidth = 1 / options.unit;
    if (outside) {
      ctx.globalAlpha = opacity * 0.55;
      ctx.fillStyle = style.away;
      ctx.fill(outside, 'nonzero');
    }
    ctx.globalAlpha = opacity;
    for (const band of bands) {
      ctx.fillStyle = mixColors(style.low, style.high, band.t);
      ctx.fill(band.path, 'nonzero');
    }
    ctx.strokeStyle = style.edge;
    ctx.shadowColor = style.edge;
    ctx.shadowBlur = (options.glow ?? 0) * (options.ratio ?? 1);
    for (const band of bands) {
      ctx.globalAlpha = opacity * (0.3 + band.t * 0.3);
      ctx.stroke(band.path);
    }
  } finally {
    ctx.restore();
  }
}
