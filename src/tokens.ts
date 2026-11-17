export const C = {
  bg: '#0d1117',
  bgAlpha: '#0d1117e0',
  surface: '#161b22',
  raised: '#1c2128',
  line: '#21262d',
  border: '#30363d',
  text: '#e6edf3',
  muted: '#8b949e',
  faint: '#7d8590',
  dim: '#484f58',
  accent: '#1f6feb',
  accentBg: '#1f6feb22',
  link: '#58a6ff',
  ok: '#3fb950',
  err: '#f85149',
  forge: '#d29922',
  warn: '#d29922',
  rare: '#a371f7',
  team0: '#3b82f6',
  team1: '#ef4444',
};

const defaultTeamColors = [
  C.team0,
  C.team1,
  '#f59e0b',
  '#22c55e',
  '#a855f7',
  '#06b6d4',
  '#ec4899',
  '#a3e635',
];
const teamColors = [...defaultTeamColors];
export const TEAM: readonly string[] = teamColors;

export function setTeamColor(team: number, color: string | null): void {
  if (Number.isInteger(team) && team >= 0 && team < teamColors.length) {
    teamColors[team] = color ?? defaultTeamColors[team];
  }
}

export const MAP = {
  nlv: '#1a1f2e',
  terrain: '#1a2e1a',
  floor: '#2d3748',
  ramp: '#2c5282',
  prim: '#3d4852',
  floorHigh: '#4a6382',
  wall: '#4a5568',
  column: '#718096',
  cover: '#553c2e',
  blocker: '#7b2d2d',
  door: '#5a4a2a',
  other: '#2a2a3a',
  outline: '#000000',
  flag: '#fbbf24',
  spawnInitial: '#22c55e',
  spawnRespawn: '#2a6a4a',
};

export function alpha(hex: string, opacity: number): string {
  return (
    hex.slice(0, 7) +
    Math.round(Math.max(0, Math.min(1, opacity)) * 255)
      .toString(16)
      .padStart(2, '0')
  );
}

export const RADIUS = { none: '0', mark: '2px' };
export const S = {
  0: 0,
  1: 2,
  2: 4,
  3: 6,
  4: 8,
  5: 12,
  6: 16,
  7: 24,
  8: 32,
  9: 48,
};
export const T = {
  cap: '600 10.5px system-ui',
  xs: '11px system-ui',
  sm: '12px system-ui',
  md: '13px system-ui',
  lg: '15px system-ui',
  h2: '600 14px system-ui',
  title: '600 15px/18px system-ui',
  score: '700 18px system-ui',
  num: '600 16px system-ui',
  hero: '600 28px/34px system-ui',
  stat: '600 22px/1 system-ui',
  mark: '600 10px/12px system-ui',
  mono: '12px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace',
  badge: '700 9px/11px system-ui',
};
export const H = { xs: 20, sm: 24, md: 28, lg: 36, xl: 48 };
export const BAR = {
  app: 44,
  mast: 48,
  ribbon: 44,
  tabs: 36,
  strip: 40,
  band: 30,
  legend: 36,
  timeline: 44,
};
export const ROW = { feed: 32, dense: 32, table: 36, compact: 28 };
export const ICON = { xs: 11, sm: 12, md: 14, lg: 16, xl: 24 };
export const FONT = T.sm;
