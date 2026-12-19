# Döntések

## ADR-001 – Renderelő
Külön fájlban: `ADR-001-renderer.md`.

## ADR-002 – A geometria kódból készül, és GLB-ként érkezik
A helyszíneket a `packages/scene` generátorai építik, a Blender-szkriptek méreteivel és színeivel. A `tools/assets/models.mjs` ebből helyszínenként egy GLB-t ír: cellákra darabolva, három részletességi szinttel, Meshopt-tömörítéssel. Az ütközőtestek, a feliratok helye és a horgonyok ugyanebben a fájlban utaznak.
- **Szintek a generátorból:** a távoli szint letörés nélküli és kevesebb szeletű, nem utólag egyszerűsített háló. Így hibátlanok a normálok, és minden szint ugyanazokból a darabokból áll (egységteszt őrzi).
- **Váltás:** a játék kamerájának távolsága dönt, 12% hiszterézissel. A three saját `LOD`-ja az árnyék kamerájára is váltana.
- **Láthatóság:** a csukott tűzajtó mögött az iroda apró tárgyai nem rajzolódnak, a víztükörben csak a nagy felületek jelennek meg.
- **`desk.glb`:** az önálló `/prompt-injection/` oldal egy székből látszó, 1,2 MB-os irodát kap.
- **Mérve:** a letöltés 4,4 → 18,0 MB, a Standard háromszögszáma az irodában 395 → 164 ezer, a hívásoké 263 → 243. Lite-on az utca WebGL2-n 30 / 14 → 38 / 28 fps. A kódból való felépítés eddig is csak 0,01–0,3 mp volt, tehát a GLB önmagában nem gyorsít; a szintek és a darabolás igen.
- **Eltérés:** a GLB-t nem a Blender exportálja, hanem ugyanaz a generátor, amelyik a sütés bemenetét is adja. A textúrák futásidőben készülnek, **KTX2 nincs**.

## ADR-003 – Fény: próbák + valós idejű nap, lightmap nélkül
A közvetett fényt irradiance-probe (elsőrendű SH, rácsban) adja minden felületre. A nap közvetlen fénye valós idejű, egyetlen, ritkán újrarajzolt árnyéktérképpel.
- **Eltérés:** a brief Cycles-szel sütött lightmapet kér. Ez **nincs kész**. A próbákat a `tools/bake.mjs` süti, ugyanabból a geometriából, sugárkövetéssel; nem Cycles.

## ADR-004 – Reflexiós próba futásidőben
A szobák tükröződését a jelenet első megjelenítésekor rögzített, dobozra vetített kockatérkép adja, nem Cycles-panoráma.

## ADR-005 – Egyetlen utófeldolgozási lánc
Minden preset ugyanazon a láncon megy át (jelenet → kontaktárnyék → bloom → AgX → színkezelés → élsimítás), a drága lépések presetenként kapcsolnak. A Lite WebGPU-n MSAA-t, WebGL2-n SMAA-t kap (ADR-013). Így a presetek színe egyezik.

## ADR-006 – Mock LLM
A szabályalapú ellenfél a `__MOCK_LLM__` build-flag mögött van. Éles buildben a modul nem kerül a csomagba; kulcs és modell nélkül az AI-feladatok érthető hibaüzenetet adnak. Build-teszt ellenőrzi.

## ADR-007 – Commitüzenetek
A commitüzenetekben és a PR-leírásokban nincs eszköz- vagy szolgáltatónév (brief, 3. fejezet).

## ADR-008 – Az anyagok egyedi értékei uniformok
Azonos szerkezetű anyagok csak akkor osztoznak egy lefordított shaderen, ha a szövegük azonos. Ezért minden, ami anyagonként eltér (szín, skála, érdesség), uniform. Mérve ezen a gépen (1440×810, két futás): Standard 31–33 → 15–17 s, Lite 16–22 → 10 s az oldal megnyitásától a játszható állapotig.

## ADR-009 – Az áttörés shaderből, VAT nélkül
A betóduló víz alakja, pereme és habja az idő függvénye a vertex shaderben (`flood.py`, `h_office` és `f_office` nyomán). A spec 600 KB-os VAT-animációja így nem kell. A cseppek ballisztikus pályája is a shaderben számolódik.

## ADR-010 – A lépcsőház az épület magja
A prológus lépcsőháza és a kijárat lépcsőháza ugyanaz a bejárható tér, az iroda alaprajzán belül, a referenciajelenet ajtajának koordinátáin. A korai kijutást a víz zárja el: az alsó karok a kulcs megszerzéséig víz alatt vannak. A keskeny ablak ezért nem néz ki a szabadba, tejüvege mögül jön a hideg fény.

## ADR-011 – Hang futásidőben
Minden hang WebAudióval szintetizált, nincs hangfájl. A beszédet a böngésző hangja olvassa fel, kikapcsolható.

## ADR-012 – Az utca shaderei a munkaállomásnál fordulnak
Az utca előfordítása akkor indul, amikor a játékos először leül vagy a kijelzőhöz lép (`World.warm`). Mérve ezen a gépen az ajtó utáni sötétség Lite-on 14,3 → 1,0 mp, Standardon 23,4 → 1,4 mp; a záró futásokban 1,4–1,7 mp.
- **Csapda:** a fordító az azonos textúraobjektumokat egy kötésbe vonja össze. Az ég tükröződésének ezért az előfordítás előtt el kell készülnie, különben a nedves burkolat végleg csak az eget mutatja.

## ADR-013 – Ami a Lite-ot 30 fps fölé viszi
Mérve ezen a gépen, 1080p-n, az utcán (a legdrágább nézet): WebGPU 24 → 38, WebGL2 17 → 30 fps.
- **Lombozat:** Lite-on a második részletességi szint az első: minden második levél és gaz marad, a levelek 1,35-szörösre nőnek, így a korona ugyanannyit takar.
- **Fények:** kint a kijárati lámpa fénye nem létezik. Lite-on a robot fényszórója és a jelzőfény csak világít, nem vet fényt; Standardon és Highon igen.
- **Sorrend:** a talaj és a lomb a takaró tárgyak után rajzolódik, a takart képpontok árnyalása kimarad.
- **Élsimítás:** az irodában WebGPU-n az MSAA (45–62 a 28-cal szemben), WebGL2-n az SMAA (35 a 27-tel szemben) volt gyorsabb.
- **Eltérés a brieftől:** a Lite felbontásskálája 0,60-ig mehet le (a kiinduló táblában 0,67), az árnyéktérkép 2048-as (ott 1024).

## ADR-014 – Ellenfél és tárhely
- **Ellenfél:** a felhasználó döntése szerint a `gpt-6-luna` modell az opencode átjárón át, a Responses protokollal, külön SDK nélkül. `store: false`, 3 próbálkozás, 60 mp-es határ. A nehézség ezzel a modellel **még nincs kalibrálva**: kulcs kell hozzá (`pnpm --filter @tumblewright/api calibrate`).
- **Aldomain:** a két `onrender.com` cím a böngészőnek két idegen oldal, a munkamenet sütije nem működne köztük. Ezért a statikus oldal átírási szabálya továbbítja a `/v1/*` kéréseket, és a böngésző egyetlen eredetet lát. Az első telepítéskor ellenőrizni kell, hogy a válaszok ezen az úton is folyamatosan érkeznek-e.

## Eltérések a képernyőtervektől
| Tábla | Eltérés | Ok |
|---|---|---|
| 05 `/robot/` | a flipchart és a székek kisebbek, a cellájukon belül maradnak | a spec szerint egy tárgy sem érhet a szomszéd cellába |
| 01 iroda | a szoba 36 × 15,4 m, több zónával | a Blender-jelenet csak a kamera előtti részt építi meg |
| 06 Case file | „Continue on your laptop” a „phone” helyett | a spec kizárja az érintőképernyős vezérlést, a párosítást a laptophoz írja |
| 08 beállítások | a presetek mellett fps-cél áll, nem letöltési méret | a letöltés minden preseten azonos, kb. 18 MB; a 28/52/86 MB valótlan volna |
| 00 kezdőképernyő | az AVIF-háttér (51 KB) a játék High presetű jelenetéből készült, nem Cycles-ből | Cycles-render még nem futott; csere: `apps/web/src/game/title.avif` |
| 07 végképernyő | a „Hints used” a megnyitott tippek száma, „/ 3” nélkül | feladatonként három tipp van, összesen 15 |
