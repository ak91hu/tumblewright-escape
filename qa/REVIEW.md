# Vizuális átnézés

A képek a `qa/shots/` alatt vannak (nem kerülnek a repóba). Újrakészítés: `pnpm build:e2e && pnpm shots`, illetve `pnpm e2e`.

Súlyosság: **A** blokkoló · **B** látható · **C** apróság.

## 1. kör
| # | Súly | Hely | Hiba | Állapot |
|---|---|---|---|---|
| 1 | A | minden nézet | a rejtett kódbillentyűzet doboza látszott a kép közepén | javítva |
| 2 | A | 02 munkaállomás | a zárak sora rácsúszott az ajtókódra | javítva |
| 3 | A | P1, stairs | a háttérben készülő tükröződés-felvétel alatt és után üres volt a 3D-kép | javítva; ok: a beragadt célkép |
| 4 | A | P3 | a cseppek shadere WebGPU-n nem fordult (foglalt attribútumnév) | javítva |
| 5 | A | P2 | vibráló, egybeeső lapok az ajtótokon | javítva |
| 6 | B | P1 | a nap átsütött a falon a vízre; túl sok fehér hab | javítva |
| 7 | B | 01 iroda | mosott, túl világos kép | javítva (expozíció, kontraszt) |
| 8 | B | 01 iroda | pöttyös élek a durva árnyéktérképtől | javítva Standardon és Highon (4096); Lite-on enyhén látszik |
| 9 | B | 07 utca | kiégett tűzfény, túl erős villámfény | javítva |
| 10 | B | 05 robot | az üvegfal oszlopa belógott az áttekintő képbe | javítva |

## 2. kör
| # | Súly | Hely | Hiba | Állapot |
|---|---|---|---|---|
| 11 | A | lépcsőház | az iroda padlója lezárta az aknát, az első két kar nem volt járható | javítva, egységteszt őrzi |
| 12 | A | ajtókód | a helyes kód visszajelzése azonnal eltűnt | javítva |
| 13 | A | kódbillentyűzet | az Enter az 1-es gombot nyomta meg OK helyett | javítva |
| 14 | B | lépcsőház | mennyezeti panelek lógtak az aknába, a peremen átvilágított az ég | javítva |
| 15 | B | cetlik a játékban | a kézírás betűtípusa nem töltődött be | javítva |
| 16 | B | 07 végképernyő | kétsoros gombok | javítva |
| 17 | B | 01 iroda | a lombkártyák közelről nagyok és lapszerűek | javítva: Cycles-szel renderelt ágak, saját normáltérképpel |
| 18 | B | 07 utca | a homlokzat repedt tábláin nem látszik a mögöttes kiégett szint | javítva: a repedt táblák lyukasak |
| 19 | C | 01 iroda | az asztali tárgyak közül a fejhallgató elnagyolt | nyitott |

## 3. kör
| # | Súly | Hely | Hiba | Állapot |
|---|---|---|---|---|
| 20 | A | előtér ajtaja | 14–23 mp sötétség, amíg az utca shaderei fordultak | javítva (ADR-012) |
| 21 | A | 07 utca | az előfordítás első változatában a burkolat csak az eget tükrözte | javítva, képpárral ellenőrizve |
| 22 | B | 02 munkaállomás | az értesítés eltakarta az ajtókód mezőjét; a felirat és az utasítás egymásra csúszott | javítva |
| 23 | B | iroda, feladatlista | a kártya jóváhagyása után is az e-mailt kérte | javítva, új lépés: „Take the pass from the printer” |
| 24 | B | 05 kijelző | a kódkerítés eltávolításáról szóló üzenet azonnal eltűnt | javítva |
| 25 | B | előtér | nagyon sötét, a bútorok alig látszanak | javítva: a kép bent világosodik, kifelé visszaáll |
| 26 | B | iroda, nyomtató | a nyomtató és a polcok dobozszerűek | javítva |

## 4. kör – sütött fény és KTX2 (a futtatón készült képekkel)
| # | Súly | Hely | Hiba | Állapot |
|---|---|---|---|---|
| 27 | A | minden nézet | a KTX2-dekódoló szövegből épített függvényt, amit a CSP tilt | javítva, a szabály lazítása nélkül |
| 28 | A | sütés | üres fény, majd sRGB-görbével mentett fényadat | javítva, a sütő visszaolvassa és ellenőrzi a fájlt |
| 29 | B | 01 iroda | foltos mennyezet, eltűnt raszter az ETC1S kerekítése miatt | javítva: a textúrák a teljes értéktartományt használják |
| 30 | B | P1 | a vízből hiányzott az EXIT-tábla tükörképe | javítva |
| 31 | B | 07 utca | telített vörös fal a tűz fényében | javítva |
| 32 | C | 01 iroda | Lite-on recés fénycsík az asztallapon az árnyék szélén | nyitott |
| 33 | C | 07 utca | a fák koronája ritkább és sötétebb, mint a referencián | nyitott |

## 5. kör – új szoba, új lomb (a futtatón készült képekkel, High, WebGL2)
| # | Súly | Hely | Hiba | Állapot |
|---|---|---|---|---|
| 34 | A | 3. szoba, konzol | a kiadott sor után a beágyazott lap magához vette a billentyűzetet, a játékos nem tudott továbbmenni | javítva, a végigjátszás őrzi |
| 35 | A | P3 | rés a lépcsőház vize és a betörő hullám között; a hullám foltos ponyvának látszott | javítva: közös vízszint az ajtóban, sodródó hab, áttetsző sekély víz |
| 36 | B | 3. és 4. szoba lapja | nem vette figyelembe a csökkentett mozgás beállítását | javítva |
| 37 | B | iroda, tárgyaló | a lomb nagy, élénksárga lapokból állt | javítva: szellős, elágazó hajtások, kisebb kártyák, mélyebb színek |
| 38 | B | minden ablak | a távoli házak kékek és túl élesek | javítva: délutáni pára, csak a kinti anyagokon |
| 39 | B | 3. szoba, tárgyaló | szaggatott napfénycsík a falak tetején | javítva: láthatatlan, csak árnyékot vető tető |
| 40 | B | 3. szoba | a sárga padlójelek pereme szaggatott fekete vonal | javítva: sík jelek |
| 41 | B | P2, P3 | az úszó palackok nyitott csövek | javítva: talp, bordák, nyak |

## 6. kör – fény, tükröződés, formák (a futtatón készült képekkel, High; WebGL2, ellenőrzésül szoftveres WebGPU)
| # | Súly | Hely | Hiba | Állapot |
|---|---|---|---|---|
| 42 | A | minden szoba | szaggatott fehér képpontok falak sarkában, lécek és asztalok peremén: az árnyéktérkép a tárgyak hátoldalát vette, ezért a falhoz érő felületekre átszivárgott a nap | javítva: a nap felőli oldal vet árnyékot |
| 43 | A | iroda, utca | a vizes padló elmosódott foltokat mutatott a bútorok tükörképe helyett | javítva Highon: tükröződés magából a képből, a pocsolyán, az epoxin és a parkettán is |
| 44 | A | iroda, tárgyaló | a székek és a dobozok sima hasábok | javítva: párnázott, ívelt ülés és háttámla; fedőlapok, ragasztószalag, jelzés, benyomódott sarkok |
| 45 | B | tárgyaló | sötét udvar a padló fehér rácsa körül, mert a sütés a szalag alatti sötétet is a padlóra mosta | javítva: a jelek kimaradnak a sütésből |
| 46 | B | P1, P2 | a tűzgátló ajtó drótüvege vonalkákra esett szét | javítva: a képpontnál vékonyabb drót árnyalattá válik |
| 47 | B | iroda, 3. szoba | nem látszott, hogy a levegőben süt a nap | javítva Highon: fénypászma és lassan szálló por; csökkentett mozgásnál a por áll |
| 48 | B | 07 utca | az eső egyforma fehér vonalakból állt, a lomb fekete kivágat, a tűz tükörképe kiégett | javítva: halványabb, változó cseppek a tűz fényével, becsapódások, világosabb lomb, korlátozott ragyogás |
| 49 | B | 07 utca | a virágláda és a pollerek sima testek | javítva: kétrészes láda peremmel és lábbal, poller talppal, sapkával, sávval |
| 50 | B | minden szoba | elmosódott sütött fény és padlóminta közelről | javítva Standardon és Highon: kétszeres felbontás, a játék indulása után töltődik |
| 51 | B | átmenetek | a szem egy képkocka alatt váltott a lépcsőház és az iroda között | javítva: a kép fokozatosan alkalmazkodik |
| 52 | B | P3 | a köd szigetszerű foltokat vágott a tükröződésbe (e kör saját hibája) | javítva: a köd, az eső és az üveg csak gyengíti a mögötte lévő tükröt |
| 53 | C | iroda, High | a tükörkép ferde élein apró lépcsők, a takart részeken szemcse | enyhítve, nyitott |
| 54 | C | 07 utca | a bal oldali fal és a lomb belseje közelről még mindig nagyon sötét | nyitott |
| 55 | C | minden szoba | a távoli lomb lapokból áll, közelről nézve felismerhető | nyitott |
