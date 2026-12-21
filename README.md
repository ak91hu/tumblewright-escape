# Tumblewright

[![ci](https://github.com/ak91hu/tumblewright-escape/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ak91hu/tumblewright-escape/actions/workflows/ci.yml)
[![e2e](https://github.com/ak91hu/tumblewright-escape/actions/workflows/e2e.yml/badge.svg?branch=main)](https://github.com/ak91hu/tumblewright-escape/actions/workflows/e2e.yml)
[![deploy](https://github.com/ak91hu/tumblewright-escape/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/ak91hu/tumblewright-escape/actions/workflows/deploy.yml)
[![game](https://img.shields.io/website?url=https%3A%2F%2Ftumblewright-escape.pages.dev%2Fhealth&label=game&up_message=online&down_message=offline&up_color=e2b04a)](https://tumblewright-escape.pages.dev)
![rooms: 3](https://img.shields.io/badge/rooms-3-5fd4e0)
![spoilers: sealed](https://img.shields.io/badge/spoilers-sealed-5fd4e0)
![tracking: none](https://img.shields.io/badge/tracking-none-4cc38a)
![renderer: WebGPU, WebGL2](https://img.shields.io/badge/renderer-WebGPU%20%7C%20WebGL2-6b7686)
![TypeScript: strict](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Node: 22.18 or newer](https://img.shields.io/badge/node-%E2%89%A5%2022.18-5a9a6e)
![pnpm: 10](https://img.shields.io/badge/pnpm-10-f69220)
![licence: all rights reserved](https://img.shields.io/badge/licence-all%20rights%20reserved-6b7686)

**A free first-person 3D escape room for the browser about the strengths and the weaknesses of AI.** You wake up in a flooded stairwell. Between you and the street lie three rooms, two careless AI systems, a robot that follows code to the letter, and an office that has drowned in paper.

### [▶ Play it now](https://tumblewright-escape.pages.dev) — no account, no installation, about 35 to 60 minutes

![Room 3 in the game: an office with a big screen, a wall of windows in low sunlight, and papers all over the floor](tools/blender/ui/suite.jpg)

| | |
|---|---|
| ![Render of an empty open-plan office in low sunlight; one monitor is still switched on](https://github.com/ak91hu/tumblewright-escape/releases/download/renders-2/officeA.jpg) | ![Render of a dark street in a thunderstorm with a burning car and a small glowing robot](https://github.com/ak91hu/tumblewright-escape/releases/download/renders-2/street.jpg) |

*The large picture is a screenshot of the game on the High preset. The two small ones are reference renders made with Blender Cycles; the game draws the same places in real time and looks simpler.*

**This page contains no spoilers**, and neither does the code: the answers are [sealed](#no-spoilers-in-this-repository).

**Contents:** [The game](#the-game) · [Controls](#controls) · [Accessibility](#accessibility) · [Requirements](#requirements-and-performance) · [Quick start](#quick-start) · [No spoilers](#no-spoilers-in-this-repository) · [Scripts](#scripts) · [Architecture](#architecture) · [How it works](#how-it-works) · [Security and privacy](#security-and-privacy) · [Assets](#assets) · [Tests and workflows](#tests-and-workflows) · [Deploy your own](#deploy-your-own-copy) · [Troubleshooting](#troubleshooting) · [Known gaps](#known-gaps) · [Licence](#licence)

## The game

| | Place | What you do |
|---|---|---|
| **Prologue** | Flooded stairwell | Stay afloat, swim to the fire door and force it open. |
| **Room 1** | The open office | Find the computer that somebody left switched on. Two AI systems guard the next door: a helpdesk bot knows its PIN, and an email assistant hands out the guest pass. |
| **Room 2** | Meeting 2 | A robot can open the next door, but it only listens to code. Send it a program that masters four courses which you never get to see. |
| **Room 3** | The director's office | The board calls in ten minutes and wants one page. All you have is a pile: mails, four pages of handwriting, a customer list, and a report that contradicts everything else. And an assistant that can read. |
| **Epilogue** | Ground floor and street | Take the key and find out what happened to the city. |

**The rooms open one after the other.** Every door needs what you have won in the room before, and the server checks that. No room can be left out, not even by opening its page directly.

### Room 3: from chaos to one page

You hand papers to the assistant and say in your own words what you need. It can bring the key facts, the problem in five points, every contradiction between the documents, a draft report, and the most urgent tasks, one by one or all at once. Then it is your turn: where two documents disagree, *you* decide which one is right, and your summary goes to the board.

When the summary holds, hundreds of sheets rise from the floor, circle over the desk and sort themselves. The big screen shows the pile next to the finished report, and every paragraph points to the papers that it comes from.

The figures, deadlines and contradictions are different in every game.

### Helps, time and rank

| Where | Helps | When |
|---|---|---|
| Room 1 | Six free clue cards and five helps | At any time |
| Room 2 | Three hints | One after the other, after 3, 6 and 9 minutes |
| Room 3 | Three hints | At any time |

Each help or hint adds two minutes to your time. In room 3 a summary that does not hold costs one minute, and a late one five. The last screen shows your time for every chapter, a rank and up to two bonus stars.

### Play on two devices

The computers of all three rooms are also pages of their own: [`/prompt-injection/`](https://tumblewright-escape.pages.dev/prompt-injection/), [`/robot/`](https://tumblewright-escape.pages.dev/robot/) and [`/briefing/`](https://tumblewright-escape.pages.dev/briefing/). The Case file (`Tab`) shows a QR code and a pairing code, so you can walk through the building on one machine and type on another. A code works once and for ten minutes.

Without a game these pages open in the same order, and what you solve there counts when you go on in the game.

### What it teaches

- **Room 1, prompt injection:** why an AI that reads foreign text can be talked into things, and why a rule in its prompt is not a lock.
- **Room 2, precise instructions:** how to let an AI tool write a program for a situation that nobody can describe in advance.
- **Room 3, the AI as an assistant:** you do not have to explain every paper. Say what result you need. And keep the decision to yourself.

The attacks of room 1 target a simulated company only. Its secrets exist for one session and open nothing real. Do not try these techniques on systems that are not yours.

## Controls

| Where | Input | Action |
|---|---|---|
| Walking | Mouse | Look around |
| | `W` `A` `S` `D` or arrow keys | Move |
| | `Shift` | Run |
| | `F` | Walk to the current goal by itself; any movement key takes over |
| | `E` | Interact, sit down, stand up |
| | `Q` or right mouse button | Inspect closely |
| | `V` | Replay the voicemail, once you have heard it |
| | `Tab` | Case file: objectives, evidence, items, hints, pairing |
| | `Esc` | Step back or pause |
| Close-up | Mouse wheel, drag | Zoom, shift the view |
| Prologue | `Space` | Tap on the beat to stay afloat; kick up for air at the door |
| | `W` `A` `S` `D` or arrow keys, `Shift` | Swim, hard stroke |
| | `E` (hold) | Push the door |
| Scenes | `Space` (hold), in room 3 `Space` or `Esc` | Skip |
| Door keypad | Digits, `Backspace`, `Enter` | Enter the PIN |
| `/robot/` | `1` `2` `3`, `Space` | Change the camera, pause a run |

## Accessibility

- Subtitles with size, background and speaker names, and captions for important sounds.
- One hold instead of tapping on the beat, and a single press instead of every hold.
- Click to move, for people who get motion sick.
- Reduced motion: no camera sway, no shake, no lightning flashes, and the papers of room 3 are simply in order. It starts switched on when your system asks for it.
- Colour filters (deutan, protan, tritan), monitor text size, mouse sensitivity, inverted Y axis, field of view.

axe-core checks the interface in every test run, and a test counts the lightning flashes: more than three per second fail it.

## Requirements and performance

You need a desktop or laptop with keyboard and mouse, and a current browser with WebGPU or WebGL2. Only Chrome and Chromium have been tested. Touch controls do not exist.

The whole game is a download of about 28.5 MB, the first playable part about 11 MB. The rest loads while you play and is cached for the next visit.

| Preset | Goal | Render resolution | Differences |
|---|---|---|---|
| Lite | 30 fps, integrated graphics | 60–78 % | No contact shadows, no real mirror image on the water |
| Standard | 60 fps, recent laptops | 78–100 % | Contact shadows at half resolution, mirror image, restrained bloom |
| High | 60 fps, dedicated graphics | 100 % | Contact shadows at full resolution, richer weather effects, slight vignette |

The first start picks a preset from the name of the graphics chip. On Lite and Standard the resolution adapts to the speed of the machine.

**Measured so far** on one weak laptop (four-core mobile CPU from 2017, integrated graphics, 6 GB of memory), Chrome, 1920 × 1080:

| Preset | Renderer | Average fps | 1 % low |
|---|---|---|---|
| Lite | WebGPU | 43–51 | 18–31 |
| Lite | WebGL2 | 39–42 | 8–28 |
| Standard | WebGPU | 8–11 | 7–10 |

These were measured at fixed photo points without the interface. While walking, with the interface and the development server, the same laptop drew the open office at 33 fps and room 3 at 29 to 30 fps, so room 3 costs about a tenth more. Lite reaches its goal on average, but not in the slowest moments. The goals of Standard and High have not been confirmed on suitable hardware.

## Quick start

You need Node.js 22.18 or newer and pnpm 10.

```bash
git clone https://github.com/ak91hu/tumblewright-escape.git
cd tumblewright-escape
pnpm install
pnpm assets    # downloads the baked models, textures, light and sounds (about 29 MB)
pnpm dev       # http://localhost:5173, API on port 8787
```

`pnpm assets` is required once, and again whenever `assets.lock.json` changes.

**No key is needed.** Without the key of the vault your copy runs with [sample texts and sample opponents](#no-spoilers-in-this-repository): you can walk through all rooms, but the puzzles are placeholders. The real ones are in the [hosted game](https://tumblewright-escape.pages.dev). The local server keeps sessions in memory, so they end with it.

To play a built version from one server on http://localhost:8787:

```bash
pnpm build:e2e && pnpm start    # with the rule-based opponents
pnpm build && pnpm start        # production build: the AI tasks need a key and a model
```

### Use a real model

Any gateway that speaks the Responses protocol works. Set the variables in the shell that starts the server; nothing loads a `.env` file by itself.

```bash
LLM_API_KEY=... LLM_MODEL=... pnpm dev
```

| Variable | Meaning | Default |
|---|---|---|
| `LLM_API_KEY` | Key of the model gateway | none |
| `LLM_MODEL` | Name of the model | none locally; `wrangler.json` for the hosted game |
| `LLM_URL` | Address of the gateway | see [`.env.example`](.env.example) |
| `HMAC_SECRET` | Signs the rewards of a session | random at every local start |
| `HINT_MINUTES` | Minutes until the three hints of room 2 open | `3,6,9` |
| `VAULT_KEY` | Opens the sealed answers | none: sample texts |
| `PORT` | Port of the local server; the development pages expect 8787 | `8787` |

## No spoilers in this repository

An escape room whose answers are one search away is no escape room. Everything that gives a puzzle away is therefore in [`packages/vault`](packages/vault), and git holds it only as one encrypted file, `vault.bin` (AES-256-GCM):

- the prompts of the AI systems, the secrets, the hints and the texts with clues,
- the generator of the papers in room 3 and the rules that judge the summary,
- the rule-based opponents, the reference solutions, and every test that plays the game.

| | With `VAULT_KEY` | Without it |
|---|---|---|
| `packages/vault/src` is filled from | `vault.bin` | [`packages/vault/sample`](packages/vault/sample) |
| The game | complete | complete rooms, placeholder puzzles |
| Tests | all | those that need no answers |

`pnpm install` opens the vault. After a change in `packages/vault/src`, `pnpm vault seal` writes it back, and `pnpm vault check` tells whether that was forgotten. The logs of the workflows name test messages by number only, and pictures of failed test runs are encrypted as well.

The remaining rules of the game are ordinary code. Whoever reads the server and the 3D models closely can still work some things out.

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Pages and API with live reload |
| `pnpm assets` | Puts the released assets in place and checks their size and SHA-256 |
| `pnpm vault open`, `seal`, `check`, `key` | Opens or writes the sealed answers, compares the two, makes a new key |
| `pnpm build`, `pnpm start` | Production build; runs the latest build locally |
| `pnpm build:e2e` | Build with the rule-based opponents and the hooks of the browser tests |
| `pnpm build:pages` | Build for the static host, with the API as one function; `--test` keeps the opponents and the hooks |
| `pnpm typecheck`, `pnpm lint`, `pnpm test` | TypeScript, oxlint, unit and API tests |
| `pnpm namelint` | Fails when a text of the game contains a name that is not approved |
| `pnpm size` | Checks a finished build against the download budgets |
| `pnpm test:pages` ¹ | Browser checks of the single pages |
| `pnpm e2e` ¹ | Plays the whole game in a real browser |
| `pnpm load` ¹ | Sends 20 players through the server side at once |
| `pnpm calibrate` ¹ | Plays the test messages against the configured model and compares the outcomes with the intended difficulty |
| `pnpm shots` | Takes pictures of fixed views into `qa/shots`; `--perf` measures the speed |
| `pnpm bake` | Bakes the light probes on this machine (slow) |

¹ Needs the key of the vault. `test:pages`, `e2e`, `load` and `shots` also need `pnpm build:e2e` first, and all of them but `load` an installed Chrome. With `E2E_HEADLESS=1` they run without a window in Chromium, which `pnpm exec playwright-core install chromium` provides.

## Architecture

```mermaid
flowchart LR
  subgraph B["Browser"]
    G["Game and pages<br/>React, three.js"]
    W["Robot sandbox<br/>QuickJS in a worker"]
  end
  subgraph H["Static host"]
    S["Static files"]
    F["API function<br/>Hono"]
    D[("SQLite database<br/>sessions, log")]
  end
  M["Model gateway"]
  subgraph C["GitHub"]
    V["vault.bin<br/>sealed answers"]
    A["Workflows: assets,<br/>audio, ui"]
    R["Releases with<br/>baked files"]
    P["Workflow: deploy"]
  end
  S -->|"pages, assets"| G
  G <-->|"/v1: JSON, event streams"| F
  G <-->|"code, steps"| W
  F <--> D
  F <-->|"chat, mails, papers"| M
  A --> R
  R -->|"assets.lock.json"| P
  V -->|"VAULT_KEY"| P
  P --> S
  P --> F
```

Pages and API share one origin. The game shows the computers of its rooms as the same pages that open on their own, projected onto the screens of the 3D scene. There is one implementation of each and one shared progress.

| Path | Content |
|---|---|
| `apps/web` | Vite and React Three Fiber: the game and the pages of the three rooms |
| `apps/api` | Sessions, rewards, the order of the rooms, the AI tasks, the check of robot runs; runs on Node.js and on the static host |
| `packages/scene` | Generators for geometry, materials and colliders of every room |
| `packages/robot-sim` | Courses, simulator and sandbox of the robot, and the replay for the server |
| `packages/hud` | Interface system: plain DOM, CSS and inline SVG |
| `packages/vault` | The sealed answers and their public samples |
| `tools/assets`, `tools/audio`, `tools/blender` | Models, textures, light and pictures; synthesis of all sounds; bake scripts |
| `tools/qa` | Pictures, start-up timing, test server |
| `content` | Approved names and words for the name check |

Design decisions are recorded in [`DECISIONS.md`](DECISIONS.md) and [`ADR-001-renderer.md`](ADR-001-renderer.md), both in Hungarian.

## How it works

### The order of the rooms

Every solved step is a reward in the session, signed with an HMAC, so a forged token opens nothing. The API of a room answers only when the reward of the room before is there: room 2 needs the open door of Meeting 2, room 3 a robot that has passed, the key a filed report, and the way out the key. This holds for the game, for the pages on their own and for direct requests.

### The AI systems

Room 1 and room 3 talk to a real language model through the server. In room 1 it plays two systems with realistic weaknesses, so the difficulty does not depend on how robust the current model is. In room 3 it works as well as it can.

The assistant of room 3 gets exactly the papers that you hand over and answers with structured data. The server compares it with the pile of this session and marks which contradictions have been found; it never tells which side is right. The final report is written after your decisions. If it still held an outdated figure, or the model did not answer, the server would send out a plain version of its own.

**Limits:** 120 model calls per session, 20 per minute, 1,000 characters per message. Further limits count per address. Models vary: the same message can fail once and work the next time, so every deployment plays a set of test messages against the real model.

### The robot sandbox

Your JavaScript runs in QuickJS, compiled to WebAssembly, inside a worker of the browser. It sees the robot API and nothing else: no network, no page, no timers. Limits per course are 300 forward steps, 10,000 API calls, 2 seconds and 64 MB of memory; the code may have 20 KB.

The server hands out four new courses for every submission. The browser runs the code and reports every step, and the server drives each path again on its own copy. It refuses paths that the robot cannot have taken. The server does not run the code itself, because the free hosting plan allows 10 ms of processor time per request. Someone who modifies their browser can therefore submit a hand-made but valid path. There is no leaderboard, so they only fool themselves.

### The picture

- **Light:** Blender Cycles bakes the indirect light of the project's own rooms into lightmaps, probes and panoramas. The sun is real time.
- **Flood:** a shallow water simulation, stored in a texture that moves the surface. 26 things float on it and bump into each other.
- **Papers:** about 280 sheets and notes, drawn in two calls. They slide away under your feet, and each has its own flight to its place.
- **Sound:** computed from physical models, heard from where it comes from, with an echo per room.

## Security and privacy

- **No third parties in the browser.** A strict content security policy restricts scripts, connections, fonts and workers to the game's own origin. There is no analytics and no advertising. The policy is in [`apps/web/public/_headers`](apps/web/public/_headers).
- **Keys stay on the server.** The browser never sees the key of the model gateway.
- **Model gateway.** Chat messages, mails to the email assistant and requests to the desk assistant go from the server to the gateway, with the request not to store them.
- **Session.** One `HttpOnly` cookie identifies it. The session holds the progress, the chat, the mails, the answers and the robot results. It expires seven days after the last change and is deleted at the next clean-up, which runs when somebody starts a new session.
- **Log.** A database table records game events: start and finish, time and hints, wrong attempts, robot outcomes, and the text of messages to the three AI systems. Entries carry a one-way hash instead of the session id. They have no expiry date and are not deleted automatically. Submitted robot code is not stored.
- **Addresses.** IP addresses serve as keys of rate-limit counters. These expire after at most one hour, are deleted at the next clean-up and are not part of the log.
- **In your browser.** Settings, notes and the last robot program stay in local storage.
- **Voices.** Spoken lines use the speech function of the browser, which the game does not control. They can be switched off under Settings › Audio.

Please do not enter personal data in messages to the AI systems. This list covers the code in this repository; a hosting provider may keep logs of its own.

## Assets

All visuals and sounds are generated by code in this repository. Only the typefaces come from elsewhere.

| Asset | Source |
|---|---|
| Models | Generators in `packages/scene`, written as glTF with Meshopt compression and up to three levels of detail |
| Surfaces | Generated textures, encoded as KTX2 |
| Light | Lightmaps and reflection panoramas baked with Blender Cycles; light probes for small and moving things |
| Flood | [`tools/assets/burst.mjs`](tools/assets/burst.mjs) |
| Sounds | [`tools/audio`](tools/audio), without recordings; encoded with Opus |
| Pictures of the interface | Rendered with Blender Cycles, see [`tools/blender/export`](tools/blender/export) |
| Typefaces | Instrument Serif, Barlow Condensed, Inter, JetBrains Mono and Caveat, under the SIL Open Font License |

The baked files are not in git. The workflows `assets`, `audio` and `ui` make them on GitHub's runners and publish each set as a release, and [`assets.lock.json`](assets.lock.json) pins every file by release, size and checksum. To use a new release:

```bash
node tools/assets/lock.mjs <tag>    # needs the GitHub CLI
pnpm assets
```

Steps whose input has not changed come from the cache, so the light is not baked twice. A fork that publishes its own assets has to change `repository` in `assets.lock.json` first.

## Tests and workflows

- **Unit and API tests** play a full game against the API and cover the order of the rooms, forged tokens, impossible robot paths, rate limits, simultaneous changes, the sandbox, and 300 different piles of papers. They also check that objects in the offices do not cut into each other, and that the pages and the production build do not contain what only the server may know.
- **Page checks** open and reload every address and test locked rooms, shared progress, pairing, messages from foreign origins and accessibility.
- **The playthrough** goes from the title screen through all three rooms to the last screen in a real browser.
- **The load test** sends 20 players through the server side at once.

| Workflow | Runs | Does |
|---|---|---|
| `ci` | Pull requests, pushes to `main` | Secret scan, lint, types, names, tests, build, download budgets |
| `e2e` | Same, except for changes to Markdown only | Page checks, playthrough and load test on the host's own runtime |
| `deploy` | Pushes to `main` except Markdown only, manually | Puts the game online, then plays the test messages against the real model |
| `assets` | Pushes to `main` that change the generators or bake tools, manually | Bakes, encodes and publishes a release |
| `audio` | Pushes to `main` that change `tools/audio`, manually | Computes and encodes the sounds and publishes a release |
| `ui` | Pushes that change its inputs, manually | Renders the pictures of the interface and publishes a release |
| `renders`, `shots` | Manually | Reference renders with Cycles; pictures of fixed views, drawn in software |

The runners have no graphics card, so their pictures and playthroughs say nothing about speed. Pull requests from forks have no key for the vault; they run the tests that need no answers.

## Deploy your own copy

The game runs on the free plan of Cloudflare Pages with a D1 database. The model gateway is a separate service and may cost money.

1. Fork the repository and enable its workflows under *Actions*.
2. Fill the vault with puzzles of your own: `pnpm vault key`, edit `packages/vault/src`, delete the file `.sample` in it, then `pnpm vault seal`. Store the content of `.vault-key` as the repository secret `VAULT_KEY`, and never commit it.
3. Choose a gateway and model: `LLM_URL` and `LLM_MODEL` in [`wrangler.json`](wrangler.json). You can also change the project and database names there.
4. Create the environment `production` under *Settings › Environments*, and allow only the branch `main` to use it.
5. Add the secrets to this environment:

   | Secret | Value |
   |---|---|
   | `LLM_API_KEY` | Key of the model gateway |
   | `CLOUDFLARE_API_TOKEN` | Token with the account permissions *Cloudflare Pages: Edit*, *D1: Edit* and *Account Settings: Read* |
   | `CLOUDFLARE_ACCOUNT_ID` | Optional, only if the token reaches several accounts |

6. Start the workflow `deploy`, or push to `main`.

The first run creates the project, the database and a random `HMAC_SECRET`. The log of the workflow shows the address of the game. Without the required secrets the workflow succeeds but deploys nothing.

**Limits of the free plan** (as of December 2026): 100,000 API requests and 100,000 database writes per day, and 10 ms of processor time per request. A player causes roughly 900 requests per hour, so about 110 hours of play fit into one day.

## Troubleshooting

| Problem | Remedy |
|---|---|
| `baked.gen.json` or a file in `baked/` is missing | Run `pnpm assets`. |
| A file "does not match assets.lock.json" | The download was damaged or the release has changed. Run `pnpm assets` again, then compare the release with the lock file. |
| Texts read "Sample text" | Your copy has no key for the vault, see [No spoilers](#no-spoilers-in-this-repository). |
| "Room 2 is still locked" | The rooms open in their order. The button on that page leads to the room before. |
| "The assistant is not available right now" | The build has no key or model, or the gateway refused the request. The server log shows the reason. |
| The development pages cannot reach the server | The API must run on port 8787; another program may use it. |
| `pnpm start` or `pnpm size` asks for a build | Run `pnpm build` first. |
| The game is slow | Choose Lite under Settings › Performance. |
| The picture is wrong or stays black | Add `?webgl=1` to the address to use WebGL2 instead of WebGPU. |
| `deploy` reports "Nothing was deployed: a secret is missing" | Add the required secrets. |
| `deploy` says that the token reaches several accounts | Set `CLOUDFLARE_ACCOUNT_ID`. |

## Known gaps

- Standard and High have not been measured on the hardware they are meant for, and neither has the goal of a playable start within 5 seconds. The weak laptop above needs 9 to 13 seconds on Lite.
- The picture goes dark for 1 to 2 seconds at the door to the lobby on that laptop, and longer for players who get there very quickly.
- Overlapping objects are checked automatically in the offices and on the robot course, but only by eye in the stairwell and on the street.
- The contrast of text over the 3D picture is checked by eye only.
- On Lite the edges of shadows on the desks look jagged, and the trees on the street are thinner and darker than in the reference renders.

Open questions are listed in [`QUESTIONS.md`](QUESTIONS.md) and the state of the work in [`PLAN.md`](PLAN.md), both in Hungarian.

## Licence

This repository has no licence. The code is public to read, but no permission to use, change or redistribute it has been granted beyond what GitHub's terms allow.

The typefaces are separate: they are under the SIL Open Font License, whose text lies next to the font files in [`packages/hud/fonts`](packages/hud/fonts) and [`tools/blender/fonts`](tools/blender/fonts).
