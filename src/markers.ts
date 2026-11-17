export interface IconCell {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface IconImage {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

export type MarkerName =
  | 'zoneA'
  | 'zoneB'
  | 'zoneC'
  | 'zoneD'
  | 'zoneE'
  | 'zoneF'
  | 'flag'
  | 'hill'
  | 'skull'
  | 'facing'
  | 'selected'
  | 'followed'
  | 'contested';

export interface MarkerAtlas {
  image: HTMLImageElement;
  cells: Record<string, IconCell>;
}

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

export function paintIcon(
  source: { image: HTMLImageElement; cell: IconCell },
  height: number,
  color: string,
): IconImage {
  const ratio =
    typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  const width = (height * source.cell.w) / source.cell.h;
  const canvas = document.createElement('canvas');
  canvas.style.display = 'block';
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const { cell, image } = source;
    ctx.drawImage(
      image,
      cell.x,
      cell.y,
      cell.w,
      cell.h,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  return { canvas, w: width, h: height };
}

let atlasPromise: Promise<MarkerAtlas | undefined> | undefined;
let atlas: MarkerAtlas | undefined;
const icons = new Map<string, IconImage | null>();

async function fetchAtlas(url: string): Promise<MarkerAtlas | undefined> {
  try {
    const response = await fetch(url);
    if (!response.ok) return undefined;
    const index: unknown = await response.json();
    if (
      typeof index !== 'object' ||
      index === null ||
      !('schemaVersion' in index) ||
      index.schemaVersion !== 1 ||
      !('atlas' in index) ||
      typeof index.atlas !== 'string' ||
      !('icons' in index) ||
      typeof index.icons !== 'object' ||
      index.icons === null ||
      Array.isArray(index.icons)
    )
      return undefined;
    const cells: Record<string, IconCell> = {};
    for (const [name, cell] of Object.entries(index.icons)) {
      if (
        typeof cell !== 'object' ||
        cell === null ||
        !('x' in cell) ||
        typeof cell.x !== 'number' ||
        !Number.isFinite(cell.x) ||
        cell.x < 0 ||
        !('y' in cell) ||
        typeof cell.y !== 'number' ||
        !Number.isFinite(cell.y) ||
        cell.y < 0 ||
        !('w' in cell) ||
        typeof cell.w !== 'number' ||
        !Number.isFinite(cell.w) ||
        cell.w <= 0 ||
        !('h' in cell) ||
        typeof cell.h !== 'number' ||
        !Number.isFinite(cell.h) ||
        cell.h <= 0
      )
        return undefined;
      cells[name] = { x: cell.x, y: cell.y, w: cell.w, h: cell.h };
    }
    const base = new URL(
      url,
      typeof document === 'undefined' ? 'http://localhost/' : document.baseURI,
    );
    const image = await loadImage(new URL(index.atlas, base).href);
    if (!image) return undefined;
    atlas = { image, cells };
    return atlas;
  } catch {
    return undefined;
  }
}

export function loadMarkers(url: string): Promise<MarkerAtlas | undefined> {
  atlasPromise ??= fetchAtlas(url);
  return atlasPromise;
}

export function markerImage(
  name: MarkerName,
  height: number,
  color: string,
): IconImage | null {
  if (!atlas) return null;
  const ratio =
    typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  const key = JSON.stringify([name, height, color, ratio]);
  if (!icons.has(key)) {
    const cell = atlas.cells[name];
    icons.set(
      key,
      cell ? paintIcon({ image: atlas.image, cell }, height, color) : null,
    );
  }
  return icons.get(key) ?? null;
}
