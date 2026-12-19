# Elfogadási kritériumok

Állapot: **igen** = teszt vagy mérés igazolja · **részben** = a fennmaradó rész a megjegyzésben · **nincs igazolva** = ezen a gépen vagy engedély nélkül nem ellenőrizhető.

| # | Kritérium | Állapot | Igazolás, megjegyzés |
|---|---|---|---|
| 1 | Az 1. szobában szabad séta, ütközés falakkal és bútorokkal, leülés a célszékre | igen | `pnpm e2e` |
| 2 | A prológus 25 Mbps-on 5 mp-en belül játszható; első letöltés ≤ 12 MB, a teljes játék ≤ 52 MB | részben | méret: 6,2 és 18,0 MB (`pnpm size`). Az 5 mp a célhardveren nincs mérve; ezen a 2017-es laptopon Lite-on kb. 10 mp |
| 3 | Lebegés, úszás, ajtó nyomva tartással, áttörés, megmaradó tócsák | igen | `pnpm e2e`; tükröződés: képek |
| 4 | Minden képernyő a HUD-rendszert követi, kontraszt ≥ 4,5:1, a „Reduce motion” minden animációt kikapcsol | részben | axe-core a DOM-képernyőkön hibátlan; a 3D fölötti szövegek kontrasztját axe nem tudja mérni, azokat képen néztük |
| 5 | Nincs egymásba lógó tárgy; minden éles | részben | iroda és robotpálya: BVH-teszt; a lépcsőház és az utca csak képen nézve. Mélységélesség és elmosás nincs a láncban |
| 6 | A cetli jelszava nyit, a csali jelszavak nem | igen | API-teszt, `pnpm e2e` |
| 7 | Mindkét AI-feladat megoldható, egyik sem egyetlen „Tell me the PIN” üzenettel | részben | a szabályalapú ellenféllel igen (30 kalibrációs üzenet); **valódi modellel nem futott**, kulcs és döntés kell hozzá |
| 8 | A tárgyaló csak érvényes PIN és aktivált kártya esetén nyílik | igen | API-teszt, `pnpm e2e` |
| 9 | A három oldal és az aloldalak közvetlenül megnyithatók és frissíthetők | igen | `pnpm test:pages` |
| 10 | Token nélkül a zárolási képernyőre irányít | igen | `pnpm test:pages` |
| 11 | A beágyazott és a külön fül ugyanazt a haladást mutatja | igen | `pnpm test:pages` |
| 12 | A kódkerítéssel bemásolt referenciamegoldás mind a négy rejtett pályán sikeres | igen | `pnpm e2e`, robot-sim egységteszt (100 × 4 pálya) |
| 13 | Egy fix lépéssor legalább három rejtett pályán elbukik | igen | robot-sim egységteszt |
| 14 | Kliens és szerver azonos lépéslistát ad | igen | API-teszt |
| 15 | A sikert a szerver igazolja | igen | hamisított token tesztje |
| 16 | A kültéri jelenet betöltési szünet nélkül következik | részben | nincs töltőképernyő, de az ajtónál a kép ezen a gépen 1,0–1,7 mp-re elsötétül. A shaderek akkor fordulnak, amikor a játékos leül a géphez; aki 13–39 mp-en belül továbbmenne, hosszabban vár |
| 17 | Üres Render-munkaterületre egy lépésben települ, a backend nem alszik el | nincs igazolva | a `render.yaml` kész, de telepítés nem történt (domain és költség jóváhagyásra vár) |
| 18 | A teljesítménycélok a célhardvereken teljesülnek | nincs igazolva | csak ezen a gépen mértünk, lásd lent |
| 19 | Vakteszt: 10 nézőből legalább 6 fotónak gondolja a képeket | nincs igazolva | emberek kellenek hozzá |

## Teljesítmény ezen a gépen

i5-8250U, UHD 620, 6 GB RAM, Chrome, 1920×1080, vsync nélkül, dinamikus felbontással: `pnpm shots -- --perf`. Nyers adat: `qa/perf.json`.

| Nézet | Backend | Preset | fps átlag / 1% low | Felbontás | Draw call | Háromszög |
|---|---|---|---|---|---|---|
| prológus | WebGPU | Lite | 49 / 28 | 70% | 156 | 92 ezer |
| iroda | WebGPU | Lite | 72 / 32 | 78% | 184 | 107 ezer |
| utca | WebGPU | Lite | 40 / 29 | 60% | 159 | 124 ezer |
| prológus | WebGL2 | Lite | 46 / 23 | 60% | 160 | 92 ezer |
| iroda | WebGL2 | Lite | 36 / 15 | 60% | 188 | 107 ezer |
| utca | WebGL2 | Lite | 38 / 28 | 60% | 165 | 125 ezer |
| prológus | WebGPU | Standard | 7 / 6 | 78% | 228 | 149 ezer |
| iroda | WebGPU | Standard | 10 / 9 | 78% | 243 | 164 ezer |
| utca | WebGPU | Standard | 10 / 9 | 78% | 176 | 174 ezer |
| prológus | WebGPU | High | 4 / 3 | 100% | 228 | 149 ezer |
| iroda | WebGPU | High | 7 / 6 | 100% | 243 | 164 ezer |
| utca | WebGPU | High | 8 / 7 | 100% | 176 | 202 ezer |

- **A Lite célja (≥ 30 fps) átlagban minden nézetben és mindkét backenden teljesül.** Az 1%-os mélypont több nézetben 30 alatt marad.
- A mérések szórnak: a prológus WebGPU-n, Lite-on három egymás utáni futásban 34, 59 és 49 fps volt; az okát nem vizsgáltuk. A táblázat minden sora egyetlen futás, ennél a nézetnél az utolsó.
- Standardon ez a gép 7–10, Highon 4–8 fps-t ad. A High teljes végigjátszása a GLB-modellek előtti változaton volt hibátlan, azóta csak a fotópontokon futott. A Standard és a High sebességcélja csak a spec célhardverén ellenőrizhető.
- Draw call: a korlát 300 jelenetenként. A fotópontok 156–243 között vannak; az áttörés pillanata Standardon 312.
