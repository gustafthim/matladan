# Matlådan

Välj din matbutik, så sätter Matlådan ihop veckans matlådor från det som är på rea.

MVP:n är en enda box: sök fram och välj en butik. Valet sparas i webbläsaren (`localStorage`).
Matlådeförslagen kommer i nästa steg.

Live: https://gustafthim.github.io/matladan/

## Stack

- Next.js 16 (App Router) + TypeScript, statisk export (`output: "export"`) till GitHub Pages
- Vitest för enhetstester, Playwright för gränssnittstester (desktop + mobil)
- Rust först om vi behöver en backend

## Kom igång

```sh
npm ci
npm run dev        # http://localhost:3000/matladan/
npm test           # enhetstester
npm run test:e2e   # bygger och kör Playwright mot den statiska exporten
```

## Datakällor

| Källa | Används till | Nyckel | Var nyckeln bor |
| --- | --- | --- | --- |
| [Primat](https://primat.nu/api/v3) | Butiker och veckans erbjudanden | Publishable key (`primat_pk_…`), låst till `https://gustafthim.github.io` | Secret `PRIMAT_PUBLISHABLE_KEY`, inbyggd i bundlen vid bygget |
| [Tiny Plates](https://api.tinyplates.dev) | Recept | Hemlig `rd_…` (Bearer) | Secret `TINYPLATES_API_KEY`, ska bara användas i GitHub Actions, aldrig i webbläsaren |

Utan `PRIMAT_PUBLISHABLE_KEY` visar appen påhittade exempelbutiker (`src/lib/stores/mock.ts`) med samma
form som Primats `Store`-schema.

Därför valdes Primat och inte [Fyndkartan](https://github.com/Armandur/fyndkartan) (granskat 2026-12-02):

- Fyndkartan har ingen licens och ingen publik instans. Det är en skrapa man måste drifta själv, och den
  hämtar inte erbjudanden från Lidl eller City Gross.
- Primat är ett API med villkor som tillåter appar, svarar med CORS för vår origin och har
  webbläsarsäkra nycklar.
- Primats villkor förbjuder att datan sprids vidare som dataset. Därför hämtas erbjudanden live i
  webbläsaren och sparas inte som publik JSON.

## CI/CD

- **Pull request:** `.github/workflows/ci.yml` kör lint, typkontroll, enhetstester, bygge och Playwright.
- **Merge till `main`:** `.github/workflows/deploy.yml` kör samma CI och publicerar sedan till GitHub Pages.
