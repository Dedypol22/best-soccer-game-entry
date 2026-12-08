// KICKOFF KINGS — render-pitch.js
// The stadium: stands with a seeded crowd (dots that jump when excited),
// mown grass stripes, white markings, penalty areas, centre circle and
// both goals with nets. Everything is drawn in canvas 2D, no images.

import { CANVAS_W, CANVAS_H, PITCH, GOAL_HALF, GOAL_DEPTH } from './config.js';
import { makeRng } from './rng.js';

const crowdRng = makeRng(20261207);
// Precomputed crowd figures, seated in tiered rows so the stands read as
// stands (not confetti): 4 rows on the top stand, 3 on the bottom stand,
// 3 columns on each side stand. Each figure keeps a phase so a wave can
// travel along its stand when the crowd gets excited.
const CROWD = [];
const CROWD_COLORS = ['#e8e8e8', '#ffd23f', '#ff7a1a', '#7ab8ff', '#ff5a5a', '#9dff8a', '#c9a0ff'];
function addCrowdRow(x0, y, n, dx, side) {
  for (let i = 0; i < n; i++) {
    CROWD.push({
      side, x: x0 + i * dx + crowdRng.range(-2, 2), y: y + crowdRng.range(-1, 1),
      c: crowdRng.pick(CROWD_COLORS), ph: crowdRng.next() * Math.PI * 2,
    });
  }
}
function addCrowdCol(x, y0, y1, dy, side) {
  for (let y = y0; y <= y1; y += dy) {
    CROWD.push({
      side, x: x + crowdRng.range(-2, 2), y: y + crowdRng.range(-1, 1),
      c: crowdRng.pick(CROWD_COLORS), ph: crowdRng.next() * Math.PI * 2,
    });
  }
}
for (const y of [10, 22, 34, 46]) addCrowdRow(16, y, 124, 10, 0); // top stand
for (const y of [668, 680, 692]) addCrowdRow(16, y, 124, 10, 1); // bottom stand
for (const x of [16, 28, 40]) addCrowdCol(x, 66, 650, 10, 2); // left stand
for (const x of [1240, 1252, 1264]) addCrowdCol(x, 66, 650, 10, 3); // right stand

export function drawPitch(ctx, G, time) {
  // Night stadium backdrop.
  const bg = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  bg.addColorStop(0, '#0b1f14');
  bg.addColorStop(1, '#07130c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Floodlight glow.
  ctx.fillStyle = 'rgba(255,244,200,0.05)';
  ctx.beginPath(); ctx.ellipse(CANVAS_W / 2, CANVAS_H / 2, 620, 300, 0, 0, Math.PI * 2); ctx.fill();

  // Stands.
  ctx.fillStyle = '#12261a';
  ctx.fillRect(0, 0, CANVAS_W, 56);
  ctx.fillRect(0, CANVAS_H - 56, CANVAS_W, 56);
  ctx.fillStyle = '#0e2015';
  ctx.fillRect(0, 56, 56, CANVAS_H - 112);
  ctx.fillRect(CANVAS_W - 56, 56, 56, CANVAS_H - 112);

  // Crowd figures, seated in rows; a wave travels along the stand when
  // excitement is high (a goal sends the whole stand jumping).
  for (const dot of CROWD) {
    const wave = G.crowd > 0.15
      ? Math.sin(time * 7 - dot.x * 0.045 - dot.y * 0.03 + dot.ph * 0.15) * 6 * G.crowd
      : 0;
    ctx.fillStyle = dot.c;
    if (dot.side <= 1) ctx.fillRect(dot.x, dot.y + wave, 5, 6);
    else ctx.fillRect(dot.x + wave, dot.y, 5, 6);
  }

  // Grass with mowing stripes.
  const stripes = 11;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
    ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  // Subtle vignette on the grass.
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, 10);
  ctx.fillRect(PITCH.x, PITCH.y + PITCH.h - 10, PITCH.w, 10);

  const cy = PITCH.y + PITCH.h / 2;
  const cx = PITCH.x + PITCH.w / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';

  // Outer boundary.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line + centre circle + spot.
  ctx.beginPath(); ctx.moveTo(cx, PITCH.y); ctx.lineTo(cx, PITCH.y + PITCH.h); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 78, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();

  // Penalty areas, six-yard boxes, penalty spots and arcs, both ends.
  for (const dir of [1, -1]) {
    const gx = dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
    const s = dir === 1 ? 1 : -1;
    ctx.strokeRect(Math.min(gx, gx + s * 150), cy - 150, 150, 300);
    ctx.strokeRect(Math.min(gx, gx + s * 62), cy - 92, 62, 184);
    ctx.beginPath(); ctx.arc(gx + s * 108, cy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(gx + s * 108, cy, 58, dir === 1 ? -0.9 : Math.PI - 0.9, dir === 1 ? 0.9 : Math.PI + 0.9); ctx.stroke();
    // Corner arcs.
  }
  for (const [ccx, ccy, a0, a1] of [
    [PITCH.x, PITCH.y, 0, Math.PI / 2],
    [PITCH.x, PITCH.y + PITCH.h, -Math.PI / 2, 0],
    [PITCH.x + PITCH.w, PITCH.y, Math.PI / 2, Math.PI],
    [PITCH.x + PITCH.w, PITCH.y + PITCH.h, Math.PI, Math.PI * 1.5],
  ]) {
    ctx.beginPath(); ctx.arc(ccx, ccy, 14, a0, a1); ctx.stroke();
  }

  // Goals: posts + net (drawn as a light mesh behind the line).
  for (const dir of [1, -1]) {
    const gx = dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
    const nx = gx + (dir === 1 ? -GOAL_DEPTH : GOAL_DEPTH);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(gx, nx), cy - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.min(gx, nx) + (i * GOAL_DEPTH) / 5, cy - GOAL_HALF);
      ctx.lineTo(Math.min(gx, nx) + (i * GOAL_DEPTH) / 5, cy + GOAL_HALF);
      ctx.stroke();
    }
    for (let i = 1; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.min(gx, nx), cy - GOAL_HALF + (i * GOAL_HALF * 2) / 8);
      ctx.lineTo(Math.max(gx, nx), cy - GOAL_HALF + (i * GOAL_HALF * 2) / 8);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(gx, cy - GOAL_HALF); ctx.lineTo(gx, cy + GOAL_HALF); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(gx, cy - GOAL_HALF, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(gx, cy + GOAL_HALF, 5, 0, Math.PI * 2); ctx.fill();
  }

  // Stadium name boards.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(CANVAS_W / 2 - 190, 8, 380, 26);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★ KICKOFF KINGS ARENA ★', CANVAS_W / 2, 27);
}
