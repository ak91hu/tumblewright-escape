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
| 53 | C | iroda, High | a tükörkép ferde élein apró lépcsők, a takart részeken szemcse | tovább enyhítve (#65), nyitott |
| 54 | C | 07 utca | a bal oldali fal és a lomb belseje közelről még mindig nagyon sötét | a lomb kissé világosabb, nyitott (#67) |
| 55 | C | minden szoba | a távoli lomb lapokból áll, közelről nézve felismerhető | az ablakok mögött enyhítve (#63), nyitott |

## 7. kör – részletek karnyújtásnyira (a futtatón készült képekkel, High, WebGL2)
| # | Súly | Hely | Hiba | Állapot |
|---|---|---|---|---|
| 56 | A | 3. szoba | az alagút, a pult és a szalag oldala varratok nélküli, gipszszerűen foltos tömb | javítva: hajlított lemezek, ajtók zsanérral és zárral, szellőzők, csavarok, adattábla, kábelek, állítható lábak |
| 57 | A | 07 utca | a kiégett autó a kép közepén sötét hasáb csövekből álló kerettel | javítva: ívelt karosszéria, ajtóhézagok, felnik, üléskeretek rugókkal, megnyílt motorháztető, behorpadt tető |
| 58 | B | 4. szoba | az íróasztal, az iratrendezők és a szekrénysor egyszerű dobozok | javítva: fiókok réssel, sínnel és fogantyúval, egy nyitva; iratrendező címkével és fémgyűrűvel; felkunkorodó lapok |
| 59 | B | iroda | a monitorok, a billentyűzetek és az asztallábak egy darabból állnak, a mennyezet rácsa csak rajzolt | javítva: képernyőkeret, csatlakozók, belógó kábelek, külön billentyűk, kábeltálca, varrott térelválasztó, valódi mennyezeti sínek |
| 60 | B | robot | olcsónak ható fej, sima test | javítva: lekerekített élek, panelhézagok, mély lencsék, futófelület, gumi lökhárító, hátsó ajtó |
| 61 | B | tárgyaló | az asztal két lapon áll, a kábeldob sima henger | javítva: hegesztett keret, feltekert kábel, a tábla csíptetője és tolltartója |
| 62 | B | 07 utca | az ablakok törése fekete csillag, minden táblán ugyanaz | javítva: táblánként más repedés, a kiütött keretekben szilánkok |
| 63 | B | iroda és 3. szoba ablakai | egyenletesen megvilágított, sík lombkártyák | javítva: hajlított, kisebb és sűrűbb lapok, ágvégek; az #55 közelről enyhült, távol nyitott |
| 64 | B | lépcsőház | nagy, elmosódott foltok a falon | javítva: finomabb vakolat, csavarozott karimák, korlátkonzolok, hornyolt lépcsőélek |
| 65 | B | 3. szoba, High | fogazott perem a padló tükörképében, ahol a sugár éppen csak eltalál valamit | javítva: a bizonytalan találat elhalványul; ezzel az #53 legfeltűnőbb része megszűnt |
| 66 | C | High | több képkockán átívelő élsimítás (TRAA) próbája mozgó kamerával | elvetve: a lomb elkenődött, a képernyők és cédulák betűi megkettőződtek, az élek nem lettek nyugodtabbak |
| 67 | C | 07 utca | a bal oldali fal és a borostyán továbbra is sötét, a fák belseje csak kissé világosabb (#54) | nyitott |
| 68 | C | minden szoba, High | 1-2 képpontos élek és rések ferde szögben szaggatott vonalnak látszanak | nyitott |
| 69 | A | 07 utca | az előcsarnokban is villámlott: egy időzített csapás után közvetlenül kilépve egy másodpercen belül négy felvillanás is lehetett | javítva: bent nincs időzített csapás; a számolt időzítésben legfeljebb kettő egy másodpercen belül |
| 70 | A | 07 utca | csökkentett mozgásnál a jelzőfény villogott, és a szünet menüben bekapcsolva kint nem hatott | javítva: a beállítást minden képkocka olvassa, a jelzőfény egyenletesen ég |
| 71 | B | 07 utca, High | a lángok doboza mögött hamis tükrözés | javítva: a láng nem számít teljesen fedő felületnek |
| 72 | B | menü | a minőség átállítása újratöltés előtt új megjelenítőt indított a régi anyagaival | javítva: egy oldal végig egy beállítással fut, a menü újratöltése vált |
| 73 | B | 3. és 4. szoba | az első látható képkockában minden részletességi szint egyszerre rajzolódott | javítva: az előkészítés végén minden darabból egy szint marad |
| 74 | C | szövet, üveg | negatív szám hatványa előfordulhatott az anyagokban | javítva |
| 75 | B | iroda | a lépcsőház vizének tükörképe akkor is készült, amikor a víz nem látszott | javítva: a látómezőn kívül kimarad |
| 76 | B | minden szoba | sok, szinte üres modelldarab külön rajzolási hívással | javítva: a szomszédjukhoz kerülnek; Lite-on minden mért nézetben kevesebb a hívás, mint a kör előtt |

## 8. kör – két új szoba az iroda alatt (a futtatón készült képekkel, Standard, Lite és High, WebGL2)
| # | Súly | Hely | Hiba | Állapot |
|---|---|---|---|---|
| 77 | A | 5. és 6. szoba | a pult a bejárattól nézve eltakarta az állomásokat, illetve a képkereteket | javítva: mindkét pult a nézővonalon kívül áll |
| 78 | A | 5. és 6. szoba | a nyitott ajtón át a lépcsőház helyett az ég látszott | javítva: a lépcsőház látszik, amíg az ajtónyílás a képben van |
| 79 | A | 5. szoba | a nyugati oldal és a zöld burkolat majdnem fekete | javítva: világosabb vakolat és festék, erősebb függőlámpák, három karos lámpa a rekeszek fölött, saját sütött fény |
| 80 | A | 6. szoba | sötét és szürke, a fehér tégla mennyezeti lapnak látszott | javítva: saját téglaminta, hat lámpa, amelyek a mennyezetet is megvilágítják, saját sütött fény |
| 81 | B | 6. szoba | a papír, a keretek és a lábazat szürkébb a mellettük lévő falnál: a mennyezetre világító lámpák fénye nem jutott el a szondákig | javítva: a fényforrás a legfelső szondasor alatt van |
| 82 | B | 5. szoba | a csőposta gyűrűi tömör korongnak látszottak, a cső üvege alig látszott, a függőleges csövek fénycsőnek hatottak | javítva: nyitott gyűrűk, külön üveganyag szélesebb peremmel |
| 83 | B | 6. szoba | a száradó lapokon nem látszott a nyomat, mert a papír mögött volt | javítva |
| 84 | B | 6. szoba | sötét csík a vágóasztal élén a sütött fény túl kevés képpontja miatt | javítva: az asztal a szondáktól kapja a fényt |
| 85 | B | lépcsőház, 1. és 2. emelet | az ajtó jobb oldalán fekete fal | javítva: második lámpa a pihenő fölött, újrasütött fény |
| 86 | A | lépcsőház | a pihenőről 420 rajzolási hívás | javítva: minden hely csak annyiban rajzolódik, amennyit az ajtónyílás megmutat; ami mellette van, csak a nap árnyéktérképén vesz részt |
| 87 | B | lépcsőház | a két nyitott szoba közötti lépcsőfordulóból csak az egyik szoba látszott | javítva |
| 88 | C | 6. szoba ablakai | a fák alatt üres, egyenletes gyep látszik, a távolban köd | nyitott |
| 89 | C | 5. szoba | a mennyezet alatti csövek széle távolról szaggatott vonal (#68) | nyitott |
| 90 | A | minden szoba | a táblák, plakátok és cetlik mind az elsőnek betöltött szoba fényét kapták, ezért a 6. szoba üres keretei szürkének látszottak | javítva: a szoba része az anyag kulcsának |
