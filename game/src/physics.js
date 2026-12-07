// KICKOFF KINGS — physics.js
// Pure movement math: players accelerate toward a target velocity, the ball
// rolls with friction, bounces off the touchlines, and is kicked, passed
// or tackled through explicit impulses. No rendering or game rules here —
// match.js decides goals and set pieces from the positions this produces.

import { BALL_R, PITCH, GOAL_HALF, PHYSICS } from './config.js';

export function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }
export function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
export function len(x, y) { return Math.hypot(x, y); }

// Accelerate a player toward (tx,ty) direction at the given top speed.
export function steerPlayer(p, tx, ty, topSpeed, dt) {
  const dx = tx - p.x; const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.vx *= 0.8; p.vy *= 0.8; return; }
  const ax = (dx / d) * PHYSICS.playerAccel;
  const ay = (dy / d) * PHYSICS.playerAccel;
  p.vx += ax * dt; p.vy += ay * dt;
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > topSpeed) { p.vx = (p.vx / sp) * topSpeed; p.vy = (p.vy / sp) * topSpeed; }
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.faceX = dx / d; p.faceY = dy / d;
}

// Direct velocity control for the human player (WASD), with acceleration.
export function drivePlayer(p, mx, my, topSpeed, dt) {
  p.vx += mx * PHYSICS.playerAccel * dt;
  p.vy += my * PHYSICS.playerAccel * dt;
  const sp = Math.hypot(p.vx, p.vy);
  const cap = topSpeed;
  if (sp > cap) { p.vx = (p.vx / sp) * cap; p.vy = (p.vy / sp) * cap; }
  else if (mx === 0 && my === 0) { p.vx *= Math.pow(0.0001, dt); p.vy *= Math.pow(0.0001, dt); }
  p.x += p.vx * dt; p.y += p.vy * dt;
  if (mx !== 0 || my !== 0) { p.faceX = mx; p.faceY = my; }
}

export function clampPlayerToPitch(p) {
  p.x = clamp(p.x, PITCH.x + 14, PITCH.x + PITCH.w - 14);
  p.y = clamp(p.y, PITCH.y + 14, PITCH.y + PITCH.h - 14);
}

// Ball step: friction, movement, height (z) decay for lifted shots,
// bounce off the top/bottom touchlines. Goal lines are left open —
// match.js reads the crossing and awards a goal or a set piece.
export function stepBall(ball, dt) {
  const fr = Math.exp(-PHYSICS.ballFriction * dt);
  ball.vx *= fr; ball.vy *= fr;
  ball.x += ball.vx * dt; ball.y += ball.vy * dt;
  if (ball.z > 0) {
    ball.zv -= 9.5 * dt;
    ball.z += ball.zv * dt;
    if (ball.z <= 0) { ball.z = 0; ball.zv = 0; ball.vx *= 0.72; ball.vy *= 0.72; }
  }
  if (ball.y < PITCH.y + BALL_R) { ball.y = PITCH.y + BALL_R; ball.vy = Math.abs(ball.vy) * PHYSICS.ballBounce; }
  if (ball.y > PITCH.y + PITCH.h - BALL_R) { ball.y = PITCH.y + PITCH.h - BALL_R; ball.vy = -Math.abs(ball.vy) * PHYSICS.ballBounce; }
}

// Is the ball over a goal line inside the mouth? Returns 'left' | 'right' | null.
export function ballCrossedLine(ball) {
  const cy = PITCH.y + PITCH.h / 2;
  if (ball.x < PITCH.x - 4 && Math.abs(ball.y - cy) < GOAL_HALF) return 'left';
  if (ball.x > PITCH.x + PITCH.w + 4 && Math.abs(ball.y - cy) < GOAL_HALF) return 'right';
  return null;
}

// Is the ball out of play somewhere that is NOT a goal? Returns an event.
export function ballOutEvent(ball) {
  const cy = PITCH.y + PITCH.h / 2;
  if (ball.x < PITCH.x - 6) return Math.abs(ball.y - cy) < GOAL_HALF ? null : 'goalline-left';
  if (ball.x > PITCH.x + PITCH.w + 6) return Math.abs(ball.y - cy) < GOAL_HALF ? null : 'goalline-right';
  if (ball.y < PITCH.y - 6 || ball.y > PITCH.y + PITCH.h + 6) return 'sideline';
  return null;
}

// Kick the ball in a direction with a speed, optionally lifted (z velocity).
// Callers set ball.lastTouch themselves when they know who kicked it;
// match.js also refreshes it from the nearest player each tick.
export function kickBall(ball, dx, dy, speed, lift = 0) {
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.z = 0.01;
  ball.zv = lift;
}

// A dribbling player drags a slow, close ball along with them.
export function dribbleBall(ball, p) {
  const d = dist(ball.x, ball.y, p.x, p.y);
  const sp = Math.hypot(ball.vx, ball.vy);
  if (d < PHYSICS.dribbleDist && sp < 260 && ball.z < 0.6) {
    const tx = p.x + p.faceX * 20;
    const ty = p.y + p.faceY * 20;
    ball.x += (tx - ball.x) * 0.55;
    ball.y += (ty - ball.y) * 0.55;
    ball.vx = p.vx * 0.9; ball.vy = p.vy * 0.9;
    return true;
  }
  return false;
}
