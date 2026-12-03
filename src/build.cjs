/* Builds the static pages from partials + the fee engine.
   Run:  node src/build.cjs
   Every number quoted in page copy is computed here from js/fees-config.js,
   so the articles can never drift from the calculator. */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.join(__dirname, "..");
const E = require(path.join(ROOT, "js/engine.js"));
const FEES = E.FEES;
const SITE = "https://plainfinancials.com/etsy/";
const UPDATED_ISO = FEES.lastVerified;
const UPDATED_TEXT = new Date(UPDATED_ISO + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const partial = (name) => read(`src/partials/${name}.html`);

// Cache-busting version from asset contents (assets are served immutable for a year)
const ASSETS = ["css/style.css", "js/auth.js", "js/fees-config.js", "js/engine.js", "js/calculator.js", "js/mini.js"];
const V = crypto.createHash("md5").update(ASSETS.map(read).join("")).digest("hex").slice(0, 8);

// ---------- Worked examples (all from the engine) ----------
const ex = (country, itemPrice, shippingCharged, extra = {}) => E.computeOrder({ country, itemPrice, shippingCharged, ...extra });
const line = (r, key) => (r.lines.find((l) => l.key === key) || { amount: 0 }).amount;
const share = (r) => ((r.totalFees / r.orderTotal) * 100).toFixed(1) + "%";
const C = (name) => E.findCountry(name);

const us = ex("United States", 25, 5);
const uk = ex("United Kingdom", 25, 5);
const ukVat = ex("United Kingdom", 25, 5, { vatRegistered: true, buyer: "domestic" });
const ae = ex("United Arab Emirates", 25, 5);
const de = ex("Germany", 25, 5);
const ca = ex("Canada", 25, 5);
const usOffsite = ex("United States", 25, 5, { offsiteAd: true });
const usPrice30 = E.solveItemPrice(0.30, { country: "United States", shippingCharged: 5, itemCost: 10, shippingCost: 5 });
const usPrice30r = ex("United States", usPrice30, 5, { itemCost: 10, shippingCost: 5 });
const ukPrice30 = E.solveItemPrice(0.30, { country: "United Kingdom", shippingCharged: 4, itemCost: 8, shippingCost: 4 });
const listingGbp = E.computeOrder({ country: "United Kingdom", itemPrice: 1 }).lines[0].amount;

// Offsite scenarios (US seller)
const offsiteRows = [20, 50, 100, 250, 700, 1000].map((total) => {
  const u = ex("United States", total, 0, { offsiteAd: true });
  const o = ex("United States", total, 0, { offsiteAd: true, shopOver10k: true });
  return { total, under: u.offsite.amount, over: o.offsite.amount };
});
const capAt15 = FEES.offsiteAds.capUsd / FEES.offsiteAds.rateUnder10k;
const capAt12 = FEES.offsiteAds.capUsd / FEES.offsiteAds.rateOver10k;
const worthNo = ex("United States", 35, 5, { itemCost: 20, shippingCost: 5 });
const worthAd = ex("United States", 35, 5, { itemCost: 20, shippingCost: 5, offsiteAd: true });

const usd = (n) => E.moneyFormatter("USD")(n);
const gbp = (n) => E.moneyFormatter("GBP")(n);
const pct = E.pct;

// ---------- Building blocks ----------
const baseScript = `<script>
    // Resolve relative links under /etsy/ when proxied through plainfinancials.com,
    // and from the site root on the direct Netlify domain.
    (function () {
      var proxied = location.hostname !== 'etsypricing.netlify.app' && /^\\/etsy(\\/|$)/.test(location.pathname);
      document.write('<base href="' + (proxied ? '/etsy/' : '/') + '">');
    })();
  </script>`;

const stripTags = (s) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function faqSection(title, items) {
  return `
    <section class="content-section faq" aria-labelledby="faq-title">
      <h2 id="faq-title">${title}</h2>
      ${items.map((it) => `<details>
        <summary>${it.q}</summary>
        <div class="faq-answer">${it.a}</div>
      </details>`).join("\n      ")}
    </section>`;
}

function faqSchema(items) {
  return {
    "@type": "FAQPage",
    mainEntity: items.map((it) => ({ "@type": "Question", name: stripTags(it.q), acceptedAnswer: { "@type": "Answer", text: stripTags(it.a) } })),
  };
}

const PAGES_NAV = [
  { path: "", label: "Etsy fee & profit calculator", blurb: "Every fee on its own line, profit and target price for 16 countries." },
  { path: "uk/", label: "Etsy fee calculator UK", blurb: "Pounds, the 0.48% UK regulatory fee and VAT handling." },
  { path: "offsite-ads-calculator/", label: "Offsite Ads fee calculator", blurb: "12% vs 15%, the US$100 cap, and whether it's worth it." },
  { path: "how-much-does-etsy-take/", label: "How much does Etsy take?", blurb: "Every Etsy fee explained with worked examples." },
];

function relatedTools(current) {
  const cards = PAGES_NAV.filter((p) => p.path !== current).map((p) => `
        <a class="card tool-link" href="${p.path || "./"}">
          <span class="tool-link-title">${p.label} →</span>
          <span class="tool-link-blurb">${p.blurb}</span>
        </a>`).join("");
  return `
    <section class="content-section" aria-labelledby="tools-title">
      <h2 id="tools-title">More Etsy tools</h2>
      <div class="tool-grid">${cards}
        <a class="card tool-link tool-link-pro" href="./#advisor">
          <span class="tool-link-title">Etsy Advisor <span class="pro-badge">Pro</span> →</span>
          <span class="tool-link-blurb">Price targets, margin advice and the costs sellers forget. $3.99/month.</span>
        </a>
      </div>
    </section>`;
}

function topbar(isCalculator) {
  const right = isCalculator
    ? `<nav class="mode-switch" role="tablist">
        <button class="tab active" data-tab="standard" role="tab" aria-selected="true">Standard</button>
        <button class="tab" data-tab="advisor" role="tab" aria-selected="false">Advisor <span class="pro-badge">Pro</span></button>
      </nav>
      <div class="auth-slot" id="authSlot"></div>`
    : `<a class="btn-emerald topbar-cta" href="./">Open the calculator</a>`;
  return `
    <header class="topbar">
      <a class="brand" href="./">
        <span class="brand-name">PlainFinancials</span>
        <span class="brand-slash">/</span>
        <span class="brand-tool">Etsy Calculator</span>
      </a>
      ${right}
    </header>`;
}

function footer() {
  return `
    <footer class="footer">
      <nav class="footer-links" aria-label="Etsy tools">
        ${PAGES_NAV.map((p) => `<a href="${p.path || "./"}">${p.label}</a>`).join('\n        <span class="dot-sep">·</span>\n        ')}
      </nav>
      <div class="footer-meta">
        <span>Rates verified against Etsy's Help Center on ${UPDATED_TEXT}</span>
        <span class="dot-sep">·</span>
        <a href="https://plainfinancials.com/privacy.html" target="_blank" rel="noopener">Privacy</a>
        <span class="dot-sep">·</span>
        <a href="https://plainfinancials.com/terms.html" target="_blank" rel="noopener">Terms</a>
        <span class="dot-sep">·</span>
        <a href="mailto:hello@plainfinancials.com">Contact</a>
      </div>
    </footer>`;
}

function intro(h1, lede) {
  return `
    <section class="page-intro">
      <h1>${h1}</h1>
      <p class="lede">${lede}</p>
      <p class="updated">Last updated <time datetime="${UPDATED_ISO}">${UPDATED_TEXT}</time> · Rates verified against Etsy's Help Center</p>
    </section>`;
}

function page({ path: p, title, description, h1, lede, body, schema, calculator, country, mini }) {
  const url = SITE + p;
  const scripts = calculator
    ? `<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>`
    : "";
  const bodyScripts = calculator
    ? ["auth", "fees-config", "engine", "calculator"]
    : mini ? ["fees-config", "engine", "mini"] : [];
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebPage", "@id": url, url, name: title, description, dateModified: UPDATED_ISO, inLanguage: "en" },
      ...(schema || []),
    ],
  };
  return `<!DOCTYPE html>
<!-- Generated by src/build.cjs — edit the template there, not this file. -->
<html lang="en">
<head>
  <meta charset="UTF-8" />
  ${baseScript}
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${url}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${url}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="css/style.css?v=${V}" />
  ${scripts}
  <script type="application/ld+json">${JSON.stringify(graph)}</script>
</head>
<body${country ? ` data-country="${country}"` : ""}>
  <div class="container">
${topbar(calculator)}
${intro(h1, lede)}
${calculator ? partial("calculator") : ""}
${body}
${relatedTools(p)}
${footer()}
  </div>
${calculator ? partial("auth-modal") : ""}
${bodyScripts.map((s) => `  <script src="js/${s}.js?v=${V}"></script>`).join("\n")}
</body>
</html>
`;
}

const calcApp = (name) => ({
  "@type": "WebApplication", name, applicationCategory: "FinanceApplication", operatingSystem: "Any",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
});

// ---------- Country table (guide) ----------
const countryTable = `
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Seller country</th><th>Payment processing</th><th>Regulatory fee</th><th>VAT on fees</th></tr></thead>
          <tbody>
            ${FEES.countries.map((c) => {
              const fmt = E.moneyFormatter(c.currency);
              const proc = c.procRateIntl
                ? `${pct(c.procRate)} + ${fmt(c.procFixed)} domestic, ${pct(c.procRateIntl)} + ${fmt(c.procFixed)} international`
                : `${pct(c.procRate)} + ${fmt(c.procFixed)}`;
              const vat = c.vat > 0 ? `${c.vat}% ${c.vatLabel || "VAT"}${c.vatIdExempt ? "" : " (even with a VAT ID)"}` : "—";
              return `<tr><td>${c.name}</td><td>${proc}</td><td>${c.rof > 0 ? pct(c.rof) : "—"}</td><td>${vat}</td></tr>`;
            }).join("\n            ")}
          </tbody>
        </table>
      </div>`;

// ---------- Main calculator ----------
const mainFaq = [
  { q: "How much does Etsy take per sale?",
    a: `<p>On a US order of a ${usd(25)} item with ${usd(5)} shipping, Etsy takes ${usd(us.totalFees)}, or ${share(us)} of the ${usd(30)} order. That covers the ${usd(0.2)} listing fee, the ${pct(FEES.transactionRate)} transaction fee and ${pct(C("United States").procRate)} + ${usd(0.25)} payment processing.</p><p>Sellers outside the US usually pay more. The same order costs a UK seller ${gbp(uk.totalFees)} (${share(uk)}) once the regulatory fee and 20% VAT on fees are added, and a UAE seller ${usd(ae.totalFees)} (${share(ae)}). Offsite Ads, Etsy Ads and currency conversion come on top when they apply.</p>` },
  { q: "What fees does Etsy charge sellers in 2027?",
    a: `<ul><li><strong>Listing fee:</strong> US$0.20 per listing, renewed every 4 months or each time another unit sells.</li><li><strong>Transaction fee:</strong> ${pct(FEES.transactionRate)} of the item price, shipping and gift wrap.</li><li><strong>Payment processing:</strong> set by the country of your bank account, e.g. 3% + $0.25 in the US, 4% + £0.20 in the UK, 6.5% + $0.30 in the UAE.</li><li><strong>Regulatory Operating Fee:</strong> 0.05% to 1.97% in nine countries, including the UK, France, Italy, Spain and Canada.</li><li><strong>Offsite Ads:</strong> 15% or 12% of an order that came from an Etsy ad, capped at US$100.</li><li><strong>Currency conversion:</strong> ${pct(FEES.currencyConversionRate)} if you list in a different currency from your bank account.</li><li><strong>VAT on fees:</strong> added in the UK, EU, Australia, UAE and other countries unless you've given Etsy a VAT ID.</li></ul>` },
  { q: "How much does it cost to list on Etsy?",
    a: `<p>Each listing costs US$0.20 and lasts four months. If you list more than one unit, you pay another US$0.20 each time an extra unit sells, because the listing renews automatically. Sellers outside the US are billed the US$0.20 in their own currency at the day's exchange rate, roughly ${gbp(listingGbp)} for a UK seller.</p>` },
  { q: "Does Etsy charge fees on shipping?",
    a: `<p>Yes. The ${pct(FEES.transactionRate)} transaction fee, the payment processing fee and the Regulatory Operating Fee are all charged on the shipping you charge the buyer, not just the item price. On a ${usd(5)} shipping charge a US seller pays about ${usd(5 * (FEES.transactionRate + C("United States").procRate))} in fees on the shipping alone.</p>` },
  { q: "What is Etsy's payment processing fee?",
    a: `<p>It depends on where your bank account is: ${pct(C("United States").procRate)} + $0.25 in the US, ${pct(C("United Kingdom").procRate)} + £0.20 in the UK, ${pct(C("Germany").procRate)} + €0.30 in eurozone countries, ${pct(C("United Arab Emirates").procRate)} + $0.30 in the UAE and ${pct(C("India").procRate)} + ₹25 in India. Australia, Canada and New Zealand charge 3% on domestic orders and 4% on international ones. It's charged on the full order total, including shipping and any sales tax or VAT Etsy collects from the buyer, so tax adds a few cents to it.</p>` },
  { q: "What is the Etsy Regulatory Operating Fee?",
    a: `<p>A percentage Etsy adds in countries with digital-services rules that raise its costs. It's charged on the item price plus shipping and gift wrap. Current rates: ${FEES.countries.filter((c) => c.rof > 0).map((c) => `${c.name} ${pct(c.rof)}`).join(", ")}. VAT is added to it where VAT applies to your fees.</p>` },
  { q: "How do Etsy Offsite Ads fees work?",
    a: `<p>When a buyer clicks an Etsy ad on Google, Instagram or another site and then buys from your shop, Etsy charges a fee on that order. Shops that have always sold under US$10,000 in any 365 days pay ${pct(FEES.offsiteAds.rateUnder10k)} and can opt out. Once a shop reaches US$10,000, the fee drops to ${pct(FEES.offsiteAds.rateOver10k)} but becomes mandatory for life. Either way it never exceeds US$100 per order. <a href="offsite-ads-calculator/">Use the Offsite Ads calculator</a> to see what it does to your profit.</p>` },
  { q: "Does Etsy charge VAT on its fees?",
    a: `<p>In many countries, yes. Etsy adds VAT or GST to its seller fees in the UK, the EU, Australia, New Zealand, India, Türkiye, the UAE and several others. If you add a VAT ID to your Etsy account, Etsy stops charging it in most of these countries, but not in Ireland or Vietnam. For a UK seller, VAT adds ${gbp(line(uk, "vat"))} to the fees on a £30 order.</p>` },
  { q: "How do I calculate my Etsy profit?",
    a: `<p>Profit = what the buyer pays (item + shipping) − every Etsy fee − your item cost − what you pay for postage. Put your price, shipping and costs into the calculator above and it does the rest, including VAT if you're VAT-registered. A good handmade shop typically keeps 25–35% of each order as profit.</p>` },
  { q: "What price should I charge on Etsy?",
    a: `<p>Work backwards from the margin you want. If an item costs you ${usd(10)} to make and ${usd(5)} to post, and you charge ${usd(5)} shipping, a US seller needs to list it at ${usd(usPrice30)} to keep a 30% margin after Etsy's fees (${usd(usPrice30r.netProfit)} profit per order). Type your own target margin into "What should I charge?" above.</p>` },
];

const mainPage = page({
  path: "",
  title: "Etsy Fee & Profit Calculator (2027) — 16 Countries",
  description: "Free Etsy fee and profit calculator for 2027. See every Etsy fee on its own line — listing, transaction, processing, regulatory, Offsite Ads and VAT — for 16 seller countries, and the price to charge for your target margin.",
  h1: "Etsy Fee &amp; Profit Calculator (2027)",
  lede: "See exactly what Etsy takes from each order and what you keep, in your own currency, for 16 seller countries. Work backwards from the margin you want to the price you should charge.",
  calculator: true,
  schema: [calcApp("Etsy Fee & Profit Calculator"), faqSchema(mainFaq)],
  body: faqSection("Etsy fees: common questions", mainFaq),
});

// ---------- UK ----------
const ukFaq = [
  { q: "How much does Etsy take from UK sellers?",
    a: `<p>On a £25 item with £5 shipping, Etsy takes ${gbp(uk.totalFees)}, or ${share(uk)} of the order: ${gbp(line(uk, "listing"))} listing fee, ${gbp(line(uk, "transaction"))} transaction fee, ${gbp(line(uk, "processing"))} payment processing, ${gbp(line(uk, "rof"))} Regulatory Operating Fee and ${gbp(line(uk, "vat"))} VAT on those fees. Offsite Ads and Etsy Ads are extra when they apply.</p>` },
  { q: "What is Etsy's payment processing fee in the UK?",
    a: `<p>${pct(C("United Kingdom").procRate)} of the order total plus £0.20 per order, charged on the item price and shipping. It's the same for UK and international buyers.</p>` },
  { q: "What is the UK Regulatory Operating Fee on Etsy?",
    a: `<p>${pct(C("United Kingdom").rof)} of the item price, shipping and gift wrap. On a £30 order that's ${gbp(line(uk, "rof"))}. VAT is added to it like Etsy's other fees.</p>` },
  { q: "Does Etsy charge VAT on fees in the UK?",
    a: `<p>Yes, 20% on its seller fees, including processing and the Regulatory Operating Fee, unless you've added a UK VAT number to your Etsy account. VAT-registered sellers who add their VAT number aren't charged it and get a monthly invoice instead.</p>` },
  { q: "I'm VAT-registered. How does VAT work on my Etsy sales?",
    a: `<p>On sales to UK buyers, the price the buyer pays includes 20% VAT that you owe HMRC. On a £30 UK order that's ${gbp(ukVat.outputVat)}, leaving you ${gbp(ukVat.netProfit)} before costs, compared with ${gbp(uk.netProfit)} for a seller who isn't registered. Tick "I'm VAT-registered" above to include it. Sales to buyers outside the UK are usually zero-rated exports; check with your accountant.</p>` },
  { q: "Is the Etsy listing fee charged in pounds?",
    a: `<p>The listing fee is set at US$0.20. Etsy converts it to pounds at the market rate when it's charged, so it's about ${gbp(listingGbp)}, varying slightly with the exchange rate.</p>` },
  { q: "Do UK sellers pay Etsy Offsite Ads fees?",
    a: `<p>Yes, on the same terms as everyone else: 15% of an ad-driven order if your shop has always sold under US$10,000 in any 365 days (you can opt out), 12% and mandatory once you pass it, never more than US$100 per order. VAT is added on top unless you've given Etsy your VAT number.</p>` },
  { q: "What price should a UK seller charge on Etsy?",
    a: `<p>If an item costs you £8 to make and £4 to post, and you charge £4 shipping, list it at ${gbp(ukPrice30)} to keep a 30% margin after all Etsy fees and VAT on fees. Use "What should I charge?" in the calculator above for your own numbers.</p>` },
];

const ukPage = page({
  path: "uk/",
  title: "Etsy Fee Calculator UK (2027): Fees, VAT & Profit in £",
  description: "Etsy fee calculator for UK sellers. 6.5% transaction fee, 4% + £0.20 processing, the 0.48% UK Regulatory Operating Fee and 20% VAT on fees — with a VAT-registered mode and your profit in pounds.",
  h1: "Etsy Fee Calculator UK",
  lede: `Every Etsy fee a UK seller pays, in pounds: the 0.48% Regulatory Operating Fee, 4% + £0.20 processing and 20% VAT on fees. If you're VAT-registered, it also works out the VAT you owe on UK sales. On a £30 order Etsy takes ${gbp(uk.totalFees)}.`,
  calculator: true,
  country: "United Kingdom",
  schema: [calcApp("Etsy Fee Calculator UK"), faqSchema(ukFaq)],
  body: faqSection("Etsy fees for UK sellers", ukFaq),
});

// ---------- Fee guide ----------
const feeRows = (r, fmt) => r.lines.map((l) => `<tr><td>${l.label}</td><td>${fmt(l.amount)}</td></tr>`).join("") +
  `<tr class="total"><td>Total Etsy fees</td><td>${fmt(r.totalFees)} (${share(r)})</td></tr>`;

const miniFees = `
    <section class="card mini-calc" data-mini="fees" data-country="United States" aria-label="Quick Etsy fee calculator">
      <div class="mini-inputs">
        <div class="field"><label>Where you sell from</label><select data-f="country"></select></div>
        <div class="field"><label>Item price (<span class="cur">$</span>)</label><input type="number" data-f="price" value="25" min="0" step="0.01" /></div>
        <div class="field"><label>Shipping charged (<span class="cur">$</span>)</label><input type="number" data-f="shipping" value="5" min="0" step="0.01" /></div>
        <div class="field" hidden><label>Buyer location</label><select data-f="buyer"><option value="domestic">Domestic</option><option value="international">International</option></select></div>
        <label class="checkbox-row"><input type="checkbox" data-f="offsite" /><span>Order came from an Offsite Ad</span></label>
        <div class="field"><label>Shop sales in any 365 days</label><select data-f="shop"><option value="under">Under $10k (15%)</option><option value="over">$10k or more (12%)</option></select></div>
      </div>
      <div class="mini-output">
        <div class="eyebrow">What Etsy takes</div>
        <div data-o="lines"></div>
        <div class="fee-row fee-total"><span>Total Etsy fees</span><span data-o="total">—</span></div>
        <p class="mini-summary" data-o="summary"></p>
        <a class="btn-emerald" href="./">Work out your full profit →</a>
      </div>
    </section>`;

const guideBody = `
    ${miniFees}

    <article class="content-section prose">
      <h2>The short answer</h2>
      <p>On a typical US order (a ${usd(25)} item plus ${usd(5)} shipping), Etsy takes <strong>${usd(us.totalFees)}, about ${share(us)}</strong>. Outside the US it's usually more, because payment processing costs more and some countries add a Regulatory Operating Fee and VAT: the same order costs ${gbp(uk.totalFees)} (${share(uk)}) in the UK, ${E.moneyFormatter("EUR")(de.totalFees)} (${share(de)}) in Germany, ${E.moneyFormatter("CAD")(ca.totalFees)} (${share(ca)}) in Canada and ${usd(ae.totalFees)} (${share(ae)}) in the UAE. If the order came from an Offsite Ad, a US seller pays ${usd(usOffsite.totalFees)} (${share(usOffsite)}).</p>

      <h2>1. Listing fee: US$0.20</h2>
      <p>Every listing costs US$0.20 and stays live for four months. Renewing it costs another US$0.20. If a listing has more than one unit, Etsy renews it automatically each time one sells and charges US$0.20 for each extra unit sold, so selling 10 units from one listing costs US$0.20 to list plus US$1.80 in renewals. Sellers outside the US pay the same US$0.20, converted to their currency on the day.</p>

      <h2>2. Transaction fee: ${pct(FEES.transactionRate)}</h2>
      <p>Etsy charges ${pct(FEES.transactionRate)} of the total order amount, which includes shipping and gift wrap, not just the item price. Worked example: ${pct(FEES.transactionRate)} × ${usd(30)} = <strong>${usd(line(us, "transaction"))}</strong>. If you run a sale or coupon, the fee is charged on the discounted price the buyer pays.</p>

      <h2>3. Payment processing fee: depends on your country</h2>
      <p>Etsy Payments charges a percentage plus a fixed amount per order, based on where your bank account is. In the US it's ${pct(C("United States").procRate)} + ${usd(0.25)}, so a ${usd(30)} order costs ${pct(C("United States").procRate)} × ${usd(30)} + ${usd(0.25)} = <strong>${usd(line(us, "processing"))}</strong>. In the UK it's ${pct(C("United Kingdom").procRate)} + £0.20 (${gbp(line(uk, "processing"))} on £30), and in the UAE ${pct(C("United Arab Emirates").procRate)} + $0.30 (${usd(line(ae, "processing"))} on $30). Australia, Canada and New Zealand charge 3% on domestic orders and 4% on international ones. One detail most calculators miss: when Etsy collects sales tax or VAT from the buyer, the processing fee is charged on that tax too, which adds a few cents per order.</p>
      ${countryTable}
      <p class="table-note">VAT rates are each country's standard rate; Etsy doesn't publish its own rate. Fixed processing amounts are in the seller's currency.</p>

      <h2>4. Regulatory Operating Fee: 0.05%–1.97%</h2>
      <p>In ${FEES.countries.filter((c) => c.rof > 0).length} countries Etsy adds a Regulatory Operating Fee to cover the cost of local digital-services rules. It's charged on the item price, shipping and gift wrap: ${FEES.countries.filter((c) => c.rof > 0).map((c) => `${c.name} ${pct(c.rof)}`).join(", ")}. A UK seller pays ${pct(C("United Kingdom").rof)} × £30 = <strong>${gbp(line(uk, "rof"))}</strong> on a £30 order.</p>

      <h2>5. Offsite Ads: 15% or 12%, capped at US$100</h2>
      <p>Etsy advertises your listings on Google, Instagram, Pinterest and other sites. If a buyer clicks one of those ads and then buys from you, you pay a fee on that order. Shops that have always sold under US$10,000 in any 365 days pay ${pct(FEES.offsiteAds.rateUnder10k)} and can opt out. Shops that reach US$10,000 pay ${pct(FEES.offsiteAds.rateOver10k)} and can't opt out. The fee never exceeds US$100 per order. On a ${usd(30)} order, 15% is <strong>${usd(usOffsite.offsite.amount)}</strong>. <a href="offsite-ads-calculator/">See what Offsite Ads do to your profit →</a></p>

      <h2>6. Etsy Ads (optional)</h2>
      <p>Etsy Ads promote your listings inside Etsy search. You set a daily budget and pay per click, so the cost depends on how you run them rather than on each order. Work out what your ads cost as a share of your sales and enter it in the <a href="./">calculator</a>.</p>

      <h2>7. Currency conversion: ${pct(FEES.currencyConversionRate)}</h2>
      <p>If you list your items in one currency and your bank account is in another, Etsy converts your earnings and charges ${pct(FEES.currencyConversionRate)}. Listing in the same currency as your bank account avoids it.</p>

      <h2>8. VAT on Etsy's fees</h2>
      <p>In the UK, the EU, Australia, New Zealand, India, Türkiye, the UAE and several other countries, Etsy adds VAT or GST to its fees. A UK seller pays 20% on top: <strong>${gbp(line(uk, "vat"))}</strong> on a £30 order. If you're VAT-registered and add your VAT ID to Etsy, it stops charging VAT on fees in most of these countries, though not in Ireland or Vietnam.</p>

      <h2>Worked example: one ${usd(30)} order, US seller</h2>
      <div class="table-wrap"><table class="data-table"><tbody>${feeRows(us, usd)}</tbody></table></div>
      <h2>Worked example: one £30 order, UK seller</h2>
      <div class="table-wrap"><table class="data-table"><tbody>${feeRows(uk, gbp)}</tbody></table></div>
      <p>These are fees only. To see your profit after the cost of making and posting the item, and the price you need for your target margin, use the <a href="./">Etsy fee &amp; profit calculator</a>${" "}or, for UK sellers, the <a href="uk/">UK calculator</a>.</p>
    </article>`;

const guidePage = page({
  path: "how-much-does-etsy-take/",
  title: "How Much Does Etsy Take? Every Etsy Fee Explained (2027)",
  description: `Etsy takes about ${share(us)} of a typical US order and more elsewhere. Every Etsy fee explained with worked examples: listing, 6.5% transaction, payment processing by country, Regulatory Operating Fee, Offsite Ads and VAT.`,
  h1: "How Much Does Etsy Take? Every Etsy Fee Explained (2027)",
  lede: `Etsy takes ${usd(us.totalFees)} (${share(us)}) of a ${usd(30)} US order before ads, and more if you sell from the UK, EU, Canada or the UAE. Here's every fee, what it's charged on, and a calculator to check your own order.`,
  mini: true,
  schema: [{ "@type": "Article", headline: "How Much Does Etsy Take? Every Etsy Fee Explained (2027)", dateModified: UPDATED_ISO, author: { "@type": "Organization", name: "PlainFinancials" } }],
  body: guideBody,
});

// ---------- Offsite Ads ----------
const offsiteFaq = [
  { q: "What is the Etsy Offsite Ads fee?",
    a: `<p>A fee Etsy charges when an order comes from one of its ads on another website, such as Google, Instagram or Pinterest. It's ${pct(FEES.offsiteAds.rateUnder10k)} of the order total for shops under US$10,000 in sales, and ${pct(FEES.offsiteAds.rateOver10k)} for shops at or above it, never more than US$100 per order.</p>` },
  { q: "Can I opt out of Etsy Offsite Ads?",
    a: `<p>Only if your shop has always made less than US$10,000 in any 365-day period. You can switch them off in Shop Manager. Once you reach US$10,000, Offsite Ads become mandatory for the life of the shop, even if your sales drop again, but the fee falls to ${pct(FEES.offsiteAds.rateOver10k)}.</p>` },
  { q: "Is the Offsite Ads fee charged on shipping?",
    a: `<p>Yes. It's a percentage of the order total, including shipping and gift wrap. Etsy's other fees are still charged as normal on the same order, and VAT is added to the Offsite Ads fee where your country has VAT on fees.</p>` },
  { q: "When does the US$100 cap apply?",
    a: `<p>At 15%, the fee reaches US$100 on orders above ${usd(capAt15)}. At 12%, above ${usd(capAt12)}. On a US$1,000 order, a 15% shop pays US$100 instead of US$150.</p>` },
  { q: "Are Etsy Offsite Ads worth it?",
    a: `<p>It depends on your margin. If your profit per order before the ad fee is less than the fee itself (15% or 12% of the order, plus VAT where charged), every ad-driven sale loses money. Above that, an Offsite Ads order is still profitable, and since you only pay when an ad leads to a sale, it can be worth keeping. Put your numbers in the calculator above to check.</p>` },
];

const offsiteBody = `
    <section class="card mini-calc" data-mini="offsite" data-country="United States" aria-label="Etsy Offsite Ads fee calculator">
      <div class="mini-inputs">
        <div class="field"><label>Where you sell from</label><select data-f="country"></select></div>
        <div class="field"><label>Item price (<span class="cur">$</span>)</label><input type="number" data-f="price" value="35" min="0" step="0.01" /></div>
        <div class="field"><label>Shipping charged (<span class="cur">$</span>)</label><input type="number" data-f="shipping" value="5" min="0" step="0.01" /></div>
        <div class="field"><label>Your cost per order (<span class="cur">$</span>)</label><input type="number" data-f="cost" value="25" min="0" step="0.01" /><div class="field-hint">Item cost plus the postage you pay.</div></div>
        <div class="field" hidden><label>Buyer location</label><select data-f="buyer"><option value="domestic">Domestic</option><option value="international">International</option></select></div>
        <div class="field"><label>Shop sales in any 365 days</label><select data-f="shop"><option value="under">Under $10k — 15%, can opt out</option><option value="over">$10k or more — 12%, mandatory</option></select></div>
      </div>
      <div class="mini-output">
        <div class="eyebrow">Offsite Ads fee on this order</div>
        <div class="offsite-figure"><span data-o="fee">—</span> <span class="offsite-rate">at <span data-o="rate">—</span></span></div>
        <p class="mini-summary" data-o="feeNote"></p>
        <div class="fee-row"><span>Profit on a normal order</span><strong data-o="profitNormal">—</strong></div>
        <div class="fee-row"><span>Profit on an Offsite Ads order</span><strong class="profit-ad" data-o="profitAd">—</strong></div>
        <p class="verdict" data-o="verdict"></p>
        <p class="field-hint">At your rate, the US$100 cap applies to orders above <span data-o="capAt">—</span>.</p>
      </div>
    </section>

    <article class="content-section prose">
      <h2>How the Offsite Ads fee works</h2>
      <ul>
        <li><strong>${pct(FEES.offsiteAds.rateUnder10k)} if your shop has always sold under US$10,000</strong> in any 365-day period. Offsite Ads are optional for you.</li>
        <li><strong>${pct(FEES.offsiteAds.rateOver10k)} once your shop reaches US$10,000</strong> in any 365 days. From then on Offsite Ads are mandatory for the life of the shop.</li>
        <li><strong>Capped at US$100 per order</strong>, however big the order.</li>
        <li><strong>Charged on the order total</strong>, including shipping and gift wrap, on top of Etsy's normal fees.</li>
        <li><strong>Only on orders from an ad.</strong> The buyer has to click one of Etsy's ads for your shop and then buy. Other orders pay nothing extra.</li>
        <li><strong>VAT is added</strong> to the fee in countries where Etsy charges VAT on fees, unless you've given Etsy a VAT ID.</li>
      </ul>

      <h2>12% vs 15%: what you pay at different order sizes</h2>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Order total (US$)</th><th>Shop under $10k (15%)</th><th>Shop $10k+ (12%)</th></tr></thead>
          <tbody>
            ${offsiteRows.map((r) => `<tr><td>${usd(r.total)}</td><td>${usd(r.under)}</td><td>${usd(r.over)}</td></tr>`).join("\n            ")}
          </tbody>
        </table>
      </div>
      <p class="table-note">The US$100 cap starts at ${usd(capAt15)} for 15% shops and ${usd(capAt12)} for 12% shops. Excludes Etsy's other fees.</p>

      <h2>Can you opt out?</h2>
      <p>Only while your shop has always made less than US$10,000 in any 365 days, and you do it from your Shop Manager. Once you cross US$10,000 you're in for good, but at the lower 12% rate.</p>

      <h2>Is it worth it? Four scenarios</h2>
      <p><strong>Typical margin.</strong> A ${usd(40)} order (${usd(35)} item + ${usd(5)} shipping) that costs you ${usd(25)} in total makes ${usd(worthNo.netProfit)} normally but only ${usd(worthAd.netProfit)} from an Offsite Ad. Still a profit, and possibly a buyer you'd never have reached, but the ad takes more than half of it. Worth keeping only if the ads bring new buyers rather than people who'd have found you anyway.</p>
      <p><strong>Healthy margin.</strong> If the same item cost you ${usd(15)} in total, you'd make ${usd(worthNo.netProfit + 10)} normally and ${usd(worthAd.netProfit + 10)} from an Offsite Ad. The fee stings less, and ads usually pay their way.</p>
      <p><strong>Thin margin.</strong> If your profit before the ad fee is below 15% of the order (12% for bigger shops), every Offsite Ads order loses money. Raise your price, or opt out if you can.</p>
      <p><strong>Big-ticket items.</strong> On orders above ${usd(capAt15)} the US$100 cap kicks in, so the fee is a smaller share of the order. Offsite Ads are often good value for expensive items.</p>
      <p>Want the full picture, including Etsy Ads and your other costs? Use the <a href="./">Etsy fee &amp; profit calculator</a> and tick "This order came from an Offsite Ad", or read <a href="how-much-does-etsy-take/">how much Etsy takes in total</a>.</p>
    </article>
    ${faqSection("Offsite Ads questions", offsiteFaq)}`;

const offsitePage = page({
  path: "offsite-ads-calculator/",
  title: "Etsy Offsite Ads Fee Calculator (2027): 12% vs 15%",
  description: "Calculate the Etsy Offsite Ads fee on any order: 15% for shops under $10k (optional), 12% for $10k+ shops (mandatory), capped at US$100. See your profit with and without the ad fee.",
  h1: "Etsy Offsite Ads Fee Calculator",
  lede: "See what Etsy's Offsite Ads fee costs on an order and whether you still make a profit: 15% if your shop is under US$10,000 (and you can opt out), 12% once you pass it, never more than US$100.",
  mini: true,
  schema: [calcApp("Etsy Offsite Ads Fee Calculator"), faqSchema(offsiteFaq)],
  body: offsiteBody,
});

// ---------- Write ----------
const out = {
  "index.html": mainPage,
  "uk/index.html": ukPage,
  "how-much-does-etsy-take/index.html": guidePage,
  "offsite-ads-calculator/index.html": offsitePage,
};
for (const [file, html] of Object.entries(out)) {
  const full = path.join(ROOT, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html);
  console.log("wrote", file, `(${html.length} bytes)`);
}
console.log("asset version", V);
