/* Mini calculators for the fee guide and Offsite Ads pages. Same engine as the main calculator. */
(function () {
  const E = window.EtsyEngine;

  function symbolFor(currency) {
    return new Intl.NumberFormat("en", { style: "currency", currency }).formatToParts(0).find((p) => p.type === "currency").value;
  }

  function setup(root) {
    const f = (name) => root.querySelector(`[data-f="${name}"]`);
    const o = (name) => root.querySelector(`[data-o="${name}"]`);
    const country = f("country");
    let currency = null;

    E.FEES.countries.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.name;
      opt.textContent = c.name;
      if (c.name === (root.dataset.country || "United States")) opt.selected = true;
      country.appendChild(opt);
    });

    const moneyFields = ["price", "shipping", "cost"].map(f).filter(Boolean);
    const val = (el) => (el ? parseFloat(el.value) || 0 : 0);

    function onCountry(rescale) {
      const c = E.findCountry(country.value);
      if (rescale && currency && currency !== c.currency) {
        const ratio = (E.FEES.fxApprox[c.currency] || 1) / (E.FEES.fxApprox[currency] || 1);
        const big = ["INR", "TRY", "VND"].includes(c.currency);
        moneyFields.forEach((el) => { el.value = big ? Math.round(val(el) * ratio) : (val(el) * ratio).toFixed(2); });
      }
      currency = c.currency;
      root.querySelectorAll(".cur").forEach((s) => { s.textContent = symbolFor(c.currency); });
      const buyerRow = f("buyer") && f("buyer").closest(".field");
      if (buyerRow) buyerRow.hidden = !c.procRateIntl;
    }

    function input(extra) {
      return {
        country: country.value,
        itemPrice: val(f("price")),
        shippingCharged: val(f("shipping")),
        itemCost: val(f("cost")),
        buyer: f("buyer") ? f("buyer").value : "domestic",
        shopOver10k: f("shop") ? f("shop").value === "over" : false,
        offsiteAd: f("offsite") ? f("offsite").checked : false,
        ...extra,
      };
    }

    function renderFees() {
      const r = E.computeOrder(input());
      const list = o("lines");
      list.innerHTML = "";
      r.lines.forEach((l) => {
        const row = document.createElement("div");
        row.className = "fee-row";
        row.innerHTML = "<span></span><span></span>";
        row.children[0].textContent = l.label;
        row.children[1].textContent = r.fmt(l.amount);
        list.appendChild(row);
      });
      o("total").textContent = r.fmt(r.totalFees);
      const share = r.orderTotal > 0 ? (r.totalFees / r.orderTotal) * 100 : 0;
      o("summary").textContent = `Etsy keeps ${r.fmt(r.totalFees)} of this ${r.fmt(r.orderTotal)} order (${share.toFixed(1)}%). You receive ${r.fmt(r.orderTotal - r.totalFees)} before your own costs.`;
    }

    function renderOffsite() {
      const without = E.computeOrder(input({ offsiteAd: false }));
      const withAd = E.computeOrder(input({ offsiteAd: true }));
      const fmt = withAd.fmt;
      const ad = withAd.offsite;
      const vatOnAd = (withAd.totalFees - without.totalFees) - ad.amount;
      const capped = ad.uncapped > ad.cap;

      o("rate").textContent = E.pct(ad.rate);
      o("fee").textContent = fmt(ad.amount);
      o("feeNote").textContent = capped
        ? `Capped: ${E.pct(ad.rate)} would be ${fmt(ad.uncapped)}, but Etsy never charges more than US$100 (about ${fmt(ad.cap)}).`
        : `${E.pct(ad.rate)} of the ${fmt(withAd.orderTotal)} order total.${vatOnAd > 0.005 ? ` Plus ${fmt(vatOnAd)} ${withAd.country.vatLabel || "VAT"} on the fee.` : ""}`;
      o("profitNormal").textContent = fmt(without.netProfit);
      o("profitAd").textContent = fmt(withAd.netProfit);
      o("profitAd").classList.toggle("negative", withAd.netProfit < 0);
      o("capAt").textContent = fmt(ad.cap / ad.rate);

      const verdict = o("verdict");
      if (withAd.netProfit < 0) {
        verdict.textContent = "You lose money on every Offsite Ads order at this price. Raise your price or, if your shop is under $10k, consider opting out.";
        verdict.className = "verdict red";
      } else if (withAd.netProfit < without.netProfit * 0.5) {
        verdict.textContent = "Offsite Ads orders still make money, but they wipe out more than half your profit. Only worth it if the ads bring buyers you wouldn't get otherwise.";
        verdict.className = "verdict amber";
      } else {
        verdict.textContent = "Your margin can absorb the Offsite Ads fee. Every ad-driven order is still a profitable sale.";
        verdict.className = "verdict green";
      }
    }

    const render = root.dataset.mini === "offsite" ? renderOffsite : renderFees;
    country.addEventListener("change", () => { onCountry(true); render(); });
    root.querySelectorAll("[data-f]").forEach((el) => {
      if (el === country) return;
      el.addEventListener("input", render);
      el.addEventListener("change", render);
    });
    currency = "USD"; // default values in the HTML are written in USD
    onCountry(true);
    render();
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-mini]").forEach(setup);
  });
})();
