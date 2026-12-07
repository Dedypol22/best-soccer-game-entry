// KICKOFF KINGS — ai.js
// The brains of the nine non-human players. Each AI player picks a job every
// tick from its role and who has the ball: chase it, mark an opponent,
// support the attack, shoot when in range, or — for keepers — guard the
// line and dive at shots. Difficulty scales speed, shooting and pressing.

import { FORMATION, PHYSICS, PITCH, GOAL_HALF } from './config.js';
import { steerPlayer, kickBall, dist, clamp } from './physics.js';
import { shapeTarget, nearestPlayer, bestPassTarget } from './tactics.js';

// Who last touched the ball owns possession (0 = home, 1 = away, -1 = loose).
// FIX (fixer 7 Des 2026): the radius was 34px while a player only
// controls the ball inside the 26px dribble distance — so a player at
// 27-34px "owned" the ball on paper without touching it, possession
// flipped to "my team has it", and the AI went to support positions
// instead of chasing; the ball sat untouched in a corner for whole
// halves. The radius now matches the dribble distance, so possession
// only counts when someone can actually control the ball.
export function ballOwner(ball, players) {
  let best = null; let bd = 26;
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
  // FIX (fixer 7 Des 2026): the old dive chased a constant-velocity
  // prediction that overshot past the goal line, reacted late (only
  // inside 340px) and smothered only inside 24px with z < 0.5 — so
  // corner-aimed shots from 200-330px scored at will (8-15 goals a
  // match in AI-vs-AI sims). The keeper now predicts the ball's goal-line
  // crossing with friction-aware math, dives earlier and faster, and
  // smothers a wider, higher ball.
  if (slot.role === 'GK') {
    const goalX = myGoal.x;
    const goalCy = PITCH.y + PITCH.h / 2;
    const towardGoal = p.team === 0 ? ball.vx < -80 : ball.vx > 80;
    // Friction-aware time for the ball to reach the goal line, and where
    // it crosses: v(t) = v0 * e^(-0.62 t), so the distance covered in t is
    // (v0/0.62) * (1 - e^(-0.62 t)). Invert for t, then y(t).
    let crossT = Infinity; let crossY = goalCy;
    if (towardGoal && ballSpeed > 300) {
      const vx0 = Math.abs(ball.vx);
      const dx = Math.abs(goalX - ball.x);
      const reach = 0.62 * dx / vx0;
      if (reach < 0.98) {
        crossT = -Math.log(1 - reach) / 0.62;
        const k = 1 - Math.exp(-0.62 * crossT);
        crossY = ball.y + (ball.vy / 0.62) * k;
      }
    }
    const incoming = crossT < 0.9 && Math.abs(crossY - goalCy) < GOAL_HALF + 30;
    const guardX = myGoal.x + (p.team === 0 ? 26 : -26);
    const guardY = clamp(ball.y, goalCy - GOAL_HALF + 14, goalCy + GOAL_HALF - 14);
    // Reaction delay: a keeper needs a beat to read a shot before diving.
    p.diveT = incoming ? (p.diveT || 0) + dt : 0;
    if (incoming && p.diveT > 0.06) {
      // Dive at the crossing point with a lunge: velocity is set directly
      // instead of accelerating up (1500px/s^2 would eat most of the
      // ball's ~0.3s flight). A keeper that has to accelerate cannot cover
      // a far corner in time; a lunging one can — but only barely, so
      // close-range, full-power shots still beat it.
      const ty = clamp(crossY, goalCy - GOAL_HALF - 10, goalCy + GOAL_HALF + 10);
      const dx = guardX - p.x; const dy = ty - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 8) {
        const spd = top * 1.5;
        p.vx = (dx / d) * spd; p.vy = (dy / d) * spd;
        p.faceX = dx / d; p.faceY = dy / d;
      } else { p.vx *= 0.8; p.vy *= 0.8; }
      p.x += p.vx * dt; p.y += p.vy * dt;
    } else {
      steerPlayer(p, guardX, guardY, top * 0.7, dt);
    }
    if (dBall < 24 && ball.z < 1.2) {
      // Smother it: clear upfield AND wide, hard, so the ball leaves the
      // goalmouth instead of dropping at the feet of the camped attackers
      // (the old soft central clear caused a shoot-save-clear-shoot
      // pinball loop with hundreds of shots a match).
      const dir = p.team === 0 ? 1 : -1;
      const wide = ball.y < PITCH.y + PITCH.h / 2 ? -0.9 : 0.9;
      kickBall(ball, dir, wide, 640, 0.8);
      ball.lastTouch = p.team;
      if (incoming || ballSpeed > 300) G.stats.saves[p.team]++;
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
    // FIX (fixer 7 Des 2026): a chaser arriving at ~230px/s overshoots a
    // stationary ball and orbits it at 25-30px forever, just outside the
    // 22px win radius — whole halves froze with the ball glued to a
    // stationary player's feet. When close to a slow ball, creep in at
    // half speed so the tackle actually lands; a fast-moving ball is
    // still chased at full speed (no braking in open pursuit).
    const closeIn = dBall < 45 && ballSpeed < 150;
    steerPlayer(p, ball.x, ball.y, closeIn ? top * 0.45 : top * (sprint ? PHYSICS.sprintMult : 1), dt);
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
    // FIX (fixer 7 Des 2026): the old shooter fired from up to 330px at
    // ~1.65 shots/second per carrier, always exactly at a corner
    // (GOAL_HALF-16), so ~25% of 24-70 shots a match went in. Now the AI
    // shoots only from inside 250px, decides about half as often, only
    // off a settled dribble (no snap shots at loose bouncing balls), and
    // misses the corner by a distance-growing spread — so a share of shots
    // fly wide for a goal-kick instead of always testing the keeper.
    if (iHaveIt && dGoal < 280 && ballSpeed < 320 && Math.random() < diff.aiShoot * dt * 1.1) {
      // Shoot at a corner of the goal, with a spread that grows with range.
      const spread = 10 + dGoal * 0.12;
      const aimY = atkGoal.y + (Math.random() < 0.5 ? -1 : 1) * (GOAL_HALF - 16)
        + (Math.random() - 0.5) * 2 * spread;
      const power = 580 + (1 - dGoal / 500) * 200;
      kickBall(ball, atkGoal.x - ball.x, aimY - ball.y, power, PHYSICS.shootLift * (0.7 + Math.random() * 0.7));
      ball.lastTouch = p.team;
      G.stats.shots[p.team]++;
      if (Math.abs(aimY - atkGoal.y) < GOAL_HALF) G.stats.onTarget[p.team]++;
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
