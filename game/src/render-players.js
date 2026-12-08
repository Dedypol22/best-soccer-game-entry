// KICKOFF KINGS — render-players.js
// Players, the ball and its trail. Kits are readable at a glance: a filled
// circle in the team colour, a white trim ring, a big shirt number, and a
// marker ring under the human-controlled player. The ball casts a shadow
// that separates from it while a shot rises, and a fading trail shows pace.

import { BALL_R, PLAYER_R, PITCH, TEAMS, FORMATION } from './config.js';

function teamOf(G, teamIdx) {
  return teamIdx === 0 ? G.homeTeam : G.awayTeam;
}

export function drawBallTrail(ctx, G) {
  const b = G.ball;
  for (let i = b.trail.length - 1; i >= 0; i--) {
    const t = b.trail[i];
    const a = 0.28 * (1 - i / b.trail.length);
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y - (t.z || 0) * 14, BALL_R * (0.4 + 0.5 * (1 - i / b.trail.length)), 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawPlayers(ctx, G) {
  const b = G.ball;
  // Ball shadow first (stays on the grass while the ball rises).
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 4, BALL_R + b.z * 0.4, (BALL_R + b.z * 0.4) * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const p of G.players) {
    const team = teamOf(G, p.team);
    const slot = FORMATION[p.slot];
    const isActive = p === G.active && G.screen === 'match';
    const sliding = p.slideT > 0;

    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER_R * 0.7, PLAYER_R * 0.9, PLAYER_R * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Control marker under the human player.
    if (isActive) {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R + 7, 0, Math.PI * 2); ctx.stroke();
      // Stamina bar above the active player.
      const w = 40;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - w / 2, p.y - PLAYER_R - 16, w, 6);
      ctx.fillStyle = p.stamina < 25 ? '#ff5a5a' : p.stamina < 55 ? '#ffd23f' : '#37d67a';
      ctx.fillRect(p.x - w / 2 + 1, p.y - PLAYER_R - 15, (w - 2) * (p.stamina / 100), 4);
    }

    // Body: team colour with trim ring; keeper gets a distinct sash.
    ctx.fillStyle = team.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R - 1, 0, Math.PI * 2); ctx.stroke();
    if (slot.role === 'GK') {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(p.x - 9, p.y + 9); ctx.lineTo(p.x + 9, p.y - 9); ctx.stroke();
    }
    if (sliding) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R + 4, 0, Math.PI * 2); ctx.stroke();
    }

    // Shirt number, big and readable.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);

    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x + p.faceX * (PLAYER_R - 2), p.y + p.faceY * (PLAYER_R - 2));
    ctx.lineTo(p.x + p.faceX * (PLAYER_R + 6), p.y + p.faceY * (PLAYER_R + 6));
    ctx.stroke();

    // Match screen only: a mini stamina bar + role tag under EVERY player,
    // so stamina and team shape read even on the small contact-sheet tiles.
    if (G.screen === 'match' && G.phase !== 'fulltime') {
      const bw = 30;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - bw / 2, p.y + PLAYER_R + 4, bw, 4);
      ctx.fillStyle = p.stamina < 25 ? '#ff5a5a' : p.stamina < 55 ? '#ffd23f' : '#37d67a';
      ctx.fillRect(p.x - bw / 2 + 1, p.y + PLAYER_R + 5, (bw - 2) * (p.stamina / 100), 2);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = 'bold 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(slot.role, p.x, p.y + PLAYER_R + 14);
    }

    // Pass-receiver highlight: a dashed gold ring on the player the
    // through-ball is travelling to (cover shot).
    if (G.passReceiver === p && G.screen === 'match') {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R + 10, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Ball: white with black patches, scaled up while it rises.
  const lift = b.z || 0;
  const r = BALL_R + lift * 1.6;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(b.x, b.y - lift * 14, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(b.x, b.y - lift * 14, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath(); ctx.arc(b.x - r * 0.3, b.y - lift * 14 - r * 0.2, r * 0.32, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x + r * 0.35, b.y - lift * 14 + r * 0.3, r * 0.22, 0, Math.PI * 2); ctx.fill();
  ctx.textBaseline = 'alphabetic';
}

// Free-kick trainer: wall + keeper drawn as players of the away team.
export function drawFreeKickFigures(ctx, G) {
  const fk = G.freekick;
  if (!fk) return;
  const team = G.awayTeam;
  for (const w of fk.wall) {
    ctx.fillStyle = team.color;
    ctx.beginPath(); ctx.arc(w.x, w.y, PLAYER_R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = team.trim; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(w.x, w.y, PLAYER_R - 1, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('W', w.x, w.y + 0.5);
  }
  const gk = fk.gk;
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.arc(gk.x, gk.y, PLAYER_R + 2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7a5200'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(gk.x, gk.y, PLAYER_R + 1, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#3a2a00';
  ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('1', gk.x, gk.y + 0.5);
  // Aim marker.
  if (fk.phase === 'aim') {
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(fk.aimX, fk.aimY, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(fk.aimX - 20, fk.aimY); ctx.lineTo(fk.aimX - 8, fk.aimY);
    ctx.moveTo(fk.aimX + 8, fk.aimY); ctx.lineTo(fk.aimX + 20, fk.aimY);
    ctx.moveTo(fk.aimX, fk.aimY - 20); ctx.lineTo(fk.aimX, fk.aimY - 8);
    ctx.moveTo(fk.aimX, fk.aimY + 8); ctx.lineTo(fk.aimX, fk.aimY + 20);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,210,63,0.5)';
    ctx.beginPath(); ctx.moveTo(G.ball.x, G.ball.y); ctx.lineTo(fk.aimX, fk.aimY); ctx.stroke();
  }
  ctx.textBaseline = 'alphabetic';
}

export function drawConfetti(ctx, G) {
  for (const c of G.confetti) {
    ctx.fillStyle = c.c;
    ctx.fillRect(c.x, c.y, 6, 4);
  }
}
