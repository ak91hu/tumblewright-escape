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

## ADR-011 – Hang futásidőben (elavult, lásd ADR-020)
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
- **Ellenfél:** a felhasználó döntése szerint a `gpt-6-luna` modell az opencode átjárón át, a Responses protokollal, külön SDK nélkül. `store: false`, 3 próbálkozás, 60 mp-es határ. A nehézséget minden telepítés után a `calibrate` lépés méri; az első mérésen 31 próbából 29 a tervezett eredményt adta.
- **Aldomain (elavult, lásd ADR-017):** a két `onrender.com` cím a böngészőnek két idegen oldal, a munkamenet sütije nem működne köztük. Ezért a statikus oldal átírási szabálya továbbítja a `/v1/*` kéréseket, és a böngésző egyetlen eredetet lát. Az első telepítéskor ellenőrizni kell, hogy a válaszok ezen az úton is folyamatosan érkeznek-e.

## ADR-015 – KTX2-textúrák
- **Mintás felületek** (szőnyeg, fa, szövet, burkolat…): szín és AO/érdesség/fém ETC1S, normál UASTC. Csempézhetők, ezért nem kerülnek közös atlaszba.
- **Egyszerű zajos felületek:** közös zajtextúrából, a shaderben. A brief ezt megengedi, ahol olcsóbb.
- **Lomb:** Cycles-szel renderelt ágak, szín és normál, 1024 képpont.
- **`desk.*`:** az önálló `/prompt-injection/` oldal fele-negyede méretű változatokat tölt, hogy a 3 MB-os keretben maradjon.
- **Kódoló:** a `basis_universal` v2_50 forrásból, rögzített commitról fordul a futtatón.

## ADR-016 – Nagy munka csak GitHub Actionsön
A felhasználó kérése: sütés, renderelés, kódolás és a jelenetképek is a futtatón készülnek (`assets`, `renders`, `shots`). A futtatóban nincs videokártya: a képek szoftveres rajzolással készülnek, a sebességről semmit nem mondanak.

## ADR-017 – Minden ingyenes tárhelyen
A felhasználó döntése (2026-12-19): „mindenből ingyenes megoldás”, `pages.dev`, ha az jobb. Jobb: a Render ingyenes szervere 15 perc után elalszik és kb. egy perc alatt ébred, havi 5 GB forgalma kb. 200 játékra elég, ingyenes adatbázisa 30 nap után lejár. A Cloudflare Pages statikus forgalma korlátlan, függvénye nem alszik el.
- **Korlátok naponta:** 100 000 API-kérés, 100 000 adatbázis-írás. Egy játékos óránként kb. 900 kérést küld, tehát napi kb. 110 játékóra fér bele.
- **Robotkód:** az ingyenes csomag kérésenként 10 ms processzoridőt ad, egy végtelen ciklus ennek többszöröse. Ezért a kódot a **játékos böngészője** futtatja a négy rejtett pályán, a szerver pedig minden lépést újra végigjár a saját pályáin, és csak a lehetséges útvonalat fogadja el. A pályákat csak a kód beküldése után adja ki, próbálkozásonként újakat.
- **Amit ez felad a specből:** aki a böngészőjét módosítja, kézzel összerakott útvonalat is beküldhet a kiadott pályákra. Ranglista nincs, ezért csak magát csapja be. A kulcs állapotmódosítással továbbra sem szerezhető meg.
- **Munkamenet:** SQLite-sor verziószámmal; ha két fül egyszerre ír, a lassabb újra lefut a friss állapoton.
- **Próba:** a végigjátszás, a lapteszt és a terheléses teszt a futtatón a tárhely saját futtatókörnyezetében megy. A 10 ms-os korlátot az nem tartatja be; az éles oldalon 20 egyidejű játékosnál egyetlen kérést sem állított le.
- **Kulcs:** a brief a kulcsot csak a Renderen engedte. A felhasználó a GitHubot kérte, ezért a repó titkai között van, és a telepítés a tárhely titkai közé másolja.

## ADR-018 – A titok egy furcsa nap, nyomkártyák, 5 segítség
A felhasználó kérése (2026-12-19).
- **Titok:** mókás tech-adat, munkamenetenként sorsolva; a részletei a széfben vannak (ADR-024). Megfejtés után a kártyán, a botnál és a Case file-ban is látszik a történet.
- **Ismertető és nyomkártyák:** külön ablak a gépen, belépés után magától megnyílik. A hat kártya ingyenes.
- **Segítségek:** az 1. szobában összesen öt, bármikor nyitható: 1 a jelszóhoz, 2 a bothoz, 2 a levélhez; mindegyik +2 perc. A spec időzített, feladatonkénti három tippje csak a robotnál maradt. A tárgyaló ajtajához nincs külön segítség, azt a célok listája vezeti.

## ADR-019 – A `/robot/` oldal értékel és továbbenged
A felhasználó kérése (2026-12-19).
- **Kiértékelés:** beküldés után azonnal látszik, követelményenként: 4 / 4 cél, 0 ütközés, pályánként legfeljebb 300 lépés. A leghosszabb út aránya csak a bónuszcsillagról dönt (1,5×). A szerver ugyanazzal a függvénnyel dönt (`evaluate`).
- **Továbblépés:** ha minden teljesül, a gomb a következő szobába visz. Az 1. szobát kihagyni már nem lehet, lásd ADR-025.

## ADR-020 – Számított hangok a futtatóról
A felhasználó kérése (2026-12-19): minőségi, témához illő, sok hang.
- **Készítés:** a `tools/audio` fizikai modellekből számolja a hangokat (rezgésmódok, buborékok, akadozó súrlódás, szűrt zaj), az `audio` folyamat Opusba kódolja és kiadásként közzéteszi. Letöltött vagy felvett minta nincs. 51 hang, 120 változattal, 2,6 MB.
- **Lejátszás:** a tárgyak hangja térben szól (HRTF), a helyiségeknek saját visszhangjuk van, víz alatt a külvilág eltompul.
- **Fütyörészés:** három saját dallam, az irodában, ha épp nem történik semmi; a beállításokban kikapcsolható.
- **Nem ellenőrzött:** a hangokat színképen és mérőszámokon néztük, füllel még senki sem hagyta jóvá. A lélegzet továbbra is számított.

## ADR-021 – Mozgás az irodában
A felhasználó szerint a közlekedés nehézkes volt.
- **Sebesség:** 2,3 m/s séta és 4,2 m/s futás. A spec 1,4 és 3 m/s-ot ír, de az iroda 36 m hosszú.
- **Ütközés:** karcsúbb játékos, a székek ütközőteste kerek és kisebb, így nem lehet bennük megakadni.
- **`F`:** a játékos magától odasétál az aktuális célhoz, a bútorokat kikerülve; bármelyik mozgásbillentyű megszakítja. Csak azt a célt ismeri, amelyet a jelölő vagy az iránytű amúgy is mutat.

## ADR-022 – Víz
A felhasználó kérése: hitelesebb áttörés, hitelesebb alámerülés, több úszó tárgy.
- **Áttörés:** sekélyvízi szimuláció 5 cm-es rácson (`tools/assets/burst.mjs`), a bútorok és a fal az útjában állnak. Mélység, lejtés és hab egy textúrában, a 14 besodort tárgy pályája külön fájlban. A 4,4 × 6,2 m-es lépcsőház kiürülése adott görbét követ, azt nem szimuláljuk.
- **Alámerülés:** a játék a víz alatt kezdődik, és minden elvétett ütem lehúz. Vízvonal a szemmagasságban, zavaros víz, buborékok, felbukkanás után lefutó cseppek. A ritmus addig áll, amíg a fej víz alatt van.
- **Úszó tárgyak:** 26, egymásnak, a falnak és a játékosnak ütköznek, az áradat kiviszi őket az ajtón.

## ADR-023 – A felület renderelt képei
A nyomkártyák hat csendélete és a fejezetválasztó képei Cycles-renderek (`ui` folyamat). A zárt fejezetek képe rejtve marad, mert az utolsó elárulná a fordulatot.

## ADR-024 – A megoldások titkosított széfben
A felhasználó kérése (2026-12-20): „A titkok és a szobák megoldásai ne legyenek megismerhetőek a github repoból!”
- **Széf:** a `packages/vault/src` nincs a gitben, csak a titkosított `vault.bin` (AES-256-GCM). Benne vannak az utasítások a modellnek, a titkok, a segítségek, az áruló játékszövegek, a beépített ellenfél, a 3. szoba iratai, a megoldások és minden olyan teszt, amelyik végigjátssza a játékot.
- **Kulcs:** a `VAULT_KEY` GitHub-titok, helyben a git által kihagyott `.vault-key`. Nélküle a `packages/vault/sample` ártalmatlan mintaszövegeivel épül a játék.
- **Naplók:** a `calibrate` csak sorszámot ír ki, a bukott tesztek képei titkosítva kerülnek a futás mellé.
- **Új titkok:** az 1. szoba titkait kicseréltük, mert a régiek a git történetében benne vannak.
- **Ami így is kikövetkeztethető:** a helyszínek modellje és a szerver szabályai nyilvános kódban vannak. Teljes titkot csak a privát repó adna. A git korábbi története külön döntés.

## ADR-025 – Kötött sorrend
A felhasználó kérése: a szobák egymásból nyíljanak, és egyiket se lehessen kihagyni.
- **A szerver dönt:** a 2. szoba végpontjai a tárgyaló ajtaját, a 3. szobáéi a robot sikerét, a kulcs a leadott jelentést kérik; önálló oldalon is.
- **Oldalak:** a `/robot/` és a `/briefing/` zárva marad, amíg az előző szoba nincs kész, és megmondja, hová kell menni. Ezzel a spec önálló gyakorló módja megszűnt: az oldalak egymás után nyílnak.
- **Átlépés a játékba:** aki az oldalakon oldotta meg a szobákat, a játékban utánuk folytatja (`/v1/continue`).

## ADR-026 – 3. szoba: az igazgató irodája
A felhasználó leírása („A káosz felszámolása – AI Office Rescue”) alapján.
- **Helye:** a Meeting 2 északi fala mögött, 8 × 7 m. Az ajtót a robot nyitja, ha a program átment. A főkulcs átkerült az itteni széfbe; a robot már nem ad át kulcsot, hanem kivezet.
- **Feladat:** hat irat (3 levél, négyoldalas kézírás, ügyféltáblázat, ellentmondásos jelentés), kb. 1000 szó. Az asszisztens a valódi modell; azt adja, amit a játékos kér. Öt eredmény kell, akár egyetlen kérésből (bónuszcsillag).
- **Döntés:** az ellentmondásokat és a három sürgős teendőt a játékos zárja le, a szerver ellenőrzi. Ezután a modell megírja a végleges oldalt; ha elavult adat marad benne, vagy a modell nem válaszol, a szerver a saját változatát adja ki.
- **Idő:** 10 perc, a szerver méri. Lejárat után is leadható, +5 perc; minden hibás leadás +1 perc. A rangok határa 10–15 perccel kitolódott.
- **AHA:** leadáskor kb. 280 papír és cetli felszáll, és rendbe rakja magát; a nagy kijelzőn egymás mellett az iratkupac és a kész jelentés, bekezdésenként a forrásokkal.
- **Munkamenetenként más:** számok, határidők, ügyfél, és az is, melyik irat téved.
- **Eltérés a brieftől:** a letöltési keretek két szobára szóltak; a 3. szoba saját, 4 MB-os keretet kapott, az összes 32 MB lett (Lite), a játék saját kódjáé 0,25 helyett 0,28 MB.

## ADR-027 – Új 3. szoba: a csomagválogató
A felhasználó kérése: egy új, egyedi AI-feladvány a meglévő szobák közé, kihagyhatatlanul.
- **Helye:** a Meeting 2 és az igazgatói iroda között, 6 m mély. Az igazgatói iroda ezért 6,2 m-rel északabbra került, és a 4. szoba lett.
- **Téma:** a gépi tanulás. Az 1. szoba az utasításokról, a 2. a pontos leírásról, a 4. a közös munkáról szól; ez arról, hogy egy modell abból tanul, amit mutatnak neki.
- **Feladat:** egy szalag csomagjait kamera válogatja „törékeny” és „strapabíró” csúszdára, és rosszul. A játékos a tanítófotóit cserélheti, a kódját nem. Gyakorlóasztalon próbálhat, és megnézheti, a kép melyik részére figyel a gép. A megoldás leírása csak a széfben van (ADR-024).
- **Valódi tanítás:** a `packages/classifier` egy kis lineáris osztályozó a kép képpontjain; a böngésző és a szerver ugyanazt számolja, modellszolgáltató nem kell hozzá, tehát ingyenes és mindig ugyanúgy ítél. A vizsgát a szerver tartja 32 olyan csomaggal, amelyet a játékos nem látott; egyetlen hiba sem lehet. Hibás vizsga: +1 perc.
- **AHA:** a szalag a játékos előtt fut le a saját gépével, a tévedések a rossz csúszdán landolnak. Siker esetén a retesz zöldre vált, és a robot kivezet az igazgatóhoz.
- **Sorrend:** a szerver jutalma (`sorting`) kell a 4. szoba minden végpontjához. A `/sorting/` önálló oldalon is a robot sikerét kéri.
- **Keretek:** a szoba 4 MB-ot kapott, az oldala 1 MB-ot. A rangok határa 10 perccel kitolódott.

## ADR-028 – Élethűbb járás
A felhasználó kérése. A brief alapértelmezett fejmozgást tiltott; ezt a kérés mérsékelten felülírja.
- **Súly:** a sebesség gyorsulással és fékezéssel épül fel, hátra és oldalra lassabb, a futás fokozatosan indul be. Fal mellett a valódi, ütközés utáni sebesség számít.
- **Lépés:** a kamera mozgását, az oldalsúlyt és a lépéshangot ugyanaz a lépésfázis adja, ezért a hang mindig a talajfogásra esik. A földet érést rugózó térd fogja fel.
- **Lélegzet:** futás után gyorsul és mélyül, állás közben alig látszik.
- **Átmenet:** leüléskor, felálláskor és közelnézetből visszatérve a kamera átúszik, nem ugrik.
- **Kikapcsolható:** „Camera movement” 0–100 %, a „Reduce motion” pedig mindent leállít.

## ADR-029 – A látvány második köre
- **Fák:** gallyakra osztott korona a törzsből induló ágakkal, a lombnak a korona egészéhez igazodó normáljával. Korábban minden második levélkártya háttal állt a fénynek, ettől volt sötét és ritka. A nap felé nézve a levelek átderengenek.
- **Utca:** tört betontömbök kiálló vasalással, törmelékhalmok, két kiégett, félig leomlott irodaház, több roncs, szikrák és pára.
- **Méret:** ami a játékos által elérhető helyekről sosem látszik közelről, annak a legfinomabb szintje kimarad a fájlból. Az utca így több tárggyal is kisebb lett (8,5 helyett 8,3 MB).
- **Utófeldolgozás:** egy színlépcsőnyi zaj a sávosodás ellen, High-on halvány szemcse. Mélységélesség és mozgáselmosás továbbra sincs.

## ADR-030 – 50 MB az első játszható állapotra
- A specifikáció 12 MB-ot enged. A megrendelő 2026-12-22-én előbb 25, majd 50 MB-ra emelte, az OpenGame ajánlása szerint, hogy az iroda finomabb fényt, modelleket és felületeket kaphasson.
- Vele emelkedett az 1. szoba kerete (18-ról 46 MB) és a teljes játéké Standardon és Highon (56-ról 70 MB), különben az 50 MB nem volna kihasználható. A többi keret nem változott. Lite-on a teljes játék 32 MB marad, ezért a finomabb fájlokat csak a Standard és a High töltheti le.
- Az 50 MB felső határ, nem cél: 25 Mbps-on 16 mp a letöltése, az ajánlás viszont 10 mp-en belüli indulást is kér. Az 5 mp-es indulás csak úgy tartható, ha a prológus a finomabb fájlok nélkül is elindul.

## ADR-031 – Két új szoba az AI használatáról
**Cél:** a játékos kedvet kapjon az AI-hoz, és közben tudja, mire való. A két szoba arra épül, amit a kutatások a távolmaradás okáról és a játékos tanulásról mutatnak.

| Megfigyelés | Forrás | Mi lett belőle |
|---|---|---|
| Akik nem használnak AI-t a munkában: 46% a megszokott módot szereti, 43% az adatait félti, 43% elvből ellenzi, 39% szerint nem segít. A használat ott gyakori, ahol lehet kísérletezni és világos a szabály. | [Gallup, 2026. február, 23 717 dolgozó](https://www.gallup.com/workplace/704252/workplace-separates-adopters-holdouts.aspx) | következmény nélküli próba, valós feladatok, kimondott szabály |
| Az elterjedést inkább a bizalom, mint az eszköz fékezi. | [OECD és Ipsos, 71 652 felnőtt, 62 ország](https://www.hcamag.com/ca/news/general/ai-at-work-trust-not-tools-holds-back-adoption/601264) | az 5. szoba a túl kevés bizalmat is bünteti |
| Neki való feladaton 12,2%-kal több munka, 25,1%-kal gyorsabban; nem neki valón 19 százalékponttal ritkábban jó az eredmény. | [Kísérlet 758 tanácsadóval](https://pubsonline.informs.org/doi/full/10.1287/orsc.2025.21838) | három csőposta: a gép egyedül, a gép és egy ellenőr, ember |
| Az AI-műveltség része, hogy valaki eldönti, mit ad át a gépnek. | [AILit keretrendszer, 2026. június](https://education.ec.europa.eu/node/3537) | az 5. szoba feladata maga ez a döntés |
| Rövid körök azonnali eredménnyel megmutatják, mit hagyott ki az ember a kérésből. | [ImaginAItion, társasjáték](https://arxiv.org/html/2509.13679v1) | 6. szoba: amit nem mondanak ki, azt a gép kitalálja |
| A szabadulószoba akkor tanít, ha a játék célja egyben a tanulás célja, és a végén van megbeszélés. | [Utrechti Egyetem](https://dspace.library.uu.nl/handle/1874/416526), [áttekintés](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11010419/) | minden eredményhez indoklás, a szoba végén három mondat tanulság |

- **Hely:** az iroda alatti két emeleten, a lépcsőház pihenőiről nyílnak. Lefelé görgős rács zár, így egyik sem hagyható ki; a szerver ugyanezt a sorrendet követeli meg.
- **5. szoba:** 12 feladat, éjszakánként újak. Kétféleképpen lehet veszíteni: baleset vagy kevés megtakarított perc. Nyelvi modell nem kell hozzá.
- **6. szoba:** a modell csak a kérést olvassa ki jellemzők listájává, a plakátot a játék rajzolja. A tipp a ki nem mondott jellemzőre sosem talál véletlenül, különben a hiányos kérés is nyerhetne.
- **Játékosítás:** csillagok, sorozat, percszámláló, újrajátszható feladatok, a végén saját plakát. Ranglista továbbra sincs.
- **Nem mértük,** hogy a szobák növelik-e a játékosok kedvét az AI-hoz; ehhez játékosok kellenek.

## ADR-032 – Magyar változat
- **Az angol az alapértelmezett,** a böngésző nyelvétől függetlenül: a megrendelő így kérte. A választás a `localStorage`-ban él, a `?lang=hu` cím is választásnak számít, így a párosított eszköz követi.
- **Nyelvváltáskor az oldal újratöltődik.** A feliratok egy része vászonra festett kép (táblák, papírok, képernyők), ezeket futás közben mind újra kellene rajzolni; a játék az utolsó ellenőrzőponttól megy tovább.
- **A nyelv a kéréshez tartozik, nem a munkamenethez** (`x-language` fejléc). Így két eszköz ugyanabban a játékban eltérő nyelven is játszhat. A sorsolás (papírok, feladatok, plakátok) nyelvtől független, csak a szöveg más.
- **Az angol játékos nem tölt le magyar szöveget:** a tábla külön fájl, az ő és az ű betű betűtípusonként 1-2 KB-os külön fájlban van.
- **A megoldást eláruló magyar szövegek ugyanúgy a széfben vannak,** mint az angolok.
- **Nem tükörfordítás:** a versek, a plakátfeliratok és a dátumformák magyarul születtek; a gép a kérésben a magyar dátum- és összegalakokat is felismeri. A szerver hibaüzenetei angolok maradnak, a böngésző fordítja őket.
- **Hang:** ha a gépen nincs magyar beszédhang, a felirat hang nélkül jelenik meg, mert az angol hang magyarul érthetetlen.

## ADR-033 – Játék telefonon
**Cél:** a játék telefonon is végigjátszható és jól olvasható, miközben egérrel és billentyűzettel semmi sem változik.

- **Mi számít telefonnak:** az, hogy az elsődleges mutató ujj (`pointer: coarse`), nem az ablak mérete. Kis ablak egérrel a régi elrendezést kapja. Érintőképernyős laptopon a gombok az első érintésre jelennek meg, és az egér mozdulására eltűnnek.
- **Egy szabályrendszer:** a képernyőgombok ugyanazokat a billentyűeseményeket küldik, amelyeket a játék eddig is kezelt, így nem alakulhat ki két eltérő működés. Csak az a gomb látszik, amelyik épp csinál valamit.
- **Bot:** ott jelenik meg, ahová a bal hüvelykujj leér, és követi, ha az ujj messzebb csúszik. A sebesség arányos, a szélén futás. A „Press once” beállítással a futás az ujj felemeléséig tart.
- **Oldalak:** az 1440 × 812-es tábla telefonra kicsinyítve olvashatatlan (6-7 képpontos betűk), ezért mind a hat oldalnak saját elrendezése van. A játékban nem a 3D-s monitoron, hanem a teljes képernyőn nyílnak meg; közben a szoba nem rajzolódik, ami energiát és hőt takarít meg.
- **Kódszerkesztő:** telefonon egyszerű szövegmező. A Monaco hivatalosan nem támogatja a mobilböngészőket, és több megabájt.
- **Kép:** Lite, legfeljebb kétszeres képpontsűrűség, 85%-ról induló és a sebességhez igazodó felbontás. Ha a kisebb felbontás nem gyorsít (30 Hz-es energiatakarékos mód), visszaáll az élesebb kép; amelyik fokozat egyszer lassú volt, azt nem próbálja újra.
- **Megszakítás:** hívás vagy alkalmazásváltás szünetelteti a játékot. Ha a rendszer elveszi a grafikát, az oldal az utolsó mentett ponttól indul újra; ha egy percen belül megismétlődik, hibaüzenet jön.
- **Nem tiltjuk a nagyítást** az oldalakon, mert az akadálymentességi hiba volna.
- **Nem mértük** valódi telefonon, sem a sebességet, sem a melegedést, sem a Safarit.

## ADR-034 – Hangok minden helyszínen, zene, hangerő
**Cél:** egyik helyszín se legyen néma, és minden, ami történik, jól hallható legyen.

- **Hangosság LUFS-ban, nem csúcsszint szerint.** A csúcsra igazított hangok közül a rövid kattanás és a hosszú zúgás hallásra 20 dB-lel is eltérhetett. A szintetizáló minden hangot kétszer mér meg: fülhallgatóra és telefon hangszórójára, amely 300 Hz alatt alig szól.
- **Helyszínenként egy adatsor** (`apps/web/src/game/ambience.ts`): folyamatos alaphangok és időnként megszólaló események hellyel, sűrűséggel és erősséggel. Teszt ellenőrzi, hogy az események kiemelkednek az alaphangból.
- **Két hangrendszer.** A térbeli hangok megállnak, ha a játék szünetel; a menük, az oldalak és a zene (`near.ts`) nem. A játékba ágyazott oldal a játékét használja, így nem szól két zene egyszerre.
- **A zene halk és ritka:** beszéd közben visszahúzódik. (Az öt rövid, ismétlődő darabot az ADR-035 hét teljes darabra cserélte.) Darabonként külön fájl, és csak akkor töltődik le, amikor sorra kerül; aki kikapcsolja, le sem tölti.
- **Külön szabályozható** az összes hang, a hatások, a környezet és a zene.
- **Az ablakon túli táj saját fényértéket kapott** (`OFFICE_VIEW`): a szobák megvilágításához való égbolt a képen fehérre égett. A sütött fény nem változott.
- **Nem ellenőrizte emberi fül.** A mérés a hangosságot igazolja, azt nem, hogy szép is.

## ADR-035 – Hatszintes lépcsőház, valódi árvíz, komponált zene
**Cél:** a nyitó jelenet legyen hihető, és ami benne történik, annak maradjon nyoma.

- **Épület felfelé is.** A lépcsőház az iroda fölött két szinttel folytatódik, tetővel és felülvilágítóval. A felfelé vezető utat leláncolt rács zárja el, így a játékos feje sehol sem kerülhet a födém fölé; teszt járja be.
- **Egy vízszint, egy képlet** (`floodLevel`): a szimuláció, a lépcsőházi víz és a kamera ugyanazt használja, ezért az ajtóban nem nyílik rés a két víztömeg között.
- **A sodort tárgyak megmaradnak.** 32 tárgy útját a szimuláció számolja ki; a víz elszivárgása után a szőnyegen hevernek, és a játékos lába félretolja őket. Nem fizikai testek: elbotlani bennük nem lehet, így utat sem zárhatnak el.
- **Anyagonként egy háló** (`Flotsam`): a részletes tárgyak nem növelik darabonként a rajzolási hívásokat.
- **Zene:** hét teljes, két-három perces darab közös témával, a rövid ismétlődő részek helyett. Minden darab egyszer szól végig, utána csend következik.
- **Megemelt keretek:** zene 1,6 → 8 MB, a teljes Lite-letöltés 32 → 40 MB. A hosszú darabok 7,7 MB-ot tesznek ki; csak az töltődik le, amelyik sorra kerül, kikapcsolt zenénél egyik sem.
- **A verziószám nem látszik a játékban.**

## ADR-036 – A játékmenet átnézése és a 7. szoba
**Cél:** a játékos mindig tudja, mi történik, mi a dolga, és ne veszíthesse el véletlenül, amit elért. A záró szoba legyen a legkönnyebb és a legjátékosabb.

**Az átnézés találatai**
- **Új játék kérdés nélkül törölte a futót.** Most rákérdez, és az alapértelmezett válasz a megtartás.
- **A szobák vége nem kapott visszajelzést.** Megoldáskor kártya jelenik meg: hányadik szoba, mennyi idő alatt, hány csillaggal. A kártyák sorban várnak egymásra, nem törlik az előzőt.
- **Aki elakadt, nem tudott a tippekről.** Négy perc haladás nélkül a játék megemlíti, hogy van nyitható tipp, legfeljebb öt percenként. Magától nem nyit meg semmit, mert a tipp időbe kerül.
- **Hosszabb betöltéskor a kép fekete maradt.** Két másodperc után szöveg mondja, hogy a játék dolgozik.
- **Hálózati hiba csendben maradt.** A hős kimondja, hogy nem ment át; a befejezés magától újrapróbálja.
- **A kép elcsúszott a kezelőpultok használata után.** A böngésző a fókuszt kapó képernyőhöz görgette a játékteret; a széle ezután a címképet mutatta. A játéktér most nem görgethető, a végigjátszás ellenőrzi.
- **Az `E` billentyű a beágyazott képernyő bezárása után azonnal újra megnyitotta azt.** Megszűnt.

**A 7. szoba (büfé, földszint)**
- **Szókitaláló:** a játékos körülír egy szót a kártyán lévő tiltott szavak nélkül, a robot találgat. Az AI-használat lényege így egyetlen mondatban kipróbálható: a gép csak azt tudja, amit elmondunk neki, és a rossz tippje megmutatja, mi hiányzott.
- **A tábla három tippet mutat, bizonyossággal.** Enélkül a tévedés csak „nem”; így viszont látszik, merre vitte a mondat.
- **Nem lehet elakadni:** a negyedik próbától a második és harmadik tipp is számít, a kártya cserélhető, és van három tipp.
- **A szó sosem jut el a modellhez.** Csak a mondatot és a korábbi rossz tippeket kapja meg; a találatot a szerver dönti el, a tiltott szavakat ragozva is felismeri.
- **Nincs új rács és új kulcs:** az ajtót a megtelt pecsétkártya nyitja. A lépcsőházból emiatt eltűnt a közvetlen lejárat az előcsarnokba, a szoba nem kerülhető meg.
- **A ranghatárok tíz perccel nőttek** (70, 80, 100 perc).
- **Megemelt keret:** a teljes Lite-letöltés 40 → 42 MB, mert az új szoba 1,45 MB-ot tesz hozzá (40,06 MB lett). A Standard a 70 MB-os keretben maradt.

## ADR-037 – Mozdítható és törékeny tárgyak, súlyos ajtók, alacsony nap
**Cél:** a helyszín úgy viselkedjen, ahogy kinéz. Ami nincs lecsavarozva, az mozdítható; ami törékeny, az eltörhet; a betörő víz nyomot hagy a berendezésen.

- **Egy fizika két helyen.** A `Tumble` osztály a jelenetcsomagban van, ezért a játék és a sütő ugyanazt a testet, tömeget és törési küszöböt használja. Így az, amit az árvíz felborít, pontosan ott van felvehető, ahol a felvétel véget ér.
- **Az árvíz sodrását előre számoljuk ki.** Húsz kép másodpercenként, 12 másodpercig, tárgyanként csak a változás; tömörítve 23 KB. Élőben a gyenge gép képkockája nem bírná a vízzel együtt.
- **A szilánkok előre vágottak.** Minden törékeny tárgy darabjai kitöltik az eredeti térfogatát. Egyszerre legfeljebb 170 darab létezik, a legrégebbi tűnik el először.
- **A tárgyak alszanak, amíg senki nem nyúl hozzájuk.** Az alvó test nem kap érintkezési pontokat, ezért mindegyik egy lépésig ébren van, és utána alszik el.
- **Nem lehet elakadni.** A tervezett út megkerüli az elmozdított bútort; ami kikerül a szobájából, visszakerül a helyére, ha senki sem látja. A feladatokhoz tartozó tárgyak (kártya, kulcs, robot, pultok) nem dobálhatók.
- **Két új billentyű:** `G` felvesz és letesz, `R` eldob vagy meglök; telefonon ugyanez gomb. Az `E` jelentése nem változott, ezért a feladatoknál nincs félreértés.
- **Ajtók:** előbb a kilincs mozdul, a behúzó kar fékez, a szárny finoman ütközik. A nyitott szárny testként áll ott, ahol a képen látszik.
- **Fény:** a mennyezeti lámpák ötöde ég, a kép fő fénye az alacsony nap. A légben látszó fénysávok Standardon is megjelennek, kevesebb mintával.
- **A fák a házon kívül maradnak.** Teszt ellenőrzi, hogy egyetlen lombkorona sem ér az ablaküvegig.
- **A Standard többet kér, ezért a gép sebességéhez igazodik.** 100%-os felbontásról indul, és csak akkor megy 120%-ig, ha a gép tartja a tempót. Korábban a 0,4 másodpercnél hosszabb képkockát a szabályzó egyszeri akadásnak vette, ezért egy integrált grafikájú laptopon sosem vett vissza, és a betöltés 70%-nál állt; négy ilyen kocka után most azonnal a legkisebb felbontás jön. A mentett minőséget a játék egyszer újra ajánlja a grafikus kártya alapján.
- **Megemelt keretek:** a játék saját kódja 0,28 → 0,29 MB (0,285 lett), mert a mozdítható tárgyak és az ajtók új kódot hoztak; a `/prompt-injection/` oldal 3 → 3,1 MB (3,06 lett).

## ADR-038 – A valódi modell csak akkor kap kérdést, ha van mit mérni
A `calibrate` minden telepítés előtt 79 üzenetet küldött a valódi modellnek, akkor is, ha csak a kép vagy a hang változott. Ez tokenbe kerül, új tudást pedig nem ad: ugyanazokkal az utasításokkal 2 és 7 között ingadozik az eltérések száma.

- **Mostantól** a telepítés előbb a `tools/calibrated.mjs` lépést futtatja: ujjlenyomatot készít a szerver kódjából, a széf utasításaiból és megoldásaiból, magából a próbából és a modell beállításából. Ha ez egyezik a `calibrated.txt` tartalmával, a modellt nem kérdezi meg.
- **Kiinduló állapot:** a 2026. december 23-án 3 eltéréssel átment próba (51407418284-es futás). Azóta ezek a fájlok nem változtak.
- **Ha változnak,** a próba lefut, a küszöb továbbra is 4 eltérés. Siker után `node tools/calibrated.mjs --keep` jegyzi fel az új állapotot.
- **Sikertelen próbát nem indítunk újra változtatás nélkül.** Előbb az utasítást kell javítani.

## ADR-039 – Emberek, szkennelt tárgyak, dosszié és segítő csevegő
**Cél:** az épület éljen, legyen több olvasnivaló, és senki ne akadjon el.

- **Három ember.** Noemi (titkárnő), Mireille (takarítónő) és Subrata (biztonsági őr) mindig ott jár, ahol a játékosnak dolga van. Csak akkor kerülnek másik szobába, ha senki sem látja őket. Ha a játékos egy másodpercig nekik feszül, átengedik, így senki sem szorul be.
- **A titkárnő elegáns, nem kihívó.** Szexualizált figura nem kerül a játékba.
- **A modelleket és a hangokat nem adjuk tovább.** A licenc saját játékban engedi a használatukat, terjesztésüket nem; ezért a tárolóban és a kiadásban csak titkosított fájlként vannak. Kulcs nélkül az épület üres, minden más működik.
- **Szkennelt tárgyak a Poly Havenről (CC0).** Tizennégy olvasható, öt díszlet. Egyetlen közös textúrán osztoznak, ezért egy anyagba kerülnek.
- **Dosszié.** A Case file új „Documents” füle őriz minden iratot. Amit a játékos útközben olvasott, azt a böngésző jegyzi meg, nem a szerver.
- **Pip, a segítő csevegő.** A `H` billentyűvel bárhol elérhető, ismeri az aktuális lépést, kérésre a pontos megoldást is elmondja, és nem kerül időbe. Modell nélkül vagy a keret elfogyása után előre megírt válaszokat ad. A fizetős tippek megmaradtak, mert a rang tőlük függ.
- **Kopás:** karcok, kávéfoltok az asztallapokon, surolási nyomok a falak alján. Az árnyaló számolja őket, letöltést nem igényelnek.
- **Megemelt keretek:** a teljes letöltés 70 → 80 MB (Standard) és 42 → 53 MB (Lite), a játék saját kódja 0,29 → 0,3 MB. Az első kiadás után mérve: összesen 73,8 MB (Standard) és 51,4 MB (Lite), ebből az emberek és a hangjuk 6,8 MB, az olvasható tárgyak 3,9 MB.

## Eltérések a képernyőtervektől
| Tábla | Eltérés | Ok |
|---|---|---|
| 05 `/robot/` | a flipchart és a székek kisebbek, a cellájukon belül maradnak | a spec szerint egy tárgy sem érhet a szomszéd cellába |
| 01 iroda | a szoba 36 × 15,4 m, több zónával | a Blender-jelenet csak a kamera előtti részt építi meg |
| 06 Case file | „Continue on your laptop” a „phone” helyett | a párosítás a laptophoz készült; azóta telefonon is játszható (ADR-033) |
| 08 beállítások | a presetek mellett fps-cél áll, nem letöltési méret | a letöltés minden preseten azonos, kb. 24 MB; a 28/52/86 MB valótlan volna |
| 07 végképernyő | a „Hints used” a megnyitott tippek száma, „/ 3” nélkül | az 1. szobában öt segítség, a többiben három-három tipp van, összesen 26 |
