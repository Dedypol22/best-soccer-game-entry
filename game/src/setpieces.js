// KICKOFF KINGS — setpieces.js
// Restarts: throw-in, corner, goal-kick, kickoff after a goal, and the
// free-kick trainer's wall. Each setup places the ball and the players,
// then hands control back to match.js with a short countdown.

import { PITCH, GOAL_HALF } from './config.js';
import { placeKickoff, nearestPlayer } from './tactics.js';
import { clamp } from './physics.js';

export function setupKickoff(G, kickingTeam) {
  placeKickoff(G.players, kickingTeam);
  G.ball.x = PITCH.x + PITCH.w / 2;
  G.ball.y = PITCH.y + PITCH.h / 2;
  G.ball.z = 0; G.ball.zv = 0; G.ball.vx = 0; G.ball.vy = 0;
  G.ball.lastTouch = kickingTeam;
  G.possession = kickingTeam;
  G.phase = 'kickoff';
  G.phaseT = 0;
  G.kickingTeam = kickingTeam;
  G.setPiece = null;
  G.active = G.players.find((p) => p.team === G.userTeam && p.slot === 4) || null;
}

export function setupThrowIn(G, side) {
  // side: 'top' | 'bottom'. Throwing team is the one that did NOT touch last.
  const team = 1 - (G.ball.lastTouch ?? 0);
  const y = side === 'top' ? PITCH.y + 16 : PITCH.y + PITCH.h - 16;
  G.ball.x = clamp(G.ball.x, PITCH.x + 60, PITCH.x + PITCH.w - 60);
  G.ball.y = y;
  G.ball.vx = 0; G.ball.vy = 0; G.ball.z = 0; G.ball.zv = 0;
  const taker = nearestPlayer(G.players, team, G.ball.x, G.ball.y);
  if (taker) { taker.x = G.ball.x; taker.y = y + (side === 'top' ? 26 : -26); taker.vx = 0; taker.vy = 0; }
  G.possession = team;
  G.setPiece = { kind: 'throw-in', team, t: 0 };
  G.phase = 'setpiece';
  G.phaseT = 0;
}

export function setupCorner(G, attackingTeam, leftSide) {
  const x = leftSide ? PITCH.x + 24 : PITCH.x + PITCH.w - 24;
  const y = attackingTeam === 0
    ? (leftSide ? PITCH.y + PITCH.h - 24 : PITCH.y + 24)
    : (leftSide ? PITCH.y + 24 : PITCH.y + PITCH.h - 24);
  G.ball.x = x; G.ball.y = y;
  G.ball.vx = 0; G.ball.vy = 0; G.ball.z = 0; G.ball.zv = 0;
  const taker = nearestPlayer(G.players, attackingTeam, x, y);
  if (taker) { taker.x = x + (leftSide ? 30 : -30); taker.y = y; taker.vx = 0; taker.vy = 0; }
  G.possession = attackingTeam;
  G.setPiece = { kind: 'corner', team: attackingTeam, t: 0 };
  G.phase = 'setpiece';
  G.phaseT = 0;
}

export function setupGoalKick(G, defendingTeam) {
  const x = defendingTeam === 0 ? PITCH.x + 150 : PITCH.x + PITCH.w - 150;
  G.ball.x = x; G.ball.y = PITCH.y + PITCH.h / 2;
  G.ball.vx = 0; G.ball.vy = 0; G.ball.z = 0; G.ball.zv = 0;
  const taker = nearestPlayer(G.players, defendingTeam, x, G.ball.y);
  if (taker) { taker.x = x; taker.y = G.ball.y + 30; taker.vx = 0; taker.vy = 0; }
  G.possession = defendingTeam;
  G.setPiece = { kind: 'goal-kick', team: defendingTeam, t: 0 };
  G.phase = 'setpiece';
  G.phaseT = 0;
}

// Decide the restart after the ball leaves play behind a goal line.
// lastTouch = team that touched it last: their opponents get the restart.
export function restartAfterGoalLine(G, side) {
  const last = G.ball.lastTouch ?? 0;
  const outLeft = side === 'left';
  // The goal the ball crossed: left goal belongs to team 0, right to team 1.
  const defending = outLeft ? 0 : 1;
  if (last === defending) {
    // Attacker touched it last behind the defender's line: corner.
    setupCorner(G, 1 - defending, outLeft);
  } else {
    setupGoalKick(G, defending);
  }
}

// Free-kick trainer: wall of three + keeper, ball 26 m out, deterministic.
export function setupFreeKick(G, rng) {
  const fk = G.freekick;
  fk.phase = 'aim';
  fk.aimX = PITCH.x + PITCH.w - 40;
  fk.aimY = PITCH.y + PITCH.h / 2 + rng.range(-50, 50);
  fk.power = 0; fk.curl = 0; fk.t = 0; fk.result = null;
  G.ball.x = PITCH.x + PITCH.w - 330;
  G.ball.y = PITCH.y + PITCH.h / 2 + rng.range(-70, 70);
  G.ball.z = 0; G.ball.zv = 0; G.ball.vx = 0; G.ball.vy = 0;
  fk.wall = [];
  for (let i = 0; i < 3; i++) {
    fk.wall.push({
      x: G.ball.x + 95,
      y: G.ball.y + (i - 1) * 34,
      vx: 0, vy: 0,
    });
  }
  fk.gk = { x: PITCH.x + PITCH.w - 26, y: PITCH.y + PITCH.h / 2, vx: 0, vy: 0 };
}
