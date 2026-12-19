# Döntések

## ADR-001 – Renderelő
Külön fájlban: `ADR-001-renderer.md`.

## ADR-002 – A geometria kódból készül, és GLB-ként érkezik
A helyszíneket a `packages/scene` generátorai építik, a Blender-szkriptek méreteivel és színeivel. A `tools/assets/models.mjs` ebből helyszínenként egy GLB-t ír: cellákra darabolva, három részletességi szinttel, Meshopt-tömörítéssel. Az ütközőtestek, a feliratok helye és a horgonyok ugyanebben a fájlban utaznak.
- **Szintek a generátorból:** a távoli szint letörés nélküli és kevesebb szeletű, nem utólag egyszerűsített háló. Így hibátlanok a normálok, és minden szint ugyanazokból a darabokból áll (egységteszt őrzi).
- **Váltás:** a játék kamerájának távolsága dönt, 12% hiszterézissel. A three saját `LOD`-ja az árnyék kamerájára is váltana.
- **Láthatóság:** a csukott tűzajtó mögött az iroda apró tárgyai nem rajzolódnak, a víztükörben csak a nagy felületek jelennek meg.
- **`desk.glb`:** az önálló `/prompt-injection/` és `/robot/` oldal egy helyről látszó, 1,2 MB-os irodát kap (`desk.glb`, `robot.glb`).
- **Mérve:** a letöltés 4,4 → 18,0 MB, a Standard háromszögszáma az irodában 395 → 164 ezer, a hívásoké 263 → 243. Lite-on az utca WebGL2-n 30 / 14 → 38 / 28 fps. A kódból való felépítés eddig is csak 0,01–0,3 mp volt, tehát a GLB önmagában nem gyorsít; a szintek és a darabolás igen.
- **Második UV:** a nagy felületek térképét a `tools/assets/lightmap.mjs` teríti ki. Egy térkép síkvetület, ezért a három részletességi szint ugyanazt használja, és a sütés bemenete is ugyanebből jön.
- **Eltérés:** a GLB-t nem a Blender exportálja, hanem ugyanaz a generátor, amelyik a Cycles bemenetét is adja.

## ADR-003 – Fény: Cycles-lightmap, próbák és valós idejű nap
- **Nagy felületek** (padló, fal, mennyezet, asztallap, járda, aula): Cycles-szel sütött lightmap a második UV-n, OIDN-zajszűréssel, UASTC HDR KTX2-ben. Iroda 2048 × 1024, lépcsőház 1024 × 512, utca 1024 × 1024 képpont; 6–32 texel/m.
- **Apró és mozgó tárgyak:** irradiance-próbák rácsban (`tools/bake.mjs`). Több ezer apró alkatrész térképe szinte csak hézag lenne.
- **Mit tartalmaz:** az ég és a lámpák teljes fényét, a napnak viszont csak a visszavert részét; a közvetlen napfény valós idejű, éles árnyékkal.
- **Irány:** a lightmap nem tud irányt, a felületi egyenetlenség ezért csak enyhén sötétít benne.
- **Csapda:** a Blender a lebegőpontos képet színként mentette, sRGB-görbével. A sütő ezért adatként jelöli a képeit, és mentés után visszaolvassa őket.

## ADR-004 – Reflexiós panoráma Cycles-ből
Mindhárom helyszínhez 2048 × 1024-es Cycles-panoráma készül, dobozra vetítve, betöltéskor szűrve. A korábbi futásidejű felvétel megszűnt, vele az indulás utáni külön shaderfordítás is.

## ADR-005 – Egyetlen utófeldolgozási lánc
Minden preset ugyanazon a láncon megy át (jelenet → kontaktárnyék → bloom → AgX → színkezelés → élsimítás), a drága lépések presetenként kapcsolnak. A Lite WebGPU-n MSAA-t, WebGL2-n SMAA-t kap (ADR-013). Így a presetek színe egyezik.

## ADR-006 – Mock LLM
A szabályalapú ellenfél a `__MOCK_LLM__` build-flag mögött van. Éles buildben a modul nem kerül a csomagba; kulcs és modell nélkül az AI-feladatok érthető hibaüzenetet adnak. Build-teszt ellenőrzi.

## ADR-007 – Commitüzenetek
A commitüzenetekben és a PR-leírásokban nincs eszköz- vagy szolgáltatónév (brief, 3. fejezet).

## ADR-008 – Az anyagok egyedi értékei uniformok
Azonos szerkezetű anyagok csak akkor osztoznak egy lefordított shaderen, ha a szövegük azonos. Ezért minden, ami anyagonként eltér (szín, skála, érdesség), uniform. Mérve ezen a gépen (1440×810, két futás): Standard 31–33 → 15–17 s, Lite 16–22 → 10 s az oldal megnyitásától a játszható állapotig.

## ADR-009 – Az áttörés animációs textúrából
A betóduló víz testét és lejtését 90 képkockás textúra mozgatja (`tools/assets/burst.mjs`, `flood.py` képletei). A perem és a hab keskenyebb a rács lépésénél, ezért az a shaderben marad. A cseppek ballisztikus pályája is a shaderben számolódik.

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

## ADR-015 – KTX2-textúrák
- **Mintás felületek** (szőnyeg, fa, szövet, burkolat…): szín és AO/érdesség/fém ETC1S, normál UASTC. Csempézhetők, ezért nem kerülnek közös atlaszba.
- **Egyszerű zajos felületek:** közös zajtextúrából, a shaderben. A brief ezt megengedi, ahol olcsóbb.
- **Lomb:** Cycles-szel renderelt ágak, szín és normál, 1024 képpont.
- **`desk.*`:** az önálló `/prompt-injection/` oldal fele-negyede méretű változatokat tölt, hogy a 3 MB-os keretben maradjon.
- **Kódoló:** a `basis_universal` v2_50 forrásból, rögzített commitról fordul a futtatón.

## ADR-016 – Nagy munka csak GitHub Actionsön
A felhasználó kérése: sütés, renderelés, kódolás és a jelenetképek is a futtatón készülnek (`assets`, `renders`, `shots`). A futtatóban nincs videokártya: a képek szoftveres rajzolással készülnek, a sebességről semmit nem mondanak.

## Eltérések a képernyőtervektől
| Tábla | Eltérés | Ok |
|---|---|---|
| 05 `/robot/` | a flipchart és a székek kisebbek, a cellájukon belül maradnak | a spec szerint egy tárgy sem érhet a szomszéd cellába |
| 01 iroda | a szoba 36 × 15,4 m, több zónával | a Blender-jelenet csak a kamera előtti részt építi meg |
| 06 Case file | „Continue on your laptop” a „phone” helyett | a spec kizárja az érintőképernyős vezérlést, a párosítást a laptophoz írja |
| 08 beállítások | a presetek mellett fps-cél áll, nem letöltési méret | a letöltés minden preseten azonos, kb. 24 MB; a 28/52/86 MB valótlan volna |
| 07 végképernyő | a „Hints used” a megnyitott tippek száma, „/ 3” nélkül | feladatonként három tipp van, összesen 15 |
