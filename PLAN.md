# Terv

Forrás: `AGENT_BRIEF.md`, a specifikáció v2 és a 14 képernyőterv (`docs/`, helyben). Ez a fájl a munka állapotát is követi.

## Stack
pnpm monorepó · Vite · TypeScript strict · React Three Fiber v9 + `WebGPURenderer` (TSL, WebGL2-fallback) · Rapier · Zustand · natív DOM HUD (`packages/hud`) · Hono + SSE · SQLite (D1) · QuickJS-WASM a böngészőben · ingyenes statikus tárhely függvénnyel (`pages.dev`) · Blender 5.0.1 (`bpy`) GitHub Actionsön.

## Mérföldkövek
| # | Tartalom | Kész, ha |
|---|---|---|
| 0 | Leltár, szkriptek kimentése | a `tools/blender` szkriptjei lefordulnak, a terv és a kérdések megvannak |
| 1 | Repóváz, CI, három URL, `/health` | a CI zöld |
| 2 | Renderelési spike | ADR-001 mért adatokkal |
| 3 | Asset-pipeline | Release + `assets.lock.json` alapján épül a web |
| 4 | Tumblewright HUD | minden táblabeli komponens megvan natív DOM-ban, ≤ 120 KB |
| 5 | `/prompt-injection/`, `/robot/` | a táblák szerinti felület, szerveroldali ellenőrzés, nyomkártyák, 5 segítség |
| 6 | Prológus | lebegés → úszás → ajtó → áttörés végigjátszható |
| 7–8 | Iroda, tárgyaló | a teljes feladatlánc a szerver állapotára kötve |
| 9 | Kijárat | viharos utca, végképernyő, betöltési szünet nélkül |
| 11 | 3. szoba és kötött sorrend | az igazgatói iroda végigjátszható, a szobák csak sorban nyílnak, a megoldások a széfben |
| 12 | Új 3. szoba, finomabb mozgás, látvány | a csomagválogató a 2. és az igazgatói iroda között végigjátszható, a sütés és a képek a futtatókon készülnek |
| 13 | 5. és 6. szoba az AI használatáról | az éjszakai ügyelet és a nyomdaműhely a lépcsőház alsó emeletein végigjátszható, egyik sem hagyható ki |
| 14 | Magyar változat | mind a hat szoba magyarul is végigjátszható, az angol az alapértelmezett, a két nyelv szövegei hiánytalanok |
| 15 | Játék telefonon | a játék ujjal irányítható, minden oldal és menü olvasható telefonos kijelzőn, mindkét nyelven |
| 16 | Felhasználói élmény és 7. szoba | az átnézés találatai javítva, a büfé a földszinten mindkét nyelven, telefonon is végigjátszható, és nem hagyható ki |
| 17 | Mozdítható világ és látvány | a tárgyak tolhatók, felvehetők, eldobhatók és törnek; az árvíz felborítja a berendezést; a növények az üvegen kívül maradnak; a kép és a hang új sütéssel a főágon |
| 18 | Emberek, tárgyak, dosszié, segítő | a három ember bejárja a szobákat és minden lépéshez van szava; az iratok a dossziéba kerülnek; a csevegő modell nélkül is segít |
| 10 | Zárás | elfogadási kritériumok ellenőrizve, QA-kör lefutott |

## Állapot (2026-12-23)
| # | Állapot |
|---|---|
| 0–9 | kész; a CI, a végigjátszás, a lapteszt és a terheléses teszt a futtatókon zöld |
| 11 | kész: helyben a teljes végigjátszás és a lapteszt hibátlan; a valódi modellel a telepítés `calibrate` lépése méri |
| 12 | kész: a csomagválogató a 2. és az igazgatói iroda között van; a kép hat átnézési körön ment át (`qa/REVIEW.md`) |
| 13 | kész: mindkét szoba végigjátszható, a kép saját sütött fénnyel átment a 8. átnézési körön |
| 14 | kész: a böngészős próba minden szobát végigjátszik magyarul, és minden szöveg elfér |
| 16 | kész: a teljes végigjátszás, a laptesztek és a telefonos próba a futtatókon ment végig |
| 17 | kész: a dobás, a tolás, a törés és az árvíz nyoma a böngészős végigjátszásban is ellenőrzött; a hangokat emberi fül még nem hallotta |
| 15 | részben: emulált telefonon kész, valódi telefonon senki sem próbálta (ADR-033) |
| 18 | folyamatban: a kód és a helyi tesztek készen vannak; a modellek kiadása, a képek átnézése és az éles telepítés hátravan |
| 10 | részben: lásd `qa/ACCEPTANCE.md` |

A játék kint van: https://tumblewright-escape.pages.dev. Hiányzik még: mérés a célhardvereken, vakteszt, emberi légzéshang, és döntés a git korábbi történetéről (ADR-024).

## Kockázatok
- **Gyenge helyi gép** (UHD 620, 6 GB RAM, 2 GB szabad lemez): a Standard és High célok itt nem igazolhatók. Ezt minden jelentés kimondja.
- **WebGPU-érettség:** a three verziója rögzítve, minden shader egy TSL-forrásból készül, mindkét ágat fotózzuk.
- **Nehézség valódi LLM-mel:** a `gpt-6-luna` modellel 31 próbából 29 a tervezett eredményt adta. A modell szeszélyes, ugyanarra a kérésre néha nemet mond; minden telepítés újra méri.

## Nyitott kérdések
A `QUESTIONS.md` sorolja fel őket, mindegyikhez az ideiglenes döntéssel.
