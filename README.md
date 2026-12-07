![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)
![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Dedypol22/best-soccer-game-entry/rank.svg)
![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Dedypol22/best-soccer-game-entry/reward.svg)

# KICKOFF KINGS — 5v5 soccer: stamina, set pieces, free-kick trainer & 4-team cup, full match to the whistle

A complete 2D top-down soccer game that runs from static files in any desktop browser. Two fictional clubs — **Kuala Foxes** (orange) vs **Bukit Sharks** (blue) — play a real 5v5 match: you control one player, your teammates and opponents play with roles (keeper, defenders, midfielder, forward), the keeper dives at shots, and the match runs to the full-time whistle with a live scoreboard, clock and stats.

What is in the game:

- **Quick Match** — vs AI, pick match length (1 / 2 / 3 minutes per half), difficulty (Amateur / Pro / Legend) and your team.
- **Free-Kick Training** — 10 free kicks: aim with the mouse, hold SPACE for power, bend it with A / D curl, beat a 3-man wall and a diving keeper.
- **Cup** — a 4-team knockout (semi-final → final) with a visible bracket and a trophy for the champions.
- **A match that ends** — kickoff after every goal, throw-ins, corners, goal-kicks, half-time, full-time whistle and a stats screen (shots, shots on target, possession %, passes, tackles, saves).
- **Stamina that matters** — sprinting drains stamina, tired players run and shoot weaker; pressing wears the opponent down too.
- **Feel & polish** — passes that travel with a ball trail, shots that rise (the ball lifts off its shadow), a crowd that jumps and cheers on goals, GOAL! banners, confetti, and synthesised WebAudio sounds (kick, whistle, crowd — mute with M).
- **Honest rules** — offside is OFF and the menu says so; drawn cup ties are settled for the player on penalties and the screen says so.

## How to play

| Key | Action |
| --- | --- |
| WASD / Arrows | Move the highlighted player |
| SHIFT | Sprint (drains stamina) |
| SPACE | Hold to charge a shot, release to shoot |
| X | Pass to the best teammate |
| C | Slide tackle |
| Q | Switch to the teammate nearest the ball |
| Mouse | Menu buttons, free-kick aim |
| M | Mute / unmute |
| ESC | Back to menu |

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests, no external assets — everything under `game/` is plain files, all art and sound are generated in code. All club names, art and sounds are original.

## Screenshots

Taken from the game's own deterministic `?shot=` scenes (`seed=7`): `1-cover.jpg` (live attack), `2-goal.jpg` (goal moment), `3-menu.jpg` (main menu), `4-fulltime.jpg` (full-time stats).

## Entry

Built for the make.fun bounty [best-soccer-game-20261207-1600](https://make.fun/bounty/best-soccer-game-20261207-1600). `main.ts` copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the kit's `vendor/makefun-game.ts`.
