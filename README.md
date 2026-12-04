# Matlådan

Välj din matbutik, så sätter Matlådan ihop veckans matlådor från det som är på rea.

En guidad tur visar vägen första gången, ett steg i taget, från butikssökningen via inköpslistan (där
varje vara ska markeras) och vad veckan kostade till Laga. Den kan hoppas över, och "Visa guiden" i
sidfoten startar den igen. Handlas och Lagas steg visas också första gången de vyerna öppnas, även om
turen hoppades över.

1. Sök fram och välj en butik. Valet sparas i webbläsaren (`localStorage`).
2. Butikens erbjudanden blir en "pantry" som skickas till receptbackenden.
3. Du får en lista med idéer (lunch eller huvudrätt) med länk till receptets källa, och kan visa fler.
4. I receptet väljer du hur många matlådor du vill laga, och mängderna räknas om. Lägg receptet i
   varukorgen, så landar receptet i korgen på Handla-fliken, som räknar matlådorna.
5. Flikarna längst ner leder till Matlådor, Veckan, Handla och Laga. I Veckan lägger du ut matlådorna på
   veckans luncher och middagar, och ser veckans kostnad och besparing och vilka varor flera recept delar.
   Planen sparas i webbläsaren per butik.
6. Varje rad i inköpslistan har två knappar: "Hemma" när du redan har varan (då räknas den inte i
   kostnaden) och "I korgen" när den ligger i korgen. Att svepa raden åt vänster eller höger gör detsamma.
   Varje flytt kan ångras. Under "I korgen" och "Hemma" tar "Tillbaka till listan" tillbaka en rad, och
   "Alla tillbaka till listan" hela avdelningen. Ett flerköp som "3 för 10" räknas bara när veckan behöver så
   många, eller när hela erbjudandet är billigare.
7. När allt är klart visar `/matlador/klart/` vad veckan kostade, vad du sparade och priset per matlåda.
   Under det frågar ett kort "Hur gick handlingen?": ett betyg 1–5 och en valfri kommentar (högst 500
   tecken). Efter "Skicka" står det "Tack!", och kortet frågar inte igen samma vecka.
8. Hemma lagar du från Laga: varukorgens recept med mängderna för dina matlådor och stegen i stor stil att
   bocka av. Recepten sparas med varukorgen, så Laga fungerar utan nät och även när veckan har bytts.

Live: https://gustafthim.github.io/matladan/

## Stack

- **Frontend:** Next.js 16 (App Router) + TypeScript, statisk export (`output: "export"`) till GitHub Pages
- **Backend (`api/`):** Rust på Cloudflare Workers (`workers-rs`), med svar cachade i Workers KV
- **Tester:** Vitest och `cargo test` för logik, Playwright för gränssnittet (desktop + mobil)

## Kom igång

```sh
npm ci
npm run dev        # http://localhost:3000/matladan/
npm test           # enhetstester
npm run test:e2e   # bygger och kör Playwright mot den statiska exporten (API-anrop mockas)
```

Backenden testas i Docker, utan lokal Rust:

```sh
docker run --rm -v "$PWD/api:/app" -w /app rust:1 sh -c \
  "rustup component add rustfmt clippy && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test"
```

## Receptbackenden

`GET /recipes?ingredients=kycklingfilé,laxfilé` svarar med `{ recipes }`: alla lunch- och huvudrätter
(`lunch`, `main-course`) för skafferiet, bäst täckta först, hela recept med steg, ingredienser, tider och betyg.
Appen söker, filtrerar och visar 10 åt gången själv, och receptlådan läser samma svar.

- Två anrop till Tiny Plates per unik ingrediensuppsättning: först `/ingredients/resolve`, sedan `/pantry`
  (`language=sv`, `limit=100`) med varje namns kanoniska id där det finns. `/pantry` matchar bara id:n och
  hela kanoniska namn, så butikens produktnamn ("kotlett benfri") hittar recept först som id. Id:na säger
  också vilken reavara som täcker vilken receptrad (`onSale`); utan dem skickas och jämförs de svenska
  orden. En reavara täcker bara samma vara: ett sammansatt ord eller id matchar på sitt huvudord, det sista
  ("färskpotatis" är potatis, "kycklingbuljong" och `chicken-broth` är inte kyckling, "kycklingbröst" är det),
  utom en kort lista med samma huvudord men en annan vara (sötpotatis, kokosmjölk, jordnötssmör). Färs och
  hela styckningsdetaljer täcker aldrig varandra (lövbiff täcker inte nötfärs, och "färsk" är inte "färs"); en
  rad som Tiny Plates matchade bara med en annan vara räknas som saknad.
  Svaret sparas i KV i 7 dygn (en timme om id:na inte gick att hämta).
  Gratisnivån ger 50 anrop per dygn.
- Appen söker med upp till 100 av butikens rabatterade matvaror, 20 per anrop (fem anrop till Worker:n,
  tio till Tiny Plates för en stor butik), och slår ihop svaren. Sedan markerar den varje receptrad som
  nämner en rabatterad vara ord för ord, även en som inte söktes på.
- Inga bilder: de ägs av receptens publicister. Varje recept länkar till källan (`url`).
- Fel svarar `{ "error": { "code", "message" } }`. Tiny Plates 429 skickas vidare som 429 med `Retry-After`.
- CORS tillåter bara origins i `ALLOWED_ORIGINS` (`api/wrangler.toml`).

`GET /stores` och `GET /offers?stores=kedja:id[&cursor=…]` hämtar Primats butiksregister och en sida av en
butiks erbjudanden (`/prices?offers=1`), med Primats svar oförändrat. Primats nyckel är hemlig
(`primat_live_`) och ska enligt Primat bara användas på en server, så den ligger i Worker:n.

- Butiksregistret sparas i KV i 24 timmar och varje butiks erbjudandesida i 24 timmar. Appen hämtar
  upp till 10 sidor (1 000 rader) per butik, eftersom Primat inte kan filtrera på kategori. Butiksuppslag är
  gratis hos Primat; erbjudanden räknas mot nyckelns rader per dygn, så en butik som redan öppnats kostar inget.
- Bara anrop från origins i `ALLOWED_ORIGINS` får svar (annars 403 `origin_not_allowed`).
- Utan nyckeln svarar de 503 `price_source_not_configured`. Primats egna felkoder (till exempel
  `tryout_expired`) syns i felmeddelandet.

`POST /feedback` med `{ "rating": 1–5, "comment": "…", "chain": "willys", "demo": false }` (bara `rating`
krävs) sparar ett omdöme i KV-namnrymden `FEEDBACK` och svarar 204. Ingen databas.

- Nyckeln är `feedback:<ISO-tid>:<slumpsuffix>` och värdet `{ rating, comment, at, chain, demo }`. Inget som
  pekar ut besökaren sparas, aldrig IP-adressen.
- Kroppen får vara högst 4 KB, betyget ett heltal 1–5 och kommentaren, efter trim, högst 500 tecken (tecken,
  inte byte). Annars 400 `invalid_feedback`; en för lång kommentar avvisas, den kortas aldrig.
- Samma klient kan skicka en gång i minuten (429 `feedback_too_soon` med `Retry-After`): en KV-nyckel med en
  SHA-256 av `CF-Connecting-IP` som går ut efter 60 sekunder, KV:s kortaste tid. Det är ett farthinder, inte ett
  lås: KV är eventuellt konsistent, och en IPv4-hash går att vända genom att pröva alla adresser, därför lever
  den bara en minut och aldrig bredvid ett omdöme.
- Bara origins i `ALLOWED_ORIGINS` (annars 403 `origin_not_allowed`).
- Läs omdömena med `npm run feedback` (`scripts/feedback.mjs`): listar `feedback:`-nycklarna med din egen
  `wrangler login` och skriver ut dem, äldst först, med snittbetyget. Namnrymden skapas vid nästa deploy.

## Demoläget

Knappen "Demo" i sidhuvudet byter till påhittad data i `public/demo-data.json`: fyra påhittade kedjor
(inga riktiga kedjenamn, så att påhittade priser inte kan tas för riktiga), 21 butiker med påhittade koordinater
(Stockholm, Göteborg, Malmö och Uppsala har tre–fyra butiker var inom några kilometer), en hel prislista
per butik med veckans erbjudanden och egna lunchrecept med mängder. Då anropas ingen API, och eftersom
varje ingrediens har ett pris visas pris per matlåda (andelen av varje förpackning receptet använder, med
reapriset när varan är på rea), filtren "Högst 30/40 kr/matlåda" och sorteringen "Billigast först".
Varukorgen visar då exakt veckokostnad, besparing och pris per matlåda, och inköpslistan har märke och
förpackning för varje vara. Med riktig data har bara reavarorna pris, så där visas reavarornas summa med "≈".
Receptlådan visar också var en butik nära den valda (inom 5 km) säljer en vara billigare, på rea eller på
hyllan: minst 5 kr och 10 % billigare per vara, högst två extra butiker, och "≈ … kr/matlåda med 2 butiker
nära" vid priset när receptet blir minst 10 kr billigare. När en enda butik nära sparar minst 15 kr på receptet,
vid valt antal matlådor, föreslår ett kort "Spara … kr på …" med "Handla där också" och "Inte nu". "Inte nu"
döljer förslaget för receptet och butiken resten av veckan. "Handla där också" gör butiken till en extra butik
för veckan (högst två, med "Ångra"): i Handla hamnar då varorna som är billigare där, med samma regel på hela
radens kostnad, under "Hos … · 3,2 km" till butikens pris, och veckans kostnad och besparing räknar med det.
Båda sparas i webbläsaren per butik och ISO-vecka. Det finns bara i demoläget, och utan demo görs inget
anrop för det. Med riktig data kostar varje butik nära ett eget erbjudandeanrop till Primat, och provnyckelns
rader per dygn räcker inte till det; dessutom har Primat bara pris på erbjudanden. Det väntar därför på en
nyckel med större kvot.
Av som standard; valet sparas i webbläsaren. Ett omdöme från klart-vyn skickas ändå till Worker:n, märkt `demo`. Byt data med `npm run demo-data` (`scripts/demo/`). En ny
butik läggs sist i `PLACES`, eftersom varje butiks priser slumpas från dess plats i listan.

## Datakällor

| Källa | Används till | Nyckel | Var nyckeln bor |
| --- | --- | --- | --- |
| [Primat](https://primat.nu/api/v3) | Butiker och veckans erbjudanden | Hemlig `primat_live_…` (Bearer) | Secret `PRIMAT_API_TOKEN`, laddas upp som Worker-secret vid deploy, aldrig till webbläsaren |
| [Tiny Plates](https://api.tinyplates.dev) | Recept | Hemlig `rd_…` (Bearer) | Secret `TINYPLATES_API_KEY`, laddas upp som Worker-secret vid deploy, aldrig till webbläsaren |

Bygget får bara veta om nyckeln finns (`NEXT_PUBLIC_PRIMAT_ENABLED`). Utan `PRIMAT_API_TOKEN` visar appen påhittade exempelbutiker och exempelerbjudanden
(`src/lib/stores/mock.ts`, `src/lib/offers/mock.ts`) med samma form som Primats `Store` och `PriceRow`.

Därför valdes Primat och inte [Fyndkartan](https://github.com/Armandur/fyndkartan) (granskat 2026-12-02):

- Fyndkartan har ingen licens och ingen publik instans. Det är en skrapa man måste drifta själv, och den
  hämtar inte erbjudanden från Lidl eller City Gross.
- Primat är ett API med villkor som tillåter appar ("build products, don't resell the data").
- Primats villkor förbjuder att datan sprids vidare som dataset. Därför hämtas den live via vår API,
  bara till Matlådan, och sparas inte som publik JSON.

## CI/CD

- **Pull request:** `.github/workflows/ci.yml` kör lint, typkontroll, Vitest och Playwright för frontenden,
  och `cargo fmt`, `clippy`, `cargo test` och ett wasm32-bygge för backenden.
- **Merge till `main`:** `.github/workflows/deploy.yml` kör samma CI och deployar sedan till en av två slots.
  - Worker:n finns i två exemplar, `matladan-api` (a) och `matladan-api-b` (b). `slot.json` på sajten visar
    vilken som är live.
  - Deployen uppdaterar den som inte är live och bygger frontenden mot den. Publiceringen till GitHub Pages är
    själva bytet.
  - Den gamla slotten står orörd till nästa deploy, så öppna flikar fortsätter mot det API de byggdes för.
  - En flik som står öppen över två deployer laddar om sig en gång.
- **Byt tillbaka:** kör `.github/workflows/swap-back.yml` för hand (Actions → Byt tillbaka). Den publicerar
  förra bygget igen, som pratar med den andra slotten, och bygger inget. Kör den igen för att byta framåt.

Secrets som deployen behöver: `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit, Workers KV Storage: Edit,
Account Settings: Read), `CLOUDFLARE_ACCOUNT_ID`, `TINYPLATES_API_KEY` och, för riktiga butiker, `PRIMAT_API_TOKEN`.
