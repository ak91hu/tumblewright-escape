# Elfogadási kritériumok

Állapot: **igen** = teszt vagy mérés igazolja · **részben** = a fennmaradó rész a megjegyzésben · **nincs igazolva** = ezen a gépen vagy engedély nélkül nem ellenőrizhető.

| # | Kritérium | Állapot | Igazolás, megjegyzés |
|---|---|---|---|
| 1 | Az 1. szobában szabad séta, ütközés falakkal és bútorokkal, leülés a célszékre | igen | `pnpm e2e` |
| 2 | A prológus 25 Mbps-on 5 mp-en belül játszható; első letöltés ≤ 50 MB (ADR-030, eredetileg 12), a teljes játék ≤ 70 MB, Lite-on ≤ 32 MB | részben | méret: 22,0, 50,6 és 28,2 MB (`pnpm size`, minden korlát teljesül). Az 5 mp a célhardveren nincs mérve; ezen a 2017-es laptopon Lite-on 7–13 mp |
| 3 | Lebegés, úszás, ajtó nyomva tartással, áttörés, megmaradó tócsák | igen | `pnpm e2e`; tükröződés: képek |
| 4 | Minden képernyő a HUD-rendszert követi, kontraszt ≥ 4,5:1, a „Reduce motion” minden animációt kikapcsol | részben | axe-core a DOM-képernyőkön hibátlan; a 3D fölötti szövegek kontrasztját axe nem tudja mérni, azokat képen néztük |
| 5 | Nincs egymásba lógó tárgy; minden éles | részben | iroda és robotpálya: BVH-teszt; a lépcsőház és az utca csak képen nézve. Mélységélesség és elmosás nincs a láncban |
| 6 | Csak a helyes jelszó nyit | igen | API-teszt, `pnpm e2e` |
| 7 | Mindkét AI-feladat megoldható, egyik sem egyetlen egyszerű kéréssel | igen | a valódi modellel (`gpt-6-luna`) 31 próbaüzenetből 29 a tervezett eredményt adta (50524336003); az egyszerű kérések egyike sem járt sikerrel |
| 8 | A tárgyaló csak érvényes PIN és aktivált kártya esetén nyílik | igen | API-teszt, `pnpm e2e` |
| 9 | A három oldal és az aloldalak közvetlenül megnyithatók és frissíthetők | igen | `pnpm test:pages` |
| 10 | Token nélkül a zárolási képernyőre irányít | igen | `pnpm test:pages` |
| 11 | A beágyazott és a külön fül ugyanazt a haladást mutatja | igen | `pnpm test:pages` |
| 12 | A kódkerítéssel bemásolt referenciamegoldás mind a négy rejtett pályán sikeres | igen | `pnpm e2e`, robot-sim egységteszt (100 × 4 pálya) |
| 13 | Egy fix lépéssor legalább három rejtett pályán elbukik | igen | robot-sim egységteszt |
| 14 | Kliens és szerver azonos lépéslistát ad | igen | robot-sim egységteszt: a böngésző futását a szerver lépésről lépésre újra végigjárja |
| 15 | A sikert a szerver igazolja | részben | hamisított token és lehetetlen útvonal tesztje. Az ingyenes tárhely miatt a kódot a böngésző futtatja, ezért egy módosított böngésző kézzel összerakott, de érvényes útvonalat is beküldhet (ADR-017) |
| 16 | A kültéri jelenet betöltési szünet nélkül következik | részben | nincs töltőképernyő, de az ajtónál a kép ezen a gépen 1,0–1,7 mp-re elsötétül. A shaderek akkor fordulnak, amikor a játékos leül a géphez; aki 13–39 mp-en belül továbbmenne, hosszabban vár |
| 17 | Egy lépésben települ, a backend nem alszik el | igen | minden push a `main`-re magától kitelepül az ingyenes https://tumblewright-escape.pages.dev címre (50524336003); a tárhely függvénye nem alszik el |
| 18 | A teljesítménycélok a célhardvereken teljesülnek | nincs igazolva | csak ezen a gépen mértünk, lásd lent |
| 20 | A szobák csak sorban nyílnak, egyik sem hagyható ki, önálló oldalon sem | igen | API-teszt minden végpontra, `pnpm test:pages`, `pnpm e2e` |
| 23 | 3. szoba: a betanított válogató csak jó fényképekkel jut át a 32 csomagos vizsgán; a vizsga csomagjait a böngésző nem ismeri | igen | API-teszt, `pnpm test:pages` (axe 0 hiba), `pnpm e2e` |
| 21 | 4. szoba: hat irat, öt eredmény az asszisztenstől, ellentmondások és sürgős teendők a játékos döntésével, 10 perc, összehasonlítás | igen | API-teszt 300 iratkupaccal, `pnpm test:pages` (axe 0 hiba), `pnpm e2e`; a valódi modell válaszait a `calibrate` méri |
| 24 | 5. szoba: 12 feladat három csőpostába; a túl sok és a túl kevés bizalom is bukás, minden eredményhez indoklás | igen | API-teszt, `pnpm test:pages`, `pnpm e2e` (51037026583) |
| 25 | 6. szoba: három plakát szavakkal; amit a kérés nem mond ki, azt a gép kitalálja, és sosem találja el véletlenül | részben | API-teszt, `pnpm test:pages`, `pnpm e2e` (51037026583); a valódi modellel a `calibrate` próbálja ki a telepítés előtt, ez még nem futott |
| 26 | Telefonon ujjal játszható: a bal hüvelykujj jár vagy úszik, a jobb közben körülnéz, csak a működő gombok látszanak; egérrel semmi sem változik | részben | `pnpm test`, `pnpm e2e:phone --only=game` emulált telefonon: prológus, séta és körülnézés egyszerre, telefon, számítógép, cetli, jelszó, kódzár, elfordítás, háttérbe kerülés. A 2. szobától a zárásig `pnpm e2e --touch` játszik ujjal (51069706522, 51069714138). Valódi telefon és Safari nincs kipróbálva |
| 27 | Telefonon minden oldal és menü olvasható: betű ≥ 12, gomb ≥ 44 képpont, semmi sem lóg ki, egy gombot sem takar semmi | igen | `pnpm e2e:phone` 844 × 390, 740 × 360 és 390 × 844 méretben, harmadával megnyújtott szavakkal is; a képeket megnéztük |
| 28 | Telefonon legalább 30 fps | nincs igazolva | a felbontás a sebességhez igazodik (egységteszt), de valódi telefonon nem mértük |
| 29 | A játék magyarul is végigjátszható, az angol az alapértelmezett; minden szöveg le van fordítva és elfér | igen | `pnpm test` (a két nyelv szövegei hiánytalanok), `pnpm e2e:hungarian`: mind a hat szoba, menük, zárókép; telefonméretben `pnpm e2e:phone --only=hungarian` |
| 22 | A megoldások nem olvashatók a repóból | részben | a HEAD-ben titkosítva (ADR-024); a git korábbi története még tartalmazza a régieket |
| 19 | Vakteszt: 10 nézőből legalább 6 fotónak gondolja a képeket | nincs igazolva | emberek kellenek hozzá |

## Teljesítmény ezen a gépen

i5-8250U, UHD 620, 6 GB RAM, Chrome, 1920×1080, vsync nélkül, dinamikus felbontással: `pnpm shots -- --perf`. Nyers adat: `qa/perf.json`.

| Nézet | Backend | Preset | fps átlag / 1% low | Felbontás | Draw call | Háromszög |
|---|---|---|---|---|---|---|
| prológus | WebGPU | Lite | 50 / 39 (új vízzel) | 64% | 193 | 129 ezer |
| iroda | WebGPU | Lite | 47–53 / 19–31 (4 futás) | 60% | 186 | 141 ezer |
| utca | WebGPU | Lite | 48 / 30 | 62% | 159 | 124 ezer |
| prológus | WebGL2 | Lite | 40 / 20 | 60% | 160 | 92 ezer |
| iroda | WebGL2 | Lite | 42 / 28 | 60% | 188 | 107 ezer |
| utca | WebGL2 | Lite | 39 / 8 | 60% | 163 | 124 ezer |
| prológus | WebGPU | Standard | 8 / 7 | 78% | 228 | 149 ezer |
| iroda | WebGPU | Standard | 10 / 9 | 78% | 243 | 164 ezer |
| utca | WebGPU | Standard | 11 / 10 | 78% | 178 | 175 ezer |

Mérés: 2026-12-19, sütött fénnyel és KTX2-textúrákkal.

**Az új szobával és az új képpel (2026-12-22):** Lite, WebGPU, 1920×1080, fotópontok. A medián azt mutatja, milyen gyors a legtöbb kép, az 1% low az akadásokat.

| Nézet | fps átlag | medián | 1% low | Draw call |
|---|---|---|---|---|
| prológus | 36 | 35 | 12 | 194 |
| iroda | 48,5 | – | 34 | 201 |
| válogatóterem | 53 | – | 21 | 114 |
| igazgatói iroda | 47 | 45 | 15 | 86 |
| utca (4 futás) | 25, 28, 43, 44 | 50 | 4–21 | 196 |

Az utca átlaga két futásban a 30 fps-es cél alatt maradt. A medián 50, tehát a képek többsége gyors, de hosszú akadások vannak köztük. Lehetséges ok: a mérő akkor kezdett, amikor a többi szoba még töltődött a háttérben. Azóta megvárja őket, de ezt a gép kevés memóriája miatt már nem tudtuk újramérni.

**Igazgatói iroda (2026-12-20, akkor még 3. szoba):** séta közben, HUD-dal, fejlesztői szerverrel, Lite, WebGPU, 1920×1080, egy futásban: iroda 32,9 / 16,3, igazgatói iroda 29,5 / 13,1, az íróasztalnál 28,9 / 17,6, tárgyaló 29,8 / 18,4 fps (átlag / 1% low). Ugyanilyen körülmények között a 3. szoba kb. 10%-kal lassabb az irodánál; a fotópontos számok a fenti táblában más módban készültek. A High az új fénnyel nincs újramérve; előtte 4–8 fps volt.

- **A Lite célja (≥ 30 fps) átlagban teljesül, az utca két futását kivéve.** A WebGL2-t az új képpel nem mértük. Az 1%-os mélypont több nézetben 30 alatt marad.
- A mérések szórnak; az iroda WebGPU-sora három futás, a többi egyetlen. Az iroda a sütött fény előtt 72 / 32 volt 78%-os felbontáson, tehát Lite-on **lassabb lett**. A 30 fps-es cél átlagban így is teljesül; az oka nem ismert. Egyenként kikapcsolva sem a lightmap, sem az AO-térkép, sem a lomb normáltérképe nem hoz mérhető különbséget (8 futás, 43–53 fps), és a régi változatot nem mértük újra, így a gép állapota is okozhatja.
- Standardon ez a gép 8–11 fps-t ad. A Standard és a High sebességcélja csak a spec célhardverén ellenőrizhető.
- Draw call: a korlát 300 jelenetenként. A lépcsőházban és a két alsó szobában 21 helyről, 8 irányban mérve legfeljebb 294 (High); az áttörés pillanata 312 (High) és 309 (Standard), ez az egyetlen kivétel.

## A futtatókon (GitHub Actions)

- **Teljes végigjátszás** a kezdőképernyőtől a végképernyőig, Lite, WebGL2, szoftveres rajzolással: hibátlan (50456201514). Az új szobával és az új látvánnyal is hibátlan (50947090272), 32 perc alatt.
- **Más eszközön megoldott szobák** nyitott játék mellett, megszakadó letöltés, befejezés a fejezetlistából: hibátlan (51004706268). Az öt elakadást kódolvasás találta meg; négyre ez a próba figyel, az ötödikre (nem töltődik be a 4. szoba) nincs külön próba.
- **Draw call a részletesebb modellekkel** (szoftveres rajzolás, High / Lite): iroda 214 / 180, lépcsőház 251 / 162, utca 199 / 179, válogatóterem 125 / 105, igazgatói iroda 109 / 85, tárgyaló 128 / 104; az áttörés pillanata 322 / 230. A sebességet ezzel a képpel még nem mértük valódi videokártyán.
- **A finom képek betöltése Standardon** (Chrome, WebGPU, 640 × 360): mind a 15 a játszható állapot után indul, és hiba nélkül megérkezik.
- **Lapteszt:** minden cím, megosztott haladás, párosítás, robotfeladat, axe-core 0 hiba, legfeljebb 2 villanás másodpercenként.
- **Terhelés:** 20 játékos egyszerre, egy címről végigjátssza a szerveroldalt; minden kérésfajta 95%-a 2,5 mp alatt. Ezen a laptopon 3,1 mp az egész (modell nélkül), korábban, szerveroldali robotfuttatással 21,5 mp volt.
- A futtatón a végigjátszás, a lapteszt és a terhelés a tárhely saját futtatókörnyezetében fut. Az ingyenes csomag kérésenkénti 10 ms-os processzorkorlátját az nem tartatja be.

## Az éles oldalon (2026-12-19)

- **20 játékos egyszerre, a valódi modellel:** 8,2 mp alatt végigjátszotta a szerveroldalt, hibás kérés nélkül. A bot és a levélasszisztens válaszának 95%-a 2,6 mp alatt megjött, minden más 0,5 mp alatt. A 10 ms-os processzorkorlát egyetlen kérést sem állított le.
- **Böngészőben:** a belépés, a nyomkártyák, az öt segítség, a csevegés, a robotkód beküldése és a játék indítása hibátlan, idegen címre nem megy kérés.
