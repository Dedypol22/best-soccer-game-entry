// KICKOFF KINGS — config.js
// Every tunable constant of the game lives here: pitch geometry, teams,
// difficulties, durations, physics and stamina numbers. Nothing else reads
// magic numbers; render and logic modules import from this file only.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// Pitch rectangle inside the canvas (stands sit outside it).
export const PITCH = { x: 96, y: 104, w: 1088, h: 512 };
export const GOAL_HALF = 72; // half the goal-mouth height in px
export const GOAL_DEPTH = 30; // how far the net sticks out past the line
export const BALL_R = 9;
export const PLAYER_R = 15;

// Match lengths: real seconds per half. Display clock maps them to 45 min.
export const DURATIONS = [
  { label: '1 min / half', seconds: 60 },
  { label: '2 min / half', seconds: 120 },
  { label: '3 min / half', seconds: 180 },
];
export const DEFAULT_DURATION = 1; // index into DURATIONS

export const DIFFICULTIES = [
  { id: 'amateur', label: 'Amateur', aiSpeed: 0.82, aiShoot: 0.55, aiPress: 0.7, gkSkill: 0.6 },
  { id: 'pro', label: 'Pro', aiSpeed: 0.97, aiShoot: 0.75, aiPress: 0.9, gkSkill: 0.8 },
  { id: 'legend', label: 'Legend', aiSpeed: 1.1, aiShoot: 0.9, aiPress: 1.05, gkSkill: 0.95 },
];
export const DEFAULT_DIFFICULTY = 1;

// Fictional teams — original names, no real club is referenced anywhere.
export const TEAMS = [
  { id: 'fox', name: 'Kuala Foxes', short: 'FOX', color: '#ff7a1a', dark: '#c85a00', trim: '#ffffff', home: true },
  { id: 'shk', name: 'Bukit Sharks', short: 'SHK', color: '#1e6fd9', dark: '#0f4a9e', trim: '#bfe0ff', home: false },
  { id: 'rov', name: 'Harbor Rovers', short: 'ROV', color: '#22a06b', dark: '#14663f', trim: '#ffffff', home: false },
  { id: 'fal', name: 'Desert Falcons', short: 'FAL', color: '#8b5cf6', dark: '#5b34b8', trim: '#ffe9a8', home: false },
];

// 5v5 formation, as fractions of the pitch (x from own goal, y across).
// Attacking direction is applied by the tactics module.
export const FORMATION = [
  { role: 'GK', x: 0.055, y: 0.5, num: 1 },
  { role: 'DF', x: 0.27, y: 0.24, num: 2 },
  { role: 'DF', x: 0.27, y: 0.76, num: 3 },
  { role: 'MF', x: 0.52, y: 0.5, num: 4 },
  { role: 'FW', x: 0.74, y: 0.5, num: 5 },
];

// Physics & feel.
export const PHYSICS = {
  playerAccel: 1500, // px/s^2
  playerMax: 235, // px/s base run speed
  sprintMult: 1.42,
  tiredMult: 0.78, // speed multiplier when stamina < 25
  ballFriction: 0.62, // per-second velocity retention factor (exp decay)
  ballBounce: 0.55,
  dribbleDist: 26, // ball sticks to a dribbling player within this range
  passSpeed: 520,
  shootSpeed: 780,
  shootLift: 2.2, // visual height of a shot (ball z)
  tackleRange: 34,
  tackleLunge: 420,
};

// Stamina: 0..100. Sprint drains, jogging restores, tackling costs a chunk.
export const STAMINA = {
  max: 100,
  sprintDrain: 26, // per second while sprinting
  regen: 9, // per second while not sprinting
  tackleCost: 12,
  shootCost: 6,
  lowLine: 25, // below this the player is tired
};

// Free-kick training.
export const FREEKICK = {
  kicks: 10,
  wallCount: 3,
  gkDive: 300,
};

// Cup: four teams, single-leg semi then final.
export const CUP_TEAMS = ['fox', 'shk', 'rov', 'fal'];
