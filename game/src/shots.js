// KICKOFF KINGS — shots.js
// Deterministic screenshot scenes (?shot=cover|goal|menu|fulltime&seed=7).
// Each builds a real game state through the same code the live game uses —
// no pasted images, no staged canvas drawing — then freezes it so the
// finisher's headless browser captures exactly this frame.

import { PITCH, GOAL_HALF } from './config.js';
import { makeRng } from './rng.js';
import { startQuickMatch, showBanner } from './match.js';
import { placeKickoff } from './tactics.js';

function scatterPlayers(G, rng, attackRight) {
  // A believable mid-attack shape: home team pushing the right goal.
  const spots = attackRight
    ? [
        [0.10, 0.50], [0.30, 0.22], [0.30, 0.78], [0.55, 0.30], [0.62, 0.62],
        [0.90, 0.50], [0.72, 0.20], [0.72, 0.80], [0.52, 0.55], [0.42, 0.38],
      ]
    : [
        [0.90, 0.50], [0.70, 0.22], [0.70, 0.78], [0.45, 0.30], [0.38, 0.62],
        [0.10, 0.50], [0.28, 0.20], [0.28, 0.80], [0.48, 0.55], [0.58, 0.38],
      ];
  G.players.forEach((p, i) => {
    const s = spots[i];
    p.x = PITCH.x + s[0] * PITCH.w + rng.range(-14, 14);
    p.y = PITCH.y + s[1] * PITCH.h + rng.range(-12, 12);
    p.vx = rng.range(-40, 40); p.vy = rng.range(-30, 30);
    p.faceX = p.team === 0 ? 1 : -1; p.faceY = 0;
    p.stamina = 55 + rng.range(0, 45);
  });
  // Active player: the home forward with the ball at his feet.
  const fw = G.players.find((p) => p.team === 0 && p.slot === 4);
  G.active = fw;
  G.ball.x = fw.x + 24; G.ball.y = fw.y + 8;
  G.ball.vx = 260; G.ball.vy = 40;
  G.ball.z = 0.4; G.ball.zv = 0.6;
  G.ball.trail = [];
  for (let i = 1; i <= 10; i++) {
    G.ball.trail.push({ x: G.ball.x - i * 14, y: G.ball.y - i * 4, z: 0 });
  }
}

function placeCoverAttack(G, rng) {
  // Final-third attack on the right goal: a through-ball in flight to the
  // FOX striker, a defender closing him, the keeper set to dive, and a
  // support run from deep. Spots are pitch fractions, in player order:
  // [home GK, DF, DF, MF, FW, away GK, DF, DF, MF, FW].
  const spots = [
    [0.07, 0.50], [0.28, 0.22], [0.32, 0.78], [0.60, 0.58], [0.80, 0.44],
    [0.955, 0.52], [0.84, 0.52], [0.70, 0.28], [0.55, 0.34], [0.46, 0.62],
  ];
  const stamina = [92, 74, 68, 78, 62, 90, 55, 81, 70, 64];
  G.players.forEach((p, i) => {
    const s = spots[i];
    p.x = PITCH.x + s[0] * PITCH.w + rng.range(-8, 8);
    p.y = PITCH.y + s[1] * PITCH.h + rng.range(-8, 8);
    p.stamina = stamina[i] + rng.range(-3, 3);
    p.faceX = p.team === 0 ? 1 : -1; p.faceY = 0;
    p.slideT = 0; p.vx = 0; p.vy = 0;
  });
  // Motion cues: attackers drive at goal, the closing defender sprints in.
  const setV = (team, slot, vx, vy) => {
    const p = G.players.find((q) => q.team === team && q.slot === slot);
    p.vx = vx; p.vy = vy;
  };
  setV(0, 4, 150, 40);   // striker bursting onto the pass
  setV(0, 3, 120, -30);  // passer following his ball
  setV(0, 2, 90, -50);   // support run from deep
  setV(1, 1, -170, -20); // defender closing the striker
  setV(1, 0, -60, 60);   // keeper set to dive across
  // Active player: the passer (gold ring); receiver: the striker.
  G.active = G.players.find((p) => p.team === 0 && p.slot === 3);
  const fw = G.players.find((p) => p.team === 0 && p.slot === 4);
  G.passReceiver = fw;
  // Through-ball in flight, rising, between passer and striker.
  const passer = G.active;
  G.ball.x = passer.x + (fw.x - passer.x) * 0.55;
  G.ball.y = passer.y + (fw.y - passer.y) * 0.55;
  G.ball.vx = 300; G.ball.vy = -70;
  G.ball.z = 1.3; G.ball.zv = 1.0;
  G.ball.trail = [];
  for (let i = 1; i <= 12; i++) {
    G.ball.trail.push({
      x: G.ball.x - i * 16, y: G.ball.y + i * 7,
      z: Math.max(0, 1.3 - i * 0.12),
    });
  }
  // Keeper diving: off his line, mid-dive ring.
  const gk = G.players.find((p) => p.team === 1 && p.slot === 0);
  gk.slideT = 0.5;
}

export function applyShot(G, name, seed) {
  const rng = makeRng(seed);
  G.rng = rng;
  if (name === 'menu') {
    // Menu over a dimmed pitch with players in kickoff shape behind it.
    startQuickMatch(G, { duration: 1, difficulty: 1, homeTeam: 0, awayTeam: 1 });
    placeKickoff(G.players, 0);
    G.ball.x = PITCH.x + PITCH.w / 2; G.ball.y = PITCH.y + PITCH.h / 2;
    G.screen = 'menu';
    G.phase = 'menu';
    G.banner = null;
    return;
  }
  if (name === 'fulltime') {
    startQuickMatch(G, { duration: 1, difficulty: 1, homeTeam: 0, awayTeam: 1 });
    G.score = [2, 1];
    G.stats = {
      shots: [14, 9], onTarget: [7, 4], passes: [86, 64],
      tackles: [11, 13], saves: [3, 5], poss: [312, 228],
    };
    G.half = 2; G.clock = G.halfLength;
    G.phase = 'fulltime';
    G.screen = 'match';
    G.banner = null;
    scatterPlayers(G, rng, true);
    return;
  }
  if (name === 'goal') {
    startQuickMatch(G, { duration: 1, difficulty: 1, homeTeam: 0, awayTeam: 1 });
    G.score = [1, 0];
    G.half = 1; G.clock = 0.52 * G.halfLength; // 23:24 on the display clock
    G.phase = 'goal'; G.phaseT = 0.4;
    G.screen = 'match';
    G.lastGoalTeam = 0;
    G.crowd = 1; G.goalFlash = 0.8;
    scatterPlayers(G, rng, true);
    // Ball arcing over the line inside the right goal, keeper beaten:
    // the shot rises (z ramps up along the trail from the shooter) and
    // its shadow stays on the grass, so the lob reads in one still frame.
    G.ball.x = PITCH.x + PITCH.w + 12;
    G.ball.y = PITCH.y + PITCH.h / 2 - 26;
    G.ball.vx = 320; G.ball.vy = -40;
    G.ball.z = 1.6; G.ball.zv = 1.2;
    G.ball.trail = [];
    for (let i = 1; i <= 12; i++) {
      G.ball.trail.push({
        x: G.ball.x - i * 18, y: G.ball.y + i * 7,
        z: Math.max(0, 1.6 - i * 0.14),
      });
    }
    // Keeper diving the wrong way, beaten by the lob.
    const gk = G.players.find((p) => p.team === 1 && p.slot === 0);
    gk.x = PITCH.x + PITCH.w - 52;
    gk.y = PITCH.y + PITCH.h / 2 + 58;
    gk.slideT = 0.5;
    for (let i = 0; i < 70; i++) {
      G.confetti.push({
        x: PITCH.x + PITCH.w - 160 + rng.range(-120, 120),
        y: PITCH.y + rng.range(0, PITCH.h),
        vx: rng.range(-80, 80), vy: rng.range(-180, -40),
        c: ['#ffd23f', '#ff7a1a', '#ffffff', '#1e6fd9'][i % 4],
        t: rng.range(0, 0.5), life: 2,
      });
    }
    showBanner(G, 'GOAL!', 'Kuala Foxes — 1 : 0', 2.6, '#ffd23f');
    G.banner.small = true; // small + high, so the goalmouth action stays visible
    return;
  }
  // Default: cover — a live attack on the right goal (v2: a through-ball
  // in flight to the striker, NOT a static kickoff — the KICK OFF! banner
  // is cleared so it no longer hides the centre of the pitch).
  startQuickMatch(G, { duration: 1, difficulty: 1, homeTeam: 0, awayTeam: 1 });
  G.score = [0, 0];
  G.half = 1; G.clock = 0.53 * G.halfLength; // 23:51 on the display clock
  G.phase = 'play'; G.phaseT = 0;
  G.screen = 'match';
  G.banner = null;
  G.crowd = 0.55;
  placeCoverAttack(G, rng);
}
