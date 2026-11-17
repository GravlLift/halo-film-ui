export interface HillProgress {
  activeHill?: number;
  controllingTeam?: number;
  progress: readonly { team: number; progress: number }[];
}

export interface RoundScore {
  team: number;
  roundScore: number;
}

export function drawHillProgress(
  ctx: CanvasRenderingContext2D,
  hill: HillProgress,
  teamColors: readonly string[],
  canvasWidth: number,
): void {
  const barWidth = 120;
  const barHeight = 8;
  const gap = 12;
  const top = 10;
  const bars = [...hill.progress].sort(
    (first, second) => first.team - second.team,
  );
  const total = bars.length * barWidth + (bars.length - 1) * gap;
  bars.forEach(({ team, progress }, index) => {
    const left = (canvasWidth - total) / 2 + index * (barWidth + gap);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(left - 1, top - 1, barWidth + 2, barHeight + 2);
    ctx.fillStyle =
      teamColors.length > 0 ? teamColors[team % teamColors.length] : '#d4d4d8';
    ctx.fillRect(left, top, barWidth * progress, barHeight);
  });
}

export function drawRoundScores(
  ctx: CanvasRenderingContext2D,
  scores: readonly RoundScore[],
  teamColors: readonly string[],
  canvasWidth: number,
): void {
  const width = 60;
  const gap = 12;
  const top = 10;
  const sorted = [...scores].sort((first, second) => first.team - second.team);
  const total = sorted.length * width + (sorted.length - 1) * gap;
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
  sorted.forEach(({ team, roundScore }, index) => {
    const left = (canvasWidth - total) / 2 + index * (width + gap) + width / 2;
    ctx.fillStyle =
      teamColors.length > 0 ? teamColors[team % teamColors.length] : '#d4d4d8';
    ctx.strokeText(String(roundScore), left, top);
    ctx.fillText(String(roundScore), left, top);
  });
}
