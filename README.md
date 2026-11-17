# Halo Film UI

Framework-free map rendering with the common map-layer API of `films-ui` plus
native replay layers. React controls, film loading, and replay timelines stay
in Halo Query; all canvas drawing and map geometry belong to this package.

```typescript
import * as renderer from '@gravllift/halo-film-ui';
// import * as renderer from 'films-ui';

renderer.setTeamColor(0, '#38bdf8');
renderer.drawZones(context, toScreen, scale, zones, { width, height });
```

The interchangeable surface is the **common map primitives**, not the complete
`films-ui` DOM design system. Native replay modules extend that surface; they do
not have to exist in `films-ui`. The root entry point exports all modules below,
plus `TEAM`, `MAP`, and `setTeamColor`. Every module has its own subpath:

| Subpath         | API                                                                                     |
| --------------- | --------------------------------------------------------------------------------------- |
| `/zones`        | `drawZones`, `ZoneNow`, `ZoneShape`, `ZonePhase`, `ZoneStyle`, `ToScreen`, `ScreenBox`  |
| `/floor`        | `floorHeights`, `ringsAt`, `floorPath`, `floorBands`, `drawFloor`, and their types      |
| `/markers`      | `loadImage`, `paintIcon`, `loadMarkers`, `markerImage`, and their types                 |
| `/teamEmblems`  | `loadTeamEmblems`, `teamEmblem`, `TeamEmblems`                                          |
| `/tokens`       | Local design tokens, including this renderer's team colours                             |
| `/view`         | `mapTransform`, `zoomAbout`, `paintedBounds`, zoom limits, view/bounds/background types |
| `/players`      | `drawPlayers`, `playerColor`, player/trail/grave/shot/kill input types                  |
| `/projectiles`  | `drawProjectiles`, flight and lingering-field inputs                                    |
| `/worldObjects` | `drawWorldObjects`, timed item/vehicle marker inputs                                    |
| `/objectives`   | `drawReplayZones`, `drawObjectives`, static map and live flag/skull inputs              |
| `/scores`       | `drawHillProgress`, `drawRoundScores`, score-overlay inputs                             |
| `/replay`       | `drawReplay`, `ReplayMapSource`                                                         |

`drawZones` is the renderer extracted from Halo Query's objective drawing,
adapted to the same signature and locally declared zone-state types. It retains our outline
capture-progress style rather than reproducing upstream's badge-ring style.
It accepts cylinders and transformed boxes, zone phases, occupants, countdowns,
contests, capture flashes, hill progress, and badge-avoidance boxes.

All implementations and types belong to this package. It has no runtime or type
dependency on `films-ui`, and its team palette and asset caches are independent.
The APIs and asset index formats match so consumers can choose either renderer.
Floor plans, marker atlases, image tinting, and team emblems are implemented
locally. Applications supply their own marker and emblem index URLs; neither
package includes image assets. Browser APIs are needed only when drawing or
loading art, not when importing the package.

`drawReplay` composes the complete canvas: background, world items/vehicles, zones, projectiles,
trails, graves, players, shot/kill links, names, shields, live flags/skulls, and
hill/round-score overlays. `ReplayMapSource` is a local structural interface for
the positions and timelines drawing needs; it has no dependency on a parser,
application, or React. The source and individual layers can also be used without
the compositor. The existing pixel sizes, colors, coordinate convention, layer
ordering, and fade durations are preserved.

Sources can optionally supply `worldObjects(timeMs)`. The compositor draws these
behind players and objectives, culls offscreen markers, and keeps item labels
clear of players, score overlays, and other item labels. Recognized weapons,
equipment, and grenades have distinct markers and known names; unknown props use
quiet neutral markers. Vehicles can include team/rider metadata. Flag/skull
objects stay on the objective layer rather than being duplicated as world items.
The source owns object lifetimes, coordinate conversion, vehicle interpolation,
and canonical zone/hill state; no parser dependency is introduced here.

Halo Query's `MiniMap` calls `drawReplay` and keeps only canvas lifecycle,
resize observation, and React input/control wiring. Its optional `renderer`
prop accepts either module namespace from the first example for zone drawing;
the native replay layers remain available with either choice. Static objective
polygons are converted in `/objectives`; painted-image fitting and zoom/pan
geometry live in `/view` rather than the application.

```sh
npm test -w @gravllift/halo-film-ui
npm run typecheck -w @gravllift/halo-film-ui
```

Cross-library shape checks live in Halo Query, the consumer of both packages:

```sh
node --import tsx --test packages/halo-query/lib/film/map-renderers.test.ts
```
