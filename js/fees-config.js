/* =====================================================================
   ETSY FEE CONFIG — the single source of truth for every fee rate.
   Update the numbers here and every page (main calculator, UK page,
   fee guide, Offsite Ads calculator) picks them up.

   LAST VERIFIED: 2026-12-03 against Etsy Help Center:
   - Fees & taxes overview ...... help.etsy.com/hc/en-us/articles/115014483627
   - Payment processing fees .... help.etsy.com/hc/articles/115015628847
   - Regulatory Operating Fee ... help.etsy.com/hc/articles/1500011073202
   - Offsite Ads ................ help.etsy.com/hc/articles/360000338367
   - VAT on seller fees ......... help.etsy.com/hc/articles/360040584433
   - Listing fees / quantities .. help.etsy.com/hc/en-us/articles/360000344908
   ===================================================================== */
(function (root) {
  const FEES = {
    lastVerified: "2026-12-03",

    // Global Etsy fees
    listingFeeUsd: 0.20,          // per listing / per extra quantity sold (auto-renew sold), billed in USD
    transactionRate: 0.065,       // on item + shipping + gift wrap
    offsiteAds: {
      rateUnder10k: 0.15,         // optional — shops that have always been under $10k/365 days can opt out
      rateOver10k: 0.12,          // mandatory for the life of the shop once it reaches $10k in any 365 days
      capUsd: 100,                // per order, never exceeds US$100
    },
    currencyConversionRate: 0.025, // when listing currency differs from payment account currency

    // Approximate USD -> local rates. ONLY used to convert the two USD-denominated
    // amounts (US$0.20 listing fee, US$100 Offsite Ads cap) and to rescale the
    // example inputs when the user switches country. Etsy converts at the market
    // rate on the day, so treat these as estimates. Last set: 2026-12-03.
    fxApprox: { USD: 1, CAD: 1.38, GBP: 0.75, EUR: 0.86, AUD: 1.50, NZD: 1.72, INR: 88, TRY: 42, VND: 26000 },

    // Seller countries (location of the seller's bank account).
    // procRate/procFixed: Etsy Payments processing, fixed part in `currency`.
    // procRateIntl: set only where Etsy charges a different rate on international orders.
    // rof: Regulatory Operating Fee (on item + shipping + gift wrap, excl. tax).
    // vat: standard VAT/GST rate Etsy adds to seller fees (Etsy does not publish the
    //      rate; this is the country's standard rate).
    // vatIdExempt: true = Etsy stops charging VAT on fees once a VAT ID is added
    //              (false for Ireland and Vietnam: charged regardless).
    countries: [
      { name: "United States",        currency: "USD", procRate: 0.030, procFixed: 0.25,  rof: 0,      vat: 0,  vatIdExempt: false },
      { name: "Canada",               currency: "CAD", procRate: 0.030, procFixed: 0.25,  procRateIntl: 0.040, rof: 0.0050, vat: 5, vatIdExempt: true, domesticNote: "Orders from Canada or the US count as domestic.", vatLabel: "GST/HST" },
      { name: "United Kingdom",       currency: "GBP", procRate: 0.040, procFixed: 0.20,  rof: 0.0048, vat: 20, vatIdExempt: true },
      { name: "Germany",              currency: "EUR", procRate: 0.040, procFixed: 0.30,  rof: 0,      vat: 19, vatIdExempt: true },
      { name: "France",               currency: "EUR", procRate: 0.040, procFixed: 0.30,  rof: 0.0114, vat: 20, vatIdExempt: true },
      { name: "Italy",                currency: "EUR", procRate: 0.040, procFixed: 0.30,  rof: 0.0080, vat: 22, vatIdExempt: true },
      { name: "Spain",                currency: "EUR", procRate: 0.040, procFixed: 0.30,  rof: 0.0088, vat: 21, vatIdExempt: true },
      { name: "Netherlands",          currency: "EUR", procRate: 0.040, procFixed: 0.30,  rof: 0,      vat: 21, vatIdExempt: true },
      { name: "Ireland",              currency: "EUR", procRate: 0.040, procFixed: 0.30,  rof: 0,      vat: 23, vatIdExempt: false },
      { name: "Hungary",              currency: "EUR", procRate: 0.040, procFixed: 0.30,  rof: 0.0197, vat: 27, vatIdExempt: true },
      { name: "Australia",            currency: "AUD", procRate: 0.030, procFixed: 0.25,  procRateIntl: 0.040, rof: 0, vat: 10, vatIdExempt: true, vatLabel: "GST" },
      { name: "New Zealand",          currency: "NZD", procRate: 0.030, procFixed: 0.30,  procRateIntl: 0.040, rof: 0, vat: 15, vatIdExempt: true, vatLabel: "GST" },
      { name: "United Arab Emirates", currency: "USD", procRate: 0.065, procFixed: 0.30,  rof: 0,      vat: 5,  vatIdExempt: true },
      { name: "India",                currency: "INR", procRate: 0.050, procFixed: 25,    rof: 0.0005, vat: 18, vatIdExempt: true, vatLabel: "GST" },
      { name: "Türkiye",              currency: "TRY", procRate: 0.065, procFixed: 14,    rof: 0.0167, vat: 20, vatIdExempt: true },
      { name: "Vietnam",              currency: "VND", procRate: 0.045, procFixed: 11500, rof: 0.0124, vat: 10, vatIdExempt: false },
      { name: "Other (non-US)",       currency: "USD", procRate: 0.065, procFixed: 0.30,  rof: 0,      vat: 0,  vatIdExempt: false },
    ],
  };

  root.ETSY_FEES = FEES;
  if (typeof module !== "undefined" && module.exports) module.exports = FEES;
})(typeof window !== "undefined" ? window : globalThis);
