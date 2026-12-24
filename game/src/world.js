// Wanderfall world geography: one big hand-placed map, seven named
// landmarks, roads between them, and seeded decoration so every visit
// (and every screenshot) shows the same living island of Aurel.

export const WORLD = { w: 5200, h: 3800 };

export const LANDMARKS = [
  { id: "village",    name: "Pinewood Village", x: 1500, y: 1950, kind: "village",
    blurb: "Timber houses under tall pines. The courier board hangs by the well." },
  { id: "port",       name: "Port Azure",       x: 640,  y: 2980, kind: "port",
    blurb: "Salt air, gulls and crates. Boats leave from the long dock." },
  { id: "lighthouse", name: "Lighthouse Point", x: 1280, y: 3300, kind: "lighthouse",
    blurb: "The great lamp watches the southern shoals all night." },
  { id: "farm",       name: "Sunspire Farm",    x: 2920, y: 2150, kind: "farm",
    blurb: "Wheat, orchards and the fastest horse in Aurel." },
  { id: "frostpeak",  name: "Frostpeak",        x: 1150, y: 620,  kind: "snow",
    blurb: "A mining camp in the snow, where frost crystals grow." },
  { id: "ruins",      name: "Dune Ruins",       x: 4180, y: 3020, kind: "ruins",
    blurb: "Broken pillars of a desert city older than the roads." },
  { id: "volcano",    name: "Emberfall",        x: 4350, y: 920,  kind: "volcano",
    blurb: "A slow volcano with a shrine on its warm shoulder." },
];

export function landmark(id) {
  return LANDMARKS.find((l) => l.id === id);
}

// Roads are gentle polylines; the dashed quest route follows the
// nearest road chain so guidance reads like a real journey.
export const ROADS = [
  ["village", "port",     [[1500,1950],[1180,2380],[900,2720],[640,2980]]],
  ["port", "lighthouse",  [[640,2980],[940,3180],[1280,3300]]],
  ["village", "lighthouse",[[1500,1950],[1420,2620],[1280,3300]]],
  ["village", "farm",     [[1500,1950],[2050,1820],[2480,1980],[2920,2150]]],
  ["village", "frostpeak",[[1500,1950],[1320,1320],[1150,620]]],
  ["farm", "ruins",       [[2920,2150],[3480,2480],[3880,2820],[4180,3020]]],
  ["farm", "volcano",     [[2920,2150],[3380,1680],[3920,1200],[4350,920]]],
  ["frostpeak", "volcano",[[1150,620],[2200,520],[3350,640],[4350,920]]],
  ["ruins", "volcano",    [[4180,3020],[4420,2200],[4350,920]]],
];

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

// --- biomes -------------------------------------------------------------
const LAKE = { x: 3250, y: 1180, rx: 520, ry: 300 };

export function isWater(x, y) {
  if (x < 360 + Math.sin(y / 420) * 90) return true;          // western sea
  if (y > 3520 + Math.sin(x / 520) * 60) return true;          // southern sea
  const dx = (x - LAKE.x) / LAKE.rx, dy = (y - LAKE.y) / LAKE.ry;
  if (dx * dx + dy * dy < 1) return true;                      // Mirror Lake
  return false;
}

export function biomeAt(x, y) {
  if (isWater(x, y)) return "water";
  if (x < 520 + Math.sin(y / 420) * 90 || y > 3380) return "beach";
  if (dist(x, y, 4350, 920) < 880) return "ash";
  if (y < 1080 && x < 2600) return "snow";
  if (x > 3450 && y > 2280) return "desert";
  if (dist(x, y, 2920, 2150) < 620) return "farm";
  if (dist(x, y, 1500, 1950) < 980) return "forest";
  if (x > 2400 && y < 1500) return "highland";
  return "meadow";
}

export const BIOME_COLORS = {
  water:   "#2e7fa8",
  beach:   "#e8d29a",
  ash:     "#6b5a52",
  snow:    "#eef4f8",
  desert:  "#e6c078",
  farm:    "#a8c25e",
  forest:  "#5d9450",
  highland:"#8fae62",
  meadow:  "#79b45e",
};

// --- seeded randomness (same island every run) --------------------------
export function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- decoration & solid structures --------------------------------------
function scatter(rng, count, accept) {
  const out = [];
  let guard = count * 30;
  while (out.length < count && guard-- > 0) {
    const x = 80 + rng() * (WORLD.w - 160);
    const y = 80 + rng() * (WORLD.h - 160);
    const item = accept(x, y, rng);
    if (item) out.push(item);
  }
  return out;
}

export function buildDecor() {
  const rng = mulberry(20261224);
  const structures = buildStructures();
  // decoration never sits on a road or inside a building footprint
  const clearOf = (x, y, margin) =>
    !onRoad(x, y) &&
    structures.every((st) => dist(x, y, st.x, st.y) > st.r + margin);
  const trees = scatter(rng, 900, (x, y, r) => {
    if (!clearOf(x, y, 18)) return null;
    const b = biomeAt(x, y);
    if (b === "forest" || b === "meadow" || b === "highland" || b === "farm")
      return { x, y, s: 0.8 + r() * 0.7, kind: b === "forest" ? "pine" : "oak", tone: r() };
    if (b === "snow") return { x, y, s: 0.8 + r() * 0.6, kind: "snowpine", tone: r() };
    return null;
  });
  const cacti = scatter(rng, 130, (x, y, r) =>
    biomeAt(x, y) === "desert" && clearOf(x, y, 14)
      ? { x, y, s: 0.7 + r() * 0.8, tone: r() } : null);
  const rocks = scatter(rng, 260, (x, y, r) => {
    const b = biomeAt(x, y);
    return b !== "water" && b !== "farm" && clearOf(x, y, 10)
      ? { x, y, s: 0.6 + r() * 1.1, tone: r(), biome: b } : null;
  });
  const flowers = scatter(rng, 700, (x, y, r) => {
    const b = biomeAt(x, y);
    return (b === "meadow" || b === "forest" || b === "farm") && clearOf(x, y, 4)
      ? { x, y, tone: r() } : null;
  });
  const grassTufts = scatter(rng, 900, (x, y, r) => {
    const b = biomeAt(x, y);
    return b !== "water" && b !== "desert" && b !== "snow" && clearOf(x, y, 2)
      ? { x, y, tone: r() } : null;
  });
  const dunes = scatter(rng, 90, (x, y, r) =>
    biomeAt(x, y) === "desert" && clearOf(x, y, 30)
      ? { x, y, s: 60 + r() * 130, tone: r() } : null);
  const lavaPools = [];
  for (let i = 0; i < 9; i++) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const ang = rng() * Math.PI * 2, rad = 330 + rng() * 420;
      const pool = { x: 4350 + Math.cos(ang) * rad,
                     y: 920 + Math.sin(ang) * rad * 0.8,
                     r: 46 + rng() * 60, tone: rng() };
      // never flood the shrine shoulder or a road with lava
      if (dist(pool.x, pool.y, 4350, 1180) < pool.r + 190) continue;
      if (onRoad(pool.x, pool.y)) continue;
      lavaPools.push(pool);
      break;
    }
  }
  return { trees, cacti, rocks, flowers, grassTufts, dunes, lavaPools };
}

// Houses and other round colliders, placed around each landmark.
export function buildStructures() {
  const S = [];
  const house = (x, y, w, h, roof, wall) =>
    S.push({ kind: "house", x, y, w, h, roof, wall, r: Math.max(w, h) * 0.42 });
  // Pinewood Village
  house(1380, 1820, 120, 92, "#8a4b32", "#e8dcc0");
  house(1620, 1800, 110, 86, "#6e5a8e", "#efe3c8");
  house(1360, 2090, 104, 84, "#4f7a5a", "#e2d4b4");
  house(1650, 2080, 126, 94, "#a85b3a", "#f0e4c6");
  house(1500, 1700, 96, 78, "#7a4a5e", "#e8dcc0");
  S.push({ kind: "well", x: 1500, y: 1950, r: 34 });
  S.push({ kind: "board", x: 1562, y: 1912, r: 16 });
  // Port Azure
  house(700, 2860, 118, 88, "#3a6e8e", "#e6ddc4");
  house(820, 2960, 104, 82, "#8e5a3a", "#eee0c0");
  house(700, 3100, 110, 84, "#5e7a4a", "#e2d6ba");
  S.push({ kind: "board", x: 640, y: 2920, r: 16 });
  S.push({ kind: "crates", x: 560, y: 3050, r: 40 });
  S.push({ kind: "crates", x: 600, y: 3160, r: 34 });
  // Lighthouse
  S.push({ kind: "lighthouse", x: 1280, y: 3260, r: 46 });
  house(1400, 3360, 92, 72, "#8a4b32", "#efe6ce");
  // Sunspire Farm
  house(2840, 2040, 124, 92, "#a83a2e", "#f2e2c0");
  house(3030, 2260, 150, 100, "#7a3a2e", "#c96a4a"); // barn
  S.push({ kind: "windmill", x: 2760, y: 2280, r: 36 });
  S.push({ kind: "board", x: 2920, y: 2090, r: 16 });
  // Frostpeak camp
  house(1060, 560, 104, 82, "#4a5e7a", "#dfe8ee");
  house(1260, 680, 96, 78, "#5e4a6e", "#e6e2d4");
  S.push({ kind: "crates", x: 1150, y: 720, r: 34 });
  // Dune Ruins pillars
  for (const [x, y, h] of [[4080,2920,120],[4280,2920,84],[4080,3120,64],
                           [4280,3120,132],[4180,2820,96],[4180,3220,72]])
    S.push({ kind: "pillar", x, y, h, r: 26 });
  // Emberfall shrine
  S.push({ kind: "shrine", x: 4350, y: 1180, r: 40 });
  S.push({ kind: "volcano", x: 4350, y: 920, r: 250 });
  return S;
}

export function nearestLandmark(x, y) {
  let best = null, bd = Infinity;
  for (const l of LANDMARKS) {
    const d = dist(x, y, l.x, l.y);
    if (d < bd) { bd = d; best = l; }
  }
  return { landmark: best, distance: bd };
}

// Route waypoints: from the player to the road, along the road graph
// (simple Dijkstra over landmarks), then to the target.
export function routeTo(px, py, tx, ty) {
  // close enough to see: walk straight, no road detour
  if (dist(px, py, tx, ty) < 620) return [[px, py], [tx, ty]];
  const near = nearestLandmark(px, py).landmark;
  const goal = nearestLandmark(tx, ty).landmark;
  if (near.id === goal.id) return [[px, py], [tx, ty]];
  const adj = {};
  for (const [a, b, pts] of ROADS) {
    const w = pathLength(pts);
    (adj[a] ||= []).push({ to: b, pts, w });
    (adj[b] ||= []).push({ to: a, pts: [...pts].reverse(), w });
  }
  // weighted Dijkstra over the seven landmarks (edge = road length),
  // so the golden route takes the shorter road chain, not fewer hops
  const cost = { [near.id]: 0 }, prev = { [near.id]: null };
  const open = [near.id];
  while (open.length) {
    open.sort((a, b) => cost[a] - cost[b]);
    const cur = open.shift();
    if (cur === goal.id) break;
    for (const e of adj[cur] || []) {
      const next = cost[cur] + e.w;
      if (cost[e.to] === undefined || next < cost[e.to]) {
        cost[e.to] = next;
        prev[e.to] = { from: cur, pts: e.pts };
        if (!open.includes(e.to)) open.push(e.to);
      }
    }
  }
  if (cost[goal.id] === undefined) return [[px, py], [tx, ty]];
  const legs = [];
  let cur = goal.id;
  while (prev[cur]) { legs.unshift(prev[cur].pts); cur = prev[cur].from; }
  const path = [[px, py]];
  for (const leg of legs) for (const p of leg) {
    const last = path[path.length - 1];
    if (dist(last[0], last[1], p[0], p[1]) > 1) path.push(p);
  }
  path.push([tx, ty]);
  // Trim waypoints the player has already passed: if the player is
  // well along the segment from the next waypoint to the one after,
  // drop the next waypoint so the route never doubles back.
  while (path.length > 2) {
    const [ax, ay] = path[1], [bx, by] = path[2];
    const dx = bx - ax, dy = by - ay;
    const seg2 = dx * dx + dy * dy;
    const t = seg2 ? ((px - ax) * dx + (py - ay) * dy) / seg2 : 1;
    if (dist(px, py, ax, ay) < 90 || t > 0.35) path.splice(1, 1);
    else break;
  }
  return path;
}

export function pathLength(path) {
  let total = 0;
  for (let i = 1; i < path.length; i++)
    total += dist(path[i-1][0], path[i-1][1], path[i][0], path[i][1]);
  return total;
}

export function onRoad(x, y) {
  for (const [, , pts] of ROADS) {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i-1], [bx, by] = pts[i];
      const dx = bx - ax, dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x-ax)*dx + (y-ay)*dy) / (dx*dx + dy*dy)));
      if (dist(x, y, ax + dx*t, ay + dy*t) < 46) return true;
    }
  }
  return false;
}
