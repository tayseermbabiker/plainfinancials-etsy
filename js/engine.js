/* Etsy fee engine — pure calculation, no DOM. Rates come from fees-config.js. */
(function (root) {
  const FEES = root.ETSY_FEES || (typeof require !== "undefined" ? require("./fees-config.js") : null);

  function findCountry(name) {
    return FEES.countries.find((c) => c.name === name) || FEES.countries[0];
  }

  function fx(country) {
    return FEES.fxApprox[country.currency] || 1;
  }

  function moneyFormatter(currency) {
    const nf = new Intl.NumberFormat("en", { style: "currency", currency });
    return (n) => {
      if (!isFinite(n)) return "—";
      return (n < 0 ? "-" : "") + nf.format(Math.abs(n));
    };
  }

  function pct(rate) {
    return parseFloat((rate * 100).toFixed(2)) + "%";
  }

  function processingRate(country, buyer) {
    return buyer === "international" && country.procRateIntl ? country.procRateIntl : country.procRate;
  }

  /**
   * input: {
   *   country (object or name), itemPrice, shippingCharged, itemCost, shippingCost,
   *   buyer: "domestic" | "international",
   *   offsiteAd: bool (this order came from an Offsite Ad), shopOver10k: bool,
   *   etsyAdsRate: number (0..1, user's own ad-spend estimate),
   *   currencyConversion: bool, vatRegistered: bool
   * }
   */
  function computeOrder(input) {
    const country = typeof input.country === "string" ? findCountry(input.country) : input.country;
    const fmt = moneyFormatter(country.currency);
    const rate = fx(country);

    const discount = Math.min(Math.max(0, input.discountPct || 0), 100) / 100;
    const itemPrice = Math.max(0, input.itemPrice || 0) * (1 - discount); // what the buyer pays for the item
    const shipping = Math.max(0, input.shippingCharged || 0);
    const orderTotal = itemPrice + shipping; // fee base: item + shipping (+ gift wrap)

    const listing = orderTotal > 0 ? FEES.listingFeeUsd * rate : 0;
    const transaction = orderTotal * FEES.transactionRate;
    const procRate = processingRate(country, input.buyer);
    const processing = orderTotal > 0 ? orderTotal * procRate + country.procFixed : 0;
    const rof = orderTotal * (country.rof || 0);
    const etsyAds = orderTotal * (input.etsyAdsRate || 0);

    const offsiteRate = input.shopOver10k ? FEES.offsiteAds.rateOver10k : FEES.offsiteAds.rateUnder10k;
    const offsiteCap = FEES.offsiteAds.capUsd * rate;
    const offsiteUncapped = orderTotal * offsiteRate;
    const offsite = input.offsiteAd ? Math.min(offsiteUncapped, offsiteCap) : 0;
    const offsiteCapped = input.offsiteAd && offsiteUncapped > offsiteCap;

    const vatCharged = country.vat > 0 && !(input.vatRegistered && country.vatIdExempt);
    const vatBase = listing + transaction + processing + rof + etsyAds + offsite;
    const vatOnFees = vatCharged ? vatBase * (country.vat / 100) : 0;

    const conversion = input.currencyConversion ? orderTotal * FEES.currencyConversionRate : 0;

    const vatName = country.vatLabel || "VAT";
    const lines = [
      { key: "listing", label: `Listing fee (US$${FEES.listingFeeUsd.toFixed(2)})`, amount: listing },
      { key: "transaction", label: `Transaction fee (${pct(FEES.transactionRate)})`, amount: transaction },
      { key: "processing", label: `Payment processing (${pct(procRate)} + ${fmt(country.procFixed)})`, amount: processing },
    ];
    if (country.rof > 0) lines.push({ key: "rof", label: `Regulatory operating fee (${pct(country.rof)})`, amount: rof });
    if (input.offsiteAd) lines.push({ key: "offsite", label: `Offsite Ads (${pct(offsiteRate)}${offsiteCapped ? ", capped at US$100" : ""})`, amount: offsite });
    if (etsyAds > 0) lines.push({ key: "etsyAds", label: `Etsy Ads (your ${pct(input.etsyAdsRate)} estimate)`, amount: etsyAds });
    if (conversion > 0) lines.push({ key: "conversion", label: `Currency conversion (${pct(FEES.currencyConversionRate)})`, amount: conversion });
    if (country.vat > 0) {
      lines.push({
        key: "vat",
        label: vatCharged ? `${vatName} on Etsy fees (${country.vat}%)` : `${vatName} on Etsy fees (not charged — VAT ID on file)`,
        amount: vatOnFees,
      });
    }

    const totalFees = lines.reduce((s, l) => s + l.amount, 0);

    // Output VAT: a VAT-registered seller selling to a buyer in their own country
    // owes VAT out of the price the buyer paid.
    const outputVat = input.vatRegistered && input.buyer !== "international" && country.vat > 0
      ? orderTotal * country.vat / (100 + country.vat) : 0;

    const totalCosts = Math.max(0, input.itemCost || 0) + Math.max(0, input.shippingCost || 0);
    const netProfit = orderTotal - totalFees - totalCosts - outputVat;
    const margin = orderTotal > 0 ? netProfit / orderTotal : 0;

    return {
      country, fmt, orderTotal, lines, totalFees, totalCosts, outputVat, netProfit, margin,
      offsite: { rate: offsiteRate, uncapped: offsiteUncapped, cap: offsiteCap, amount: offsite },
    };
  }

  // Listing price needed to reach a target margin (binary search on the engine
  // itself, so any discount in `input` is applied the same way).
  function solveItemPrice(targetMargin, input) {
    let lo = 0, hi = 1e9;
    for (let i = 0; i < 100; i++) {
      const mid = (lo + hi) / 2;
      const r = computeOrder({ ...input, itemPrice: mid });
      if (r.orderTotal > 0 && r.margin >= targetMargin) hi = mid;
      else lo = mid;
    }
    return hi >= 1e9 ? Infinity : Math.ceil(hi * 100) / 100;
  }

  const api = { FEES, findCountry, fx, moneyFormatter, pct, computeOrder, solveItemPrice };
  root.EtsyEngine = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
