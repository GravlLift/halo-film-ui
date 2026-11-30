import { drawZones, type ToScreen, type ZoneNow } from './zones';
import { setTeamColor } from './tokens';
import type { HillProgress } from './scores';

export interface MapObjective {
  label?: string;
  role: string;
  point: boolean;
  team: number;
  x: number;
  y: number;
  polygon?: readonly [number, number][];
  radius?: number;
}

export interface MapZoneState {
  contested?: boolean;
  inside?: (number | undefined)[];
  zone: number;
  owner: number;
  progress: number;
  capturingTeam?: number;
}

export interface ObjectiveNow {
  kind: 'flag' | 'skull';
  state: 'carried' | 'dropped' | 'home';
  team?: number;
  x: number;
  y: number;
}

export interface MapRenderer {
  drawZones: typeof drawZones;
  setTeamColor: typeof setTeamColor;
}

const defaultRenderer: MapRenderer = { drawZones, setTeamColor };

export function drawReplayZones(
  ctx: CanvasRenderingContext2D,
  objectives: readonly MapObjective[],
  teamColors: readonly string[],
  toScreen: ToScreen,
  scale: number,
  states: readonly MapZoneState[],
  view: { width: number; height: number },
  hill?: HillProgress,
  renderer: MapRenderer = defaultRenderer,
  xToYUnitRatio = 1,
): void {
  const ratio =
    Number.isFinite(xToYUnitRatio) && xToYUnitRatio > 0 ? xToYUnitRatio : 1;
  for (let team = 0; team < 8; team++)
    renderer.setTeamColor(
      team,
      teamColors.length ? teamColors[team % teamColors.length] : null,
    );
  let zoneIndex = 0;
  let hillIndex = 0;
  for (const objective of objectives) {
    if (objective.role === 'flag_spawn' || objective.role === 'oddball_spawn')
      continue;
    const state =
      objective.role === 'strongholds_zone' || objective.role === 'hill'
        ? states[zoneIndex++]
        : undefined;
    const currentHill = objective.role === 'hill' ? hillIndex++ : -1;
    const active = hill !== undefined && hill.activeHill === currentHill;
    const zone: ZoneNow = {
      label: objective.label,
      contested: state?.contested,
      inside: state?.inside,
      x: objective.x,
      y: objective.y,
      phase:
        hill !== undefined && currentHill >= 0
          ? active
            ? hill.controllingTeam === undefined
              ? 'live'
              : 'controlled'
            : 'off'
          : state && state.owner >= 0
            ? 'controlled'
            : 'on',
      owner: state?.owner ?? objective.team,
      capturing:
        state?.capturingTeam ?? (active ? hill?.controllingTeam : undefined),
      progress:
        objective.role === 'hill'
          ? active && hill?.controllingTeam !== undefined
            ? 1
            : 0
          : (state?.progress ?? 0),
      shape: {
        cylinder: true,
        a: objective.radius ?? 0.005,
        b: (objective.radius ?? 0.005) * ratio,
        angle: 0,
      },
    };
    let transform = toScreen;
    let unit = scale;
    if (objective.polygon && objective.polygon.length >= 4) {
      const [origin, next, , previous] = objective.polygon;
      zone.x = 0;
      zone.y = 0;
      zone.shape = { cylinder: false, a: 1, b: 1, angle: 0 };
      transform = (x, y) =>
        toScreen(
          origin[0] +
            (x + 0.5) * (next[0] - origin[0]) +
            (y + 0.5) * (previous[0] - origin[0]),
          origin[1] +
            (x + 0.5) * (next[1] - origin[1]) +
            (y + 0.5) * (previous[1] - origin[1]),
        );
      const first = transform(-0.5, -0.5);
      const second = transform(0.5, -0.5);
      const fourth = transform(-0.5, 0.5);
      unit = Math.max(
        Math.hypot(second[0] - first[0], second[1] - first[1]),
        Math.hypot(fourth[0] - first[0], fourth[1] - first[1]),
      );
    } else if (objective.point) {
      const radius = 9 / Math.max(Math.abs(scale), Number.EPSILON);
      zone.shape =
        objective.role === 'flag_delivery' ||
        objective.role === 'stockpile_socket'
          ? { cylinder: true, a: radius, b: radius * ratio, angle: 0 }
          : {
              cylinder: false,
              a: radius,
              b: radius * ratio,
              angle: Math.PI / 4,
            };
    }
    renderer.drawZones(
      ctx,
      transform,
      unit,
      [zone],
      view,
      undefined,
      undefined,
      ratio,
    );
  }
}

export function drawObjectives(
  ctx: CanvasRenderingContext2D,
  toScreen: ToScreen,
  objectives: readonly ObjectiveNow[],
  teamColors: readonly string[],
): void {
  for (const objective of objectives) {
    const [horizontal, vertical] = toScreen(objective.x, objective.y);
    const centerX =
      objective.state === 'carried' ? horizontal + 12 : horizontal;
    const centerY = objective.state === 'carried' ? vertical - 12 : vertical;
    ctx.globalAlpha = objective.state === 'dropped' ? 0.85 : 1;
    if (objective.kind === 'flag') {
      ctx.fillStyle =
        objective.team !== undefined && teamColors.length > 0
          ? teamColors[objective.team % teamColors.length]
          : '#d4d4d8';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(centerX, centerY + 8);
      ctx.lineTo(centerX, centerY - 9);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(centerX, centerY - 9);
      ctx.lineTo(centerX + 10, centerY - 5);
      ctx.lineTo(centerX, centerY - 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#f4f4f5';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(centerX, centerY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}
