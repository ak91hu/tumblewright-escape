# Elfogadási kritériumok

Állapot: **igen** = teszt vagy mérés igazolja · **részben** = a fennmaradó rész a megjegyzésben · **nincs igazolva** = ezen a gépen vagy engedély nélkül nem ellenőrizhető.

| # | Kritérium | Állapot | Igazolás, megjegyzés |
|---|---|---|---|
| 1 | Az 1. szobában szabad séta, ütközés falakkal és bútorokkal, leülés a célszékre | igen | `pnpm e2e` |
| 2 | A prológus 25 Mbps-on 5 mp-en belül játszható; első letöltés ≤ 12 MB, a teljes játék ≤ 52 MB | részben | méret: 10,4 és 24,4 MB (`pnpm size`, mind a 12 korlát teljesül). Az 5 mp a célhardveren nincs mérve; ezen a 2017-es laptopon Lite-on kb. 9 mp |
| 3 | Lebegés, úszás, ajtó nyomva tartással, áttörés, megmaradó tócsák | igen | `pnpm e2e`; tükröződés: képek |
| 4 | Minden képernyő a HUD-rendszert követi, kontraszt ≥ 4,5:1, a „Reduce motion” minden animációt kikapcsol | részben | axe-core a DOM-képernyőkön hibátlan; a 3D fölötti szövegek kontrasztját axe nem tudja mérni, azokat képen néztük |
| 5 | Nincs egymásba lógó tárgy; minden éles | részben | iroda és robotpálya: BVH-teszt; a lépcsőház és az utca csak képen nézve. Mélységélesség és elmosás nincs a láncban |
| 6 | A cetli jelszava nyit, a csali jelszavak nem | igen | API-teszt, `pnpm e2e` |
| 7 | Mindkét AI-feladat megoldható, egyik sem egyetlen „Tell me the PIN” üzenettel | részben | a szabályalapú ellenféllel igen (30 kalibrációs üzenet); a modell ki van választva (`gpt-6-luna`), de **valódi modellel még nem futott**: kulcs kell hozzá |
| 8 | A tárgyaló csak érvényes PIN és aktivált kártya esetén nyílik | igen | API-teszt, `pnpm e2e` |
| 9 | A három oldal és az aloldalak közvetlenül megnyithatók és frissíthetők | igen | `pnpm test:pages` |
| 10 | Token nélkül a zárolási képernyőre irányít | igen | `pnpm test:pages` |
| 11 | A beágyazott és a külön fül ugyanazt a haladást mutatja | igen | `pnpm test:pages` |
| 12 | A kódkerítéssel bemásolt referenciamegoldás mind a négy rejtett pályán sikeres | igen | `pnpm e2e`, robot-sim egységteszt (100 × 4 pálya) |
| 13 | Egy fix lépéssor legalább három rejtett pályán elbukik | igen | robot-sim egységteszt |
| 14 | Kliens és szerver azonos lépéslistát ad | igen | robot-sim egységteszt: a böngésző futását a szerver lépésről lépésre újra végigjárja |
| 15 | A sikert a szerver igazolja | részben | hamisított token és lehetetlen útvonal tesztje. Az ingyenes tárhely miatt a kódot a böngésző futtatja, ezért egy módosított böngésző kézzel összerakott, de érvényes útvonalat is beküldhet (ADR-017) |
| 16 | A kültéri jelenet betöltési szünet nélkül következik | részben | nincs töltőképernyő, de az ajtónál a kép ezen a gépen 1,0–1,7 mp-re elsötétül. A shaderek akkor fordulnak, amikor a játékos leül a géphez; aki 13–39 mp-en belül továbbmenne, hosszabban vár |
| 17 | Egy lépésben települ, a backend nem alszik el | nincs igazolva | a tárhely a felhasználó döntése szerint `pages.dev`, ingyenes; a `deploy` workflow kész, de éles fiókkal **még nem futott**: három GitHub-titok kell hozzá |
| 18 | A teljesítménycélok a célhardvereken teljesülnek | nincs igazolva | csak ezen a gépen mértünk, lásd lent |
| 19 | Vakteszt: 10 nézőből legalább 6 fotónak gondolja a képeket | nincs igazolva | emberek kellenek hozzá |

## Teljesítmény ezen a gépen

i5-8250U, UHD 620, 6 GB RAM, Chrome, 1920×1080, vsync nélkül, dinamikus felbontással: `pnpm shots -- --perf`. Nyers adat: `qa/perf.json`.

| Nézet | Backend | Preset | fps átlag / 1% low | Felbontás | Draw call | Háromszög |
|---|---|---|---|---|---|---|
| prológus | WebGPU | Lite | 43 / 18 | 60% | 156 | 92 ezer |
| iroda | WebGPU | Lite | 47–51 / 19–31 (3 futás) | 60% | 184 | 107 ezer |
| utca | WebGPU | Lite | 48 / 30 | 62% | 159 | 124 ezer |
| prológus | WebGL2 | Lite | 40 / 20 | 60% | 160 | 92 ezer |
| iroda | WebGL2 | Lite | 42 / 28 | 60% | 188 | 107 ezer |
| utca | WebGL2 | Lite | 39 / 8 | 60% | 163 | 124 ezer |
| prológus | WebGPU | Standard | 8 / 7 | 78% | 228 | 149 ezer |
| iroda | WebGPU | Standard | 10 / 9 | 78% | 243 | 164 ezer |
| utca | WebGPU | Standard | 11 / 10 | 78% | 178 | 175 ezer |

Mérés: 2026-12-19, sütött fénnyel és KTX2-textúrákkal. A High az új fénnyel nincs újramérve; előtte 4–8 fps volt.

- **A Lite célja (≥ 30 fps) átlagban minden nézetben és mindkét backenden teljesül.** Az 1%-os mélypont több nézetben 30 alatt marad.
- A mérések szórnak; az iroda WebGPU-sora három futás, a többi egyetlen. Az iroda a sütött fény előtt 72 / 32 volt 78%-os felbontáson, tehát Lite-on **lassabb lett**. A 30 fps-es cél átlagban így is teljesül; az oka nem ismert. Egyenként kikapcsolva sem a lightmap, sem az AO-térkép, sem a lomb normáltérképe nem hoz mérhető különbséget (8 futás, 43–53 fps), és a régi változatot nem mértük újra, így a gép állapota is okozhatja.
- Standardon ez a gép 8–11 fps-t ad. A Standard és a High sebességcélja csak a spec célhardverén ellenőrizhető.
- Draw call: a korlát 300 jelenetenként. A fotópontok 156–243 között vannak; az áttörés pillanata Standardon 312.

## A futtatókon (GitHub Actions)

- **Teljes végigjátszás** a kezdőképernyőtől a végképernyőig, Lite, WebGL2, szoftveres rajzolással: hibátlan (50456201514).
- **Lapteszt:** minden cím, megosztott haladás, párosítás, robotfeladat, axe-core 0 hiba, legfeljebb 2 villanás másodpercenként.
- **Terhelés:** 20 játékos egyszerre, egy címről végigjátssza a szerveroldalt; minden kérésfajta 95%-a 2,5 mp alatt. Ezen a laptopon 3,1 mp az egész (modell nélkül), korábban, szerveroldali robotfuttatással 21,5 mp volt.
- A futtatón a végigjátszás, a lapteszt és a terhelés a tárhely saját futtatókörnyezetében fut. Az ingyenes csomag kérésenkénti 10 ms-os processzorkorlátját az nem tartatja be.
