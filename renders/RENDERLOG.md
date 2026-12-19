# Renderelési napló

| Dátum | Futás | Workflow | Commit | Tartalom | Percek | Verziók | Eredmény |
|---|---|---|---|---|---|---|---|
| 2026-12-19 | 50446383484 | renders | main | mind a 8 kamera | 1 | ubuntu-26.04 | hiba: a rögzített Playwright nem ismeri a futtatót; azóta `ubuntu-24.04` |
| 2026-12-19 | 50446378917 | assets | main | fénypróbák, modellek | 6 | Node 24 | rendben, `assets-20261219-1` |
| 2026-12-19 | 50446887626 | renders | m4-baked-light | A, B, C, D, E, P1, P2, P3; 1920 × 1080, 80 spp | 95 (együtt) | bpy 5.0.1, ubuntu-24.04 | rendben, `renders-2`; a P1 a kezdőképernyő háttere. A C képen a TV felirata tükörírás, ez a referencia-szkriptből jön |
| 2026-12-19 | 50447317950 | assets | m4-baked-light | próbasütés, 32 spp | 5 | bpy 5.0.1 | hiba: üres fény, az anyagindexek nullázódtak |
| 2026-12-19 | 50447720657 | assets | m4-baked-light | próbasütés, 32 spp | 6 | bpy 5.0.1 | a kép jó, de sRGB-görbével mentve |
| 2026-12-19 | 50448239975 | assets | m4-baked-light | lépcsőház, 384 spp | 16 | bpy 5.0.1 | rendben; a többi helyszín leállítva a gyorsítótárazás miatt |
