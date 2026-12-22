# games

A monorepo of browser games. **Each folder is its own game, completely independent of the others.**

This repo used to be called `spiderman`, because Spider-Man was the first game in it. It has nothing to do with Spider-Man as a whole. Spider-Man is just one folder.

## Rules

- One folder = one game = one Next.js app with its own `package.json`, lockfile and `node_modules`.
- Games never import from each other. To reuse code, copy it into your game and adapt it.
- Each game is its own Vercel project. Its Root Directory is the game folder, and `next.config.ts` sets `basePath: "/<folder>"`.
- kalebkim.com serves each game with a rewrite in the `website` repo's `next.config.ts`.
- There is no root `package.json`. Run every command inside a game folder.

## Games

| Game | Folder | Play |
| --- | --- | --- |
| CWRU Simulator (multiplayer campus) | [cwru](cwru) | [kalebkim.com/cwru](https://kalebkim.com/cwru) (also `/case`) |
| Spider-Man web swinging | [spiderman](spiderman) | [kalebkim.com/spiderman](https://kalebkim.com/spiderman) |
| Attack on Titan | [aot](aot) | [kalebkim.com/aot](https://kalebkim.com/aot) |
| Racing on real roads | [cars](cars) | [kalebkim.com/cars](https://kalebkim.com/cars) |
| Minecraft-style sandbox | [minecraft](minecraft) | [kalebkim.com/minecraft](https://kalebkim.com/minecraft) |
| HOOPS basketball | [2k](2k) | [kalebkim.com/2k](https://kalebkim.com/2k) |
| Stool Pigeon (find the cuckoo, 4 to 10 players, voice) | [stool-pigeon](stool-pigeon) | [kalebkim.com/stool-pigeon](https://kalebkim.com/stool-pigeon) (also `/among-us`) |
| HOLLOWMERE open-world adventure | [zelda](zelda) | [kalebkim.com/zelda](https://kalebkim.com/zelda) |

## Run a game

```
cd cwru
npm install
npm run dev
```

Open http://localhost:3000/cwru (each game serves under its own base path).

## Add a game

1. Make a new folder with its own Next.js app. Copy a scaffold from an existing game if you like, then cut it loose.
2. Set `basePath: "/<folder>"` in its `next.config.ts`.
3. Create a Vercel project with Root Directory = the folder.
4. Add a rewrite for `/<folder>` in the `website` repo.

Read [AGENTS.md](AGENTS.md) (code and performance rules) and [GAME-DESIGN.md](GAME-DESIGN.md) (feel and onboarding rules) before you change or add a game. They are lessons, not shared code.

Fan projects. Not affiliated with the owners of these characters, schools or leagues.
