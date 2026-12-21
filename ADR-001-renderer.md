# ADR-001 – Renderelő

**Döntés:** React Three Fiber v9 + `WebGPURenderer` (`three/webgpu`), beépített WebGL2-fallbackkel, TSL-anyagokkal és TSL-utófeldolgozással. A three.js verziója rögzítve: 0.187.0.

## Mérés
`node tools/spike/run.mjs`, 2026-12-18. Gép: i5-8250U, UHD 620 (gen-9), 6 GB RAM, Chrome, 1920×1080, vsync kikapcsolva. A GPU-sort minden képkocka után kiürítjük. Tartalom: az iroda geometriája (381 ezer háromszög), uv1-es lightmap, 600 példányos `InstancedMesh`, 2048-as árnyék, AO fél felbontáson, bloom, AgX, SMAA.

| Ág | Átlag (két futás) | p99 | Indulás shaderfordítással | Draw call |
|---|---|---|---|---|
| `WebGLRenderer` | 53,6 / 57,9 ms | 62 / 70 ms | 1,7 s | 108 |
| `WebGPURenderer`, WebGL2 | 47,4 / 45,5 ms | 55 / 51 ms | 2,2 s | 96 |
| `WebGPURenderer`, WebGPU | 55,8 / 54,9 ms | 70 / 64 ms | 1,0 s | 96 |
| WebGL2 + `mx_noise` részletréteg | 48,4 ms | 60 ms | **14,6 s** | 96 |
| WebGPU + `mx_noise` részletréteg | 58,0 ms | 67 ms | **6,6 s** | 96 |

A három lánc AO- és SMAA-megvalósítása nem azonos, ezért a 10–20%-os különbségek nem rangsorolnak; annyit igazolnak, hogy a `WebGPURenderer` egyik ága sem lassabb érdemben.

Csomagméret (minifikálva, gzip / brotli): klasszikus 266 / 237 KB, WebGPU 243 / 202 KB, a jelenetgenerátor a three magjával 117 / 95 KB.

## Következmények
- A részletréteg **nem** `mx_noise`, hanem generált, csempézhető zajtextúra, mert a procedurális zaj fordítási ideje elfogadhatatlan.
- A gép Standard preseten 1080p-n nem éri el a 60 fps-t; ez a Lite preset célhardvere.
- A spike a saját képernyő-illesztést (`quadTransform`, CSS `matrix3d`) és a Rapiert nem mérte, mert renderelőfüggetlenek, és a korábbi változatban már működtek. GLB + KTX2 útvonal: lásd ADR-002 a `DECISIONS.md`-ben.
- A játék tényleges sebessége ezen a gépen: `qa/ACCEPTANCE.md`. WebGPU-n a Lite gyorsabb, mint WebGL2-n.
