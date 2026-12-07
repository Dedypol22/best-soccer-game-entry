// KICKOFF KINGS — main.js
// Wiring: canvas + input + audio + match engine + renderers, one
// requestAnimationFrame loop. Menu clicks are routed here (the buttons are
// drawn by render-hud.js and hit-tested against G.uiButtons). The ?shot=
// query freezes a deterministic scene for screenshots. A small test hook,
// window.__soccerTest, lets a verifier drive the clock and read the state
// without touching normal gameplay or anything on screen.

import { CANVAS_W, CANVAS_H, TEAMS } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createGame, updateGame, startQuickMatch, startCup, startFreeKick, nextCupMatch, cupStatus } from './match.js';
import { drawPitch } from './render-pitch.js';
import { drawBallTrail, drawPlayers, drawFreeKickFigures, drawConfetti } from './render-players.js';
import { drawScoreboard, drawBanner, drawControlsHint, drawMenu, drawCupBracket, drawFreeKickHud, drawFullTime, drawShotMeter } from './render-hud.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;

const input = createInput(canvas);
const audio = createAudio();
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shot = params.get('shot');

const G = createGame({ seed });
G.audio = audio;
G.mouse = input.mouse;
G.uiButtons = [];

if (shot) applyShot(G, shot, seed);

let last = performance.now();
let time = 0;

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  time += dt;
  tick(dt, true);
  requestAnimationFrame(frame);
}

function tick(dt, render) {
  handleGlobalKeys();
  handleClicks();
  updateGame(G, input, dt);
  if (render) draw();
  input.endFrame();
}

function handleGlobalKeys() {
  if (input.wasPressed('KeyM')) {
    const muted = audio.toggleMute();
    document.getElementById('mute-state').textContent = muted ? 'Muted (M)' : 'Sound on (M)';
  }
  if (input.wasPressed('Escape')) {
    if (G.screen === 'match' || G.screen === 'freekick') {
      G.screen = 'menu';
      G.phase = 'menu';
      G.freekick = null;
      audio.stopCheerLoop();
    }
  }
  // Menu keyboard shortcuts: 1/2/3 pick a mode, Enter plays.
  if (G.screen === 'menu' && !shot) {
    if (input.wasPressed('Digit1')) G.menuSel.mode = 0;
    if (input.wasPressed('Digit2')) G.menuSel.mode = 1;
    if (input.wasPressed('Digit3')) G.menuSel.mode = 2;
    if (input.wasPressed('Enter')) playSelected();
  }
}

function playSelected() {
  const sel = G.menuSel;
  audio.unlock();
  audio.click();
  if (sel.mode === 0) {
    startQuickMatch(G, {
      duration: sel.duration, difficulty: sel.difficulty,
      homeTeam: sel.team, awayTeam: 1 - sel.team,
    });
  } else if (sel.mode === 1) {
    startFreeKick(G);
  } else {
    startCup(G);
  }
}

function handleClicks() {
  const click = input.consumeClick();
  if (!click) return;
  audio.unlock();
  // Free-kick "done" screen and full-time screen buttons are in uiButtons too.
  for (const b of G.uiButtons) {
    if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
      audio.click();
      menuAction(b.id);
      return;
    }
  }
}

function menuAction(id) {
  const sel = G.menuSel;
  if (id === 'play') { playSelected(); return; }
  if (id.startsWith('mode-')) { sel.mode = Number(id.slice(5)); return; }
  if (id.startsWith('dur-')) { sel.duration = Number(id.slice(4)); return; }
  if (id.startsWith('diff-')) { sel.difficulty = Number(id.slice(5)); return; }
  if (id.startsWith('team-')) { sel.team = Number(id.slice(5)); return; }
  if (id === 'cup-continue') {
    const cup = cupStatus(G);
    if (!cup) return;
    if (cup.round === 'final-ready') nextCupMatch(G);
    else if (cup.champion) { G.screen = 'menu'; G.phase = 'menu'; G.cup = null; }
    return;
  }
  if (id === 'ft-rematch') {
    startQuickMatch(G, {
      duration: G.durationIdx, difficulty: G.difficultyIdx,
      homeTeam: TEAMS.indexOf(G.homeTeam), awayTeam: TEAMS.indexOf(G.awayTeam),
    });
    return;
  }
  if (id === 'ft-menu') {
    G.screen = 'menu'; G.phase = 'menu';
    if (G.cup && (G.cup.round === 'final-ready' || G.cup.champion)) { /* bracket stays reachable via menu */ }
    else G.cup = null;
    return;
  }
  if (id === 'fk-again') { startFreeKick(G); return; }
  if (id === 'fk-menu') { G.screen = 'menu'; G.phase = 'menu'; G.freekick = null; return; }
}

function draw() {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawPitch(ctx, G, time);
  if (G.screen === 'menu') {
    // Kickoff shape idles behind the menu.
    drawPlayers(ctx, G);
    drawMenu(ctx, G);
    if (G.cup) drawCupBracket(ctx, G);
    return;
  }
  if (G.screen === 'freekick') {
    drawBallTrail(ctx, G);
    drawPlayers(ctx, G);
    drawFreeKickFigures(ctx, G);
    drawFreeKickHud(ctx, G);
    drawBanner(ctx, G);
    return;
  }
  // Match screen.
  drawBallTrail(ctx, G);
  drawPlayers(ctx, G);
  drawConfetti(ctx, G);
  drawScoreboard(ctx, G);
  drawShotMeter(ctx, G);
  drawBanner(ctx, G);
  drawControlsHint(ctx, G);
  if (G.phase === 'fulltime') drawFullTime(ctx, G);
}

// ---- Test hook (verifiers only; invisible, no effect on gameplay) ----
// getState() reads the live state; fastForward(seconds) advances the clock
// and runs AI/physics ticks without rendering, so a whole match can be
// played to full time headlessly.
window.__soccerTest = {
  getState() {
    return {
      screen: G.screen,
      clock: Math.round(G.clock * 100) / 100,
      half: G.half,
      scoreHome: G.score[0],
      scoreAway: G.score[1],
      phase: G.phase,
    };
  },
  fastForward(seconds) {
    const step = 1 / 60;
    let left = seconds;
    while (left > 0) {
      const dt = Math.min(step, left);
      tick(dt, false);
      left -= dt;
      if (G.phase === 'fulltime') break;
    }
    return this.getState();
  },
};

if (shot) {
  // Frozen scene: draw once, no loop, so the screenshot is deterministic.
  draw();
} else {
  requestAnimationFrame(frame);
}
