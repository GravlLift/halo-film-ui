export type TeamEmblems = ReadonlyMap<number, string>;

let emblemsPromise: Promise<TeamEmblems | undefined> | undefined;
let emblems: TeamEmblems | undefined;
let settled = false;
const waiting = new Map<HTMLImageElement, number>();

function showEmblem(image: HTMLImageElement, team: number): void {
  const url = emblems?.get(team);
  if (!url) return;
  image.onerror = () => {
    image.hidden = true;
  };
  image.src = url;
  image.hidden = false;
}

async function fetchEmblems(url: string): Promise<TeamEmblems | undefined> {
  try {
    const response = await fetch(url);
    if (!response.ok) return undefined;
    const index: unknown = await response.json();
    if (
      typeof index !== 'object' ||
      index === null ||
      !('schemaVersion' in index) ||
      index.schemaVersion !== 1 ||
      !('teams' in index) ||
      !Array.isArray(index.teams)
    )
      return undefined;
    const base = new URL(
      url,
      typeof document === 'undefined' ? 'http://localhost/' : document.baseURI,
    );
    const urls = new Map<number, string>();
    for (const team of index.teams) {
      if (
        typeof team !== 'object' ||
        team === null ||
        !('index' in team) ||
        typeof team.index !== 'number' ||
        !Number.isInteger(team.index) ||
        team.index < 0 ||
        !('file' in team) ||
        typeof team.file !== 'string'
      )
        return undefined;
      urls.set(team.index, new URL(team.file, base).href);
    }
    return urls;
  } catch {
    return undefined;
  }
}

export function loadTeamEmblems(url: string): Promise<TeamEmblems | undefined> {
  emblemsPromise ??= fetchEmblems(url).then((result) => {
    emblems = result;
    settled = true;
    for (const [image, team] of waiting) showEmblem(image, team);
    waiting.clear();
    return result;
  });
  return emblemsPromise;
}

export function teamEmblem(
  team: number,
  size: number,
  opacity = 1,
): HTMLImageElement {
  const image = document.createElement('img');
  image.style.cssText = `width:${size}px;height:${size}px;flex:none;object-fit:contain;opacity:${opacity}`;
  image.alt = '';
  image.decoding = 'async';
  image.hidden = true;
  if (settled) showEmblem(image, team);
  else waiting.set(image, team);
  return image;
}
