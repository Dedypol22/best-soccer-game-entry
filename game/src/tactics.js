// KICKOFF KINGS — tactics.js
// Formations and positioning: where each role stands at kickoff, where a
// team holds its shape when the ball is elsewhere, and which player the
// human controls. Attacking direction is +1 (to the right) or -1.

import { FORMATION, PITCH } from './config.js';
import { dist } from './physics.js';

// Home position of a formation slot for a team attacking in `dir` (+1 right).
export function homePosition(slot, dir) {
  const fx = dir === 1 ? slot.x : 1 - slot.x;
  return {
    x: PITCH.x + fx * PITCH.w,
    y: PITCH.y + slot.y * PITCH.h,
  };
}

// Place all ten outfield players + keepers for a kickoff. `kickingTeam`
// (0 or 1) takes the centre; the other side stands off in its own half.
export function placeKickoff(players, kickingTeam) {
  for (const p of players) {
    const slot = FORMATION[p.slot];
    const dir = p.team === 0 ? 1 : -1;
    const home = homePosition(slot, dir);
    // Kickoff taker stands at the centre spot; his partner just behind.
    if (p.team === kickingTeam && slot.role === 'FW') {
      p.x = PITCH.x + PITCH.w / 2 - dir * 16;
      p.y = PITCH.y + PITCH.h / 2 + 10;
    } else if (p.team === kickingTeam && slot.role === 'MF') {
      p.x = PITCH.x + PITCH.w / 2 - dir * 16;
      p.y = PITCH.y + PITCH.h / 2 - 26;
    } else {
      // Everyone else on their own side of the halfway line.
      const hx = home.x;
      const ownHalf = p.team === 0
        ? Math.min(hx, PITCH.x + PITCH.w / 2 - 30)
        : Math.max(hx, PITCH.x + PITCH.w / 2 + 30);
      p.x = p.team === kickingTeam && slot.role === 'GK' ? home.x : ownHalf;
      p.y = home.y;
    }
    p.vx = 0; p.vy = 0; p.slideT = 0;
    p.faceX = dir; p.faceY = 0;
  }
}

// The support shape a team holds while the ball is at (bx, by): each player
// drifts from home toward the ball, more so the further forward they play.
export function shapeTarget(p, bx, by) {
  const slot = FORMATION[p.slot];
  const dir = p.team === 0 ? 1 : -1;
  const home = homePosition(slot, dir);
  const pull = slot.role === 'GK' ? 0.12 : slot.role === 'DF' ? 0.3 : slot.role === 'MF' ? 0.45 : 0.55;
  const tx = home.x + (bx - home.x) * pull;
  const ty = home.y + (by - home.y) * (slot.role === 'GK' ? 0.55 : pull);
  return { x: tx, y: ty };
}

export function nearestPlayer(players, team, x, y) {
  let best = null; let bd = Infinity;
  for (const p of players) {
    if (p.team !== team) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

// Best pass target: the teammate most in the direction the passer faces,
// preferring forward progress and open space.
export function bestPassTarget(players, passer) {
  let best = null; let bs = -Infinity;
  for (const p of players) {
    if (p.team !== passer.team || p === passer) continue;
    const dx = p.x - passer.x; const dy = p.y - passer.y;
    const d = Math.hypot(dx, dy);
    if (d < 30 || d > 560) continue;
    const align = (dx * passer.faceX + dy * passer.faceY) / d;
    const dir = passer.team === 0 ? 1 : -1;
    const forward = (dx * dir) / d;
    const score = align * 1.4 + forward * 0.8 - d / 900;
    if (score > bs) { bs = score; best = p; }
  }
  return best;
}

// Human control: the outfield player of `team` nearest the ball.
export function pickActivePlayer(players, team, ball) {
  let best = null; let bd = Infinity;
  for (const p of players) {
    if (p.team !== team || FORMATION[p.slot].role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
