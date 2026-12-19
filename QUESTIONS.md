# Kérdések a felhasználóhoz

Mindegyiknél ott az ideiglenes döntés; a munka azzal halad tovább.

| # | Kérdés | Ideiglenes döntés |
|---|---|---|
| 1 | Elfogadható, hogy a GLB-ket a jelenetgenerátor írja Blender helyett, a textúrák futásidőben készülnek KTX2 helyett, és a közvetett fény próbákból jön Cycles-lightmap helyett? (ADR-002, ADR-003) | igen |
| 2 | Melyik LLM-szolgáltató és -modell legyen, és ki adja a kulcsot? | mock adapter fut, éles kulcs nincs |
| 3 | Melyik domain alá kerül? | `escape.example.hu` helykitöltő |
| 4 | Mekkora a tárhely költségkerete, hány egyidejű játékosra méretezzünk? | a `render.yaml` a spec legkisebb fizetős csomagjait írja; nincs telepítve |
| 5 | A spec az önálló `/prompt-injection/` oldalra háttér-mélységélességet ír, az elfogadási kritérium viszont mindenhol élességet kér. Melyik érvényes? | a háttér éles |
| 6 | A játékos is kilép az utcára? | igen, a robottal együtt |
| 7 | Maradjon beépített AI-asszisztens a `/robot/` oldalon? | nincs, a játékos a saját eszközét használja |
| 8 | Az önálló `/prompt-injection/` is a zárolással induljon? | igen |
| 9 | Maradjon rejtély a katasztrófa oka? | igen |
| 10 | Legyen ranglista vagy bejelentkezés? | nincs |
| 11 | Az ajtókód „Check” mezője játékmódban is látszik a munkaállomáson (02–04. tábla). Ott is nyissa az ajtót? | csak ellenőrzi a kódot; az ajtót a billentyűzet és a kártya nyitja |
| 12 | Az „A” rangot milyen idő és tipp adja? A spec nem definiálja. | S ≤ 25 perc tipp nélkül, A ≤ 30, B ≤ 45, különben C (büntetéssel együtt) |
| 13 | Felveszed a zihálást saját hanggal? | `TODO(audio)`: szintetikus légzészaj |
| 14 | Milyen licencet kapjon a repó? | „All rights reserved” |
| 15 | Jóváhagyod a `content/glossary.md` neveit és a `content/filler.md` hangulati szövegeit? | használatban vannak |
| 16 | A megosztott beszélgetés linkje géppel nem olvasható. Van benne olyan döntés, ami a `docs/`-ban nincs? | csak a `docs/` és a brief alapján dolgozom |
| 17 | A `main` ág védelme (kötelező CI) a te beállításod: Settings › Branches. | nincs bekapcsolva |
