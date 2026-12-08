import type { ToScreen } from './zones';

export interface MapBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface MapView {
  zoom: number;
  panX: number;
  panY: number;
}

export interface MapSize {
  width: number;
  height: number;
  leftInset: number;
  rightInset?: number;
  topInset?: number;
}

export interface MapBackground extends MapBounds {
  element: HTMLImageElement;
  content: MapBounds;
  xToYUnitRatio?: number;
}

export const DEFAULT_VIEW: MapView = { zoom: 1, panX: 0, panY: 0 };
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 16;

export function zoomAbout(
  view: MapView,
  factor: number,
  x: number,
  y: number,
): MapView {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom * factor));
  const ratio = zoom / view.zoom;
  return {
    zoom,
    panX: x - (x - view.panX) * ratio,
    panY: y - (y - view.panY) * ratio,
  };
}

export function mapTransform(
  bounds: MapBounds,
  size: MapSize,
  view: MapView = DEFAULT_VIEW,
  xToYUnitRatio = 1,
): { toScreen: ToScreen; scale: number; scaleX: number } {
  const { width, height, leftInset, rightInset = 0, topInset = 0 } = size;
  const fitWidth = width - leftInset - rightInset;
  const fitHeight = height - topInset;
  const spanX = Math.max(bounds.maxX - bounds.minX, 1e-6);
  const spanY = Math.max(bounds.maxY - bounds.minY, 1e-6);
  const xRatio =
    Number.isFinite(xToYUnitRatio) && xToYUnitRatio > 0 ? xToYUnitRatio : 1;
  const scaledSpanX = spanX * xRatio;
  const scale = Math.min(
    Math.max(1, fitWidth - 48) / scaledSpanX,
    Math.max(1, fitHeight - 48) / spanY,
  );
  const offsetX = leftInset + (fitWidth - scaledSpanX * scale) / 2;
  const offsetY = (fitHeight - spanY * scale) / 2;
  return {
    scale: scale * view.zoom,
    scaleX: scale * xRatio * view.zoom,
    toScreen: (x, y) => [
      (offsetX + (x - bounds.minX) * scale * xRatio) * view.zoom + view.panX,
      (height - offsetY - (y - bounds.minY) * scale) * view.zoom + view.panY,
    ],
  };
}

export function paintedBounds(
  image: HTMLImageElement,
  extent: MapBounds,
): MapBounds | undefined {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  ctx.drawImage(image, 0, 0);
  const { data } = ctx.getImageData(0, 0, width, height);
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let vertical = 0; vertical < height; vertical++) {
    for (let horizontal = 0; horizontal < width; horizontal++) {
      if (data[(vertical * width + horizontal) * 4 + 3] < 16) continue;
      left = Math.min(left, horizontal);
      right = Math.max(right, horizontal);
      top = Math.min(top, vertical);
      bottom = Math.max(bottom, vertical);
    }
  }
  if (right < 0) return undefined;
  const spanX = extent.maxX - extent.minX;
  const spanY = extent.maxY - extent.minY;
  const padding = 0.03 * Math.max(right - left, bottom - top);
  return {
    minX: extent.minX + ((left - padding) / width) * spanX,
    maxX: extent.minX + ((right + 1 + padding) / width) * spanX,
    maxY: extent.maxY - ((top - padding) / height) * spanY,
    minY: extent.maxY - ((bottom + 1 + padding) / height) * spanY,
  };
}
