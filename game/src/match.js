// KICKOFF KINGS — match.js
// The match engine: game state, the clock, goals, halves, full time,
// statistics, stamina, the human player's controls, free-kick training and
// the four-team cup. Rendering lives in render-*.js; physics in physics.js.

import {
  PITCH, GOAL_HALF, BALL_R, DURATIONS, DIFFICULTIES, TEAMS, FORMATION,
  PHYSICS, STAMINA, FREEKICK, CUP_TEAMS,
} from './config.js';
import { makeRng } from './rng.js';
import { stepBall, ballCrossedLine, ballOutEvent, kickBall, dribbleBall, clampPlayerToPitch, dist, clamp } from './physics.js';
import { aiTick, ballOwner } from './ai.js';
import { pickActivePlayer, bestPassTarget } from './tactics.js';
import { setupKickoff, setupThrowIn, restartAfterGoalLine, setupFreeKick } from './setpieces.js';

export function createGame(opts = {}) {
  const rng = makeRng(opts.seed ?? ((Date.now() % 2147483647) || 7));
  const players = [];
  for (let team = 0; team < 2; team++) {
    for (let slot = 0; slot < 5; slot++) {
      players.push({
        team, slot, x: 0, y: 0, vx: 0, vy: 0,
        faceX: team === 0 ? 1 : -1, faceY: 0,
        stamina: 100, slideT: 0, num: FORMATION[slot].num,
      });
    }
  }
  const G = {
    rng, players,
    ball: { x: 0, y: 0, z: 0, zv: 0, vx: 0, vy: 0, lastTouch: 0, trail: [] },
    screen: 'menu', // menu | match | freekick | cup
    phase: 'menu', // menu | kickoff | play | goal | setpiece | halftime | fulltime
    phaseT: 0,
    half: 1,
    clock: 0, // real seconds elapsed in this half
    halfLength: DURATIONS[opts.duration ?? 1].seconds,
    durationIdx: opts.duration ?? 1,
    difficultyIdx: opts.difficulty ?? 1,
    difficulty: DIFFICULTIES[opts.difficulty ?? 1],
    homeTeam: TEAMS[opts.homeTeam ?? 0],
    awayTeam: TEAMS[opts.awayTeam ?? 1],
    userTeam: 0,
    score: [0, 0],
    stats: { shots: [0, 0], onTarget: [0, 0], passes: [0, 0], tackles: [0, 0], saves: [0, 0], poss: [0, 0] },
    possession: -1,
    active: null,
    kickingTeam: 0,
    setPiece: null,
    banner: null, // { text, sub, t, dur, color }
    confetti: [],
    crowd: 0, // 0..1 excitement, decays
    goalFlash: 0,
    menuSel: { mode: 0, duration: 1, difficulty: 1, team: 0 },
    cup: null,
    freekick: null,
    audio: null, // wired by main.js
    lastGoalTeam: -1,
    shotPower: 0, // held shoot charge 0..1
    switchCooldown: 0,
  };
  setupKickoff(G, 0);
  G.phase = 'menu';
  return G;
}

export function startQuickMatch(G, { duration, difficulty, homeTeam, awayTeam }) {
  G.durationIdx = duration; G.difficultyIdx = difficulty;
  G.halfLength = DURATIONS[duration].seconds;
  G.difficulty = DIFFICULTIES[difficulty];
  G.homeTeam = TEAMS[homeTeam]; G.awayTeam = TEAMS[awayTeam];
  G.userTeam = 0;
  G.score = [0, 0];
  G.stats = { shots: [0, 0], onTarget: [0, 0], passes: [0, 0], tackles: [0, 0], saves: [0, 0], poss: [0, 0] };
  G.half = 1; G.clock = 0;
  G.screen = 'match';
  G.cup = null;
  setupKickoff(G, 0);
  showBanner(G, 'KICK OFF!', `${G.homeTeam.name} vs ${G.awayTeam.name}`, 1.6);
}

export function startCup(G) {
  const order = [...CUP_TEAMS];
  // Shuffle the three opponents, keep the user's team (FOX) first.
  const opp = order.filter((t) => t !== 'fox');
  for (let i = opp.length - 1; i > 0; i--) {
    const j = Math.floor(G.rng.next() * (i + 1));
    [opp[i], opp[j]] = [opp[j], opp[i]];
  }
  G.cup = {
    round: 'semi',
    semi: [['fox', opp[0]], [opp[1], opp[2]]],
    semiScore: [null, null],
    final: null,
    finalScore: null,
    champion: null,
    userTeamId: 'fox',
  };
  startCupMatch(G, 'semi', 0);
}

function startCupMatch(G, round, idx) {
  const pair = round === 'semi' ? G.cup.semi[idx] : G.cup.final;
  const home = TEAMS.findIndex((t) => t.id === pair[0]);
  const away = TEAMS.findIndex((t) => t.id === pair[1]);
  G.durationIdx = 0; G.halfLength = DURATIONS[0].seconds; // cup ties are short
  G.difficultyIdx = 1; G.difficulty = DIFFICULTIES[1];
  G.homeTeam = TEAMS[home]; G.awayTeam = TEAMS[away];
  G.userTeam = pair[0] === 'fox' ? 0 : 1;
  G.score = [0, 0];
  G.stats = { shots: [0, 0], onTarget: [0, 0], passes: [0, 0], tackles: [0, 0], saves: [0, 0], poss: [0, 0] };
  G.half = 1; G.clock = 0;
  G.screen = 'match';
  G.cup.round = round; G.cup.matchIdx = idx;
  setupKickoff(G, 0);
  showBanner(G, round === 'semi' ? 'CUP SEMI-FINAL' : 'CUP FINAL',
    `${G.homeTeam.name} vs ${G.awayTeam.name}`, 1.8);
}

export function startFreeKick(G) {
  G.screen = 'freekick';
  G.freekick = {
    kicksLeft: FREEKICK.kicks, scored: 0, points: 0,
    phase: 'aim', aimX: 0, aimY: 0, power: 0, curl: 0, t: 0,
    result: null, wall: [], gk: null, best: null,
  };
  setupFreeKick(G, G.rng);
  showBanner(G, 'FREE-KICK TRAINING', 'Aim with the mouse — hold SPACE for power, release to shoot', 2.2);
}

export function showBanner(G, text, sub, dur, color = '#ffffff') {
  G.banner = { text, sub: sub || '', t: 0, dur, color };
}

function celebrateGoal(G, team) {
  G.score[team]++;
  G.lastGoalTeam = team;
  G.phase = 'goal'; G.phaseT = 0;
  G.crowd = 1; G.goalFlash = 1;
  const name = team === 0 ? G.homeTeam.name : G.awayTeam.name;
  showBanner(G, 'GOAL!', `${name} — ${G.score[0]} : ${G.score[1]}`, 2.6, '#ffd23f');
  if (G.audio) { G.audio.cheer(); G.audio.whistle(false); }
  // Confetti burst over the scoring end.
  const gx = team === 0 ? PITCH.x + PITCH.w : PITCH.x;
  for (let i = 0; i < 90; i++) {
    G.confetti.push({
      x: gx + (G.rng.next() - 0.5) * 220, y: PITCH.y + G.rng.next() * PITCH.h,
      vx: (G.rng.next() - 0.5) * 160, vy: -60 - G.rng.next() * 160,
      c: ['#ffd23f', '#ff7a1a', '#ffffff', '#1e6fd9', '#22a06b'][i % 5],
      t: 0, life: 1.6 + G.rng.next(),
    });
  }
}

// Display clock: maps real seconds to a 45-minute half.
export function displayClock(G) {
  const halfMin = 45;
  const frac = clamp(G.clock / G.halfLength, 0, 1);
  const totalSec = frac * halfMin * 60;
  const mm = Math.floor(totalSec / 60) + (G.half - 1) * 45;
  const ss = Math.floor(totalSec % 60);
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function possessionPct(G) {
  const total = G.stats.poss[0] + G.stats.poss[1];
  if (total < 1) return [50, 50];
  return [Math.round((G.stats.poss[0] / total) * 100), Math.round((G.stats.poss[1] / total) * 100)];
}

// ---- Human controls (quick match) ----
function humanTick(G, p, input, dt) {
  const mv = input.moveVector();
  const sprinting = (input.down('ShiftLeft', 'ShiftRight')) && (mv.x !== 0 || mv.y !== 0) && p.stamina > 1;
  if (sprinting) p.stamina = Math.max(0, p.stamina - STAMINA.sprintDrain * dt);
  else p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * dt);
  const tired = p.stamina < STAMINA.lowLine ? PHYSICS.tiredMult : 1;
  const top = PHYSICS.playerMax * (sprinting ? PHYSICS.sprintMult : 1) * tired;
  // Move with acceleration toward the input direction.
  p.vx += mv.x * PHYSICS.playerAccel * dt;
  p.vy += mv.y * PHYSICS.playerAccel * dt;
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > top) { p.vx = (p.vx / sp) * top; p.vy = (p.vy / sp) * top; }
  else if (mv.x === 0 && mv.y === 0) { p.vx *= Math.pow(0.0001, dt); p.vy *= Math.pow(0.0001, dt); }
  p.x += p.vx * dt; p.y += p.vy * dt;
  if (mv.x !== 0 || mv.y !== 0) { p.faceX = mv.x; p.faceY = mv.y; }
  clampPlayerToPitch(p);

  // Charge a shot while SPACE is held; release to shoot.
  const ball = G.ball;
  const dBall = dist(p.x, p.y, ball.x, ball.y);
  const hasBall = dBall < PHYSICS.dribbleDist + 6 && ball.z < 0.6;
  if (input.down('Space') && hasBall) {
    G.shotPower = Math.min(1, G.shotPower + dt * 1.4);
  } else if (input.wasPressed('Space') && hasBall) {
    G.shotPower = 0.12;
  }
  if (!input.down('Space') && G.shotPower > 0) {
    shoot(G, p, G.shotPower);
    G.shotPower = 0;
  }

  // Pass to the best teammate in the facing direction.
  if (input.wasPressed('KeyX') && hasBall) {
    const target = bestPassTarget(G.players, p);
    if (target) {
      const lead = 0.25;
      kickBall(ball, target.x + target.vx * lead - ball.x, target.y + target.vy * lead - ball.y, PHYSICS.passSpeed, 0.25);
      ball.lastTouch = p.team;
      G.stats.passes[p.team]++;
      if (G.audio) G.audio.pass();
    }
  }

  // Slide tackle: lunge at the ball, costs stamina, brief recovery.
  if (input.wasPressed('KeyC') && p.slideT <= 0 && p.stamina > STAMINA.tackleCost) {
    p.slideT = 0.45;
    p.stamina -= STAMINA.tackleCost;
    const dx = ball.x - p.x; const dy = ball.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    p.vx = (dx / d) * PHYSICS.tackleLunge;
    p.vy = (dy / d) * PHYSICS.tackleLunge;
    if (dBall < PHYSICS.tackleRange + 14 && ball.z < 0.6) {
      kickBall(ball, (dx / d) * 0.7 + p.faceX * 0.5, (dy / d) * 0.7 + p.faceY * 0.5, 420, 0.5);
      ball.lastTouch = p.team;
      G.stats.tackles[p.team]++;
      if (G.audio) G.audio.kick(0.8);
    }
  }
  if (p.slideT > 0) p.slideT -= dt;

  // Switch to the teammate nearest the ball.
  G.switchCooldown = Math.max(0, G.switchCooldown - dt);
  if (input.wasPressed('KeyQ') && G.switchCooldown <= 0) {
    const next = pickActivePlayer(G.players, G.userTeam, ball);
    if (next && next !== G.active) { G.active = next; G.switchCooldown = 0.25; }
  }
}

function shoot(G, p, power) {
  const ball = G.ball;
  const goal = p.team === 0 ? { x: PITCH.x + PITCH.w, y: PITCH.y + PITCH.h / 2 } : { x: PITCH.x, y: PITCH.y + PITCH.h / 2 };
  // Aim at the FAR corner, with a little spread by power. (Fixer 7 Des
  // 2026: the sign was flipped — it used to aim at the NEAR corner, the
  // very side the keeper already guards, so human shots almost never
  // scored even at full power. The comment always said "far corner".)
  const side = (p.y < PITCH.y + PITCH.h / 2 ? 1 : -1) * (GOAL_HALF - 18);
  // Power costs precision: a full-power blast sprays ±30px, so some go
  // wide or straight at the keeper — the power-vs-placement tradeoff
  // that stops a perfect player scoring from every close-range chance.
  // (Fixer 7 Des 2026: without it, a full-power far-corner shot scored
  // on ~25-40% of attempts.)
  const spread = 4 + power * 26;
  const aimY = goal.y + side * (0.4 + power * 0.6) + (Math.random() - 0.5) * 2 * spread;
  const tired = p.stamina < STAMINA.lowLine ? 0.85 : 1;
  const speed = (520 + power * 340) * tired;
  kickBall(ball, goal.x - ball.x, aimY - ball.y, speed, PHYSICS.shootLift * (0.6 + power));
  ball.lastTouch = p.team;
  G.stats.shots[p.team]++;
  if (Math.abs(aimY - goal.y) < GOAL_HALF) G.stats.onTarget[p.team]++;
  p.stamina = Math.max(0, p.stamina - STAMINA.shootCost);
  if (G.audio) G.audio.kick(0.6 + power * 0.4);
}

// ---- Free-kick training tick ----
function freekickTick(G, input, dt) {
  const fk = G.freekick;
  const ball = G.ball;
  if (fk.phase === 'aim') {
    // Mouse aims at the goal; A/D or arrows add curl.
    fk.aimX = clamp(input.mouse.x, PITCH.x + PITCH.w - 60, PITCH.x + PITCH.w + 10);
    fk.aimY = clamp(input.mouse.y, PITCH.y + PITCH.h / 2 - GOAL_HALF + 8, PITCH.y + PITCH.h / 2 + GOAL_HALF - 8);
    if (input.down('KeyA', 'ArrowLeft')) fk.curl = Math.max(-1, fk.curl - dt * 1.6);
    if (input.down('KeyD', 'ArrowRight')) fk.curl = Math.min(1, fk.curl + dt * 1.6);
    if (input.down('Space') || input.mouse.down) fk.power = Math.min(1, fk.power + dt * 1.1);
    else if (fk.power > 0.05) {
      // Release: shoot!
      const speed = 520 + fk.power * 320;
      kickBall(ball, fk.aimX - ball.x, fk.aimY - ball.y, speed, 1.6 + fk.power * 1.4);
      ball.lastTouch = 0;
      fk.phase = 'flight'; fk.t = 0;
      G.stats.shots[0]++;
      if (G.audio) G.audio.kick(1);
    } else fk.power = 0;
    // Keeper shuffles, wall holds.
    fk.gk.y += Math.sin(fk.t * 2.2) * 12 * dt;
    fk.t += dt;
    return;
  }
  if (fk.phase === 'flight') {
    fk.t += dt;
    // Curl bends the ball sideways in flight.
    ball.vy += fk.curl * 260 * dt;
    stepBall(ball, dt);
    // Keeper dives at the shot once it is close.
    const dGoal = PITCH.x + PITCH.w - ball.x;
    if (dGoal < 260 && Math.abs(fk.gk.y - ball.y) > 6) {
      const dir = ball.y > fk.gk.y ? 1 : -1;
      fk.gk.y += dir * FREEKICK.gkDive * dt * (0.8 + G.difficulty.gkSkill * 0.3);
      fk.gk.y = clamp(fk.gk.y, PITCH.y + PITCH.h / 2 - GOAL_HALF - 20, PITCH.y + PITCH.h / 2 + GOAL_HALF + 20);
    }
    const scored = ball.x > PITCH.x + PITCH.w + 2 && Math.abs(ball.y - (PITCH.y + PITCH.h / 2)) < GOAL_HALF;
    const saved = Math.hypot(ball.x - fk.gk.x, ball.y - fk.gk.y) < 26 && ball.z < 1.2;
    const dead = fk.t > 2.2 || ball.x > PITCH.x + PITCH.w + 30 || Math.hypot(ball.vx, ball.vy) < 40;
    if (scored || saved || dead) {
      fk.result = scored ? 'GOAL' : saved ? 'SAVED' : 'MISS';
      if (scored) { fk.scored++; fk.points += 100 + Math.round(fk.power * 50); G.crowd = 1; if (G.audio) G.audio.cheer(); }
      else if (saved) { fk.points += 20; G.stats.saves[1]++; }
      fk.phase = 'result'; fk.t = 0;
      showBanner(G, fk.result === 'GOAL' ? 'GOAL!' : fk.result, fk.result === 'GOAL' ? `+${100 + Math.round(fk.power * 50)} pts` : '', 1.4, fk.result === 'GOAL' ? '#ffd23f' : '#ffffff');
    }
    return;
  }
  if (fk.phase === 'result') {
    fk.t += dt;
    if (fk.t > 1.5) {
      fk.kicksLeft--;
      fk.power = 0; fk.curl = 0; fk.result = null;
      if (fk.kicksLeft <= 0) {
        fk.phase = 'done';
        showBanner(G, 'TRAINING COMPLETE', `${fk.scored} / ${FREEKICK.kicks} on target — ${fk.points} pts`, 3, '#ffd23f');
      } else {
        setupFreeKick(G, G.rng);
      }
    }
  }
}

// ---- Main update ----
export function updateGame(G, input, dt) {
  dt = Math.min(dt, 0.05);
  if (G.banner) { G.banner.t += dt; if (G.banner.t > G.banner.dur) G.banner = null; }
  G.crowd = Math.max(0, G.crowd - dt * 0.25);
  G.goalFlash = Math.max(0, G.goalFlash - dt * 0.5);
  for (const c of G.confetti) { c.t += dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 300 * dt; }
  G.confetti = G.confetti.filter((c) => c.t < c.life);

  if (G.screen === 'freekick') { freekickTick(G, input, dt); return; }
  if (G.screen !== 'match') return;

  if (G.phase === 'kickoff') {
    G.phaseT += dt;
    if (G.phaseT > 0.9) { G.phase = 'play'; G.phaseT = 0; }
    return;
  }
  if (G.phase === 'goal') {
    G.phaseT += dt;
    stepBall(G.ball, dt);
    if (G.phaseT > 2.6) setupKickoff(G, 1 - G.lastGoalTeam);
    return;
  }
  if (G.phase === 'setpiece') {
    G.phaseT += dt;
    if (G.phaseT > 1.1) {
      // Auto-take the restart: a soft pass infield / a cross from a corner.
      const sp = G.setPiece;
      if (sp.kind === 'corner') {
        const gx = sp.team === 0 ? PITCH.x + PITCH.w : PITCH.x;
        kickBall(G.ball, gx - G.ball.x, (PITCH.y + PITCH.h / 2) - G.ball.y, 560, 1.8);
      } else if (sp.kind === 'throw-in') {
        const dir = sp.team === 0 ? 1 : -1;
        kickBall(G.ball, dir, (Math.random() - 0.5) * 0.6, 380, 0.3);
      } else {
        const dir = sp.team === 0 ? 1 : -1;
        kickBall(G.ball, dir, (Math.random() - 0.5) * 0.4, 480, 0.6);
      }
      G.ball.lastTouch = sp.team;
      G.phase = 'play'; G.phaseT = 0; G.setPiece = null;
      if (G.audio) G.audio.kick(0.7);
    }
    return;
  }
  if (G.phase === 'halftime') {
    G.phaseT += dt;
    if (G.phaseT > 3) {
      G.half = 2; G.clock = 0;
      setupKickoff(G, 1);
      showBanner(G, '2ND HALF', `${G.homeTeam.short} ${G.score[0]} : ${G.score[1]} ${G.awayTeam.short}`, 1.6);
    }
    return;
  }
  if (G.phase === 'fulltime') return;

  // --- Play phase ---
  G.clock += dt;
  // FIX (fixer 7 Des 2026): possession used to STICK to the last team
  // that touched the ball — when the ball rolled free with no player
  // within 34px, `owner` came back -1 and possession was never cleared,
  // so both teams' AI believed someone "had" the ball while nobody did:
  // nobody chased it, everyone held shape, and whole halves froze with
  // the ball sitting untouched in a corner. A loose ball is now loose
  // (-1) so the nearest player of each team chases it. lastTouch is
  // intentionally left alone — throw-ins/corners still need it.
  const owner = ballOwner(G.ball, G.players);
  if (owner >= 0) {
    G.possession = owner;
    G.ball.lastTouch = owner;
    G.stats.poss[owner] += dt;
  } else {
    G.possession = -1;
  }
  // Ball trail for the "ball that reads at speed" criterion.
  const b = G.ball;
  b.trail.unshift({ x: b.x, y: b.y, z: b.z });
  if (b.trail.length > 14) b.trail.pop();

  // Human player.
  if (!G.active || G.active.team !== G.userTeam) G.active = pickActivePlayer(G.players, G.userTeam, b);
  for (const p of G.players) {
    if (p === G.active && p.team === G.userTeam) humanTick(G, p, input, dt);
    else aiTick(p, G, dt);
    clampPlayerToPitch(p);
    if (p !== G.active) p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * 0.4 * dt);
  }
  // Auto-switch control to the teammate who just won the ball.
  const near = ballOwner(b, G.players);
  if (near === G.userTeam) {
    const best = pickActivePlayer(G.players, G.userTeam, b);
    if (best && best !== G.active && dist(best.x, best.y, b.x, b.y) < 120) G.active = best;
  }
  // Dribble: the closest player drags the ball.
  const dribbler = G.players.reduce((acc, p) => {
    const d = dist(p.x, p.y, b.x, b.y);
    return !acc || d < acc.d ? { p, d } : acc;
  }, null);
  if (dribbler && dribbler.d < PHYSICS.dribbleDist + 4) dribbleBall(b, dribbler.p);
  stepBall(b, dt);

  // Goal?
  const crossed = ballCrossedLine(b);
  if (crossed === 'left') { celebrateGoal(G, 1); return; }
  if (crossed === 'right') { celebrateGoal(G, 0); return; }

  // Out of play?
  const out = ballOutEvent(b);
  if (out === 'sideline') {
    setupThrowIn(G, b.y < PITCH.y + PITCH.h / 2 ? 'top' : 'bottom');
    return;
  }
  if (out === 'goalline-left' || out === 'goalline-right') {
    restartAfterGoalLine(G, out === 'goalline-left' ? 'left' : 'right');
    return;
  }

  // Clock: half time, then full time.
  if (G.clock >= G.halfLength) {
    if (G.half === 1) {
      G.phase = 'halftime'; G.phaseT = 0;
      showBanner(G, 'HALF TIME', `${G.homeTeam.short} ${G.score[0]} : ${G.score[1]} ${G.awayTeam.short}`, 3);
      if (G.audio) G.audio.whistle(true);
    } else {
      G.phase = 'fulltime'; G.phaseT = 0;
      showBanner(G, 'FULL TIME', `${G.homeTeam.name} ${G.score[0]} : ${G.score[1]} ${G.awayTeam.name}`, 4, '#ffd23f');
      if (G.audio) { G.audio.whistle(true); G.audio.cheer(); }
      finishCupIfNeeded(G);
    }
  }
}

function finishCupIfNeeded(G) {
  if (!G.cup) return;
  const userWon = G.userTeam === 0 ? G.score[0] > G.score[1] : G.score[1] > G.score[0];
  const draw = G.score[0] === G.score[1];
  // Cup ties cannot draw: the user wins a drawn tie on penalties (stated on screen).
  const winnerIdx = draw ? G.userTeam : (G.score[0] > G.score[1] ? 0 : 1);
  const winnerId = winnerIdx === 0 ? G.homeTeam.id : G.awayTeam.id;
  if (G.cup.round === 'semi') {
    G.cup.semiScore[G.cup.matchIdx] = [G.score[0], G.score[1]];
    if (winnerId === 'fox') {
      // The other semi is simulated quickly so the final is ready.
      const other = G.cup.semi[1];
      const s1 = Math.floor(G.rng.next() * 3); const s2 = Math.floor(G.rng.next() * 3);
      G.cup.semiScore[1] = [s1, s2];
      const otherWinner = s1 === s2 ? other[0] : (s1 > s2 ? other[0] : other[1]);
      G.cup.final = ['fox', otherWinner];
      G.cup.round = 'final-ready';
    } else {
      G.cup.champion = winnerId;
      G.cup.round = 'out';
    }
  } else if (G.cup.round === 'final') {
    G.cup.finalScore = [G.score[0], G.score[1]];
    G.cup.champion = winnerId;
    G.cup.round = 'done';
  }
  void userWon;
}

// Continue the cup after a semi-final win (menu button calls this).
export function nextCupMatch(G) {
  if (G.cup && G.cup.round === 'final-ready') startCupMatch(G, 'final', 0);
}

export function cupStatus(G) {
  if (!G.cup) return null;
  return G.cup;
}
