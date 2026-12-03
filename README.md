# PlainFinancials Etsy Calculator

The Etsy profit calculator for non-US sellers. Lives under `plainfinancials.com/etsy/`.

## Architecture

- Standalone Netlify site: `plainfinancials-etsy.netlify.app`
- Proxied via `plainfinancials.com/etsy/*` using Netlify rewrite on the parent site
- Pure static: HTML + CSS + vanilla JS. No build step.

## Local preview

Open `index.html` directly in a browser, or run:

```
npx serve .
```

## Pages and build

The HTML pages are generated. Edit `src/build.cjs` (page copy, FAQs) and `src/partials/` (calculator markup), then run:

```
node src/build.cjs
```

This writes `index.html`, `uk/`, `how-much-does-etsy-take/` and `offsite-ads-calculator/`, computes every fee figure quoted in the copy from the engine, and stamps a content-hash `?v=` on CSS/JS (they are cached immutable). Commit the generated files.

## Fee rates

All Etsy fee rates live in `js/fees-config.js`, with the date they were last verified and the Etsy Help Center sources. Fee math is in `js/engine.js` and is shared by every page. After changing a rate, rebuild so the page copy updates too.

## Deploy

Pushes to `main` auto-deploy on Netlify.

## Pricing

- Free: Standard tab (calculator + totals)
- Pro ($3.99/mo or $36/yr — save 25%): Advisor tab (verdict, target prices, monthly goal, offsite ads risk)

Test the Pro view locally with `?pro=1` in the URL.
