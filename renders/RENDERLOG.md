# Renderelési napló

| Dátum | Futás | Workflow | Commit | Tartalom | Percek | Verziók | Eredmény |
|---|---|---|---|---|---|---|---|
| 2026-12-19 | 50446383484 | renders | main | mind a 8 kamera | 1 | ubuntu-26.04 | hiba: a rögzített Playwright nem ismeri a futtatót; azóta `ubuntu-24.04` |
| 2026-12-19 | 50446378917 | assets | main | fénypróbák, modellek | 6 | Node 24 | rendben, `assets-20261219-1` |
| 2026-12-19 | 50446887626 | renders | m4-baked-light | A, B, C, D, E, P1, P2, P3; 1920 × 1080, 80 spp | 95 (együtt) | bpy 5.0.1, ubuntu-24.04 | rendben, `renders-2`; a P1 a kezdőképernyő háttere. A C képen a TV felirata tükörírás, ez a referencia-szkriptből jön |
| 2026-12-19 | 50447317950 | assets | m4-baked-light | próbasütés, 32 spp | 5 | bpy 5.0.1 | hiba: üres fény, az anyagindexek nullázódtak |
| 2026-12-19 | 50447720657 | assets | m4-baked-light | próbasütés, 32 spp | 6 | bpy 5.0.1 | a kép jó, de sRGB-görbével mentve |
| 2026-12-19 | 50448239975 | assets | m4-baked-light | lépcsőház, 384 spp | 16 | bpy 5.0.1 | rendben; a többi helyszín leállítva a gyorsítótárazás miatt |
| 2026-12-19 | 50451869171 | assets | m4-baked-light | fény és panoráma mindhárom helyszínhez, 256 spp | 22 | bpy 5.0.1 | rendben, gyorsítótárba került |
| 2026-12-19 | 50455907684 | assets | m4-baked-light | kiadás a gyorsítótárból | 3 | bpy 5.0.1 | rendben, `assets-20261219-10`, ezt használja a játék |
| 2026-12-19 | 50456204633 | shots | m4-baked-light | 8 fotópont, Standard, WebGL2 | 4 | szoftveres rajzolás | rendben |
| 2026-12-21 | 50905000067 | renders | work/room-3 | négy új kamera | 139 | bpy 5.0.1, ubuntu-24.04 | a képek elkészültek, a kiadás hibára futott; nem használjuk őket |
| 2026-12-22 | 50933090795 | assets | work/room-3 | finom fénytérképek és felületek | 30 | bpy 5.0.1 | rendben |
| 2026-12-22 | 50941106106 | assets | work/room-3 | végleges kiadás | 4 | bpy 5.0.1 | rendben, `assets-20261222-27`, ezt használja a játék |
| 2026-12-22 | 50947155484 | shots | work/room-3 | 9 fotópont, High, WebGL2, 2560 × 1440 | 26 | szoftveres rajzolás | rendben, `shots-22`, a README képei; a két új menükép alapja is innen való |
