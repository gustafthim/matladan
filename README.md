# Matlådan

Välj din matbutik, så sätter Matlådan ihop veckans matlådor från det som är på rea.

1. Sök fram och välj en butik. Valet sparas i webbläsaren (`localStorage`).
2. Butikens erbjudanden blir en "pantry" som skickas till receptbackenden.
3. Du får en lista med idéer (lunch eller huvudrätt) med länk till receptets källa, och kan visa fler.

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
npm run test:e2e   # bygger och kör Playwright mot den statiska exporten (receptanrop mockas)
```

Backenden testas i Docker, utan lokal Rust:

```sh
docker run --rm -v "$PWD/api:/app" -w /app rust:1 sh -c \
  "rustup component add rustfmt clippy && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test"
```

## Receptbackenden

`GET /recipes?ingredients=kycklingfilé,laxfilé&page=1` svarar med `{ recipes, page, pageSize, total, hasMore }`.

- Ett anrop till Tiny Plates `/pantry` (`language=sv`, `limit=100`) per unik ingrediensuppsättning.
  Recept som är lunch eller huvudrätt (`lunch`, `main-course`) sparas i KV i 7 dygn, och
  sidindelningen (10 per sida) görs över den cachen. Gratisnivån ger 50 anrop per dygn.
- Inga bilder: de ägs av receptens publicister. Varje idé länkar till källan (`url`).
- Fel svarar `{ "error": { "code", "message" } }`. Tiny Plates 429 skickas vidare som 429 med `Retry-After`.
- CORS tillåter bara origins i `ALLOWED_ORIGINS` (`api/wrangler.toml`).

## Datakällor

| Källa | Används till | Nyckel | Var nyckeln bor |
| --- | --- | --- | --- |
| [Primat](https://primat.nu/api/v3) | Butiker och veckans erbjudanden | Publishable key (`primat_pk_…`), låst till `https://gustafthim.github.io` | Secret `PRIMAT_PUBLISHABLE_KEY`, inbyggd i bundlen vid bygget |
| [Tiny Plates](https://api.tinyplates.dev) | Recept | Hemlig `rd_…` (Bearer) | Secret `TINYPLATES_API_KEY`, laddas upp som Worker-secret vid deploy, aldrig till webbläsaren |

Utan `PRIMAT_PUBLISHABLE_KEY` visar appen påhittade exempelbutiker och exempelerbjudanden
(`src/lib/stores/mock.ts`, `src/lib/offers/mock.ts`) med samma form som Primats `Store` och `PriceRow`.

Därför valdes Primat och inte [Fyndkartan](https://github.com/Armandur/fyndkartan) (granskat 2026-12-02):

- Fyndkartan har ingen licens och ingen publik instans. Det är en skrapa man måste drifta själv, och den
  hämtar inte erbjudanden från Lidl eller City Gross.
- Primat är ett API med villkor som tillåter appar, svarar med CORS för vår origin och har
  webbläsarsäkra nycklar.
- Primats villkor förbjuder att datan sprids vidare som dataset. Därför hämtas erbjudanden live i
  webbläsaren och sparas inte som publik JSON.

## CI/CD

- **Pull request:** `.github/workflows/ci.yml` kör lint, typkontroll, Vitest och Playwright för frontenden,
  och `cargo fmt`, `clippy`, `cargo test` och ett wasm32-bygge för backenden.
- **Merge till `main`:** `.github/workflows/deploy.yml` kör samma CI, deployar Worker:n med `wrangler`
  och bygger sedan frontenden med Worker:ns URL och publicerar den till GitHub Pages.

Secrets som deployen behöver: `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit, Workers KV Storage: Edit,
Account Settings: Read), `CLOUDFLARE_ACCOUNT_ID` och `TINYPLATES_API_KEY`.
