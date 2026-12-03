/* Etsy Profit Calculator — main UI. Fee math lives in engine.js, rates in fees-config.js. */

const CATEGORIES = [
  {
    id: "handmade", name: "Handmade physical",
    benchLo: 0.25, benchHi: 0.35,
    hasMaterials: true, hasPackaging: true, hasLabor: true, hasEquipment: false,
    hasShippingCharged: true, hasShippingCost: true,
    hint: "Candles, jewelry, soap, ceramics — things you make by hand.",
    materialsLabel: "Materials ($)",
    materialsHint: "Wax, fabric, ink, beads — the stuff the product is made of.",
    packagingHint: "Box, mailer, label, tissue, thank-you card.",
    laborHint: "Your time has a cost. 15 min × $15 = $3.75.",
    watchOut: "Batch production is the usual fix — making 10 at once cuts labor per unit.",
    healthyNote: "Keep an eye on your time per unit.",
    scaleNote: "This is a product worth pushing volume on.",
    biggestDriverLabel: "materials",
  },
  {
    id: "inhouse", name: "I print / press it myself",
    benchLo: 0.30, benchHi: 0.45,
    hasMaterials: true, hasPackaging: true, hasLabor: true, hasEquipment: true,
    hasShippingCharged: true, hasShippingCost: true,
    hint: "Sublimation, DTF, HTV, Cricut — you own the equipment.",
    materialsLabel: "Blanks ($)",
    materialsHint: "T-shirts, mugs, tumblers — the blank you print on.",
    packagingHint: "Poly bag, box, mailer, label.",
    laborHint: "Setup + pressing + QC. 20 min × $15 = $5.00.",
    equipmentLabel: "Equipment recovery ($)",
    equipmentHint: "Press/printer cost ÷ expected lifetime sales. $1,500 press ÷ 1,000 sales = $1.50/unit.",
    watchOut: "Equipment recovery is the cost nobody prices in — if you skip it, your gear quietly eats profit.",
    healthyNote: "Track equipment wear — factor replacements into your recovery number.",
    scaleNote: "Run volume to spread your equipment cost thin.",
    biggestDriverLabel: "blanks",
  },
  {
    id: "digital", name: "Digital download",
    benchLo: 0.70, benchHi: 0.90,
    hasMaterials: true, hasPackaging: false, hasLabor: false, hasEquipment: false,
    hasShippingCharged: false, hasShippingCost: false,
    hint: "Printables, templates, SVGs — no physical cost per sale.",
    materialsLabel: "Design cost per sale ($)",
    materialsHint: "Font licenses, stock images, software — divided by expected sales. $50 license ÷ 100 sales = $0.50.",
    watchOut: "Low-price downloads lose disproportionately to Etsy fees. Bundle or raise perceived value.",
    healthyNote: "Scale volume — fees shrink as a % at higher prices.",
    scaleNote: "Push volume. Fees are nearly invisible at this margin level.",
    biggestDriverLabel: "Etsy fees",
  },
  {
    id: "pod", name: "Print-on-demand",
    benchLo: 0.15, benchHi: 0.25,
    hasMaterials: true, hasPackaging: false, hasLabor: false, hasEquipment: false,
    hasShippingCharged: true, hasShippingCost: false,
    hint: "Printify / Printful — provider makes and ships.",
    materialsLabel: "Provider base cost ($)",
    materialsHint: "What Printify/Printful charges per unit — includes product, printing, and their shipping.",
    watchOut: "POD margins are thin by design. Scale on volume and variants, not on price increases.",
    healthyNote: "Expand variants (colors, sizes) — POD scales on variety, not price.",
    scaleNote: "Test more designs. POD is a volume-and-variety game.",
    biggestDriverLabel: "provider base cost",
  },
  {
    id: "vintage", name: "Vintage (20+ yrs)",
    benchLo: 0.40, benchHi: 0.60,
    hasMaterials: true, hasPackaging: true, hasLabor: false, hasEquipment: false,
    hasShippingCharged: true, hasShippingCost: true,
    hint: "Resold items 20+ years old — no manufacturing cost.",
    materialsLabel: "Cost you paid ($)",
    materialsHint: "What you paid at the estate sale / thrift / flip.",
    packagingHint: "Bubble wrap, sturdy box — vintage needs careful packing.",
    watchOut: "Shipping breakage is real. Price insurance into your shipping charge or eat the replacement cost.",
    healthyNote: "Watch shipping breakage — one broken piece eats a whole week's margin.",
    scaleNote: "Strong margin, but vintage doesn't scale like handmade — each piece is one-of-a-kind.",
    biggestDriverLabel: "cost",
  },
  {
    id: "supplies", name: "Craft supplies",
    benchLo: 0.20, benchHi: 0.40,
    hasMaterials: true, hasPackaging: true, hasLabor: true, hasEquipment: false,
    hasShippingCharged: true, hasShippingCost: true,
    hint: "Beads, yarn, fabric, kits — bought wholesale, resold.",
    materialsLabel: "Cost you paid ($)",
    materialsHint: "Beads, yarn, fabric, kits — wholesale or retail cost.",
    packagingHint: "Poly bags, small boxes, stickers.",
    laborHint: "Kit assembly, labeling, measuring. 5 min × $15 = $1.25.",
    watchOut: "Ad costs (8–15%) can flip supplies from profitable to loss fast. Price with ads in mind.",
    healthyNote: "Watch ad costs — 8–15% can flip your margin quickly.",
    scaleNote: "Good margin. Consider Etsy Ads to push volume.",
    biggestDriverLabel: "cost",
  },
];

// Example inputs are written in USD and rescaled to the seller's currency.
const CATEGORY_DEFAULTS = {
  handmade: { materials: 6.50, packaging: 1.70, laborHours: 0.25, laborRate: 15, equipment: 0, shippingCharged: 4.75, shippingCost: 4.75 },
  inhouse:  { materials: 4.50, packaging: 1.00, laborHours: 0.33, laborRate: 15, equipment: 1.50, shippingCharged: 5.00, shippingCost: 5.00 },
  digital:  { materials: 0.00, packaging: 0.00, laborHours: 0,    laborRate: 0,  equipment: 0, shippingCharged: 0, shippingCost: 0 },
  pod:      { materials: 8.00, packaging: 0.00, laborHours: 0,    laborRate: 0,  equipment: 0, shippingCharged: 4.99, shippingCost: 0 },
  vintage:  { materials: 4.00, packaging: 2.00, laborHours: 0,    laborRate: 0,  equipment: 0, shippingCharged: 6.00, shippingCost: 6.00 },
  supplies: { materials: 3.00, packaging: 0.80, laborHours: 0.10, laborRate: 15, equipment: 0, shippingCharged: 4.00, shippingCost: 4.00 },
};

const MONEY_INPUTS = ["salePrice", "shippingCharged", "costSimple", "materials", "packaging", "laborRate", "equipment", "shippingCost", "goalInput"];

const DEFAULT_COUNTRY = document.body.dataset.country || "United Arab Emirates";
const DEFAULT_CATEGORY = "handmade";

// ---------- State ----------
let shippingCostEdited = false;
let activeTab = "standard";
let isPro = false;
let priceTargets = {};
let currentCurrency = null;
let fmt = (n) => "$" + n.toFixed(2);

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const els = {};
[
  "category", "categoryHint", "salePrice", "shippingCharged", "costSimple", "rowCostSimple",
  "materials", "materialsLabel", "materialsHint", "packaging", "packagingHint", "laborHours", "laborRate",
  "laborHint", "equipment", "equipmentLabel", "equipmentHint", "costSubtotal", "shippingCost", "country",
  "currencyName", "buyer", "buyerHint", "etsyAds", "rowEtsyAdsRate", "etsyAdsRate", "offsiteAds", "shopSize",
  "currencyConversion", "vatRegistered", "rowVatRegistered", "vatRegisteredLabel", "vatRegisteredHint",
  "rowShippingCharged", "rowMaterials", "rowPackaging", "rowLabor", "rowEquipment", "rowShippingCost",
  "breakdownMaterialsLabel", "breakdownMaterialsRow", "breakdownPackagingRow", "breakdownEquipmentRow",
  "breakdownEquipment", "netProfit", "marginBadge", "totalFees", "totalCosts", "revenue", "statVat", "statVatVal",
  "feeLines", "feeTotal", "outputVatRow", "outputVatLabel", "outputVat", "feesVerified",
  "barCosts", "barFees", "barProfit", "resultsStandard", "resultsAdvisor", "advisorStack", "paywall",
  "recoTitle", "recoText", "recoBenchmark", "recoCard", "priceBreakEven", "priceTierLow", "priceTierMid",
  "priceTierHigh", "priceLow", "priceMid", "priceHigh", "breakdownMaterials", "breakdownPackaging",
  "breakdownLabor", "breakdownLaborRow", "breakdownFees", "breakdownShipping", "breakdownShippingRow",
  "goalInput", "goalResult", "goalSub", "adsImpactMain", "adsImpactSub",
  "discountPct", "targetMargin", "targetPrice", "applyTarget", "targetHint",
].forEach((id) => { els[id] = $(id); });
els.costBlock = document.querySelector(".cost-block");
els.tabs = document.querySelectorAll(".tab");

const num = (el) => (el ? parseFloat(el.value) || 0 : 0);

// ---------- Init ----------
function init() {
  EtsyEngine.FEES.countries.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c.name;
    opt.textContent = c.name;
    if (c.name === DEFAULT_COUNTRY) opt.selected = true;
    els.country.appendChild(opt);
  });

  CATEGORIES.forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c.id;
    opt.textContent = c.name;
    if (c.id === DEFAULT_CATEGORY) opt.selected = true;
    els.category.appendChild(opt);
  });

  if (els.feesVerified) els.feesVerified.textContent = EtsyEngine.FEES.lastVerified;

  const params = new URLSearchParams(window.location.search);
  if (params.get("pro") === "1") isPro = true;

  if (params.get("payment") === "success") {
    setTimeout(() => {
      alert("Payment received! Your Advisor access will activate within 30 seconds as Lemon Squeezy confirms the subscription.");
    }, 200);
    const url = new URL(window.location.href);
    url.searchParams.delete("payment");
    window.history.replaceState({}, document.title, url.pathname + url.search);
  }

  updatePaywall();

  const paywallCta = $("paywallCta");
  if (paywallCta) paywallCta.addEventListener("click", () => {
    const authed = typeof authUser !== "undefined" && authUser !== null;
    if (!authed) {
      if (typeof openAuthModal === "function") openAuthModal("signup");
    } else {
      window.location.href = buildCheckoutUrl();
    }
  });
  const paywallLogin = $("paywallLogin");
  if (paywallLogin) paywallLogin.addEventListener("click", () => {
    if (typeof openAuthModal === "function") openAuthModal("login");
  });

  els.tabs.forEach((tab) => tab.addEventListener("click", () => switchTab(tab.dataset.tab)));

  if (els.applyTarget) els.applyTarget.addEventListener("click", () => {
    const p = priceTargets.custom;
    if (!isFinite(p)) return;
    els.salePrice.value = roundMoney(p);
    calculate();
  });

  const goAdv = $("goAdvisor");
  if (goAdv) goAdv.addEventListener("click", () => switchTab("advisor"));

  document.querySelectorAll(".target-row").forEach((row) => {
    row.addEventListener("click", () => {
      const p = priceTargets[row.dataset.target];
      if (!isFinite(p)) return;
      els.salePrice.value = roundMoney(p);
      calculate();
    });
  });

  els.category.addEventListener("change", () => {
    resetCostDefaults();
    applyCategory();
    calculate();
  });

  els.country.addEventListener("change", () => {
    applyCountry(true);
    calculate();
  });

  els.etsyAds.addEventListener("change", () => {
    els.rowEtsyAdsRate.hidden = !els.etsyAds.checked;
  });

  els.shippingCharged.addEventListener("input", () => {
    if (!shippingCostEdited) els.shippingCost.value = els.shippingCharged.value;
    calculate();
  });
  els.shippingCost.addEventListener("input", () => {
    shippingCostEdited = true;
    calculate();
  });

  [
    els.salePrice, els.discountPct, els.targetMargin, els.costSimple, els.materials, els.packaging, els.laborHours, els.laborRate,
    els.equipment, els.buyer, els.etsyAds, els.etsyAdsRate, els.offsiteAds, els.shopSize,
    els.currencyConversion, els.vatRegistered, els.goalInput,
  ].forEach((el) => {
    if (!el) return;
    el.addEventListener("input", calculate);
    el.addEventListener("change", calculate);
  });

  currentCurrency = "USD"; // example values in the HTML are written in USD
  applyCountry(true);
  applyCategory();
  applyTabInputMode();
  switchTab(window.location.hash === "#advisor" ? "advisor" : "standard");
}

function switchTab(next) {
  const prev = activeTab;
  activeTab = next;
  syncCostFieldsOnTabSwitch(prev, next);
  els.tabs.forEach((t) => {
    const on = t.dataset.tab === next;
    t.classList.toggle("active", on);
    t.setAttribute("aria-selected", on ? "true" : "false");
  });
  els.resultsStandard.hidden = next !== "standard";
  els.resultsAdvisor.hidden = next !== "advisor";
  applyTabInputMode();
  calculate();
  updateAuthSlotVisibility();
}

function currentCategory() {
  return CATEGORIES.find((c) => c.id === els.category.value) || CATEGORIES[0];
}

function currentCountry() {
  return EtsyEngine.findCountry(els.country.value);
}

function roundMoney(n) {
  // Whole units for high-denomination currencies, cents otherwise
  const big = ["INR", "TRY", "VND"].includes(currentCurrency);
  return big ? String(Math.round(n)) : n.toFixed(2);
}

// Country drives currency, labels, buyer/VAT options. When the currency changes,
// example amounts are rescaled at the approximate rate so they stay realistic.
function applyCountry(rescale) {
  const country = currentCountry();
  const prevCurrency = currentCurrency;
  currentCurrency = country.currency;
  fmt = EtsyEngine.moneyFormatter(country.currency);

  if (rescale && prevCurrency && prevCurrency !== country.currency) {
    const fxTable = EtsyEngine.FEES.fxApprox;
    const ratio = (fxTable[country.currency] || 1) / (fxTable[prevCurrency] || 1);
    MONEY_INPUTS.forEach((id) => {
      const el = els[id];
      if (el && el.value !== "") el.value = roundMoney(num(el) * ratio);
    });
  }

  const symbol = new Intl.NumberFormat("en", { style: "currency", currency: country.currency })
    .formatToParts(0).find((p) => p.type === "currency").value;
  document.querySelectorAll(".cur").forEach((s) => { s.textContent = symbol; });
  els.currencyName.textContent = country.currency;

  const step = ["INR", "TRY", "VND"].includes(country.currency) ? "1" : "0.01";
  MONEY_INPUTS.forEach((id) => { if (els[id] && id !== "goalInput") els[id].step = step; });

  // Buyer location only changes the processing rate in some countries
  if (country.procRateIntl) {
    els.buyerHint.textContent = `Processing is ${EtsyEngine.pct(country.procRate)} on domestic orders and ${EtsyEngine.pct(country.procRateIntl)} on international ones.${country.domesticNote ? " " + country.domesticNote : ""}`;
  } else {
    els.buyerHint.textContent = country.vat > 0 ? "Matters if you're VAT-registered (VAT on domestic sales)." : "Same Etsy fees for domestic and international buyers in your country.";
  }

  // VAT-registered option only where Etsy charges VAT on fees
  const vatName = country.vatLabel || "VAT";
  els.rowVatRegistered.hidden = !(country.vat > 0);
  if (!(country.vat > 0)) els.vatRegistered.checked = false;
  els.vatRegisteredLabel.textContent = `I'm ${vatName}-registered (ID added on Etsy)`;
  els.vatRegisteredHint.textContent = !(country.vat > 0) ? "" :
    country.vatIdExempt
      ? `Etsy adds ${country.vat}% ${vatName} to its fees unless you've added a ${vatName} ID. If registered, you also owe ${vatName} on domestic sales.`
      : `Etsy charges ${country.vat}% ${vatName} on fees in ${country.name} even with a ${vatName} ID. If registered, you also owe ${vatName} on domestic sales.`;

  // Labor hint uses the local currency
  applyCategory();
}

function applyTabInputMode() {
  if (!els.rowCostSimple || !els.costBlock) return;
  els.rowCostSimple.hidden = activeTab !== "standard";
  els.costBlock.hidden = activeTab === "standard";
}

function syncCostFieldsOnTabSwitch(prev, next) {
  if (prev === next) return;
  const cat = currentCategory();
  if (next === "advisor" && prev === "standard") {
    const costTotal = num(els.costSimple);
    if (cat.hasMaterials) els.materials.value = roundMoney(costTotal);
    if (cat.hasPackaging) els.packaging.value = 0;
    if (cat.hasLabor) els.laborHours.value = 0;
    if (cat.hasEquipment) els.equipment.value = 0;
  } else if (next === "standard" && prev === "advisor") {
    els.costSimple.value = roundMoney(detailedItemCost(cat));
  }
}

function detailedItemCost(cat) {
  const materials = cat.hasMaterials ? num(els.materials) : 0;
  const packaging = cat.hasPackaging ? num(els.packaging) : 0;
  const labor = cat.hasLabor ? num(els.laborHours) * num(els.laborRate) : 0;
  const equipment = cat.hasEquipment ? num(els.equipment) : 0;
  return materials + packaging + labor + equipment;
}

function resetCostDefaults() {
  const cat = currentCategory();
  const d = CATEGORY_DEFAULTS[cat.id] || CATEGORY_DEFAULTS.handmade;
  const r = EtsyEngine.fx(currentCountry());
  els.materials.value = roundMoney(d.materials * r);
  els.packaging.value = roundMoney(d.packaging * r);
  els.laborHours.value = d.laborHours;
  els.laborRate.value = roundMoney(d.laborRate * r);
  els.equipment.value = roundMoney(d.equipment * r);
  els.shippingCharged.value = roundMoney(d.shippingCharged * r);
  els.shippingCost.value = roundMoney(d.shippingCost * r);
  const simple = d.materials + d.packaging + d.laborHours * d.laborRate + d.equipment;
  els.costSimple.value = roundMoney(simple * r);
  shippingCostEdited = false;
}

function applyCategory() {
  const cat = currentCategory();
  els.categoryHint.textContent = cat.hint;

  els.rowMaterials.hidden = !cat.hasMaterials;
  els.rowPackaging.hidden = !cat.hasPackaging;
  els.rowLabor.hidden = !cat.hasLabor;
  els.rowEquipment.hidden = !cat.hasEquipment;
  els.rowShippingCharged.hidden = !cat.hasShippingCharged;
  els.rowShippingCost.hidden = !cat.hasShippingCost;

  const withCur = (label) => label.replace(/\(\$\)/, `(${curSymbol()})`);
  if (cat.hasMaterials) {
    els.materialsLabel.textContent = withCur(cat.materialsLabel || "Materials ($)");
    els.materialsHint.textContent = cat.materialsHint || "";
    els.breakdownMaterialsLabel.textContent = (cat.materialsLabel || "Materials").replace(/\s*\(\$\)\s*/, "");
  }
  if (cat.hasPackaging) els.packagingHint.textContent = cat.packagingHint || "";
  if (cat.hasLabor) els.laborHint.textContent = (cat.laborHint || "").replace(/\$/g, curSymbol());
  if (cat.hasEquipment) {
    els.equipmentLabel.textContent = withCur(cat.equipmentLabel || "Equipment recovery ($)");
    els.equipmentHint.textContent = (cat.equipmentHint || "").replace(/\$/g, curSymbol());
  }

  els.breakdownMaterialsRow.hidden = !cat.hasMaterials;
  els.breakdownPackagingRow.hidden = !cat.hasPackaging;
  els.breakdownLaborRow.hidden = !cat.hasLabor;
  els.breakdownEquipmentRow.hidden = !cat.hasEquipment;
  els.breakdownShippingRow.hidden = !cat.hasShippingCost;
}

function curSymbol() {
  return new Intl.NumberFormat("en", { style: "currency", currency: currentCurrency || "USD" })
    .formatToParts(0).find((p) => p.type === "currency").value;
}

// ---------- Core calc ----------
function readInputs() {
  const cat = currentCategory();
  const salePrice = num(els.salePrice);
  const shippingCharged = cat.hasShippingCharged ? num(els.shippingCharged) : 0;
  const shippingCost = cat.hasShippingCost ? num(els.shippingCost) : 0;

  let materials, packaging, laborCost, equipment, itemCost;
  if (activeTab === "standard") {
    itemCost = num(els.costSimple);
    materials = itemCost; packaging = 0; laborCost = 0; equipment = 0;
  } else {
    materials = cat.hasMaterials ? num(els.materials) : 0;
    packaging = cat.hasPackaging ? num(els.packaging) : 0;
    laborCost = cat.hasLabor ? num(els.laborHours) * num(els.laborRate) : 0;
    equipment = cat.hasEquipment ? num(els.equipment) : 0;
    itemCost = materials + packaging + laborCost + equipment;
  }
  return { cat, salePrice, shippingCharged, materials, packaging, laborCost, equipment, itemCost, shippingCost, totalCosts: itemCost + shippingCost };
}

function engineInput(inp, overrides = {}) {
  return {
    country: currentCountry(),
    itemPrice: inp.salePrice,
    discountPct: num(els.discountPct),
    shippingCharged: inp.shippingCharged,
    itemCost: inp.itemCost,
    shippingCost: inp.shippingCost,
    buyer: els.buyer.value,
    offsiteAd: els.offsiteAds.checked,
    shopOver10k: els.shopSize.value === "over",
    etsyAdsRate: els.etsyAds.checked ? num(els.etsyAdsRate) / 100 : 0,
    currencyConversion: els.currencyConversion.checked,
    vatRegistered: els.vatRegistered.checked,
    ...overrides,
  };
}

function calculate() {
  const inp = readInputs();
  const base = engineInput(inp);
  const r = EtsyEngine.computeOrder(base);

  els.costSubtotal.textContent = fmt(inp.itemCost);
  renderHero(r, inp.cat);
  renderFeeLines(r);
  renderPayoutBar(r);
  renderTargetMargin(base);
  renderAdvisor(inp, base, r);
}

// ---------- Render ----------
function capitalize(s) {
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function applyMarginClass(el, margin, cat) {
  if (margin < cat.benchLo * 0.6) el.classList.add("red");
  else if (margin < cat.benchLo) el.classList.add("amber");
  else el.classList.add("green");
}

function renderHero(r, cat) {
  els.netProfit.textContent = fmt(r.netProfit);
  els.netProfit.classList.toggle("negative", r.netProfit < 0);

  const lo = Math.round(cat.benchLo * 100);
  const hi = Math.round(cat.benchHi * 100);
  els.marginBadge.textContent = `${(r.margin * 100).toFixed(1)}% · ${cat.name} typically runs ${lo}–${hi}%`;
  els.marginBadge.classList.remove("amber", "red", "green");
  applyMarginClass(els.marginBadge, r.margin, cat);

  els.revenue.textContent = fmt(r.orderTotal);
  els.totalFees.textContent = fmt(r.totalFees);
  els.totalCosts.textContent = fmt(r.totalCosts);
  els.statVat.hidden = !(r.outputVat > 0);
  els.statVatVal.textContent = fmt(r.outputVat);
}

function renderFeeLines(r) {
  els.feeLines.innerHTML = "";
  r.lines.forEach((line) => {
    const row = document.createElement("div");
    row.className = "fee-row";
    const a = document.createElement("span");
    a.textContent = line.label;
    const b = document.createElement("span");
    b.textContent = fmt(line.amount);
    row.append(a, b);
    els.feeLines.appendChild(row);
  });
  els.feeTotal.textContent = fmt(r.totalFees);

  els.outputVatRow.hidden = !(r.outputVat > 0);
  const vatName = r.country.vatLabel || "VAT";
  els.outputVatLabel.textContent = `${vatName} you owe on this sale (${r.country.vat}%, not an Etsy fee)`;
  els.outputVat.textContent = fmt(r.outputVat);
}

function renderPayoutBar(r) {
  const costs = r.totalCosts + r.outputVat;
  const profit = Math.max(0, r.netProfit);
  const denom = costs + r.totalFees + profit;
  const w = (v) => (r.orderTotal > 0 && denom > 0 ? (v / denom) * 100 : 0).toFixed(1) + "%";
  els.barCosts.style.width = w(costs);
  els.barFees.style.width = w(r.totalFees);
  els.barProfit.style.width = w(profit);
}

function renderTargetMargin(base) {
  if (!els.targetMargin) return;
  const m = num(els.targetMargin) / 100;
  const price = EtsyEngine.solveItemPrice(m, base);
  priceTargets.custom = price;
  const ok = isFinite(price) && m < 1;
  els.targetPrice.textContent = ok ? fmt(price) : "not reachable";
  els.applyTarget.disabled = !ok;
  const disc = base.discountPct > 0 ? ` This is the listing price; buyers pay ${base.discountPct}% less.` : "";
  els.targetHint.textContent = ok
    ? `Covers every fee above plus your costs.${disc}`
    : "Fees and costs make this margin impossible at any price. Try a lower target.";
}

// ---------- Advisor ----------
function renderAdvisor(inp, base, r) {
  const cat = inp.cat;
  els.recoBenchmark.textContent = `${cat.name} benchmark: ${Math.round(cat.benchLo * 100)}–${Math.round(cat.benchHi * 100)}%`;

  const benchMid = (cat.benchLo + cat.benchHi) / 2;
  const solve = (m) => EtsyEngine.solveItemPrice(m, base);
  const breakEven = solve(0), pLow = solve(cat.benchLo), pMid = solve(benchMid), pHigh = solve(cat.benchHi);
  const pctLabel = (m) => `${Math.round(m * 100)}% margin`;
  els.priceTierLow.textContent = pctLabel(cat.benchLo);
  els.priceTierMid.textContent = pctLabel(benchMid);
  els.priceTierHigh.textContent = pctLabel(cat.benchHi);
  els.priceBreakEven.textContent = fmt(breakEven);
  els.priceLow.textContent = fmt(pLow);
  els.priceMid.textContent = fmt(pMid);
  els.priceHigh.textContent = fmt(pHigh);
  priceTargets = { ...priceTargets, breakeven: breakEven, low: pLow, mid: pMid, high: pHigh };

  renderRecommendation({ inp, netProfit: r.netProfit, margin: r.margin, cat, pBenchLo: pLow });
  renderBreakdown(inp, r.totalFees);
  renderGoal(r.netProfit);
  renderAdsImpact(base, r);
}

function renderRecommendation({ inp, netProfit, margin, cat, pBenchLo }) {
  let toneClass, title, text;
  const targetText = pBenchLo && isFinite(pBenchLo) ? fmt(pBenchLo) : "—";
  const benchLoPct = Math.round(cat.benchLo * 100);
  const benchHiPct = Math.round(cat.benchHi * 100);
  const marginPct = (margin * 100).toFixed(1);
  const targetIsAbove = pBenchLo > inp.salePrice;
  const driver = biggestCostDriver(inp, cat);
  const catLower = cat.name.toLowerCase();

  if (netProfit < 0) {
    toneClass = "red";
    title = "You're losing money on this product.";
    text = `${driver.label} is eating your margin. To hit the ${benchLoPct}% benchmark you'd price at ${targetText}. ${capitalize(driver.trim)}. ${cat.watchOut}`;
  } else if (margin < cat.benchLo) {
    toneClass = "amber";
    title = `You're below the ${catLower} range (${benchLoPct}–${benchHiPct}%).`;
    if (targetIsAbove) {
      if (cat.id === "digital") {
        text = `Your ${marginPct}% margin is below the ${benchLoPct}% digital benchmark. Etsy fees take a big bite on low-price downloads — raise to ${targetText} to hit ${benchLoPct}%, or bundle more value into each listing. ${cat.watchOut}`;
      } else if (cat.id === "pod") {
        text = `Your ${marginPct}% margin is under the ${benchLoPct}–${benchHiPct}% POD baseline. Raise to ${targetText} for ${benchLoPct}%, but customers compare against similar POD sellers — volume and variants matter more than price hikes. ${cat.watchOut}`;
      } else {
        text = `Three ways out: raise to ${targetText} for a ${benchLoPct}% margin, ${driver.trim}, or batch to cut cost per unit. ${cat.watchOut} Check competitor prices before raising — you know your market better than we do.`;
      }
    } else {
      text = `Your ${marginPct}% margin is below the ${benchLoPct}% benchmark. ${capitalize(driver.trim)}. ${cat.watchOut}`;
    }
  } else if (margin < cat.benchHi) {
    toneClass = "";
    title = `You're inside the healthy range for ${catLower}.`;
    text = `Your ${marginPct}% margin is working. ${cat.healthyNote || ""}`.trim();
  } else {
    toneClass = "green";
    title = `Strong margin for ${catLower} — room to scale.`;
    text = `At ${marginPct}% you can afford Etsy Ads, discounts, or Offsite Ads orders. ${cat.scaleNote || ""}`.trim();
  }

  els.recoCard.classList.remove("red", "amber", "green");
  if (toneClass) els.recoCard.classList.add(toneClass);
  els.recoTitle.textContent = title;
  els.recoText.textContent = text;
}

function biggestCostDriver(inp, cat) {
  const matName = (cat && cat.biggestDriverLabel) || "Materials";
  const items = [];
  if (cat.hasMaterials) {
    const matTrim =
      cat.id === "digital" ? "spread design costs across more sales" :
      cat.id === "pod"     ? "negotiate Printify/Printful volume tier" :
      cat.id === "inhouse" ? "find cheaper blanks or buy in bulk" :
      cat.id === "vintage" ? "source pieces for less at estate sales or auctions" :
                             "trim materials (bulk supplier or alternative)";
    items.push({ label: capitalize(matName), value: inp.materials, trim: matTrim });
  }
  if (cat.hasPackaging) items.push({ label: "Packaging", value: inp.packaging, trim: "simplify packaging (cheaper mailer)" });
  if (cat.hasLabor) items.push({ label: "Labor", value: inp.laborCost, trim: "batch production to cut time per unit" });
  if (cat.hasEquipment) items.push({ label: "Equipment", value: inp.equipment, trim: "spread equipment cost over more sales" });
  if (cat.hasShippingCost) {
    items.push({ label: "Shipping gap", value: Math.max(0, inp.shippingCost - inp.shippingCharged), trim: "charge higher shipping to close the gap" });
  }
  items.sort((a, b) => b.value - a.value);
  return items[0] || { label: "Etsy fees", value: 0, trim: "raise price to cover fees" };
}

function renderBreakdown(inp, totalFees) {
  const cat = inp.cat;
  if (cat.hasMaterials) els.breakdownMaterials.textContent = fmt(inp.materials);
  if (cat.hasPackaging) els.breakdownPackaging.textContent = fmt(inp.packaging);
  if (cat.hasLabor) els.breakdownLabor.textContent = fmt(inp.laborCost);
  if (cat.hasEquipment) els.breakdownEquipment.textContent = fmt(inp.equipment);
  els.breakdownFees.textContent = fmt(totalFees);
  if (cat.hasShippingCost) {
    const gap = inp.shippingCost - inp.shippingCharged;
    els.breakdownShipping.textContent = gap > 0 ? `-${fmt(gap)}` : fmt(0);
    els.breakdownShipping.classList.toggle("red", gap > 0);
  }

  document.querySelectorAll(".breakdown-value").forEach((el) => el.classList.remove("amber"));
  const biggest = biggestCostDriver(inp, cat);
  const map = {
    [capitalize(cat.biggestDriverLabel || "materials")]: els.breakdownMaterials,
    Packaging: els.breakdownPackaging,
    Labor: els.breakdownLabor,
    Equipment: els.breakdownEquipment,
    "Shipping gap": els.breakdownShipping,
  };
  if (map[biggest.label] && biggest.value > 0) map[biggest.label].classList.add("amber");
}

function renderGoal(netProfit) {
  const goal = num(els.goalInput) || 500;
  if (!isFinite(netProfit) || netProfit <= 0) {
    els.goalResult.textContent = "Not reachable yet";
    els.goalSub.textContent = "You need a positive net profit per order first.";
    return;
  }
  els.goalResult.textContent = `${Math.ceil(goal / netProfit)} sales/month`;
  els.goalSub.textContent = `At ${fmt(netProfit)} profit per order.`;
}

function renderAdsImpact(base, r) {
  const over = base.shopOver10k;
  const rateText = over ? "12%" : "15%";
  if (base.offsiteAd) {
    els.adsImpactMain.textContent = `${fmt(r.offsite.amount)} Offsite Ads fee included above.`;
    els.adsImpactSub.textContent = over
      ? "12% is mandatory for $10k+ shops, capped at US$100 per order."
      : "15% applies while your shop is under $10k — you can opt out in Shop Manager.";
    return;
  }
  const withAd = EtsyEngine.computeOrder({ ...base, offsiteAd: true });
  const delta = r.netProfit - withAd.netProfit;
  if (withAd.netProfit < 0) {
    els.adsImpactMain.textContent = `You'd lose ${fmt(Math.abs(withAd.netProfit))} on an Offsite Ads order.`;
  } else {
    els.adsImpactMain.textContent = `${fmt(delta)} less per order at ${rateText} Offsite Ads.`;
  }
  els.adsImpactSub.textContent = over
    ? "Mandatory for your shop size (12%, max US$100 per order, plus VAT where charged)."
    : "Optional under $10k (15%). Once you hit $10k in 365 days it becomes mandatory at 12%.";
}

// ---------- Paywall ----------
const LS_CHECKOUT_URL = "https://plainfinancials.lemonsqueezy.com/checkout/buy/9387d651-ca04-45b2-bef3-35daa7174930";

function buildCheckoutUrl() {
  if (typeof authUser === "undefined" || !authUser) return LS_CHECKOUT_URL;
  const params = new URLSearchParams();
  params.set("checkout[email]", authUser.email || "");
  params.set("checkout[custom][user_id]", authUser.id || "");
  params.set("checkout[success_url]", `${window.location.origin}${window.location.pathname}?payment=success`);
  return `${LS_CHECKOUT_URL}?${params.toString()}`;
}

function updatePaywall() {
  const authed = typeof authUser !== "undefined" && authUser !== null;
  const unlocked = isPro || (authed && typeof userHasPro === "function" && userHasPro(authUser));
  els.paywall.classList.toggle("hidden", unlocked);
  els.advisorStack.classList.toggle("locked", !unlocked);
  const paywallCta = $("paywallCta");
  if (paywallCta) paywallCta.textContent = authed ? "Unlock Advisor — $3.99/mo" : "Create account";
  updateAuthSlotVisibility();
}

function updateAuthSlotVisibility() {
  const slot = $("authSlot");
  if (!slot) return;
  const authed = typeof authUser !== "undefined" && authUser !== null;
  slot.hidden = activeTab === "standard" && !authed;
}

document.addEventListener("DOMContentLoaded", init);
