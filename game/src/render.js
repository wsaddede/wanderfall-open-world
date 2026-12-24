// Wanderfall rendering: everything is drawn procedurally on canvas —
// terrain, roads, houses, the lighthouse beam, villagers, wildlife,
// vehicles, weather and every panel. No images, no emoji, no fonts
// beyond the system serif.

import {
  WORLD, LANDMARKS, ROADS, biomeAt, BIOME_COLORS, dist, landmark,
} from "./world.js";
import { MAIN_QUESTS, trackerLine, rankForRep } from "./quests.js";

export const VIEW = { w: 1280, h: 720 };

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function pill(ctx, x, y, text, opts = {}) {
  ctx.font = (opts.bold ? "bold " : "") + (opts.size || 15) + "px Georgia, serif";
  const w = ctx.measureText(text).width + 22;
  const h = (opts.size || 15) + 13;
  ctx.fillStyle = opts.bg || "rgba(24,34,28,0.78)";
  rr(ctx, x, y, w, h, h / 2); ctx.fill();
  if (opts.border) { ctx.strokeStyle = opts.border; ctx.lineWidth = 1.5; ctx.stroke(); }
  ctx.fillStyle = opts.fg || "#fff3d6";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + 11, y + h / 2 + 1);
  return w;
}

function shadow(ctx, x, y, rx, ry) {
  ctx.fillStyle = "rgba(20,30,20,0.28)";
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.29); ctx.fill();
}

// --- terrain ------------------------------------------------------------
function drawTerrain(ctx, cam, time) {
  const tile = 130;
  const x0 = Math.floor(cam.x / tile) * tile, y0 = Math.floor(cam.y / tile) * tile;
  for (let y = y0; y < cam.y + VIEW.h + tile; y += tile) {
    for (let x = x0; x < cam.x + VIEW.w + tile; x += tile) {
      const b = biomeAt(x + tile / 2, y + tile / 2);
      ctx.fillStyle = BIOME_COLORS[b];
      ctx.fillRect(x - cam.x - 1, y - cam.y - 1, tile + 2, tile + 2);
      // gentle checker variation so big fields do not look flat
      if (((x / tile) + (y / tile)) % 2 === 0) {
        ctx.fillStyle = "rgba(255,255,255,0.045)";
        ctx.fillRect(x - cam.x, y - cam.y, tile, tile);
      }
      if (b === "water") {
        ctx.strokeStyle = "rgba(255,255,255,0.35)";
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const wy = y - cam.y + 26 + i * 42 + Math.sin(time * 1.4 + x * 0.01 + i) * 4;
          ctx.beginPath();
          ctx.arc(x - cam.x + 34 + i * 34, wy, 15, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
        }
      }
      if (b === "farm") {
        ctx.strokeStyle = "rgba(120,90,30,0.35)";
        ctx.lineWidth = 3;
        for (let i = 1; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(x - cam.x, y - cam.y + i * 33);
          ctx.lineTo(x - cam.x + tile, y - cam.y + i * 33);
          ctx.stroke();
        }
      }
      if (b === "snow") {
        ctx.fillStyle = "rgba(180,205,225,0.5)";
        ctx.beginPath();
        ctx.ellipse(x - cam.x + 40, y - cam.y + 90, 34, 9, 0, 0, 6.29);
        ctx.fill();
      }
    }
  }
  // Mirror Lake name + sea labels make the map feel charted
  ctx.font = "italic 20px Georgia, serif";
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.textAlign = "center";
  labelIfVisible(ctx, cam, 3250, 1180, "Mirror Lake");
  labelIfVisible(ctx, cam, 240, 2100, "Azure Sea");
  ctx.textAlign = "left";
}

function labelIfVisible(ctx, cam, x, y, text) {
  const sx = x - cam.x, sy = y - cam.y;
  if (sx > -160 && sx < VIEW.w + 160 && sy > -40 && sy < VIEW.h + 40)
    ctx.fillText(text, sx, sy);
}

function drawRoads(ctx, cam) {
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const pass of [[54, "#c9b183"], [42, "#dcc79b"], [4, "rgba(150,120,70,0.55)"]]) {
    ctx.strokeStyle = pass[1]; ctx.lineWidth = pass[0];
    ctx.setLineDash(pass[0] === 4 ? [16, 20] : []);
    for (const [, , pts] of ROADS) {
      ctx.beginPath();
      pts.forEach(([x, y], i) => {
        const sx = x - cam.x, sy = y - cam.y;
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
}

function drawRoute(ctx, state, cam, time) {
  if (!state.route || state.route.length < 2) return;
  ctx.strokeStyle = "#ffd94a";
  ctx.lineWidth = 5;
  ctx.setLineDash([14, 12]);
  ctx.lineDashOffset = -time * 60;
  ctx.beginPath();
  state.route.forEach(([x, y], i) => {
    const sx = x - cam.x, sy = y - cam.y;
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  // destination pin
  const t = state.route[state.route.length - 1];
  const sx = t[0] - cam.x, sy = t[1] - cam.y - 34 + Math.sin(time * 3.2) * 6;
  if (sx > -60 && sx < VIEW.w + 60 && sy > -80 && sy < VIEW.h + 60) {
    shadow(ctx, t[0] - cam.x, t[1] - cam.y + 4, 16, 6);
    ctx.fillStyle = "#e23b2e";
    ctx.beginPath();
    ctx.arc(sx, sy, 17, Math.PI * 0.85, Math.PI * 2.15);
    ctx.lineTo(sx, sy + 30);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#fff3d6";
    ctx.beginPath(); ctx.arc(sx, sy, 7.5, 0, 6.29); ctx.fill();
  }
  // second carried delivery gets a smaller blue pin
  if (state.secondaryTarget) {
    const bx = state.secondaryTarget.x - cam.x;
    const by = state.secondaryTarget.y - cam.y - 26 + Math.sin(time * 3.2 + 1.4) * 5;
    if (bx > -50 && bx < VIEW.w + 50 && by > -70 && by < VIEW.h + 50) {
      ctx.fillStyle = "#2e7fd8";
      ctx.beginPath();
      ctx.arc(bx, by, 13, Math.PI * 0.85, Math.PI * 2.15);
      ctx.lineTo(bx, by + 23);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(bx, by, 5.6, 0, 6.29); ctx.fill();
    }
  }
  // edge arrow when the target is off-screen
  const px = state.player.x - cam.x, py = state.player.y - cam.y;
  const tx = t[0] - cam.x, ty = t[1] - cam.y;
  if (tx < 30 || tx > VIEW.w - 30 || ty < 30 || ty > VIEW.h - 30) {
    const ang = Math.atan2(ty - py, tx - px);
    const ax = px + Math.cos(ang) * 120, ay = py + Math.sin(ang) * 120;
    ctx.save();
    ctx.translate(ax, ay); ctx.rotate(ang);
    ctx.fillStyle = "#ffd94a";
    ctx.strokeStyle = "rgba(60,40,0,0.8)"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, 0); ctx.lineTo(-10, -13); ctx.lineTo(-4, 0); ctx.lineTo(-10, 13);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

// --- decoration & structures --------------------------------------------
function drawTree(ctx, x, y, s, kind, tone) {
  shadow(ctx, x + 6, y + 4, 20 * s, 7 * s);
  ctx.fillStyle = "#6e4a2a";
  ctx.fillRect(x - 3.5 * s, y - 16 * s, 7 * s, 18 * s);
  if (kind === "oak") {
    const greens = ["#4e8a3e", "#5d9a46", "#6fae4e"];
    ctx.fillStyle = greens[Math.floor(tone * 3) % 3];
    for (const [ox, oy, r] of [[0, -38, 27], [-19, -26, 19], [19, -26, 19], [0, -20, 21]]) {
      ctx.beginPath(); ctx.arc(x + ox * s, y + oy * s, r * s, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = "rgba(255,255,220,0.18)";
    ctx.beginPath(); ctx.arc(x - 9 * s, y - 44 * s, 12 * s, 0, 6.29); ctx.fill();
  } else {
    const base = kind === "snowpine" ? "#3e6e5e" : "#2e6e46";
    const tip = kind === "snowpine" ? "#e8f2f6" : "#3f8a54";
    for (let i = 0; i < 3; i++) {
      const w = (30 - i * 7) * s, top = y - (30 + i * 20) * s;
      ctx.fillStyle = i === 2 ? tip : base;
      ctx.beginPath();
      ctx.moveTo(x - w, top + 26 * s); ctx.lineTo(x, top); ctx.lineTo(x + w, top + 26 * s);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawHouse(ctx, s, x, y) {
  shadow(ctx, x + 8, y + s.h * 0.42, s.w * 0.55, 14);
  ctx.fillStyle = s.wall;
  rr(ctx, x - s.w / 2, y - s.h / 2, s.w, s.h, 6); ctx.fill();
  ctx.strokeStyle = "rgba(90,60,30,0.5)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = s.roof;
  ctx.beginPath();
  ctx.moveTo(x - s.w / 2 - 10, y - s.h / 2 + 8);
  ctx.lineTo(x, y - s.h / 2 - 40);
  ctx.lineTo(x + s.w / 2 + 10, y - s.h / 2 + 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.beginPath();
  ctx.moveTo(x, y - s.h / 2 - 40);
  ctx.lineTo(x + s.w / 2 + 10, y - s.h / 2 + 8);
  ctx.lineTo(x, y - s.h / 2 + 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#6e4a2a";
  rr(ctx, x - 11, y + s.h / 2 - 40, 22, 40, 4); ctx.fill();
  ctx.fillStyle = "#ffe9a8";
  ctx.fillRect(x - s.w / 2 + 14, y - 8, 18, 18);
  ctx.fillRect(x + s.w / 2 - 32, y - 8, 18, 18);
  ctx.strokeStyle = "#6e4a2a"; ctx.lineWidth = 2;
  ctx.strokeRect(x - s.w / 2 + 14, y - 8, 18, 18);
  ctx.strokeRect(x + s.w / 2 - 32, y - 8, 18, 18);
}

function drawStructure(ctx, s, cam, time, night) {
  const x = s.x - cam.x, y = s.y - cam.y;
  if (x < -320 || x > VIEW.w + 320 || y < -340 || y > VIEW.h + 200) return;
  switch (s.kind) {
    case "house": drawHouse(ctx, s, x, y); break;
    case "well": {
      shadow(ctx, x, y + 16, 38, 12);
      ctx.fillStyle = "#9a938a";
      ctx.beginPath(); ctx.ellipse(x, y, 34, 22, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#2e4a5e";
      ctx.beginPath(); ctx.ellipse(x, y - 3, 24, 14, 0, 0, 6.29); ctx.fill();
      ctx.strokeStyle = "#6e4a2a"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x - 30, y); ctx.lineTo(x - 30, y - 52);
      ctx.moveTo(x + 30, y); ctx.lineTo(x + 30, y - 52); ctx.stroke();
      ctx.fillStyle = "#8a4b32";
      ctx.beginPath(); ctx.moveTo(x - 42, y - 50); ctx.lineTo(x, y - 78);
      ctx.lineTo(x + 42, y - 50); ctx.closePath(); ctx.fill();
      break;
    }
    case "board": {
      ctx.fillStyle = "#6e4a2a"; ctx.fillRect(x - 4, y - 6, 8, 34);
      ctx.fillStyle = "#a8793e"; rr(ctx, x - 30, y - 52, 60, 46, 5); ctx.fill();
      ctx.strokeStyle = "#5e3f1e"; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = "#fff6dc";
      ctx.fillRect(x - 22, y - 44, 18, 24); ctx.fillRect(x + 4, y - 44, 18, 24);
      ctx.fillStyle = "#8a6a3a";
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(x - 19, y - 38 + i * 7, 12, 2.5);
        ctx.fillRect(x + 7, y - 38 + i * 7, 12, 2.5);
      }
      ctx.fillStyle = "#e23b2e";
      ctx.beginPath(); ctx.arc(x - 13, y - 44, 3.4, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 13, y - 44, 3.4, 0, 6.29); ctx.fill();
      break;
    }
    case "crates": {
      for (const [ox, oy, sz] of [[-22, 0, 42], [20, 6, 36], [0, -30, 34]]) {
        ctx.fillStyle = "#b08a52"; ctx.fillRect(x + ox - sz / 2, y + oy - sz / 2, sz, sz);
        ctx.strokeStyle = "#7a5a30"; ctx.lineWidth = 3;
        ctx.strokeRect(x + ox - sz / 2, y + oy - sz / 2, sz, sz);
        ctx.beginPath();
        ctx.moveTo(x + ox - sz / 2, y + oy - sz / 2);
        ctx.lineTo(x + ox + sz / 2, y + oy + sz / 2);
        ctx.moveTo(x + ox + sz / 2, y + oy - sz / 2);
        ctx.lineTo(x + ox - sz / 2, y + oy + sz / 2);
        ctx.stroke();
      }
      break;
    }
    case "lighthouse": {
      shadow(ctx, x + 14, y + 26, 52, 16);
      for (let i = 0; i < 5; i++) {
        const w = 58 - i * 6, top = y - i * 44;
        ctx.fillStyle = i % 2 ? "#e8e2d2" : "#c93a2e";
        ctx.beginPath();
        ctx.moveTo(x - w / 2, top); ctx.lineTo(x - (w - 6) / 2, top - 44);
        ctx.lineTo(x + (w - 6) / 2, top - 44); ctx.lineTo(x + w / 2, top);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = "#33414e"; rr(ctx, x - 22, y - 252, 44, 34, 5); ctx.fill();
      ctx.fillStyle = night > 0.25 ? "#ffe98a" : "#bfe3f2";
      ctx.beginPath(); ctx.arc(x, y - 235, 13, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#22303c";
      ctx.beginPath(); ctx.moveTo(x - 28, y - 250); ctx.lineTo(x, y - 282);
      ctx.lineTo(x + 28, y - 250); ctx.closePath(); ctx.fill();
      if (night > 0.2) {
        const ang = time * 0.5;
        const grad = ctx.createRadialGradient(x, y - 235, 10, x, y - 235, 520);
        grad.addColorStop(0, "rgba(255,233,138," + 0.5 * night + ")");
        grad.addColorStop(1, "rgba(255,233,138,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x, y - 235);
        ctx.arc(x, y - 235, 520, ang - 0.16, ang + 0.16);
        ctx.closePath(); ctx.fill();
      }
      break;
    }
    case "windmill": {
      shadow(ctx, x + 10, y + 30, 44, 14);
      ctx.fillStyle = "#e2d6ba";
      ctx.beginPath(); ctx.moveTo(x - 34, y + 34); ctx.lineTo(x - 18, y - 96);
      ctx.lineTo(x + 18, y - 96); ctx.lineTo(x + 34, y + 34); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#8a4b32";
      ctx.beginPath(); ctx.moveTo(x - 26, y - 94); ctx.lineTo(x, y - 128);
      ctx.lineTo(x + 26, y - 94); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(x, y - 104); ctx.rotate(time * 0.7);
      ctx.fillStyle = "#f2e8ce"; ctx.strokeStyle = "#8a6a3a"; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath(); ctx.rect(6, -11, 74, 22); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
      break;
    }
    case "pillar": {
      shadow(ctx, x + 8, y + 10, 30, 10);
      ctx.fillStyle = "#d8c49a";
      ctx.fillRect(x - 15, y - s.h, 30, s.h);
      ctx.fillStyle = "#c2a878";
      ctx.fillRect(x - 20, y - s.h - 14, 40, 14);
      ctx.fillRect(x - 20, y - 12, 40, 12);
      ctx.strokeStyle = "rgba(120,95,55,0.6)"; ctx.lineWidth = 2;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(x - 15, y - s.h + i * s.h / 4);
        ctx.lineTo(x + 15, y - s.h + i * s.h / 4); ctx.stroke();
      }
      break;
    }
    case "shrine": {
      shadow(ctx, x, y + 22, 52, 15);
      ctx.fillStyle = "#5e4a42"; rr(ctx, x - 44, y - 8, 88, 34, 6); ctx.fill();
      ctx.fillStyle = "#7a5e50"; rr(ctx, x - 32, y - 34, 64, 28, 6); ctx.fill();
      const glow = 0.65 + Math.sin(time * 2.4) * 0.2;
      ctx.fillStyle = "rgba(255,140,40," + glow + ")";
      ctx.beginPath(); ctx.arc(x, y - 52, 15, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#ffe98a";
      ctx.beginPath(); ctx.arc(x, y - 52, 7, 0, 6.29); ctx.fill();
      break;
    }
    case "volcano": {
      const grad = ctx.createRadialGradient(x, y - 60, 40, x, y, 300);
      grad.addColorStop(0, "#8a6a5c"); grad.addColorStop(1, "#5e4a42");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.ellipse(x, y + 40, 300, 215, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#6e564c";
      ctx.beginPath(); ctx.ellipse(x, y - 30, 175, 118, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#4a3832";
      ctx.beginPath(); ctx.ellipse(x, y - 84, 92, 52, 0, 0, 6.29); ctx.fill();
      const lava = 0.75 + Math.sin(time * 1.8) * 0.15;
      ctx.fillStyle = "rgba(255,96,24," + lava + ")";
      ctx.beginPath(); ctx.ellipse(x, y - 84, 68, 36, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#ffb03a";
      ctx.beginPath(); ctx.ellipse(x - 8, y - 88, 34, 17, 0, 0, 6.29); ctx.fill();
      ctx.strokeStyle = "rgba(255,110,30,0.85)"; ctx.lineWidth = 9; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x + 30, y - 60);
      ctx.quadraticCurveTo(x + 90, y + 30, x + 70, y + 130); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 44, y - 56);
      ctx.quadraticCurveTo(x - 110, y + 40, x - 84, y + 140); ctx.stroke();
      // smoke puffs
      ctx.fillStyle = "rgba(230,230,235,0.4)";
      for (let i = 0; i < 4; i++) {
        const p = ((time * 0.14 + i * 0.25) % 1);
        ctx.beginPath();
        ctx.arc(x + Math.sin(i * 7 + time * 0.4) * 22 + p * 60, y - 120 - p * 150,
                18 + p * 34, 0, 6.29);
        ctx.fill();
      }
      break;
    }
  }
}

// Decor is bucketed into 400px cells once per decor object, so a
// frame only walks the handful of cells the camera can see instead
// of all ~2,900 scattered items.
const BUCKET = 400;
let bucketCache = { decor: null, cells: null };
function decorCells(decor) {
  if (bucketCache.decor === decor) return bucketCache.cells;
  const cells = new Map();
  const add = (kind, list) => {
    for (const item of list) {
      const key = Math.floor(item.x / BUCKET) + "," + Math.floor(item.y / BUCKET);
      if (!cells.has(key)) cells.set(key, {});
      (cells.get(key)[kind] ||= []).push(item);
    }
  };
  add("trees", decor.trees); add("cacti", decor.cacti);
  add("rocks", decor.rocks); add("flowers", decor.flowers);
  add("grassTufts", decor.grassTufts); add("dunes", decor.dunes);
  bucketCache = { decor, cells };
  return cells;
}
function visibleDecor(state, cam, kind) {
  const cells = decorCells(state.decor);
  const out = [];
  const x0 = Math.floor((cam.x - 220) / BUCKET), x1 = Math.floor((cam.x + VIEW.w + 220) / BUCKET);
  const y0 = Math.floor((cam.y - 220) / BUCKET), y1 = Math.floor((cam.y + VIEW.h + 220) / BUCKET);
  for (let cy = y0; cy <= y1; cy++)
    for (let cx = x0; cx <= x1; cx++) {
      const cell = cells.get(cx + "," + cy);
      if (cell && cell[kind]) out.push(...cell[kind]);
    }
  return out;
}

function drawDecorGround(ctx, state, cam) {
  const d = state.decor;
  for (const dune of visibleDecor(state, cam, "dunes")) {
    const x = dune.x - cam.x, y = dune.y - cam.y;
    if (x < -200 || x > VIEW.w + 200 || y < -80 || y > VIEW.h + 80) continue;
    ctx.strokeStyle = "rgba(190,150,80,0.55)"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x, y, dune.s, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  }
  for (const pool of d.lavaPools) {
    const x = pool.x - cam.x, y = pool.y - cam.y;
    if (x < -160 || x > VIEW.w + 160 || y < -120 || y > VIEW.h + 120) continue;
    ctx.fillStyle = "#3e2e2a";
    ctx.beginPath(); ctx.ellipse(x, y, pool.r + 12, (pool.r + 12) * 0.62, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ff6a18";
    ctx.beginPath(); ctx.ellipse(x, y, pool.r, pool.r * 0.58, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffb03a";
    ctx.beginPath(); ctx.ellipse(x - pool.r * 0.2, y - 4, pool.r * 0.45, pool.r * 0.26, 0, 0, 6.29); ctx.fill();
  }
  ctx.lineWidth = 2;
  for (const g of visibleDecor(state, cam, "grassTufts")) {
    const x = g.x - cam.x, y = g.y - cam.y;
    if (x < -20 || x > VIEW.w + 20 || y < -20 || y > VIEW.h + 20) continue;
    ctx.strokeStyle = g.tone > 0.5 ? "rgba(46,110,52,0.65)" : "rgba(120,170,80,0.65)";
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x - 4, y - 11);
    ctx.moveTo(x + 3, y); ctx.lineTo(x + 5, y - 13);
    ctx.moveTo(x + 6, y); ctx.lineTo(x + 11, y - 9);
    ctx.stroke();
  }
  const petal = ["#e86a8a", "#f2c94c", "#ffffff", "#b48ae0"];
  for (const f of visibleDecor(state, cam, "flowers")) {
    const x = f.x - cam.x, y = f.y - cam.y;
    if (x < -16 || x > VIEW.w + 16 || y < -16 || y > VIEW.h + 16) continue;
    ctx.fillStyle = petal[Math.floor(f.tone * 4) % 4];
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * 6.28;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 4, y + Math.sin(a) * 4, 3.2, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = "#f2a81e";
    ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 6.29); ctx.fill();
  }
  // Mirror Lake west-shore dock, where the lake skiff waits
  const lakeDockX = 2700 - cam.x, lakeDockY = 1180 - cam.y;
  if (lakeDockX > -240 && lakeDockX < VIEW.w + 60 &&
      lakeDockY > -120 && lakeDockY < VIEW.h + 120) {
    ctx.fillStyle = "#8a6a42";
    ctx.fillRect(lakeDockX - 60, lakeDockY - 24, 150, 48);
    ctx.strokeStyle = "#654a28"; ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath(); ctx.moveTo(lakeDockX - 60 + i * 28, lakeDockY - 24);
      ctx.lineTo(lakeDockX - 60 + i * 28, lakeDockY + 24); ctx.stroke();
    }
  }
  // port dock planks into the sea
  const dockX = 470 - cam.x, dockY = 3020 - cam.y;
  if (dockX > -320 && dockX < VIEW.w + 60 && dockY > -120 && dockY < VIEW.h + 120) {
    ctx.fillStyle = "#8a6a42";
    ctx.fillRect(dockX - 170, dockY - 26, 230, 52);
    ctx.strokeStyle = "#654a28"; ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath(); ctx.moveTo(dockX - 170 + i * 30, dockY - 26);
      ctx.lineTo(dockX - 170 + i * 30, dockY + 26); ctx.stroke();
    }
  }
}

// --- people, animals, vehicles, pickups ---------------------------------
function drawPerson(ctx, x, y, opts) {
  if (opts.scale) {
    ctx.save(); ctx.translate(x, y); ctx.scale(opts.scale, opts.scale);
    drawPerson(ctx, 0, 0, Object.assign({}, opts, { scale: null, name: null }));
    ctx.restore();
    if (opts.name) {
      ctx.font = "bold 13px Georgia, serif"; ctx.textAlign = "center";
      const w = ctx.measureText(opts.name).width + 14;
      ctx.fillStyle = "rgba(24,34,28,0.66)";
      rr(ctx, x - w / 2, y - 96 * opts.scale, w, 20, 10); ctx.fill();
      ctx.fillStyle = "#fff3d6"; ctx.textBaseline = "middle";
      ctx.fillText(opts.name, x, y - 96 * opts.scale + 10);
      ctx.textAlign = "left";
    }
    return;
  }
  const bob = opts.moving ? Math.abs(Math.sin(opts.phase)) * 4 : 0;
  const swing = opts.moving ? Math.sin(opts.phase) * 9 : 0;
  shadow(ctx, x, y + 4, 17, 6);
  ctx.strokeStyle = "#4a3a2e"; ctx.lineWidth = 6; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x - 5, y - 16 - bob); ctx.lineTo(x - 5 + swing, y + 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 5, y - 16 - bob); ctx.lineTo(x + 5 - swing, y + 2); ctx.stroke();
  // cloak / tunic
  ctx.fillStyle = opts.color;
  ctx.beginPath();
  ctx.moveTo(x - 14, y - 14 - bob);
  ctx.quadraticCurveTo(x - 16, y - 44 - bob, x, y - 46 - bob);
  ctx.quadraticCurveTo(x + 16, y - 44 - bob, x + 14, y - 14 - bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(x - 14, y - 24 - bob, 28, 5);
  // arms
  ctx.strokeStyle = opts.color; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(x - 12, y - 40 - bob);
  ctx.lineTo(x - 17, y - 22 - bob - swing * 0.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 12, y - 40 - bob);
  ctx.lineTo(x + 17, y - 22 - bob + swing * 0.6); ctx.stroke();
  // head + hat or hair
  ctx.fillStyle = "#f0c49a";
  ctx.beginPath(); ctx.arc(x, y - 56 - bob, 11.5, 0, 6.29); ctx.fill();
  if (opts.hat) {
    ctx.fillStyle = opts.hat;
    ctx.beginPath(); ctx.ellipse(x, y - 63 - bob, 19, 6, 0, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 64 - bob, 11, Math.PI, 0); ctx.fill();
  } else {
    ctx.fillStyle = opts.hair || "#5e4028";
    ctx.beginPath(); ctx.arc(x, y - 59 - bob, 11.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  }
  if (opts.pack) {
    ctx.fillStyle = "#a8763e";
    rr(ctx, x - 10, y - 46 - bob, 20, 22, 5); ctx.fill();
    ctx.fillStyle = "#c93a2e"; ctx.fillRect(x - 10, y - 46 - bob, 20, 6);
  }
  if (opts.name) {
    ctx.font = "bold 13px Georgia, serif";
    ctx.textAlign = "center";
    const w = ctx.measureText(opts.name).width + 14;
    ctx.fillStyle = "rgba(24,34,28,0.66)";
    rr(ctx, x - w / 2, y - 96 - bob, w, 20, 10); ctx.fill();
    ctx.fillStyle = "#fff3d6";
    ctx.textBaseline = "middle";
    ctx.fillText(opts.name, x, y - 85 - bob);
    ctx.textAlign = "left";
  }
}

function drawAnimal(ctx, a, cam, time) {
  const x = a.x - cam.x, y = a.y - cam.y;
  if (x < -80 || x > VIEW.w + 80 || y < -80 || y > VIEW.h + 80) return;
  const flip = Math.cos(a.angle) >= 0 ? 1 : -1;
  const trot = Math.sin(time * 9 + a.phase * 8) * (a.flee > 0 ? 5 : 2);
  ctx.save(); ctx.translate(x, y); ctx.scale(flip, 1);
  if (a.kind === "bird") {
    const flap = Math.sin(time * 11 + a.phase * 9) * 9;
    ctx.strokeStyle = "#33414e"; ctx.lineWidth = 3.4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-14, flap); ctx.quadraticCurveTo(-4, -4, 0, 0);
    ctx.quadraticCurveTo(4, -4, 14, flap); ctx.stroke();
    ctx.restore(); return;
  }
  shadow(ctx, 0, 8, 20, 6);
  const bodies = {
    deer: ["#b07a4a", 34, 19], rabbit: ["#c9c2b8", 18, 12], goat: ["#e2ddd2", 28, 17],
    camel: ["#d8a860", 42, 24], sheep: ["#f0ece2", 28, 19], fox: ["#d86a2e", 28, 15],
  };
  const [color, len, hgt] = bodies[a.kind] || bodies.deer;
  ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.lineCap = "round";
  for (const lx of [-len / 2 + 6, len / 2 - 6]) {
    ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx + trot, 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(lx + 4, 0); ctx.lineTo(lx + 4 - trot, 12); ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(0, -hgt / 2, len / 2, hgt / 2, 0, 0, 6.29); ctx.fill();
  if (a.kind === "sheep") {
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(-len / 2 + 6 + i * 5, -hgt / 2 - 4 + (i % 2) * 5, 7, 0, 6.29); ctx.fill();
    }
  }
  if (a.kind === "camel") {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(-4, -hgt - 2, 10, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.arc(9, -hgt - 2, 9, Math.PI, 0); ctx.fill();
  }
  // neck + head
  const neckUp = a.kind === "camel" || a.kind === "deer" ? 22 : 12;
  ctx.strokeStyle = color; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(len / 2 - 4, -hgt / 2);
  ctx.lineTo(len / 2 + 8, -hgt / 2 - neckUp); ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(len / 2 + 13, -hgt / 2 - neckUp - 2, 9, 6.5, 0.3, 0, 6.29); ctx.fill();
  if (a.kind === "deer") {
    ctx.strokeStyle = "#7a5a36"; ctx.lineWidth = 3;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(len / 2 + 10, -hgt / 2 - neckUp - 6);
      ctx.lineTo(len / 2 + 6 + s * 4, -hgt / 2 - neckUp - 20);
      ctx.moveTo(len / 2 + 8 + s * 2, -hgt / 2 - neckUp - 13);
      ctx.lineTo(len / 2 + 14 + s * 5, -hgt / 2 - neckUp - 19);
      ctx.stroke();
    }
  }
  if (a.kind === "rabbit") {
    ctx.strokeStyle = color; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(len / 2 + 8, -hgt / 2 - neckUp - 6);
    ctx.lineTo(len / 2 + 5, -hgt / 2 - neckUp - 20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(len / 2 + 13, -hgt / 2 - neckUp - 6);
    ctx.lineTo(len / 2 + 14, -hgt / 2 - neckUp - 21); ctx.stroke();
  }
  if (a.kind === "fox") {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.ellipse(-len / 2 - 9, -hgt / 2, 11, 6, -0.4, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

function drawVehicle(ctx, v, cam, time, ridden) {
  const x = v.x - cam.x, y = v.y - cam.y;
  if (x < -140 || x > VIEW.w + 140 || y < -140 || y > VIEW.h + 140) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(v.angle);
  if (v.kind === "car") {
    shadow(ctx, 0, 16, 52, 16);
    ctx.fillStyle = "#2c2c30";
    for (const [wx, wy] of [[-32, -24], [32, -24], [-32, 24], [32, 24]]) {
      ctx.beginPath(); ctx.arc(wx, wy, 12, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#c9c9c9"; ctx.beginPath(); ctx.arc(wx, wy, 5, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#2c2c30";
    }
    ctx.fillStyle = v.color;
    rr(ctx, -52, -25, 104, 50, 16); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.18)"; rr(ctx, -52, -25, 104, 16, 8); ctx.fill();
    ctx.fillStyle = "#7a241c"; rr(ctx, -24, -20, 46, 40, 10); ctx.fill();
    ctx.fillStyle = "#bfe3f2"; rr(ctx, -18, -16, 16, 32, 5); ctx.fill();
    rr(ctx, 4, -16, 13, 32, 5); ctx.fill();
    ctx.fillStyle = "#ffe98a";
    ctx.beginPath(); ctx.arc(50, -16, 6, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(50, 16, 6, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#e8e2d2"; rr(ctx, -56, -12, 7, 24, 3); ctx.fill();
  } else if (v.kind === "horse") {
    const gallop = ridden ? Math.sin(time * 13) * 9 : Math.sin(time * 2) * 1.5;
    shadow(ctx, 0, 18, 46, 13);
    ctx.strokeStyle = "#6e4526"; ctx.lineWidth = 7; ctx.lineCap = "round";
    for (const [lx, ph] of [[-30, 0], [-22, 3.1], [28, 3.1], [36, 0]]) {
      ctx.beginPath(); ctx.moveTo(lx, 6);
      ctx.lineTo(lx + Math.sin(time * 13 + ph) * (ridden ? 12 : 2), 24); ctx.stroke();
    }
    ctx.fillStyle = v.color;
    ctx.beginPath(); ctx.ellipse(0, -4, 46, 20, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = v.color; ctx.lineWidth = 15;
    ctx.beginPath(); ctx.moveTo(36, -10); ctx.lineTo(58, -30 + gallop * 0.3); ctx.stroke();
    ctx.fillStyle = v.color;
    ctx.beginPath(); ctx.ellipse(66, -32 + gallop * 0.3, 15, 9, 0.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#4a2e18";
    ctx.beginPath(); ctx.ellipse(44, -26 + gallop * 0.3, 20, 7, -0.7, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "#4a2e18"; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-44, -8);
    ctx.quadraticCurveTo(-62, 4, -56, 24 + gallop); ctx.stroke();
    ctx.fillStyle = "#a83a2e"; rr(ctx, -16, -24, 32, 26, 6); ctx.fill();
    ctx.fillStyle = "#7a241c"; rr(ctx, -16, -24, 32, 8, 4); ctx.fill();
  } else {
    // boat
    ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(-30, 0, 34, 15, 0, 0, 6.29); ctx.stroke();
    ctx.fillStyle = "#7a4a28";
    ctx.beginPath();
    ctx.moveTo(-52, -20); ctx.quadraticCurveTo(30, -26, 58, 0);
    ctx.quadraticCurveTo(30, 26, -52, 20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#a8763e";
    ctx.beginPath();
    ctx.moveTo(-44, -14); ctx.quadraticCurveTo(26, -19, 48, 0);
    ctx.quadraticCurveTo(26, 19, -44, 14); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#5e3a1e"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(2, -62); ctx.stroke();
    ctx.fillStyle = "#fff6dc";
    ctx.beginPath(); ctx.moveTo(4, -60); ctx.lineTo(4, -8); ctx.lineTo(40, -8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#c9b183"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#c93a2e";
    ctx.beginPath(); ctx.moveTo(2, -62); ctx.lineTo(24, -56); ctx.lineTo(2, -50);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // name tag when close or ridden
  ctx.font = "bold 12.5px Georgia, serif";
  ctx.textAlign = "center";
  const w = ctx.measureText(v.name).width + 14;
  ctx.fillStyle = ridden ? "rgba(122,84,20,0.85)" : "rgba(24,34,28,0.6)";
  rr(ctx, x - w / 2, y - 74, w, 19, 9); ctx.fill();
  ctx.fillStyle = "#fff3d6"; ctx.textBaseline = "middle";
  ctx.fillText(v.name, x, y - 64);
  ctx.textAlign = "left";
}

function drawPickup(ctx, p, cam, time) {
  if (p.taken) return;
  const x = p.x - cam.x, y = p.y - cam.y + Math.sin(time * 2.6 + p.phase) * 4;
  if (x < -50 || x > VIEW.w + 50 || y < -60 || y > VIEW.h + 50) return;
  shadow(ctx, x, y + 16, 13, 5);
  if (p.kind === "shard") {
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 34);
    glow.addColorStop(0, "rgba(255,220,90,0.75)");
    glow.addColorStop(1, "rgba(255,220,90,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, 34, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffd94a";
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const r = i % 2 ? 8 : 19;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#b8860b"; ctx.lineWidth = 2; ctx.stroke();
  } else if (p.kind === "coin") {
    ctx.fillStyle = "#8a6a3a";
    ctx.beginPath(); ctx.ellipse(x, y + 4, 15, 13, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffd94a";
    ctx.beginPath(); ctx.arc(x - 6, y - 6, 7, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 5, y - 8, 7, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "#b8860b"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x - 6, y - 6, 7, 0, 6.29); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 5, y - 8, 7, 0, 6.29); ctx.stroke();
  } else if (p.kind === "apple") {
    ctx.fillStyle = "#d83a2e";
    ctx.beginPath(); ctx.arc(x - 6, y, 11, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 6, y, 11, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "#5e4028"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x + 3, y - 18); ctx.stroke();
    ctx.fillStyle = "#4e8a3e";
    ctx.beginPath(); ctx.ellipse(x + 10, y - 15, 8, 4, -0.5, 0, 6.29); ctx.fill();
  } else {
    ctx.fillStyle = "#c93a2e"; rr(ctx, x - 13, y - 16, 26, 32, 5); ctx.fill();
    ctx.fillStyle = "#8e241c"; rr(ctx, x - 13, y - 16, 26, 9, 4); ctx.fill();
    ctx.strokeStyle = "#fff3d6"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - 7, y - 2); ctx.lineTo(x + 7, y + 10);
    ctx.moveTo(x + 7, y - 2); ctx.lineTo(x - 7, y + 10); ctx.stroke();
  }
}

// --- sky, weather ---------------------------------------------------------
export function nightAmount(hours) {
  // 0 at midday, 1 in deep night, smooth dawn and dusk
  const t = ((hours % 24) + 24) % 24;
  if (t >= 8 && t <= 17) return 0;
  if (t > 17 && t < 20) return (t - 17) / 3;
  if (t >= 20 || t <= 5) return 1;
  return 1 - (t - 5) / 3;
}

function drawSky(ctx, state, time) {
  const night = nightAmount(state.timeHours);
  if (night > 0) {
    ctx.fillStyle = "rgba(10,18,48," + (night * 0.52) + ")";
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    // warm lamp glow around the courier
    const px = state.player.x - state.camera.x, py = state.player.y - state.camera.y;
    const glow = ctx.createRadialGradient(px, py, 20, px, py, 240);
    glow.addColorStop(0, "rgba(255,200,90," + 0.34 * night + ")");
    glow.addColorStop(1, "rgba(255,200,90,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(px - 240, py - 240, 480, 480);
  }
  // dawn / dusk tint
  const t = ((state.timeHours % 24) + 24) % 24;
  const golden = Math.max(0, 1 - Math.abs(t - 18.4) / 1.6, 1 - Math.abs(t - 6.4) / 1.6);
  if (golden > 0) {
    ctx.fillStyle = "rgba(255,140,60," + golden * 0.16 + ")";
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  if (state.weather === "rain") {
    ctx.fillStyle = "rgba(40,60,90,0.18)";
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.strokeStyle = "rgba(190,220,255,0.65)"; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const rx = ((i * 173 + time * 620) % (VIEW.w + 80)) - 40;
      const ry = ((i * 291 + time * 880) % (VIEW.h + 60)) - 30;
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 7, ry + 20);
    }
    ctx.stroke();
  }
  if (state.weather === "fog") {
    const px = state.player.x - state.camera.x, py = state.player.y - state.camera.y;
    const fog = ctx.createRadialGradient(px, py, 190, px, py, 640);
    fog.addColorStop(0, "rgba(225,232,238,0.06)");
    fog.addColorStop(1, "rgba(225,232,238,0.82)");
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  if (state.weather === "snow") {
    ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i < 110; i++) {
      const rx = ((i * 149 + Math.sin(time + i) * 26 + time * 40) % (VIEW.w + 40)) - 20;
      const ry = ((i * 227 + time * 130) % (VIEW.h + 40)) - 20;
      ctx.moveTo(rx - 4, ry); ctx.lineTo(rx + 4, ry);
      ctx.moveTo(rx, ry - 4); ctx.lineTo(rx, ry + 4);
    }
    ctx.stroke();
  }
}

// --- scene ----------------------------------------------------------------
export function drawScene(ctx, state, time) {
  const cam = state.camera;
  drawTerrain(ctx, cam, time);
  drawRoads(ctx, cam);
  drawDecorGround(ctx, state, cam);
  for (const p of state.pickups) drawPickup(ctx, p, cam, time);

  // depth-sorted upright things
  const night = nightAmount(state.timeHours);
  const drawables = [];
  for (const t of visibleDecor(state, cam, "trees")) {
    const x = t.x - cam.x, y = t.y - cam.y;
    if (x > -90 && x < VIEW.w + 90 && y > -120 && y < VIEW.h + 60)
      drawables.push({ y: t.y, fn: () => drawTree(ctx, x, y, t.s, t.kind, t.tone) });
  }
  for (const c of visibleDecor(state, cam, "cacti")) {
    const x = c.x - cam.x, y = c.y - cam.y;
    if (x > -60 && x < VIEW.w + 60 && y > -90 && y < VIEW.h + 40)
      drawables.push({ y: c.y, fn: () => {
        shadow(ctx, x + 4, y + 3, 15 * c.s, 5 * c.s);
        ctx.strokeStyle = "#3e7a4a"; ctx.lineWidth = 11 * c.s; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 46 * c.s); ctx.stroke();
        ctx.lineWidth = 8 * c.s;
        ctx.beginPath(); ctx.moveTo(x, y - 26 * c.s);
        ctx.lineTo(x - 16 * c.s, y - 26 * c.s); ctx.lineTo(x - 16 * c.s, y - 40 * c.s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, y - 34 * c.s);
        ctx.lineTo(x + 16 * c.s, y - 34 * c.s); ctx.lineTo(x + 16 * c.s, y - 50 * c.s); ctx.stroke();
      }});
  }
  for (const r of visibleDecor(state, cam, "rocks")) {
    const x = r.x - cam.x, y = r.y - cam.y;
    if (x > -60 && x < VIEW.w + 60 && y > -60 && y < VIEW.h + 40)
      drawables.push({ y: r.y, fn: () => {
        shadow(ctx, x + 4, y + 4, 18 * r.s, 6 * r.s);
        ctx.fillStyle = r.biome === "desert" ? "#c9a068" : r.biome === "ash" ? "#4e403c" : "#8e969e";
        ctx.beginPath();
        ctx.moveTo(x - 18 * r.s, y);
        ctx.lineTo(x - 10 * r.s, y - 16 * r.s);
        ctx.lineTo(x + 4 * r.s, y - 22 * r.s);
        ctx.lineTo(x + 18 * r.s, y - 6 * r.s);
        ctx.lineTo(x + 14 * r.s, y);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        ctx.beginPath();
        ctx.moveTo(x - 10 * r.s, y - 16 * r.s);
        ctx.lineTo(x + 4 * r.s, y - 22 * r.s);
        ctx.lineTo(x + 8 * r.s, y - 8 * r.s);
        ctx.closePath(); ctx.fill();
      }});
  }
  for (const s of state.structures)
    drawables.push({ y: s.y + (s.kind === "volcano" ? -400 : 0),
                     fn: () => drawStructure(ctx, s, cam, time, night) });
  for (const v of state.villagers) {
    const x = v.x - cam.x, y = v.y - cam.y;
    if (x < -90 || x > VIEW.w + 90 || y < -130 || y > VIEW.h + 60) continue;
    const near = dist(v.x, v.y, state.player.x, state.player.y) < 240;
    drawables.push({ y: v.y, fn: () => {
      drawPerson(ctx, x, y, {
        color: v.color, moving: v.moving, phase: time * 8 + v.phase * 10,
        name: near ? v.name : null, hair: "#4a3423",
      });
      if (near && !state.riding) {
        ctx.font = "italic 13.5px Georgia, serif";
        const w = ctx.measureText(v.line).width + 18;
        ctx.fillStyle = "rgba(255,250,232,0.94)";
        rr(ctx, x - w / 2, y - 132, w, 24, 9); ctx.fill();
        ctx.fillStyle = "#3a2e1e"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(v.line, x, y - 119);
        ctx.textAlign = "left";
      }
    }});
  }
  for (const a of state.animals)
    drawables.push({ y: a.y + (a.kind === "bird" ? 4000 : 0),
                     fn: () => drawAnimal(ctx, a, cam, time) });
  for (const v of state.vehicles)
    drawables.push({ y: v.y, fn: () => drawVehicle(ctx, v, cam, time, state.riding === v) });
  const p = state.player;
  if (!state.riding || state.riding.kind === "horse") {
    drawables.push({ y: p.y + 2, fn: () => {
      const x = p.x - cam.x, y = p.y - cam.y - (state.riding ? 34 : 0);
      drawPerson(ctx, x, y, {
        color: "#2e6e8e", moving: p.moving && !state.riding,
        phase: p.walkPhase, hat: "#c9a227", pack: !state.riding,
        scale: state.riding ? 0.8 : null,
        name: "You, the Courier",
      });
    }});
  }
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();
  // route guidance floats above scenery so it is always readable
  drawRoute(ctx, state, cam, time);

  // landmark name plates
  for (const l of LANDMARKS) {
    const x = l.x - cam.x, y = l.y - cam.y;
    if (x < -220 || x > VIEW.w + 220 || y < -160 || y > VIEW.h + 160) continue;
    const d = dist(l.x, l.y, p.x, p.y);
    if (d > 1050) continue;
    ctx.font = "bold 21px Georgia, serif";
    ctx.textAlign = "center";
    const w = ctx.measureText(l.name).width + 30;
    ctx.fillStyle = "rgba(38,28,16,0.72)";
    rr(ctx, x - w / 2, y - 168, w, 34, 10); ctx.fill();
    ctx.strokeStyle = "#c9a227"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = "#ffe9a8"; ctx.textBaseline = "middle";
    ctx.fillText(l.name, x, y - 150);
    ctx.textAlign = "left";
  }
  drawSky(ctx, state, time);
}

// --- HUD ------------------------------------------------------------------
function bar(ctx, x, y, w, frac, color, label) {
  ctx.fillStyle = "rgba(20,28,24,0.72)";
  rr(ctx, x, y, w, 17, 8); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) { rr(ctx, x + 2, y + 2, (w - 4) * Math.min(1, frac), 13, 6); ctx.fill(); }
  ctx.font = "bold 11.5px Georgia, serif";
  ctx.fillStyle = "#fff3d6"; ctx.textBaseline = "middle";
  ctx.fillText(label, x + 9, y + 9);
}

export function clockText(hours) {
  const t = ((hours % 24) + 24) % 24;
  const h = Math.floor(t), m = Math.floor((t - h) * 60);
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}

// The landmass, roads and landmark labels never change, so they are
// rendered once into an offscreen canvas per map size; each frame
// only blits that layer and draws route, vehicles and the player.
const minimapCache = new Map();
function minimapStatic(w, h, big) {
  const key = w + "x" + h;
  if (minimapCache.has(key)) return minimapCache.get(key);
  const layer = document.createElement("canvas");
  layer.width = w; layer.height = h;
  const c = layer.getContext("2d");
  const sx = w / WORLD.w, sy = h / WORLD.h;
  c.fillStyle = "#2e7fa8";
  rr(c, 0, 0, w, h, 10); c.fill();
  c.save();
  rr(c, 0, 0, w, h, 10); c.clip();
  const step = big ? 90 : 150;
  for (let wy = 0; wy < WORLD.h; wy += step) {
    for (let wx = 0; wx < WORLD.w; wx += step) {
      const b = biomeAt(wx + step / 2, wy + step / 2);
      if (b === "water") continue;
      c.fillStyle = BIOME_COLORS[b];
      c.fillRect(wx * sx, wy * sy, step * sx + 1, step * sy + 1);
    }
  }
  c.strokeStyle = "rgba(220,199,155,0.95)";
  c.lineWidth = big ? 3.4 : 2;
  for (const [, , pts] of ROADS) {
    c.beginPath();
    pts.forEach(([px, py], i) => {
      if (i === 0) c.moveTo(px * sx, py * sy);
      else c.lineTo(px * sx, py * sy);
    });
    c.stroke();
  }
  for (const l of LANDMARKS) {
    const lx = l.x * sx, ly = l.y * sy;
    c.fillStyle = "#fff3d6";
    c.strokeStyle = "#5e4028"; c.lineWidth = 1.6;
    c.beginPath(); c.arc(lx, ly, big ? 6 : 4, 0, 6.29); c.fill(); c.stroke();
    if (big) {
      c.font = "bold 15px Georgia, serif";
      c.textAlign = "center";
      const tw = c.measureText(l.name).width + 14;
      c.fillStyle = "rgba(38,28,16,0.78)";
      rr(c, lx - tw / 2, ly - 32, tw, 22, 8); c.fill();
      c.fillStyle = "#ffe9a8"; c.textBaseline = "middle";
      c.fillText(l.name, lx, ly - 20);
      c.textAlign = "left";
    }
  }
  c.restore();
  minimapCache.set(key, layer);
  return layer;
}

export function drawMinimap(ctx, state, x, y, w, h, big) {
  const sx = w / WORLD.w, sy = h / WORLD.h;
  ctx.drawImage(minimapStatic(w, h, big), x, y);
  ctx.save();
  rr(ctx, x, y, w, h, 10); ctx.clip();
  if (state.route && state.route.length > 1) {
    ctx.strokeStyle = "#ffd94a"; ctx.lineWidth = big ? 3.6 : 2.4;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    state.route.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(x + px * sx, y + py * sy);
      else ctx.lineTo(x + px * sx, y + py * sy);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (state.route && state.route.length > 1) {
    const t = state.route[state.route.length - 1];
    ctx.fillStyle = "#e23b2e";
    ctx.beginPath(); ctx.arc(x + t[0] * sx, y + t[1] * sy, big ? 8 : 5.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(x + t[0] * sx, y + t[1] * sy, big ? 3.4 : 2.4, 0, 6.29); ctx.fill();
  }
  // parked vehicles, so you can find your ride again
  for (const v of state.vehicles) {
    if (state.riding === v) continue;
    ctx.fillStyle = v.kind === "car" ? "#e23b2e" : v.kind === "horse" ? "#a86a3a" : "#2e7fd8";
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x + v.x * sx, y + v.y * sy, big ? 6 : 4.2, 0, 6.29);
    ctx.fill(); ctx.stroke();
  }
  // player arrow
  const px = x + state.player.x * sx, py = y + state.player.y * sy;
  ctx.save(); ctx.translate(px, py); ctx.rotate(state.player.angle);
  ctx.fillStyle = "#ffd94a"; ctx.strokeStyle = "#5e4028"; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(big ? 12 : 8, 0); ctx.lineTo(big ? -8 : -5.5, big ? -7 : -5);
  ctx.lineTo(big ? -8 : -5.5, big ? 7 : 5);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = "#c9a227"; ctx.lineWidth = 2.4;
  rr(ctx, x, y, w, h, 10); ctx.stroke();
}

export function drawHUD(ctx, state, time) {
  // top-left vitals
  ctx.fillStyle = "rgba(24,34,28,0.66)";
  rr(ctx, 14, 14, 252, 108, 14); ctx.fill();
  ctx.strokeStyle = "rgba(201,162,39,0.7)"; ctx.lineWidth = 1.6; ctx.stroke();
  bar(ctx, 28, 26, 224, state.health / 100, "#d83a2e",
      "Health " + Math.ceil(state.health));
  bar(ctx, 28, 50, 224, state.stamina / 100, "#57b34e",
      "Stamina " + Math.ceil(state.stamina));
  if (state.riding) {
    const fuelLabel = state.riding.kind === "horse" ? "Horse stamina" : "Fuel";
    bar(ctx, 28, 74, 224, state.riding.fuel / 100, "#e8a13a",
        fuelLabel + " " + Math.ceil(state.riding.fuel));
  } else {
    ctx.font = "13px Georgia, serif"; ctx.fillStyle = "#ffe9a8";
    ctx.fillText(rankForRep(state.rep) + "  ·  rep " + state.rep, 28, 84);
  }
  let hx = 14;
  hx += pill(ctx, hx, 132, "Coins " + state.coins, { bold: true }) + 8;
  hx += pill(ctx, hx, 132, "Star shards " + state.shards + "/24", { bold: true }) + 8;
  pill(ctx, hx, 132, "Quests " + state.stats.deliveries, { bold: true });

  // quest tracker, top centre
  const line = trackerLine(state);
  ctx.font = "bold 16.5px Georgia, serif";
  const tw = Math.min(640, ctx.measureText(line).width + 92);
  const tx = (VIEW.w - tw) / 2;
  ctx.fillStyle = "rgba(38,28,16,0.82)";
  rr(ctx, tx, 14, tw, 52, 14); ctx.fill();
  ctx.strokeStyle = "#ffd94a"; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = "#ffd94a";
  ctx.beginPath(); ctx.arc(tx + 26, 34, 10, Math.PI * 0.85, Math.PI * 2.15);
  ctx.lineTo(tx + 26, 56); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#7a4a00";
  ctx.beginPath(); ctx.arc(tx + 26, 34, 4.4, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#fff3d6"; ctx.textBaseline = "middle";
  ctx.fillText(line, tx + 46, 33, tw - 62);
  ctx.font = "13px Georgia, serif"; ctx.fillStyle = "#e8d9ae";
  const sub = state.routeDistance != null
    ? "Route " + Math.round(state.routeDistance / 10) + " m  ·  follow the golden dashes"
    : "Press Q for the quest journal · M for the full map";
  ctx.fillText(sub, tx + 46, 53, tw - 62);

  // minimap + clock, top right
  drawMinimap(ctx, state, VIEW.w - 274, 14, 260, 190, false);
  const weatherName = { clear: "Clear", rain: "Rain", fog: "Fog", snow: "Snow" }[state.weather];
  pill(ctx, VIEW.w - 274, 212, clockText(state.timeHours) + "  ·  " + weatherName,
       { bold: true, size: 15 });
  const near = state.nearestName;
  if (near) {
    // below the clock capsule, never overlapping it
    ctx.font = "bold 14px Georgia, serif";
    const nw = ctx.measureText(near).width + 22;
    pill(ctx, VIEW.w - 14 - nw, 248, near, { size: 14 });
  }

  // contextual prompt, bottom centre
  if (state.prompt) {
    ctx.font = "bold 17px Georgia, serif";
    const pw = Math.min(980, ctx.measureText(state.prompt).width + 36);
    ctx.fillStyle = "rgba(24,34,28,0.85)";
    rr(ctx, (VIEW.w - pw) / 2, VIEW.h - 64, pw, 40, 12); ctx.fill();
    ctx.strokeStyle = "#ffd94a"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = "#fff3d6"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(state.prompt, VIEW.w / 2, VIEW.h - 43, pw - 32);
    ctx.textAlign = "left";
  }
  // toast message
  if (state.messageT > 0 && state.message) {
    ctx.font = "bold 19px Georgia, serif";
    const mw = Math.min(1020, ctx.measureText(state.message).width + 44);
    const alpha = Math.min(1, state.messageT);
    ctx.fillStyle = "rgba(58,42,16," + 0.9 * alpha + ")";
    rr(ctx, (VIEW.w - mw) / 2, 84, mw, 44, 14); ctx.fill();
    ctx.strokeStyle = "rgba(255,217,74," + alpha + ")"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "rgba(255,243,214," + alpha + ")";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(state.message, VIEW.w / 2, 107, mw - 36);
    ctx.textAlign = "left";
  }
  // controls strip
  ctx.font = "12.5px Georgia, serif";
  ctx.fillStyle = "rgba(255,243,214,0.85)";
  ctx.fillText("WASD move · Shift sprint · E talk/deliver · F ride · Q quests · M map · P pause", 16, VIEW.h - 14);
}

// --- panels ---------------------------------------------------------------
function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = "rgba(12,20,24,0.55)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = "#f6ecd2";
  rr(ctx, x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = "#a8793e"; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = "rgba(168,121,62,0.5)"; ctx.lineWidth = 1.4;
  rr(ctx, x + 9, y + 9, w - 18, h - 18, 13); ctx.stroke();
  ctx.font = "bold 30px Georgia, serif";
  ctx.fillStyle = "#4a3212"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(title, x + w / 2, y + 44);
  ctx.textAlign = "left";
}

function button(ctx, state, id, x, y, w, h, label, primary) {
  ctx.fillStyle = primary ? "#a83a2e" : "#e8dcc0";
  rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = primary ? "#7a241c" : "#a8793e"; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.font = "bold 18px Georgia, serif";
  ctx.fillStyle = primary ? "#fff3d6" : "#4a3212";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textAlign = "left";
  state.buttons.push({ id, x, y, w, h });
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(" ");
  let line = "", cy = y;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, cy); cy += lineH; line = word;
    } else line = test;
  }
  if (line) { ctx.fillText(line, x, cy); cy += lineH; }
  return cy;
}

export function drawTitle(ctx, state, time) {
  ctx.fillStyle = "rgba(10,22,30,0.42)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = "center";
  ctx.font = "bold 92px Georgia, serif";
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillText("WANDERFALL", VIEW.w / 2 + 4, 154);
  ctx.fillStyle = "#ffe9a8";
  ctx.fillText("WANDERFALL", VIEW.w / 2, 150);
  ctx.font = "italic 24px Georgia, serif";
  ctx.fillStyle = "#fff3d6";
  ctx.fillText("An open-world courier adventure across the island of Aurel", VIEW.w / 2, 198);
  ctx.font = "17px Georgia, serif";
  ctx.fillText("Seven landmarks · six story deliveries · car, horse and boat · day, night and weather", VIEW.w / 2, 230);
  ctx.textAlign = "left";
  const bx = VIEW.w / 2 - 170;
  button(ctx, state, "start", bx, 286, 340, 58, "Start the Journey", true);
  if (state.hasSave)
    button(ctx, state, "continue", bx, 360, 340, 52, "Continue Saved Game", false);
  button(ctx, state, "help", bx, state.hasSave ? 428 : 360, 340, 52, "How to Play", false);
  ctx.font = "15px Georgia, serif";
  ctx.fillStyle = "rgba(255,243,214,0.92)";
  ctx.textAlign = "center";
  ctx.fillText("WASD / arrows to walk · E to talk and deliver · F to ride · M for the map", VIEW.w / 2, 540);
  ctx.fillText("Follow the golden route. Light the Ember Beacon to finish the story.", VIEW.w / 2, 568);
  ctx.textAlign = "left";
}

export function drawHelp(ctx, state) {
  panel(ctx, 290, 66, 700, 588, "How to Play");
  ctx.font = "17.5px Georgia, serif";
  ctx.fillStyle = "#3a2e1e"; ctx.textBaseline = "middle";
  const lines = [
    ["Walk", "WASD or arrow keys. Hold Shift to sprint (uses stamina)."],
    ["Talk / deliver", "Press E beside the person named in your quest tracker."],
    ["Ride", "Press F beside the car, horse or boat; F again to step off."],
    ["The car", "Fastest on roads. Fuel cans refill; F buys fuel if empty."],
    ["The horse", "Steady on any land, rests to recover stamina."],
    ["The boats", "Port Azure boat for the sea; a skiff waits on Mirror Lake."],
    ["Quests", "Q opens the journal. Notice boards offer paid commissions (B)."],
    ["Map", "M shows the whole island, landmarks and your golden route."],
    ["Save", "K saves, L loads. The pause menu (P) has buttons too."],
    ["Survive", "Lava burns and you cannot swim. Apples restore health."],
    ["Collect", "24 star shards glitter off the roads. Coins help too."],
    ["Weather", "Rain, fog and snow roll in. T calls the next front early."],
  ];
  let y = 140;
  for (const [k, v] of lines) {
    ctx.font = "bold 17.5px Georgia, serif"; ctx.fillStyle = "#7a4a12";
    ctx.fillText(k, 340, y);
    ctx.font = "17px Georgia, serif"; ctx.fillStyle = "#3a2e1e";
    ctx.fillText(v, 500, y);
    y += 36;
  }
  button(ctx, state, "close-panel", VIEW.w / 2 - 110, 584, 220, 48, "Back", true);
}

export function drawPause(ctx, state) {
  panel(ctx, 440, 120, 400, 480, "Paused");
  ctx.font = "16px Georgia, serif"; ctx.fillStyle = "#5e4a2e";
  ctx.textAlign = "center";
  ctx.fillText(rankForRep(state.rep) + " · " + state.coins + " coins · " +
               state.shards + "/24 shards", VIEW.w / 2, 196);
  ctx.textAlign = "left";
  const bx = VIEW.w / 2 - 140;
  button(ctx, state, "resume", bx, 232, 280, 52, "Resume", true);
  button(ctx, state, "save", bx, 300, 280, 52, "Save Game (K)", false);
  button(ctx, state, "load", bx, 368, 280, 52, "Load Game (L)", false);
  button(ctx, state, "help", bx, 436, 280, 52, "How to Play", false);
  button(ctx, state, "title", bx, 504, 280, 52, "Back to Title", false);
}

export function drawQuestPanel(ctx, state) {
  panel(ctx, 240, 56, 800, 608, "Quest Journal");
  let y = 128;
  ctx.textBaseline = "middle";
  MAIN_QUESTS.forEach((q, i) => {
    const done = i < state.questIndex;
    const active = state.activeQuest && state.activeQuest.id === q.id;
    const next = !state.activeQuest && i === state.questIndex;
    ctx.fillStyle = done ? "rgba(87,179,78,0.18)" : active ? "rgba(255,217,74,0.3)" : "rgba(0,0,0,0.04)";
    rr(ctx, 292, y - 17, 696, 40, 10); ctx.fill();
    ctx.font = "bold 17px Georgia, serif";
    ctx.fillStyle = done ? "#3e7a34" : "#4a3212";
    const mark = done ? "Done" : active ? "Carrying" : next ? "Next" : "Locked";
    ctx.fillText((i + 1) + ". " + q.title, 312, y + 3);
    ctx.font = "14.5px Georgia, serif"; ctx.fillStyle = "#6e5636";
    ctx.fillText(landmark(q.giver).name + "  →  " + landmark(q.target).name +
                 "  ·  " + q.coins + " coins", 620, y + 3);
    ctx.font = "bold 13.5px Georgia, serif";
    ctx.fillStyle = done ? "#3e7a34" : active ? "#a86a00" : "#8a7a5e";
    ctx.textAlign = "right"; ctx.fillText(mark, 968, y + 3); ctx.textAlign = "left";
    y += 48;
  });
  y += 8;
  ctx.font = "bold 18px Georgia, serif"; ctx.fillStyle = "#7a4a12";
  ctx.fillText("Notice-board commissions", 292, y); y += 30;
  ctx.font = "16px Georgia, serif"; ctx.fillStyle = "#3a2e1e";
  if (state.commission) {
    y = wrapText(ctx, "Active: carry the " + state.commission.item + " from " +
      landmark(state.commission.giver).name + " to " +
      landmark(state.commission.target).name + " for " +
      state.commission.coins + " coins.", 292, y, 696, 24);
  } else if (state.commissionOffer) {
    y = wrapText(ctx, "Offered at " + landmark(state.commissionOffer.giver).name +
      ": carry the " + state.commissionOffer.item + " to " +
      landmark(state.commissionOffer.target).name + " for " +
      state.commissionOffer.coins + " coins. Press B near a notice board to accept.",
      292, y, 696, 24);
  } else {
    y = wrapText(ctx, "Visit a notice board in Pinewood Village, Port Azure or " +
      "Sunspire Farm and press B for a paid delivery.", 292, y, 696, 24);
  }
  ctx.font = "15px Georgia, serif"; ctx.fillStyle = "#6e5636";
  ctx.fillText("Deliveries made: " + state.stats.deliveries +
    "   ·   Distance travelled: " + Math.round(state.stats.distance / 10) + " m" +
    "   ·   Rank: " + rankForRep(state.rep), 292, y + 14);
  button(ctx, state, "close-panel", VIEW.w / 2 - 110, 592, 220, 48, "Close (Q)", true);
}

export function drawBigMap(ctx, state) {
  ctx.fillStyle = "rgba(12,20,24,0.72)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.font = "bold 30px Georgia, serif";
  ctx.fillStyle = "#ffe9a8"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(38,28,16,0.88)";
  rr(ctx, VIEW.w / 2 - 190, 14, 380, 52, 14); ctx.fill();
  ctx.fillStyle = "#ffe9a8";
  ctx.fillText("The Island of Aurel", VIEW.w / 2, 41);
  ctx.textAlign = "left";
  drawMinimap(ctx, state, 190, 72, 900, 540, true);
  ctx.font = "15.5px Georgia, serif"; ctx.fillStyle = "#fff3d6";
  ctx.textAlign = "center";
  ctx.fillText(trackerLine(state) + "   ·   Press M or Esc to close", VIEW.w / 2, 648);
  ctx.textAlign = "left";
  state.buttons.push({ id: "close-panel", x: 0, y: 0, w: 0, h: 0 });
}

export function drawWin(ctx, state) {
  panel(ctx, 330, 96, 620, 528, "The Beacon Burns!");
  ctx.font = "18px Georgia, serif"; ctx.fillStyle = "#3a2e1e"; ctx.textBaseline = "middle";
  let y = wrapText(ctx,
    "From Frostpeak to the Dune Ruins, every window in Aurel glows tonight. " +
    "You carried the Ember Relic across the whole island and lit the beacon " +
    "that guides every courier home.", 392, 168, 496, 27);
  y += 18;
  const rows = [
    ["Story deliveries", Math.min(state.questIndex, 6) + " / 6"],
    ["Total deliveries", String(state.stats.deliveries)],
    ["Coins earned", String(state.stats.coinsEarned)],
    ["Star shards", state.shards + " / 24"],
    ["Distance travelled", Math.round(state.stats.distance / 10) + " m"],
    ["Final rank", rankForRep(state.rep)],
  ];
  for (const [k, v] of rows) {
    ctx.font = "17px Georgia, serif"; ctx.fillStyle = "#6e5636";
    ctx.fillText(k, 430, y);
    ctx.font = "bold 17px Georgia, serif"; ctx.fillStyle = "#4a3212";
    ctx.textAlign = "right"; ctx.fillText(v, 850, y); ctx.textAlign = "left";
    y += 34;
  }
  button(ctx, state, "keep-playing", VIEW.w / 2 - 250, 536, 240, 52, "Keep Exploring", true);
  button(ctx, state, "title", VIEW.w / 2 + 10, 536, 240, 52, "Back to Title", false);
}
