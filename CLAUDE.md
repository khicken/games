# CLAUDE.md

Rules for Claude in this repo. Read these files before you change a game:

- `AGENTS.md`: code, performance and test rules for all games.
- `GAME-DESIGN.md`: design and feel rules for all games.
- `memory/`: findings, decisions and open work. Start with `memory/games-open-work.md`.
- The `CLAUDE.md`, `README.md` or `DESIGN.md` in the game folder.

## Git

This is Kaleb's choice. Do not change it.

- Do not create pull requests. Merge directly to `main` and push.
- Before you push, run `git fetch` and rebase on `origin/main`.
- A push to `main` deploys the games to production. Before you push, make sure that the type check, the tests and `npm run build` pass in each game folder that you changed.
- After you push, make sure that the Vercel deploys succeed.
- Do not push unfinished work to `main`. Push it to a branch, and name the branch in `memory/games-open-work.md`.
- Do not merge or change a branch that another session uses.
