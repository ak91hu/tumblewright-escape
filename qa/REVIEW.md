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
| 17 | B | 01 iroda | a lombkártyák közelről nagyok és lapszerűek | nyitott |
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
