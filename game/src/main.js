// Wanderfall — an open-world courier adventure.
// Cross the island of Aurel on foot, by car, on horseback or by boat.
// Deliver six story parcels from Pinewood Village to the Emberfall
// shrine, take paid commissions from notice boards, gather star
// shards, and mind the day, the weather and your fuel gauge.

import {
  WORLD, LANDMARKS, landmark, dist, biomeAt, isWater, onRoad,
  buildDecor, buildStructures, routeTo, pathLength, nearestLandmark,
} from "./world.js";
import {
  MAIN_QUESTS, makeCommission, questTargetPoint, questGiverPoint,
} from "./quests.js";
import {
  buildVillagers, updateVillagers, buildAnimals, updateAnimals,
  buildVehicles, vehicleCanEnter, buildPickups, PICKUP_LABELS,
} from "./entities.js";
import {
  VIEW, drawScene, drawHUD, drawTitle, drawHelp, drawPause,
  drawQuestPanel, drawBigMap, drawWin,
} from "./render.js";
import { ensureAudio, sfx, setEngine } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const SAVE_KEY = "wanderfall-save-v1";

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
  canvas.style.width = Math.floor(VIEW.w * scale) + "px";
  canvas.style.height = Math.floor(VIEW.h * scale) + "px";
}
window.addEventListener("resize", fitCanvas);
fitCanvas();

function freshState() {
  return {
    mode: "title",            // title | playing | win
    panel: null,              // help | pause | quests | map | null
    player: { x: 1500, y: 2070, angle: -Math.PI / 2, moving: false, walkPhase: 0 },
    camera: { x: 860, y: 1710 },
    riding: null,
    health: 100, stamina: 100,
    coins: 25, rep: 0, shards: 0,
    questIndex: 0, activeQuest: null, questStage: "available",
    commission: null, commissionOffer: null,
    timeHours: 9.5, weather: "clear", weatherTimer: 50,
    message: "", messageT: 0, prompt: "",
    route: null, routeDistance: null, nearestName: "Pinewood Village",
    decor: buildDecor(), structures: buildStructures(),
    villagers: buildVillagers(), animals: buildAnimals(),
    vehicles: buildVehicles(), pickups: buildPickups(),
    stats: { deliveries: 0, coinsEarned: 0, distance: 0 },
    buttons: [], hasSave: false, stepTimer: 0, hurtTimer: 0,
  };
}

let state = freshState();
try { state.hasSave = !!localStorage.getItem(SAVE_KEY); } catch (e) { state.hasSave = false; }

const keys = new Set();
let simTime = 0;

function toast(text, seconds = 3.2) {
  state.message = text;
  state.messageT = seconds;
}

// --- quest flow -----------------------------------------------------------
// Every objective the player could act on right now. A commission and
// a story quest can be carried at once; the golden route points at
// whichever delivery is closer, the other gets a blue marker, and
// pressing E works for either one.
function allObjectives() {
  const list = [];
  if (state.commission) {
    const p = questTargetPoint(state.commission, state.villagers);
    list.push({ x: p.x, y: p.y, quest: state.commission, kind: "deliver-commission" });
  }
  if (state.activeQuest && state.questStage === "carrying") {
    const p = questTargetPoint(state.activeQuest, state.villagers);
    list.push({ x: p.x, y: p.y, quest: state.activeQuest, kind: "deliver-main" });
  }
  if (!state.activeQuest && state.questIndex < MAIN_QUESTS.length) {
    const q = MAIN_QUESTS[state.questIndex];
    const p = questGiverPoint(q, state.villagers);
    list.push({ x: p.x, y: p.y, quest: q, kind: "accept-main" });
  }
  list.sort((a, b) =>
    dist(state.player.x, state.player.y, a.x, a.y) -
    dist(state.player.x, state.player.y, b.x, b.y));
  return list;
}

function currentObjective() {
  const list = allObjectives();
  return list.length ? list[0] : null;
}

function refreshRoute() {
  const list = allObjectives();
  const obj = list.length ? list[0] : null;
  if (!obj || state.mode === "title") {
    state.route = null; state.routeDistance = null;
    state.secondaryTarget = null; return;
  }
  state.route = routeTo(state.player.x, state.player.y, obj.x, obj.y);
  state.routeDistance = pathLength(state.route);
  state.secondaryTarget = list.length > 1
    ? { x: list[1].x, y: list[1].y } : null;
}

function acceptMainQuest() {
  const q = MAIN_QUESTS[state.questIndex];
  if (!q || state.activeQuest) return false;
  state.activeQuest = q;
  state.questStage = "carrying";
  toast("Quest accepted: " + q.title + " — carry the " + q.item + ".", 4);
  sfx.accept();
  refreshRoute();
  return true;
}

function payReward(quest) {
  state.coins += quest.coins;
  state.stats.coinsEarned += quest.coins;
  state.rep += quest.rep;
  state.stats.deliveries += 1;
}

function deliverMainQuest() {
  const q = state.activeQuest;
  if (!q) return false;
  payReward(q);
  state.activeQuest = null;
  state.questStage = "available";
  state.questIndex += 1;
  sfx.deliver();
  if (q.id === "beacon") {
    state.mode = "win";
    sfx.win();
    toast("The Ember Beacon is lit!", 5);
  } else {
    toast("Delivered! +" + q.coins + " coins. “" + q.thanks + "”", 4.6);
  }
  refreshRoute();
  return true;
}

function deliverCommission() {
  const q = state.commission;
  if (!q) return false;
  payReward(q);
  state.commission = null;
  sfx.deliver();
  toast("Commission delivered! +" + q.coins + " coins.", 4);
  refreshRoute();
  return true;
}

function boardInteract() {
  if (state.commission) { toast("Finish your current commission first."); return; }
  const near = nearestLandmark(state.player.x, state.player.y);
  if (!state.commissionOffer || state.commissionOffer.giver !== near.landmark.id) {
    state.commissionOffer = makeCommission(Math.random, near.landmark.id);
    const o = state.commissionOffer;
    toast("Board offer: " + o.item + " to " + landmark(o.target).name +
          " for " + o.coins + " coins. Press B to accept.", 4.6);
    sfx.talk();
    return;
  }
  state.commission = state.commissionOffer;
  state.commissionOffer = null;
  toast("Commission accepted: deliver the " + state.commission.item + ".", 4);
  sfx.accept();
  refreshRoute();
}

// --- save / load ------------------------------------------------------------
function saveGame() {
  const data = {
    v: 1,
    player: { x: state.player.x, y: state.player.y, angle: state.player.angle },
    ridingId: state.riding ? state.riding.id : null,
    health: state.health, stamina: state.stamina,
    coins: state.coins, rep: state.rep, shards: state.shards,
    questIndex: state.questIndex,
    activeQuestId: state.activeQuest ? state.activeQuest.id : null,
    questStage: state.questStage,
    commission: state.commission, commissionOffer: state.commissionOffer,
    timeHours: state.timeHours, weather: state.weather,
    vehicles: state.vehicles.map((v) => ({ id: v.id, x: v.x, y: v.y, angle: v.angle, fuel: v.fuel })),
    takenPickups: state.pickups.filter((p) => p.taken).map((p) => p.id),
    stats: state.stats,
  };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    state.hasSave = true;
    toast("Game saved.");
    sfx.save();
    return true;
  } catch (e) {
    toast("Saving is not available in this browser.");
    return false;
  }
}

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const clampNum = (v, fallback, lo, hi) =>
  isNum(v) ? Math.max(lo, Math.min(hi, v)) : fallback;

function validCommission(c) {
  if (!c || typeof c !== "object") return null;
  const ids = LANDMARKS.map((l) => l.id);
  if (!ids.includes(c.giver) || !ids.includes(c.target)) return null;
  if (typeof c.item !== "string" || typeof c.title !== "string") return null;
  return {
    id: typeof c.id === "string" ? c.id : "commission-restored",
    title: c.title, item: c.item,
    giver: c.giver, target: c.target,
    giverName: typeof c.giverName === "string" ? c.giverName : "",
    targetName: typeof c.targetName === "string" ? c.targetName : "",
    brief: typeof c.brief === "string" ? c.brief : "",
    thanks: typeof c.thanks === "string" ? c.thanks : "",
    coins: Math.round(clampNum(c.coins, 25, 0, 100000)),
    rep: Math.round(clampNum(c.rep, 1, 0, 100)),
    repeatable: true,
  };
}

function loadGame() {
  let raw = null;
  try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { raw = null; }
  if (!raw) { toast("No saved game found."); sfx.denied(); return false; }
  let data;
  try { data = JSON.parse(raw); } catch (e) { toast("Saved game is damaged."); return false; }
  // structural validation before touching live state: a hand-edited
  // or half-written save must fail cleanly, never half-load
  if (!data || typeof data !== "object" || !data.player ||
      !isNum(data.player.x) || !isNum(data.player.y)) {
    toast("Saved game is damaged."); sfx.denied(); return false;
  }
  const keep = { decor: state.decor, structures: state.structures };
  state = freshState();
  state.decor = keep.decor; state.structures = keep.structures;
  state.mode = "playing";
  state.panel = null;
  state.player.x = clampNum(data.player.x, 1500, 60, WORLD.w - 60);
  state.player.y = clampNum(data.player.y, 2070, 60, WORLD.h - 60);
  state.player.angle = isNum(data.player.angle) ? data.player.angle : 0;
  state.health = clampNum(data.health, 100, 5, 100);
  state.stamina = clampNum(data.stamina, 100, 0, 100);
  state.coins = Math.round(clampNum(data.coins, 25, 0, 1000000));
  state.rep = Math.round(clampNum(data.rep, 0, 0, 100000));
  state.shards = Math.round(clampNum(data.shards, 0, 0, 24));
  state.questIndex = Math.round(clampNum(data.questIndex, 0, 0, MAIN_QUESTS.length));
  state.activeQuest = MAIN_QUESTS.find((q) => q.id === data.activeQuestId) || null;
  state.questStage = state.activeQuest ? "carrying" : "available";
  state.commission = validCommission(data.commission);
  state.commissionOffer = validCommission(data.commissionOffer);
  state.timeHours = clampNum(data.timeHours, 9.5, 0, 24);
  state.weather = ["clear", "rain", "fog"].includes(data.weather)
    ? data.weather : "clear";
  state.displayWeather = state.weather;
  if (Array.isArray(data.vehicles)) {
    for (const sv of data.vehicles) {
      if (!sv || typeof sv !== "object") continue;
      const v = state.vehicles.find((x) => x.id === sv.id);
      if (!v || !isNum(sv.x) || !isNum(sv.y)) continue;
      const vx = clampNum(sv.x, v.x, 60, WORLD.w - 60);
      const vy = clampNum(sv.y, v.y, 60, WORLD.h - 60);
      // a land vehicle saved in water (or a boat on land) goes home
      if (vehicleCanEnter(v, vx, vy)) { v.x = vx; v.y = vy; }
      if (isNum(sv.angle)) v.angle = sv.angle;
      v.fuel = clampNum(sv.fuel, v.fuel, 0, 100);
    }
  }
  const taken = new Set(Array.isArray(data.takenPickups)
    ? data.takenPickups.filter((id) => typeof id === "string") : []);
  for (const p of state.pickups) p.taken = taken.has(p.id);
  if (data.stats && typeof data.stats === "object") {
    state.stats = {
      deliveries: Math.round(clampNum(data.stats.deliveries, 0, 0, 100000)),
      coinsEarned: Math.round(clampNum(data.stats.coinsEarned, 0, 0, 1000000)),
      distance: clampNum(data.stats.distance, 0, 0, 1e9),
    };
  }
  // restore the ride: saved on a boat at sea means still on the boat,
  // never stranded swimming. Old saves without ridingId fall back to
  // the nearest boat, then to Pinewood Village.
  let note = "";
  const savedRide = typeof data.ridingId === "string"
    ? state.vehicles.find((v) => v.id === data.ridingId) : null;
  if (savedRide && vehicleCanEnter(savedRide, savedRide.x, savedRide.y)) {
    state.riding = savedRide;
    state.player.x = savedRide.x; state.player.y = savedRide.y;
    state.player.angle = savedRide.angle;
  } else if (isWater(state.player.x, state.player.y)) {
    const boat = state.vehicles
      .filter((v) => v.kind === "boat")
      .sort((a, b) => dist(state.player.x, state.player.y, a.x, a.y) -
                      dist(state.player.x, state.player.y, b.x, b.y))[0];
    if (boat && dist(state.player.x, state.player.y, boat.x, boat.y) < 200) {
      state.riding = boat;
      state.player.x = boat.x; state.player.y = boat.y;
      state.player.angle = boat.angle;
    } else {
      state.player.x = 1500; state.player.y = 2070;
      note = " The current washed you back to Pinewood Village.";
    }
  }
  if (!state.riding && collides(state.player.x, state.player.y, 15)) {
    const spot = safeSpotNear(state.player.x, state.player.y);
    if (spot) { state.player.x = spot.x; state.player.y = spot.y; }
    else { state.player.x = 1500; state.player.y = 2070; }
  }
  setEngine(null);
  keys.clear();
  state.camera.x = Math.max(0, Math.min(WORLD.w - VIEW.w,
    state.player.x - VIEW.w / 2));
  state.camera.y = Math.max(0, Math.min(WORLD.h - VIEW.h,
    state.player.y - VIEW.h / 2));
  state.hasSave = true;
  toast("Saved game loaded." + note, 3.6);
  sfx.save();
  refreshRoute();
  return true;
}

// --- interaction ------------------------------------------------------------
function nearestVehicle(maxDist) {
  let best = null, bd = maxDist;
  for (const v of state.vehicles) {
    const d = dist(state.player.x, state.player.y, v.x, v.y);
    if (d < bd) { bd = d; best = v; }
  }
  return best;
}

function nearPoint(x, y, r) {
  return dist(state.player.x, state.player.y, x, y) < r;
}

function computePrompt() {
  if (state.mode !== "playing" || state.panel) return "";
  const obj = allObjectives().find((o) => nearPoint(o.x, o.y, 140)) || currentObjective();
  if (state.riding) {
    return "F — step off the " + state.riding.kind +
      (state.riding.kind === "car" ? "  ·  H — horn" : "");
  }
  if (obj && nearPoint(obj.x, obj.y, 140)) {
    if (obj.kind === "accept-main")
      return "E — talk to " + obj.quest.giverName + " (new quest)";
    return "E — deliver the " + obj.quest.item + " to " + obj.quest.targetName;
  }
  const board = state.structures.find((s) => s.kind === "board" &&
    nearPoint(s.x, s.y, 110));
  if (board) return "B — read the notice board (paid commissions)";
  const v = nearestVehicle(120);
  if (v && v.kind === "car" && v.fuel <= 0)
    return state.coins >= 15
      ? "F — buy fuel for 15 coins (+60) and drive"
      : "F — the car needs fuel (15 coins or a fuel can)";
  if (v) return "F — ride the " + v.name;
  const npc = state.villagers.find((n) => nearPoint(n.x, n.y, 90));
  if (npc) return "E — chat with " + npc.name;
  return "";
}

function interact() {
  ensureAudio();
  // deliveries first, then accepting: either carried quest can be
  // handed in here even when the route points at the other one
  const objectives = allObjectives()
    .filter((o) => nearPoint(o.x, o.y, 150))
    .sort((a, b) => (a.kind === "accept-main") - (b.kind === "accept-main"));
  const obj = objectives[0];
  if (obj) {
    if (obj.kind === "accept-main") { acceptMainQuest(); return; }
    if (obj.kind === "deliver-main") { deliverMainQuest(); return; }
    if (obj.kind === "deliver-commission") { deliverCommission(); return; }
  }
  const npc = state.villagers.find((n) => nearPoint(n.x, n.y, 100));
  if (npc) {
    toast(npc.name + ": “" + npc.line + "”", 3.6);
    sfx.talk();
  }
}

// Nearest dry, collision-free spot to stand, searching rings around
// a point and preferring the vehicle's left side. Null when the
// shore is simply too far away (open sea).
function safeSpotNear(x, y, preferAngle) {
  const base = preferAngle === undefined ? 0 : preferAngle;
  for (const r of [56, 80, 108, 140, 176, 216]) {
    const angles = [];
    for (let i = 0; i < 16; i++) angles.push(base + (i / 16) * Math.PI * 2);
    angles.sort((a, b) => {
      const da = Math.abs(Math.atan2(Math.sin(a - base), Math.cos(a - base)));
      const db = Math.abs(Math.atan2(Math.sin(b - base), Math.cos(b - base)));
      return da - db;
    });
    for (const a of angles) {
      const cx = x + Math.cos(a) * r, cy = y + Math.sin(a) * r;
      if (!isWater(cx, cy) && !collides(cx, cy, 15)) return { x: cx, y: cy };
    }
  }
  return null;
}

function toggleRide(forcedOutOfFuel) {
  ensureAudio();
  if (state.riding) {
    const v = state.riding;
    const side = v.angle + Math.PI / 2;
    const spot = safeSpotNear(v.x, v.y, side);
    if (v.kind === "boat" && !spot) {
      // open water: stay aboard rather than strand the courier
      toast("Too far from shore — sail closer to land to step off.", 3.4);
      sfx.denied();
      return;
    }
    state.riding = null;
    setEngine(null);
    if (spot) { state.player.x = spot.x; state.player.y = spot.y; }
    else { state.player.x = v.x; state.player.y = v.y; } // land vehicle centre
    toast(forcedOutOfFuel
      ? "The car sputters out of fuel! Press F beside it to buy fuel."
      : "You step off the " + v.kind + ".", forcedOutOfFuel ? 4 : 3.2);
    if (v.kind === "horse") sfx.neigh();
    refreshRoute();
    return;
  }
  const v = nearestVehicle(130);
  if (!v) { toast("No vehicle close enough to ride."); return; }
  let boughtFuel = false;
  if (v.kind === "car" && v.fuel <= 0) {
    if (state.coins >= 15) {
      boughtFuel = true;
      state.coins -= 15;
      v.fuel = 60;
      sfx.coin();
      toast("Paid 15 coins for fuel (+60). The car coughs back to life.", 3.6);
    } else {
      toast("The car is out of fuel. You need 15 coins or a red fuel can.");
      sfx.denied();
      return;
    }
  }
  state.riding = v;
  state.player.x = v.x; state.player.y = v.y;
  state.player.angle = v.angle;
  if (!boughtFuel)
    toast("Riding the " + v.name + ". WASD to steer, F to step off.");
  if (v.kind === "horse") sfx.neigh();
  if (v.kind === "boat") sfx.splash();
  if (v.kind === "car") sfx.horn();
}

// --- movement ---------------------------------------------------------------
function collides(x, y, radius) {
  if (x < 50 || y < 50 || x > WORLD.w - 50 || y > WORLD.h - 50) return true;
  for (const s of state.structures) {
    if (s.kind === "board") continue;
    if (dist(x, y, s.x, s.y) < s.r * 0.82 + radius) return true;
  }
  return false;
}

function terrainSpeedFactor(kind, x, y) {
  const b = biomeAt(x, y);
  if (kind === "boat") return b === "water" ? 1 : 0;
  if (b === "water") return 0;
  if (kind === "car") {
    if (onRoad(x, y)) return 1.18;
    if (b === "desert" || b === "snow" || b === "ash") return 0.42;
    if (b === "forest") return 0.55;
    return 0.72;
  }
  if (kind === "horse") {
    if (b === "desert" || b === "snow") return 0.78;
    return 1;
  }
  // on foot
  if (b === "desert" || b === "snow") return 0.82;
  if (b === "beach") return 0.9;
  if (onRoad(x, y)) return 1.12;
  return 1;
}

function inputVector() {
  let dx = 0, dy = 0;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) dx -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) dx += 1;
  if (keys.has("KeyW") || keys.has("ArrowUp")) dy -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) dy += 1;
  const len = Math.hypot(dx, dy);
  return len ? { x: dx / len, y: dy / len, active: true } : { x: 0, y: 0, active: false };
}

function updatePlayer(dt) {
  const input = inputVector();
  const p = state.player;
  p.moving = input.active;
  if (!input.active) {
    state.stamina = Math.min(100, state.stamina + dt * 16);
    setEngine(state.riding ? state.riding.kind : null, 0);
    return;
  }
  const targetAngle = Math.atan2(input.y, input.x);
  let diff = targetAngle - p.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turnRate = state.riding ? 5.2 : 14;
  p.angle += Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));

  let speed;
  if (state.riding) {
    const v = state.riding;
    speed = v.speed * terrainSpeedFactor(v.kind, p.x, p.y);
    if (v.kind === "car") {
      v.fuel = Math.max(0, v.fuel - dt * 1.5);
      if (v.fuel <= 0) { toggleRide(true); return; }
    }
    if (v.kind === "horse") {
      v.fuel = Math.max(0, v.fuel - dt * 2.4);
      if (v.fuel <= 0) speed *= 0.45;
    }
    setEngine(v.kind, Math.min(1, speed / 460));
  } else {
    const sprint = (keys.has("ShiftLeft") || keys.has("ShiftRight")) && state.stamina > 1;
    speed = (sprint ? 315 : 205) * terrainSpeedFactor("foot", p.x, p.y);
    if (sprint) state.stamina = Math.max(0, state.stamina - dt * 22);
    else state.stamina = Math.min(100, state.stamina + dt * 9);
    p.walkPhase += dt * (sprint ? 13 : 9.5);
    state.stepTimer -= dt;
    if (state.stepTimer <= 0) { sfx.step(); state.stepTimer = sprint ? 0.27 : 0.38; }
  }
  if (state.weather === "rain" && !state.riding) speed *= 0.94;

  const nx = p.x + Math.cos(p.angle) * speed * dt;
  const ny = p.y + Math.sin(p.angle) * speed * dt;
  const radius = state.riding ? 30 : 15;
  const canGo = (x, y) => {
    if (collides(x, y, radius)) return false;
    if (state.riding) return vehicleCanEnter(state.riding, x, y);
    return !isWater(x, y);
  };
  let moved = 0;
  if (canGo(nx, ny)) { moved = dist(p.x, p.y, nx, ny); p.x = nx; p.y = ny; }
  else if (canGo(nx, p.y)) { moved = Math.abs(nx - p.x); p.x = nx; }
  else if (canGo(p.x, ny)) { moved = Math.abs(ny - p.y); p.y = ny; }
  state.stats.distance += moved;
  if (state.riding) {
    state.riding.x = p.x; state.riding.y = p.y; state.riding.angle = p.angle;
  }
}

function updateHazardsAndPickups(dt) {
  const p = state.player;
  state.hurtTimer -= dt;
  let hurting = false;
  for (const pool of state.decor.lavaPools) {
    if (dist(p.x, p.y, pool.x, pool.y) < pool.r * 0.85) hurting = true;
  }
  if (biomeAt(p.x, p.y) === "ash" && dist(p.x, p.y, 4350, 920) < 240) hurting = true;
  if (hurting && state.hurtTimer <= 0) {
    state.health -= 9;
    state.hurtTimer = 0.55;
    sfx.hurt();
    toast("The lava burns! Get clear of Emberfall's pools.", 2.2);
  }
  if (!hurting) state.health = Math.min(100, state.health + dt * 1.1);
  if (state.health <= 0) {
    state.health = 55;
    state.coins = Math.max(0, state.coins - 15);
    if (state.riding) { state.riding = null; setEngine(null); }
    p.x = 1500; p.y = 2070;
    toast("You wake in Pinewood Village, 15 coins lighter. The road forgives.", 4.4);
    refreshRoute();
  }
  for (const pickup of state.pickups) {
    if (pickup.taken) continue;
    if (dist(p.x, p.y, pickup.x, pickup.y) > 44) continue;
    if (pickup.kind === "fuel") {
      const car0 = state.vehicles.find((v) => v.kind === "car");
      if (car0.fuel >= 99) {
        if (simTime - (pickup.hintAt || -99) > 5) {
          pickup.hintAt = simTime;
          toast("The car's tank is already full — leave the can for later.");
        }
        continue;
      }
    }
    pickup.taken = true;
    if (pickup.kind === "shard") {
      state.shards += 1;
      sfx.shard();
      toast("Star shard " + state.shards + " of 24! It hums with old light.");
    } else if (pickup.kind === "coin") {
      state.coins += 15; state.stats.coinsEarned += 15;
      sfx.coin();
      toast("Coin purse: +15 coins.");
    } else if (pickup.kind === "apple") {
      state.health = Math.min(100, state.health + 30);
      sfx.pickup();
      toast("Crisp apple: +30 health.");
    } else if (pickup.kind === "fuel") {
      const car = state.vehicles.find((v) => v.kind === "car");
      car.fuel = Math.min(100, car.fuel + 55);
      sfx.pickup();
      toast("Fuel can: the motor car drinks deep (+55 fuel).");
    }
  }
}

// --- weather & time ---------------------------------------------------------
const WEATHERS = ["clear", "clear", "clear", "rain", "fog", "clear", "rain"];
function updateSky(dt) {
  state.timeHours = (state.timeHours + dt / 20) % 24; // 1 game hour = 20 s
  state.weatherTimer -= dt;
  if (state.weatherTimer <= 0) {
    state.weatherTimer = 42 + Math.random() * 36;
    const next = WEATHERS[Math.floor(Math.random() * WEATHERS.length)];
    if (next !== state.weather) {
      state.weather = next;
      const names = { clear: "The sky clears over Aurel.", rain: "Rain rolls in off the Azure Sea.", fog: "Fog settles on the roads." };
      toast(names[next], 2.6);
      if (next === "rain") sfx.thunder();
    }
  }
  // rain over Frostpeak falls as snow
  const b = biomeAt(state.player.x, state.player.y);
  state.displayWeather = state.weather === "rain" && b === "snow" ? "snow" : state.weather;
}

// --- main loop ----------------------------------------------------------------
let routeTimer = 0;
function update(dt) {
  simTime += dt;
  if (state.messageT > 0) state.messageT -= dt;
  updateVillagers(state.villagers, dt, simTime);
  updateAnimals(state.animals, dt, state.player);
  // idle horse recovers
  const horse = state.vehicles.find((v) => v.kind === "horse");
  if (state.riding !== horse) horse.fuel = Math.min(100, horse.fuel + dt * 3);

  if (state.mode !== "playing" || state.panel) setEngine(null);
  if (state.mode === "playing" && !state.panel) {
    updatePlayer(dt);
    updateHazardsAndPickups(dt);
    updateSky(dt);
    routeTimer -= dt;
    if (routeTimer <= 0) { refreshRoute(); routeTimer = 0.6; }
  } else if (state.mode === "title") {
    // slow scenic pan behind the title
    const t = simTime * 0.021;
    state.camera.x = 1500 + Math.cos(t) * 900 - VIEW.w / 2;
    state.camera.y = 2100 + Math.sin(t * 1.3) * 520 - VIEW.h / 2;
    state.timeHours = 10.2;
    state.displayWeather = "clear";
  }
  if (state.mode !== "title") {
    const tx = state.player.x - VIEW.w / 2, ty = state.player.y - VIEW.h / 2;
    state.camera.x += (tx - state.camera.x) * Math.min(1, dt * 6);
    state.camera.y += (ty - state.camera.y) * Math.min(1, dt * 6);
    state.camera.x = Math.max(0, Math.min(WORLD.w - VIEW.w, state.camera.x));
    state.camera.y = Math.max(0, Math.min(WORLD.h - VIEW.h, state.camera.y));
  }
  const near = nearestLandmark(state.player.x, state.player.y);
  state.nearestName = near.distance < 620 ? near.landmark.name : "";
  state.prompt = computePrompt();
}

function draw() {
  state.buttons = [];
  const view = Object.assign({}, state, { weather: state.displayWeather || state.weather });
  drawScene(ctx, view, simTime);
  if (state.mode !== "title") drawHUD(ctx, view, simTime);
  if (state.mode === "title") drawTitle(ctx, state, simTime);
  if (state.mode === "win") drawWin(ctx, state);
  // a panel owns the clicks while it is open: its buttons replace
  // any title/win buttons underneath instead of stacking behind them
  if (state.panel) state.buttons = [];
  if (state.panel === "help") drawHelp(ctx, state);
  if (state.panel === "pause") drawPause(ctx, state);
  if (state.panel === "quests") drawQuestPanel(ctx, state);
  if (state.panel === "map") drawBigMap(ctx, state);
}

let lastTs = performance.now();
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// --- input --------------------------------------------------------------------
function startGame() {
  ensureAudio();
  const keepSave = state.hasSave;
  const decor = state.decor, structures = state.structures;
  state = freshState();
  state.decor = decor; state.structures = structures;
  state.hasSave = keepSave;
  state.mode = "playing";
  state.camera.x = state.player.x - VIEW.w / 2;
  state.camera.y = state.player.y - VIEW.h / 2;
  toast("Welcome to Aurel, courier. Elder Maren waits by the well.", 4.4);
  sfx.accept();
  refreshRoute();
}

function handleButton(id) {
  ensureAudio();
  if (id === "start") startGame();
  else if (id === "continue") loadGame();
  else if (id === "help") state.panel = "help";
  else if (id === "close-panel") state.panel = null;
  else if (id === "resume") state.panel = null;
  else if (id === "save") saveGame();
  else if (id === "load") { if (loadGame()) state.panel = null; }
  else if (id === "title") { state.mode = "title"; state.panel = null; setEngine(null); }
  else if (id === "keep-playing") { state.mode = "playing"; refreshRoute(); }
}

canvas.addEventListener("pointerdown", (ev) => {
  ensureAudio();
  const rect = canvas.getBoundingClientRect();
  const x = (ev.clientX - rect.left) / rect.width * VIEW.w;
  const y = (ev.clientY - rect.top) / rect.height * VIEW.h;
  for (const b of state.buttons) {
    if (b.w > 0 && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      handleButton(b.id);
      return;
    }
  }
  if (state.panel === "map") state.panel = null;
});

window.addEventListener("keydown", (ev) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(ev.code))
    ev.preventDefault();
  if (ev.repeat) { keys.add(ev.code); return; }
  keys.add(ev.code);
  ensureAudio();
  if (ev.code === "Escape" && state.panel) { state.panel = null; return; }
  if (state.mode === "title") {
    if (state.panel) return;
    if (ev.code === "Enter" || ev.code === "Space") startGame();
    if (ev.code === "KeyC" && state.hasSave) loadGame();
    return;
  }
  if (state.mode === "win") {
    if (!state.panel && (ev.code === "Enter" || ev.code === "Space"))
      handleButton("keep-playing");
    return;
  }
  switch (ev.code) {
    case "KeyE": if (!state.panel) interact(); break;
    case "KeyF": if (!state.panel) toggleRide(); break;
    case "KeyB":
      if (!state.panel) {
        const board = state.structures.find((s) => s.kind === "board" &&
          nearPoint(s.x, s.y, 130));
        if (board) boardInteract();
        else toast("Find a notice board: Pinewood, Port Azure or Sunspire Farm.");
      }
      break;
    case "KeyQ": state.panel = state.panel === "quests" ? null : "quests"; break;
    case "KeyM": state.panel = state.panel === "map" ? null : "map"; break;
    case "KeyP": state.panel = state.panel === "pause" ? null : "pause"; break;
    case "Escape": state.panel = null; break;
    case "KeyK": saveGame(); break;
    case "KeyL": loadGame(); break;
    case "KeyH": if (state.riding && state.riding.kind === "car") sfx.horn(); break;
    case "KeyT": {
      const order = ["clear", "rain", "fog"];
      state.weather = order[(order.indexOf(state.weather) + 1) % order.length];
      state.weatherTimer = 55;
      toast("The wind shifts: " + state.weather + " weather ahead.", 2.4);
      break;
    }
  }
});
window.addEventListener("keyup", (ev) => keys.delete(ev.code));
window.addEventListener("blur", () => keys.clear());

// touch buttons feed the same key set as the keyboard
for (const btn of document.querySelectorAll(".touch button")) {
  const code = btn.dataset.key;
  const press = (ev) => {
    ev.preventDefault();
    ensureAudio();
    if (["KeyE", "KeyF", "KeyM"].includes(code)) {
      window.dispatchEvent(new KeyboardEvent("keydown", { code }));
    } else keys.add(code);
  };
  const release = (ev) => { ev.preventDefault(); keys.delete(code); };
  btn.addEventListener("pointerdown", press);
  btn.addEventListener("pointerup", release);
  btn.addEventListener("pointercancel", release);
  btn.addEventListener("pointerleave", release);
}

// --- test & screenshot staging hooks ------------------------------------------
// Small, honest hooks so automated checks can stage real game states
// (teleport, accept a quest, set the sky) and then play with real keys.
function teleport(x, y) {
  state.player.x = x; state.player.y = y;
  if (state.riding) { state.riding.x = x; state.riding.y = y; }
  state.camera.x = Math.max(0, Math.min(WORLD.w - VIEW.w, x - VIEW.w / 2));
  state.camera.y = Math.max(0, Math.min(WORLD.h - VIEW.h, y - VIEW.h / 2));
  refreshRoute();
}

function stageShot(name) {
  if (state.mode === "title") startGame();
  state.panel = null;
  state.messageT = 0;
  if (name === "cover") {
    state.questIndex = 0; state.activeQuest = null; state.commission = null;
    acceptMainQuest();
    const car = state.vehicles.find((v) => v.kind === "car");
    car.x = 1765; car.y = 1995; car.angle = 0.5; car.fuel = 92;
    state.riding = null;
    state.timeHours = 10.4; state.weather = "clear"; state.displayWeather = "clear";
    state.coins = 65; state.rep = 1; state.shards = 3;
    state.health = 100; state.stamina = 100;
    teleport(1460, 2075);
    state.camera.x = 880; state.camera.y = 1620;
    state.player.angle = 0.7;
    state.messageT = 0;
  } else if (name === "quests") {
    state.questIndex = 1; state.commission = null;
    state.activeQuest = MAIN_QUESTS[1]; state.questStage = "carrying";
    state.coins = 105; state.rep = 2; state.shards = 5;
    state.stats.deliveries = 1; state.stats.distance = 18400;
    state.timeHours = 11.2; state.weather = "clear"; state.displayWeather = "clear";
    state.riding = null;
    teleport(1010, 3160);
    state.player.angle = 0.35;
    state.panel = "quests";
  } else if (name === "vehicle") {
    state.questIndex = 5;
    state.activeQuest = MAIN_QUESTS[5]; state.questStage = "carrying";
    state.commission = null;
    state.coins = 340; state.rep = 8; state.shards = 14;
    state.stats.deliveries = 5;
    const horse = state.vehicles.find((v) => v.kind === "horse");
    state.riding = horse;
    horse.fuel = 76;
    state.timeHours = 18.5; state.weather = "rain"; state.displayWeather = "rain";
    teleport(3680, 1420);
    state.player.angle = -0.35; horse.angle = -0.35;
    toast("Riding Clover toward Emberfall — the relic is warm in your pack.", 9);
  } else if (name === "map") {
    state.questIndex = 3;
    state.activeQuest = MAIN_QUESTS[3]; state.questStage = "carrying";
    state.commission = null;
    state.coins = 260; state.rep = 6; state.shards = 17;
    state.stats.deliveries = 3;
    state.timeHours = 13.0; state.weather = "clear"; state.displayWeather = "clear";
    state.riding = null;
    teleport(2400, 1750);
    state.panel = "map";
  }
  refreshRoute();
  draw();
  return name;
}

window.Wanderfall = {
  get state() { return state; },
  start: startGame,
  teleport,
  acceptMainQuest,
  deliverMainQuest,
  boardInteract,
  toggleRide,
  interact,
  saveGame,
  loadGame,
  stageShot,
  setSky(hours, weather) {
    state.timeHours = hours;
    if (weather) { state.weather = weather; state.displayWeather = weather; }
  },
  openPanel(panel) { state.panel = panel; },
  summary() {
    return {
      mode: state.mode, panel: state.panel,
      x: Math.round(state.player.x), y: Math.round(state.player.y),
      coins: state.coins, rep: state.rep, shards: state.shards,
      questIndex: state.questIndex,
      activeQuest: state.activeQuest ? state.activeQuest.id : null,
      commission: state.commission ? state.commission.id : null,
      riding: state.riding ? state.riding.kind : null,
      deliveries: state.stats.deliveries,
      health: Math.round(state.health),
      routeDistance: state.routeDistance ? Math.round(state.routeDistance) : null,
    };
  },
};

refreshRoute();
