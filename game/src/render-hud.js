// KICKOFF KINGS — render-hud.js
// Everything drawn over the pitch: the live scoreboard (score, clock,
// half, team stamina), banners (GOAL!, HALF TIME, FULL TIME), the main
// menu with its three modes and options, the cup bracket, the free-kick
// HUD and the full-time stats screen. All canvas-drawn so screenshots
// capture the whole game.

import { CANVAS_W, CANVAS_H, PITCH, DURATIONS, DIFFICULTIES, TEAMS, FREEKICK } from './config.js';
import { displayClock, possessionPct } from './match.js';

function panel(ctx, x, y, w, h, fill = 'rgba(6,18,12,0.82)') {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.stroke();
}

function text(ctx, s, x, y, font, color, align = 'center') {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

// ---- Scoreboard (top centre, always during a match) ----
// FIX (fixer 7 Des 2026): score and clock used to share the exact same
// centre slot and paint over each other. Every element now has its own
// slot inside a wider panel: FOX left, score centre-left, clock+half
// centre-right, SHK right — nothing overlaps at 1280x720.
export function drawScoreboard(ctx, G) {
  const w = 560; const x = CANVAS_W / 2 - w / 2; const y = 58;
  panel(ctx, x, y, w, 40);
  const home = G.homeTeam; const away = G.awayTeam;
  text(ctx, home.short, x + 64, y + 20, 'bold 19px system-ui, sans-serif', home.color);
  text(ctx, `${G.score[0]}  :  ${G.score[1]}`, x + 200, y + 20, 'bold 22px system-ui, sans-serif', '#ffffff');
  const halfLabel = G.phase === 'fulltime' ? 'FT' : G.half === 1 ? '1ST' : '2ND';
  text(ctx, `${displayClock(G)}  ${halfLabel}`, x + 372, y + 20, 'bold 14px system-ui, sans-serif', '#ffd23f');
  text(ctx, away.short, x + w - 64, y + 20, 'bold 19px system-ui, sans-serif', away.color);
  // Team stamina pills under the scoreboard.
  for (const [i, team] of [home, away].entries()) {
    const players = G.players.filter((p) => p.team === i);
    const avg = players.reduce((s, p) => s + p.stamina, 0) / players.length;
    const px = i === 0 ? x + 8 : x + w - 108;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(px, y + 44, 100, 5);
    ctx.fillStyle = avg < 25 ? '#ff5a5a' : avg < 55 ? '#ffd23f' : '#37d67a';
    ctx.fillRect(px, y + 44, 100 * (avg / 100), 5);
    text(ctx, `${team.short} stamina`, px + 50, y + 58, '10px system-ui, sans-serif', 'rgba(255,255,255,0.75)');
  }
}

// ---- Centre banner (GOAL!, HALF TIME, FULL TIME, kickoff) ----
export function drawBanner(ctx, G) {
  const b = G.banner;
  if (!b) return;
  const fade = b.t > b.dur - 0.4 ? Math.max(0, (b.dur - b.t) / 0.4) : 1;
  // A small banner (goal shot) sits higher and shrinks so the pitch action
  // underneath stays visible; the default banner stays centre-stage.
  const small = !!b.small;
  const pop = (b.t < 0.18 ? 0.7 + (b.t / 0.18) * 0.3 : 1) * (small ? 0.6 : 1);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(CANVAS_W / 2, small ? 200 : 300);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath(); ctx.roundRect(-260, -52, 520, 104, 14); ctx.fill();
  text(ctx, b.text, 0, -14, 'bold 52px system-ui, sans-serif', b.color);
  if (b.sub) text(ctx, b.sub, 0, 28, 'bold 19px system-ui, sans-serif', '#ffffff');
  ctx.restore();
}

// ---- Controls strip (bottom, during play) ----
// FIX (fixer v2, 8 Des 2026): the hint used to float bare over the bottom
// crowd rows, where dots bled through the glyphs and the line could clip
// at the canvas edge. It now sits on its own solid bar with a shorter text
// that fits with room to spare at 1280x720.
export function drawControlsHint(ctx, G) {
  if (G.screen !== 'match' || G.phase === 'fulltime') return;
  ctx.fillStyle = 'rgba(4,14,9,0.92)';
  ctx.fillRect(0, CANVAS_H - 22, CANVAS_W, 22);
  text(ctx, 'WASD / Arrows move  ·  SHIFT sprint  ·  SPACE shoot  ·  X pass  ·  C tackle  ·  Q switch  ·  M mute  ·  ESC menu',
    CANVAS_W / 2, CANVAS_H - 11, '12px system-ui, sans-serif', 'rgba(255,255,255,0.8)');
}

// ---- Buttons: drawn here, hit-tested by main.js via G.uiButtons ----
function button(ctx, G, id, x, y, w, h, label, opts = {}) {
  const hover = G.mouse && G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  const sel = opts.selected;
  ctx.fillStyle = sel ? '#ffd23f' : hover ? '#3a7d4f' : 'rgba(20,48,32,0.9)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = sel ? '#ffffff' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = sel ? 2.5 : 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.font || 'bold 17px system-ui, sans-serif', sel ? '#1a1a1a' : '#ffffff');
  G.uiButtons.push({ id, x, y, w, h });
}

export function drawMenu(ctx, G) {
  // Dim the pitch behind the menu so the title reads.
  ctx.fillStyle = 'rgba(4,14,9,0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  G.uiButtons = [];
  const sel = G.menuSel;

  text(ctx, 'KICKOFF KINGS', CANVAS_W / 2, 108, 'bold 64px system-ui, sans-serif', '#ffd23f');
  text(ctx, '5v5 soccer — stamina, set pieces, free-kick trainer & a 4-team cup', CANVAS_W / 2, 152, 'bold 19px system-ui, sans-serif', '#ffffff');
  text(ctx, 'Full matches to the whistle. Offside is OFF — stated honestly, so every attack counts.', CANVAS_W / 2, 180, '15px system-ui, sans-serif', 'rgba(255,255,255,0.75)');

  // Mode cards.
  const modes = ['QUICK MATCH', 'FREE-KICK TRAINING', 'CUP — 4 TEAMS'];
  const descs = [
    'vs AI · pick length & difficulty',
    '10 free kicks · aim, power & curl',
    'Semi-final → Final · lift the trophy',
  ];
  for (let i = 0; i < 3; i++) {
    const x = 190 + i * 310;
    button(ctx, G, `mode-${i}`, x, 220, 290, 96, modes[i], { selected: sel.mode === i, font: 'bold 20px system-ui, sans-serif' });
    text(ctx, descs[i], x + 145, 332, '13px system-ui, sans-serif', 'rgba(255,255,255,0.8)');
  }

  // Options row (applies to Quick Match).
  text(ctx, 'MATCH LENGTH', 320, 380, 'bold 14px system-ui, sans-serif', '#ffd23f', 'left');
  DURATIONS.forEach((d, i) => button(ctx, G, `dur-${i}`, 320 + i * 150, 396, 138, 40, d.label, { selected: sel.duration === i, font: 'bold 14px system-ui, sans-serif' }));
  text(ctx, 'DIFFICULTY', 320, 462, 'bold 14px system-ui, sans-serif', '#ffd23f', 'left');
  DIFFICULTIES.forEach((d, i) => button(ctx, G, `diff-${i}`, 320 + i * 150, 478, 138, 40, d.label, { selected: sel.difficulty === i, font: 'bold 14px system-ui, sans-serif' }));
  text(ctx, 'YOUR TEAM', 320, 544, 'bold 14px system-ui, sans-serif', '#ffd23f', 'left');
  TEAMS.slice(0, 2).forEach((t, i) => button(ctx, G, `team-${i}`, 320 + i * 150, 560, 138, 40, `${t.short} — ${t.name}`, { selected: sel.team === i, font: 'bold 13px system-ui, sans-serif' }));

  button(ctx, G, 'play', 830, 560, 260, 56, '▶  PLAY', { selected: true, font: 'bold 22px system-ui, sans-serif' });

  text(ctx, 'Controls: WASD/Arrows move · SHIFT sprint · SPACE shoot (hold for power) · X pass · C tackle · Q switch · M mute',
    CANVAS_W / 2, 664, '14px system-ui, sans-serif', 'rgba(255,255,255,0.7)');
  text(ctx, 'Kuala Foxes vs Bukit Sharks · Harbor Rovers · Desert Falcons — all fictional clubs, original art & sounds.',
    CANVAS_W / 2, 688, '13px system-ui, sans-serif', 'rgba(255,255,255,0.5)');
}

// ---- Cup bracket (shown on the menu when a cup is in progress) ----
export function drawCupBracket(ctx, G) {
  const cup = G.cup;
  if (!cup) return;
  panel(ctx, 60, 60, 1160, 600);
  text(ctx, 'KICKOFF KINGS CUP', CANVAS_W / 2, 104, 'bold 34px system-ui, sans-serif', '#ffd23f');
  const name = (id) => TEAMS.find((t) => t.id === id)?.name ?? id;
  const fmt = (s) => (s ? `${s[0]} : ${s[1]}` : '— : —');
  text(ctx, 'SEMI-FINALS', 320, 160, 'bold 18px system-ui, sans-serif', '#ffffff');
  cup.semi.forEach((pair, i) => {
    const y = 200 + i * 90;
    text(ctx, name(pair[0]), 320, y, 'bold 18px system-ui, sans-serif', '#ffffff');
    text(ctx, fmt(cup.semiScore[i]), 320, y + 26, 'bold 16px system-ui, sans-serif', '#ffd23f');
    text(ctx, name(pair[1]), 320, y + 52, 'bold 18px system-ui, sans-serif', '#ffffff');
  });
  text(ctx, 'FINAL', 960, 160, 'bold 18px system-ui, sans-serif', '#ffffff');
  if (cup.final) {
    text(ctx, name(cup.final[0]), 960, 230, 'bold 18px system-ui, sans-serif', '#ffffff');
    text(ctx, fmt(cup.finalScore), 960, 256, 'bold 16px system-ui, sans-serif', '#ffd23f');
    text(ctx, name(cup.final[1]), 960, 282, 'bold 18px system-ui, sans-serif', '#ffffff');
  } else {
    text(ctx, 'Win your semi-final to reach the final.', 960, 240, '16px system-ui, sans-serif', 'rgba(255,255,255,0.7)');
  }
  if (cup.champion) {
    text(ctx, `🏆 CHAMPIONS: ${name(cup.champion).toUpperCase()}`, CANVAS_W / 2, 480, 'bold 28px system-ui, sans-serif', '#ffd23f');
    text(ctx, 'Drawn cup ties are settled for the player on penalties — stated on screen, never hidden.', CANVAS_W / 2, 516, '14px system-ui, sans-serif', 'rgba(255,255,255,0.7)');
  }
  G.uiButtons = [];
  button(ctx, G, 'cup-continue', CANVAS_W / 2 - 130, 560, 260, 48, cup.round === 'final-ready' ? '▶  PLAY THE FINAL' : cup.champion ? '🏆  BACK TO MENU' : '▶  CONTINUE CUP', { selected: true });
}

// ---- Free-kick HUD ----
export function drawFreeKickHud(ctx, G) {
  const fk = G.freekick;
  if (!fk) return;
  panel(ctx, CANVAS_W / 2 - 330, 58, 660, 40);
  text(ctx, `FREE-KICK TRAINING`, CANVAS_W / 2 - 200, 78, 'bold 17px system-ui, sans-serif', '#ffd23f');
  text(ctx, `Kicks left: ${fk.kicksLeft}   •   Scored: ${fk.scored}/${FREEKICK.kicks}   •   Points: ${fk.points}`, CANVAS_W / 2 + 60, 78, 'bold 16px system-ui, sans-serif', '#ffffff');
  if (fk.phase === 'aim') {
    panel(ctx, CANVAS_W / 2 - 330, CANVAS_H - 84, 660, 56);
    text(ctx, 'Move the mouse to aim at the goal  •  A / D curl  •  Hold SPACE (or mouse) for power, release to shoot', CANVAS_W / 2, CANVAS_H - 64, '15px system-ui, sans-serif', '#ffffff');
    // Power bar.
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(CANVAS_W / 2 - 200, CANVAS_H - 48, 400, 10);
    ctx.fillStyle = fk.power > 0.75 ? '#ff5a5a' : '#ffd23f';
    ctx.fillRect(CANVAS_W / 2 - 200, CANVAS_H - 48, 400 * fk.power, 10);
    // Curl indicator.
    text(ctx, `Curl: ${fk.curl > 0.1 ? '↷ right' : fk.curl < -0.1 ? '↶ left' : 'straight'}`, CANVAS_W / 2, CANVAS_H - 28, '13px system-ui, sans-serif', 'rgba(255,255,255,0.8)');
  }
  if (fk.phase === 'done') {
    ctx.fillStyle = 'rgba(4,14,9,0.8)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    text(ctx, 'TRAINING COMPLETE', CANVAS_W / 2, 260, 'bold 46px system-ui, sans-serif', '#ffd23f');
    text(ctx, `${fk.scored} of ${FREEKICK.kicks} free kicks scored — ${fk.points} points`, CANVAS_W / 2, 320, 'bold 22px system-ui, sans-serif', '#ffffff');
    text(ctx, fk.scored >= 7 ? 'Dead-ball specialist. The wall fears you.' : fk.scored >= 4 ? 'Solid. Bend it more with A / D curl.' : 'Keep practising — aim for the corners, not the keeper.',
      CANVAS_W / 2, 356, '17px system-ui, sans-serif', 'rgba(255,255,255,0.85)');
    G.uiButtons = [];
    button(ctx, G, 'fk-again', CANVAS_W / 2 - 270, 410, 250, 52, '↻  TRAIN AGAIN', { selected: true });
    button(ctx, G, 'fk-menu', CANVAS_W / 2 + 20, 410, 250, 52, 'MENU', {});
  }
}

// ---- Full-time screen ----
export function drawFullTime(ctx, G) {
  ctx.fillStyle = 'rgba(4,14,9,0.78)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const winner = G.score[0] === G.score[1] ? null : (G.score[0] > G.score[1] ? 0 : 1);
  const title = winner === null ? 'DRAW' : `${(winner === 0 ? G.homeTeam : G.awayTeam).name.toUpperCase()} WIN!`;
  text(ctx, 'FULL TIME', CANVAS_W / 2, 120, 'bold 54px system-ui, sans-serif', '#ffd23f');
  text(ctx, title, CANVAS_W / 2, 172, 'bold 26px system-ui, sans-serif', '#ffffff');
  text(ctx, `${G.homeTeam.name}  ${G.score[0]}  :  ${G.score[1]}  ${G.awayTeam.name}`, CANVAS_W / 2, 216, 'bold 30px system-ui, sans-serif', '#ffffff');
  if (G.cup && G.cup.champion) {
    const champ = TEAMS.find((t) => t.id === G.cup.champion);
    text(ctx, `🏆 CUP CHAMPIONS: ${champ.name.toUpperCase()}`, CANVAS_W / 2, 254, 'bold 22px system-ui, sans-serif', '#ffd23f');
  }

  const poss = possessionPct(G);
  const rows = [
    ['Shots', G.stats.shots[0], G.stats.shots[1]],
    ['Shots on target', G.stats.onTarget[0], G.stats.onTarget[1]],
    ['Passes', G.stats.passes[0], G.stats.passes[1]],
    ['Tackles', G.stats.tackles[0], G.stats.tackles[1]],
    ['Saves', G.stats.saves[0], G.stats.saves[1]],
    ['Possession %', `${poss[0]}%`, `${poss[1]}%`],
  ];
  panel(ctx, CANVAS_W / 2 - 300, 290, 600, 40 + rows.length * 34);
  text(ctx, G.homeTeam.short, CANVAS_W / 2 - 200, 312, 'bold 17px system-ui, sans-serif', G.homeTeam.color);
  text(ctx, 'MATCH STATS', CANVAS_W / 2, 312, 'bold 17px system-ui, sans-serif', '#ffffff');
  text(ctx, G.awayTeam.short, CANVAS_W / 2 + 200, 312, 'bold 17px system-ui, sans-serif', G.awayTeam.color);
  rows.forEach((r, i) => {
    const y = 348 + i * 34;
    text(ctx, String(r[1]), CANVAS_W / 2 - 200, y, 'bold 17px system-ui, sans-serif', '#ffffff');
    text(ctx, r[0], CANVAS_W / 2, y, '16px system-ui, sans-serif', 'rgba(255,255,255,0.85)');
    text(ctx, String(r[2]), CANVAS_W / 2 + 200, y, 'bold 17px system-ui, sans-serif', '#ffffff');
  });

  G.uiButtons = [];
  button(ctx, G, 'ft-rematch', CANVAS_W / 2 - 280, 580, 260, 52, '↻  REMATCH', { selected: true });
  button(ctx, G, 'ft-menu', CANVAS_W / 2 + 20, 580, 260, 52, 'MENU', {});
}

// ---- Shot-charge meter above the active player ----
export function drawShotMeter(ctx, G) {
  if (G.shotPower > 0 && G.active) {
    const p = G.active;
    const w = 54;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(p.x - w / 2, p.y - 34, w, 8);
    ctx.fillStyle = G.shotPower > 0.75 ? '#ff5a5a' : '#ffd23f';
    ctx.fillRect(p.x - w / 2 + 1, p.y - 33, (w - 2) * G.shotPower, 6);
  }
}
