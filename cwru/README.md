# CWRU Simulator

A multiplayer 3D walk around Case Western Reserve University's real campus, in the browser. Plays at [kalebkim.com/cwru](https://kalebkim.com/cwru) (also `/case`).

- The campus is built from OpenStreetMap: every building, path, tree and lawn in University Circle, plus hand-built landmarks (Peter B. Lewis, Severance Hall, Amasa Stone Chapel, KSL, Tink, Adelbert, the art museum).
- Real Cleveland time of day and live weather (snow when it snows). Force it with `?t=21&w=snow`.
- Online with everyone (shards of 16) or a private room (`?room=maple-otter-lagoon`). Serverless WebRTC through trystero, text chat and proximity voice chat.
- Bike racks and e-scooter docks at KSL, Tink, Thwing, PBL, the Quad, Severance, NRV, SRV and the HealthLine. Walk up and press E; hold E anywhere outside to call your own bike or skateboard.
- NPC students, Spartie, black and gray squirrels, frisbees, snowball fights, the club fair, an onboarding quest chain, dailies, XP and unlockable outfits.

## Controls

| Key | Action |
| --- | --- |
| W A S D | Move |
| Mouse | Look (click to capture, or drag) |
| Shift | Run |
| Space | Jump |
| C | Crouch / crawl |
| F / left click | Jab, or throw what you hold |
| G / right click | Guard |
| E | Use what is in front of you: doors, people, bikes, scooters, benches, squirrels. On a ride: get off |
| Hold E | Call your bike or skateboard (Space to ollie) |
| Q | Bell (bike or scooter) |
| R | Grab frisbee, make snowball |
| 1-8 | Emotes |
| Enter | Chat |
| M | Map (click a place to fast travel) |
| Esc | Menu |

Gamepad and touch work too.

## Develop

```
npm install
npm run dev            # http://localhost:3000/cwru
npm run campus         # re-bake src/game/data/campus.ts from OpenStreetMap
node scripts/play-test.mjs http://localhost:3000/cwru   # two-player end-to-end check
```

Module interfaces live in `src/game/contracts.ts`; `src/game/game.ts` wires them together.

## Sign in with Case (optional)

Buildings work like the real campus. Signed-in Case students tap their CaseCard and can enter every building,
residence halls and labs included. Guests can enter the public ones: KSL, Tink, Thwing, Amasa Stone Chapel, Severance
Hall, think[box], the art museum, the Natural History Museum, other museums, libraries, churches and shops (see
`src/game/access.ts`). Other doors say "CaseCard required" and offer sign-in. Signed-in players also get a small
verified "Case" badge by their name, and their in-game name starts as their Google name (it can still be changed).

**Sign-in is off until it is set up.** With no `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, the sign-in UI is hidden, everyone is
a guest, and every building opens to everyone.

CWRU student accounts are Google Workspace accounts on `case.edu`, so sign-in uses Google Identity Services. To turn
it on:

1. In [Google Cloud Console](https://console.cloud.google.com/), create or pick a project. Under **APIs & Services →
   OAuth consent screen**, set it up as **External**, with the app name, a support email, and the scopes `openid`,
   `email` and `profile`. Publish it (these scopes need no Google review).
2. Under **APIs & Services → Credentials → Create credentials → OAuth client ID**, pick **Web application**. Add these
   **Authorized JavaScript origins** (no paths and no redirect URIs, because the popup flow does not use them):
   - `https://www.kalebkim.com`
   - `https://kalebkim.com`
   - the Vercel domain of this project, for example `https://cwru-<team>.vercel.app`, plus any preview domains you test on
   - `http://localhost:3000` (and `http://localhost` for local testing)
3. In the Vercel project for `cwru/` → **Settings → Environment Variables**, add the following for Production (and
   Preview if you want it there), then redeploy:
   - `NEXT_PUBLIC_GOOGLE_CLIENT_ID`: the client ID from step 2 (`….apps.googleusercontent.com`). This value is public.
   - `AUTH_SECRET`: a random secret of 32+ characters that signs the session cookie, for example
     `openssl rand -base64 48`. Keep it secret. If you change it, everyone is signed out.
4. Make sure the kalebkim.com rewrite forwards `/cwru/api/*` to this app as well (a `/cwru/:path*` rewrite does).

For local development, put the same two variables in `cwru/.env.local` (it is git-ignored).

How it works:

- The browser shows Google's button with `hd: "case.edu"`, so Google offers only case.edu accounts. The ID token goes
  to `POST /cwru/api/auth/google` (`src/app/api/auth/google/route.ts`, logic in `src/server/auth.ts`). The server
  checks the signature against Google's JWKS (with `jose`), `aud` (our client ID), `iss`, `exp`, `email_verified`, and
  that the email is exactly `…@case.edu` (and `hd`, when present, is `case.edu`). It then sets an httpOnly, SameSite=Lax
  session cookie (Secure on https), an HS256 JWT signed with `AUTH_SECRET`, valid for 30 days. Google's token is not
  stored, and nothing goes to localStorage.
- `GET /cwru/api/auth/me` returns `{ user: { name, caseId, picture } | null }`. `POST /cwru/api/auth/signout` clears the
  cookie. The POST routes need a JSON body and an `X-CWRU-Auth: 1` header, which a cross-site form cannot send.
- Multiplayer is peer-to-peer, so only your display name and a `cv` (Case-verified) true/false flag go to other
  players. Your email and Case ID never leave the server and your own browser. **A modified client can claim the badge
  anyway**, because peers cannot check it. That is fine for a cosmetic badge, but do not use it to grant anything.
  For the same reason, the CaseCard door check runs in your own browser. It is a game rule, not security.
- Test without a real account: `scripts/auth-test.mjs` signs fake ID tokens with a local key that the dev server loads
  from `AUTH_TEST_JWKS_FILE`. That variable is ignored when `NODE_ENV` is `production`. See the header of the script.

Unofficial fan project. Not affiliated with Case Western Reserve University. Map data © OpenStreetMap contributors.
