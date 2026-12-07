// KICKOFF KINGS — ai.js
// The brains of the nine non-human players. Each AI player picks a job every
// tick from its role and who has the ball: chase it, mark an opponent,
// support the attack, shoot when in range, or — for keepers — guard the
// line and dive at shots. Difficulty scales speed, shooting and pressing.

import { FORMATION, PHYSICS, PITCH, GOAL_HALF } from './config.js';
import { steerPlayer, kickBall, dist, clamp } from './physics.js';
import { shapeTarget, nearestPlayer, bestPassTarget } from './tactics.js';

// Who last touched the ball owns possession (0 = home, 1 = away, -1 = loose).
export function ballOwner(ball, players) {
  let best = null; let bd = 34;
  for (const p of players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  return best ? best.team : -1;
}

function goalTarget(team) {
  const gx = team === 0 ? PITCH.x + PITCH.w : PITCH.x;
  return { x: gx, y: PITCH.y + PITCH.h / 2 };
}

function ownGoal(team) {
  const gx = team === 0 ? PITCH.x : PITCH.x + PITCH.w;
  return { x: gx, y: PITCH.y + PITCH.h / 2 };
}

// One AI decision tick for player `p`. `G` carries ball, teams, difficulty.
export function aiTick(p, G, dt) {
  const ball = G.ball;
  const diff = G.difficulty;
  const slot = FORMATION[p.slot];
  const myGoal = ownGoal(p.team);
  const atkGoal = goalTarget(p.team);
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const dBall = dist(p.x, p.y, ball.x, ball.y);
  const tired = p.stamina < 25 ? 0.78 : 1;
  const top = PHYSICS.playerMax * diff.aiSpeed * tired;

  // --- Keeper: hold the line, shuffle with the ball, dive at fast shots.
  if (slot.role === 'GK') {
    const incoming = ballSpeed > 420 && ((p.team === 0 && ball.vx < -80) || (p.team === 1 && ball.vx > 80));
    const guardX = myGoal.x + (p.team === 0 ? 26 : -26);
    const guardY = clamp(ball.y, PITCH.y + PITCH.h / 2 - GOAL_HALF + 14, PITCH.y + PITCH.h / 2 + GOAL_HALF - 14);
    if (incoming && dBall < 340) {
      // Dive: sprint at the ball's near-future position.
      const t = clamp(dBall / Math.max(ballSpeed, 1), 0, 0.5);
      steerPlayer(p, ball.x + ball.vx * t, ball.y + ball.vy * t, top * 1.35, dt);
    } else {
      steerPlayer(p, guardX, guardY, top * 0.7, dt);
    }
    if (dBall < 24 && ball.z < 0.5) {
      // Smother it: clear upfield.
      const dir = p.team === 0 ? 1 : -1;
      kickBall(ball, dir, (Math.random() - 0.5) * 0.8, 460, 0.8);
      ball.lastTouch = p.team;
      G.stats.saves[p.team]++;
    }
    return;
  }

  const owner = G.possession;
  const myBall = owner === p.team;
  const loose = owner === -1;

  // --- I am the closest to the ball and my team does not have it: chase.
  const chaser = nearestPlayer(G.players, p.team, ball.x, ball.y);
  if (p === chaser && (!myBall || loose)) {
    const sprint = dBall > 90 && p.stamina > 30;
    if (sprint) p.stamina = Math.max(0, p.stamina - 26 * dt);
    steerPlayer(p, ball.x, ball.y, top * (sprint ? PHYSICS.sprintMult : 1), dt);
    if (dBall < 22 && ball.z < 0.5) {
      // Win it, then turn upfield at once.
      ball.lastTouch = p.team;
      G.possession = p.team;
      const dir = p.team === 0 ? 1 : -1;
      if (Math.random() < 0.5) kickBall(ball, dir, (Math.random() - 0.5) * 0.6, 300, 0.4);
    }
    return;
  }

  // --- My team has the ball: support runs and shooting.
  if (myBall) {
    const dGoal = dist(ball.x, ball.y, atkGoal.x, atkGoal.y);
    const iHaveIt = dBall < 30;
    if (iHaveIt && dGoal < 330 && Math.random() < diff.aiShoot * dt * 2.2) {
      // Shoot at a corner of the goal.
      const aimY = atkGoal.y + (Math.random() < 0.5 ? -1 : 1) * (GOAL_HALF - 16);
      const power = 620 + (1 - dGoal / 500) * 220;
      kickBall(ball, atkGoal.x - ball.x, aimY - ball.y, power, PHYSICS.shootLift * (0.7 + Math.random() * 0.7));
      ball.lastTouch = p.team;
      G.stats.shots[p.team]++;
      if (G.audio) G.audio.kick(1);
      p.stamina = Math.max(0, p.stamina - 6);
      return;
    }
    if (iHaveIt && dGoal < 520 && Math.random() < 0.55 * dt) {
      // Lay it off to a better-placed teammate.
      const target = bestPassTarget(G.players, p);
      if (target) {
        kickBall(ball, target.x - ball.x, target.y - ball.y, PHYSICS.passSpeed, 0.25);
        ball.lastTouch = p.team;
        G.stats.passes[p.team]++;
        if (G.audio) G.audio.pass();
        return;
      }
    }
    if (iHaveIt) {
      // Dribble upfield, away from the nearest opponent.
      const foe = nearestPlayer(G.players, 1 - p.team, ball.x, ball.y);
      let ax = atkGoal.x - ball.x; let ay = atkGoal.y - ball.y;
      if (foe && dist(foe.x, foe.y, ball.x, ball.y) < 70) {
        ax += (ball.x - foe.x) * 0.8; ay += (ball.y - foe.y) * 0.8;
      }
      steerPlayer(p, ball.x + ax * 0.4, ball.y + ay * 0.4, top * 0.85, dt);
      return;
    }
    // Off the ball: push into space ahead of the play.
    const shape = shapeTarget(p, ball.x, ball.y);
    const dir = p.team === 0 ? 1 : -1;
    steerPlayer(p, shape.x + dir * 70, shape.y, top * 0.8, dt);
    return;
  }

  // --- Opponent has the ball: mark the nearest attacker, stay goal-side.
  const foe = nearestPlayer(G.players, 1 - p.team, ball.x, ball.y);
  if (foe && p !== chaser) {
    const gx = myGoal.x; const gy = myGoal.y;
    const mx = foe.x + (gx - foe.x) * 0.22;
    const my = foe.y + (gy - foe.y) * 0.22;
    steerPlayer(p, mx, my, top * 0.85, dt);
    return;
  }

  // Loose ball, nobody's job: hold shape.
  const shape = shapeTarget(p, ball.x, ball.y);
  steerPlayer(p, shape.x, shape.y, top * 0.7, dt);
}
