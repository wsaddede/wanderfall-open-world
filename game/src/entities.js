// Wanderfall living things and rideable things: named villagers who
// wander their home landmark, wildlife that minds its own business,
// three vehicles with different rules, and things worth picking up.

import {
  landmark, mulberry, biomeAt, dist, isWater,
  buildStructures, buildDecor,
} from "./world.js";

const VILLAGER_LINES = [
  "Roads are safe today, courier.",
  "Mind the rain on the coast road.",
  "The beacon has not burned in years...",
  "Best apples grow at Sunspire, truly.",
  "Heard the volcano rumble last night.",
  "Star shards still glitter out there.",
  "A horse beats walking, every time.",
  "The lake is calm enough for a boat.",
];

// Quest-critical villagers anchor near the point the tracker sends
// you to, with a small wander radius, so "talk to X" and the golden
// pin always agree. Shrinekeeper Ash keeps the shrine shoulder at
// (4350, 1215) — the volcano landmark point itself is the crater.
const KEY_ANCHORS = {
  "Elder Maren": [1500, 2010], "Harbormaster Cole": [640, 3040],
  "Keeper Wren": [1280, 3360], "Farmer June": [2920, 2210],
  "Miner Bram": [1150, 680], "Scholar Ilya": [4180, 3080],
  "Shrinekeeper Ash": [4350, 1215],
};

export function buildVillagers() {
  const roster = [
    ["Elder Maren", "village", "#7a4a8e"], ["Tomas the Baker", "village", "#a86a3a"],
    ["Pip", "village", "#4a8e6a"], ["Harbormaster Cole", "port", "#3a5e8e"],
    ["Sailor Ana", "port", "#8e3a4a"], ["Fisher Bo", "port", "#5e7a3a"],
    ["Keeper Wren", "lighthouse", "#c9a227"], ["Farmer June", "farm", "#6a9a3a"],
    ["Stablehand Rue", "farm", "#8a5a2e"], ["Miner Bram", "frostpeak", "#4a6a8e"],
    ["Cook Sella", "frostpeak", "#9a4a6a"], ["Scholar Ilya", "ruins", "#b07a2e"],
    ["Shrinekeeper Ash", "volcano", "#a83a2e"], ["Wanderer Kit", "farm", "#3a8e8a"],
  ];
  const rng = mulberry(777);
  return roster.map(([name, home, color], i) => {
    const l = landmark(home);
    const key = KEY_ANCHORS[name];
    const ax = key ? key[0] : l.x, ay = key ? key[1] : l.y + 50;
    return {
      name, home, color,
      anchorX: ax, anchorY: ay,
      rx: key ? 68 : 150, ry: key ? 52 : 120,
      x: ax + (rng() - 0.5) * (key ? 90 : 260),
      y: ay + (rng() - 0.5) * (key ? 70 : 220),
      tx: ax, ty: ay, wait: rng() * 3, phase: rng() * 6.28,
      line: VILLAGER_LINES[i % VILLAGER_LINES.length], facing: 1, moving: false,
    };
  });
}

export function updateVillagers(villagers, dt, time) {
  for (const v of villagers) {
    if (v.wait > 0) { v.wait -= dt; v.moving = false; continue; }
    const d = dist(v.x, v.y, v.tx, v.ty);
    if (d < 14) {
      v.tx = v.anchorX + Math.sin(time * 0.37 + v.phase * 9) * v.rx;
      v.ty = v.anchorY + Math.cos(time * 0.29 + v.phase * 7) * v.ry;
      v.wait = 1.5 + ((v.phase * 13) % 3);
      continue;
    }
    const sp = 46;
    v.facing = v.tx >= v.x ? 1 : -1;
    const nx = v.x + ((v.tx - v.x) / d) * sp * dt;
    const ny = v.y + ((v.ty - v.y) / d) * sp * dt;
    if (biomeAt(nx, ny) === "water") {
      // villagers keep their boots dry: pick a new spot inland
      v.tx = v.anchorX; v.ty = v.anchorY; v.wait = 0.6;
      continue;
    }
    v.x = nx; v.y = ny;
    v.moving = true;
  }
}

export function buildAnimals() {
  const rng = mulberry(4242);
  const animals = [];
  const homes = [
    ["deer", "village", 5], ["rabbit", "farm", 6], ["goat", "frostpeak", 4],
    ["camel", "ruins", 3], ["sheep", "farm", 5], ["fox", "village", 2],
  ];
  for (const [kind, home, count] of homes) {
    const l = landmark(home);
    for (let i = 0; i < count; i++) {
      animals.push({
        kind, home,
        x: l.x + (rng() - 0.5) * 1100, y: l.y + (rng() - 0.5) * 800,
        angle: rng() * 6.28, phase: rng() * 6.28, flee: 0,
      });
    }
  }
  for (let i = 0; i < 14; i++) {
    animals.push({
      kind: "bird", home: "port",
      x: rng() * 5200, y: rng() * 3800,
      angle: rng() * 6.28, phase: rng() * 6.28, flee: 0,
    });
  }
  return animals;
}

export function updateAnimals(animals, dt, player) {
  for (const a of animals) {
    const d = dist(a.x, a.y, player.x, player.y);
    if (a.kind === "bird") {
      a.angle += Math.sin(a.phase + performance.now() / 2400) * 0.4 * dt;
      a.x += Math.cos(a.angle) * 95 * dt;
      a.y += Math.sin(a.angle) * 95 * dt;
      if (a.x < 60) a.angle = 0; if (a.x > 5140) a.angle = Math.PI;
      if (a.y < 60) a.angle = Math.PI / 2; if (a.y > 3740) a.angle = -Math.PI / 2;
      continue;
    }
    const shy = a.kind === "rabbit" || a.kind === "deer" || a.kind === "fox";
    if (shy && d < 130) {
      a.flee = 1;
      a.angle = Math.atan2(a.y - player.y, a.x - player.x);
    } else if (a.flee > 0) a.flee = Math.max(0, a.flee - dt * 0.5);
    else if (Math.random() < dt * 0.25) a.angle += (Math.random() - 0.5) * 2.2;
    const home = landmark(a.home);
    if (dist(a.x, a.y, home.x, home.y) > 780)
      a.angle = Math.atan2(home.y - a.y, home.x - a.x);
    const speed = a.flee > 0 ? 190 : 34;
    const nx = a.x + Math.cos(a.angle) * speed * dt;
    const ny = a.y + Math.sin(a.angle) * speed * dt;
    if (biomeAt(nx, ny) !== "water") { a.x = nx; a.y = ny; }
    else a.angle += Math.PI * 0.7;
  }
}

// Four ways to cross Aurel, each with its own rule:
// the car is fastest but drinks fuel and hates water and rough ground;
// the horse is steady anywhere on land; the boat owns the water.
export function buildVehicles() {
  return [
    { id: "car", kind: "car", name: "Brasswood Motor Car",
      x: 1640, y: 1960, angle: 0.4, fuel: 100, speed: 460, color: "#b03a2e" },
    { id: "horse", kind: "horse", name: "Clover the Horse",
      x: 2980, y: 2050, angle: -0.6, fuel: 100, speed: 315, color: "#8a5a34" },
    { id: "boat", kind: "boat", name: "Skiff 'Minnow'",
      x: 330, y: 3020, angle: 0.2, fuel: 100, speed: 340, color: "#3a6e8e" },
    { id: "boat-lake", kind: "boat", name: "Lake Skiff 'Mirror'",
      x: 2820, y: 1180, angle: 0, fuel: 100, speed: 320, color: "#7a5a8e" },
  ];
}

export function vehicleCanEnter(vehicle, x, y) {
  const water = biomeAt(x, y) === "water";
  if (vehicle.kind === "boat") return water;
  return !water;
}

// Pickups: star shards reward detours, coins and apples keep you
// going, fuel cans keep the car honest.
export function buildPickups() {
  const rng = mulberry(90210);
  const structures = buildStructures();
  const pools = buildDecor().lavaPools;
  // a pickup must be reachable on foot: dry land, clear of building
  // colliders, outside Emberfall's burn ring and off the lava pools
  const safe = (x, y) =>
    !isWater(x, y) &&
    dist(x, y, 4350, 920) > 360 &&
    structures.every((st) => st.kind === "board" ||
      dist(x, y, st.x, st.y) > st.r * 0.82 + 34) &&
    pools.every((pool) => dist(x, y, pool.x, pool.y) > pool.r + 52);
  const pickups = [];
  const place = (kind, count, accept) => {
    let guard = count * 80, made = 0;
    while (made < count && guard-- > 0) {
      const x = 160 + rng() * 4880, y = 160 + rng() * 3480;
      if (!safe(x, y) || !accept(biomeAt(x, y), x, y)) continue;
      pickups.push({ id: kind + "-" + made, kind, x, y, taken: false, phase: rng() * 6.28 });
      made += 1;
    }
  };
  place("shard", 24, (b) => b !== "water");
  place("coin", 18, (b) => b !== "water");
  place("apple", 14, (b) => b === "forest" || b === "farm" || b === "meadow");
  // Fuel lives where vehicles do: port, village, farm, ruins road,
  // and open snow east of the Frostpeak camp (clear of its houses).
  for (const [x, y] of [[760, 3040], [1580, 1880], [2860, 2220], [4020, 3000], [1330, 760]])
    pickups.push({ id: "fuel-" + x, kind: "fuel", x, y, taken: false, phase: x % 6 });
  return pickups;
}

export const PICKUP_LABELS = {
  shard: "Star shard", coin: "Coin purse", apple: "Apple (+health)", fuel: "Fuel can",
};
