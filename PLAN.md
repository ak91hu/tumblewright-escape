# Terv

Forrás: `AGENT_BRIEF.md`, a specifikáció v2 és a 14 képernyőterv (`docs/`, helyben). Ez a fájl a munka állapotát is követi.

## Stack
pnpm monorepó · Vite · TypeScript strict · React Three Fiber v9 + `WebGPURenderer` (TSL, WebGL2-fallback) · Rapier · Zustand · natív DOM HUD (`packages/hud`) · Fastify + SSE · Redis-protokollú kulcstár · Postgres · QuickJS-WASM · Blender 5.0.1 (`bpy`) GitHub Actionsön.

## Mérföldkövek
| # | Tartalom | Kész, ha |
|---|---|---|
| 0 | Leltár, szkriptek kimentése | a `tools/blender` szkriptjei lefordulnak, a terv és a kérdések megvannak |
| 1 | Repóváz, CI, három URL, `/health` | a CI zöld |
| 2 | Renderelési spike | ADR-001 mért adatokkal |
| 3 | Asset-pipeline | Release + `assets.lock.json` alapján épül a web |
| 4 | Tumblewright HUD | minden táblabeli komponens megvan natív DOM-ban, ≤ 120 KB |
| 5 | `/prompt-injection/`, `/robot/` | a táblák szerinti felület, szerveroldali ellenőrzés |
| 6 | Prológus | lebegés → úszás → ajtó → áttörés végigjátszható |
| 7–8 | Iroda, tárgyaló | a teljes feladatlánc a szerver állapotára kötve |
| 9 | Kijárat | viharos utca, végképernyő, betöltési szünet nélkül |
| 10 | Zárás | elfogadási kritériumok ellenőrizve, QA-kör lefutott |

## Állapot (2026-12-18)
| # | Állapot |
|---|---|
| 0, 2, 4, 5, 6, 7–8, 9 | kész; a végigjátszás automatikus tesztje a kezdőképernyőtől a végképernyőig fut |
| 1 | a workflow-k megvannak, de még egyszer sem futottak: a repó nincs publikálva |
| 3 | részben: a GLB + Meshopt + LOD lánc kész és a játék azt tölti be; a fénypróbák helyben sülnek. Hiányzik: KTX2, Cycles-lightmap, az első Release |
| 10 | részben: lásd `qa/ACCEPTANCE.md` |

Hiányzik még: Cycles-referenciarenderek, kalibrálás valódi LLM-mel, telepítés a Renderre, mérés a célhardvereken, terheléses teszt, vakteszt, emberi légzéshang.

## Kockázatok
- **Gyenge helyi gép** (UHD 620, 6 GB RAM, 2 GB szabad lemez): a Standard és High célok itt nem igazolhatók. Ezt minden jelentés kimondja.
- **WebGPU-érettség:** a three verziója rögzítve, minden shader egy TSL-forrásból készül, mindkét ágat fotózzuk.
- **Nehézség valódi LLM-mel:** kulcs és modell nélkül csak a szabályalapú mock kalibrált.

## Nyitott kérdések
A `QUESTIONS.md` sorolja fel őket, mindegyikhez az ideiglenes döntéssel.
