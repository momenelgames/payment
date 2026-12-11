(async () => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const text = (value) => typeof value === "string" ? value.trim() : "";
  const localPreview = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname)
    && new URLSearchParams(location.search).get("preview") === "payments";
  if (localPreview) {
    try {
      await import("./local/config.js");
    } catch {
      // Fresh checkouts can still use the public configuration template.
    }
  }
  const config = window.PAYMENT_CONFIG || {};
  const live = location.protocol === "https:"
    && !/(^|\.)github\.io$/i.test(location.hostname)
    && text(config.liveOrigin).replace(/\/$/, "") === location.origin;

  function paymentLink(value, origin, allowedPath) {
    try {
      const url = new URL(value);
      if (url.protocol === "https:" && url.origin === origin
          && !url.username && !url.password && allowedPath.test(url.pathname)) {
        return url.href;
      }
    } catch {
      // A missing or incomplete link leaves the manual payment option available.
    }
    return "";
  }

  function mobileNumber(value) {
    const number = text(value)
      .replace(/[٠-٩]/g, (digit) => digit.charCodeAt(0) - 0x0660)
      .replace(/[۰-۹]/g, (digit) => digit.charCodeAt(0) - 0x06f0)
      .replace(/[\s()-]/g, "")
      .replace(/^(?:\+20|0020|20)(?=1\d{9}$)/, "0");
    return /^01[0125]\d{8}$/.test(number) ? number : "";
  }

  const settings = live || localPreview ? config : {};
  const insta = settings.instapay || {};
  const cash = settings.vodafoneCash || {};
  const instaLink = paymentLink(insta.paymentLink, "https://ipn.eg", /^\/.+/);
  // Ana Vodafone may share an HTTP URL. Keep the original path and QR parameters.
  const cashShareUrl = text(cash.paymentLink).replace(/^http:\/\/vf\.eg\//i, "https://vf.eg/");
  const cashLink = paymentLink(cashShareUrl, "https://vf.eg", /^\/vfcash\/?$/i);
  const address = text(insta.address);
  const hasAddress = /^[a-z\d._-]+@instapay$/i.test(address);
  const instaRecipient = hasAddress ? address : mobileNumber(insta.transferNumber);
  const wallet = mobileNumber(cash.number);
  const page = byId("page");
  const layer = byId("payment-layer");
  const closeButton = byId("close-details");
  const instaTrigger = byId("instapay-trigger");
  const vodafoneTrigger = byId("vodafone-trigger");
  let opener = null;

  function showDetails(trigger) {
    const recipient = trigger === instaTrigger ? instaRecipient : "";
    byId("detail-title").textContent = trigger.querySelector(".method-name").textContent;
    byId("detail-label").textContent = recipient
      ? (hasAddress ? "عنوان الدفع" : "رقم التحويل")
      : "الدفع بهذه الطريقة غير متاح حاليًا.";
    byId("manual-recipient").textContent = recipient;

    opener = trigger;
    layer.hidden = false;
    document.body.classList.add("dialog-open");
    closeButton.focus();
    page.inert = true;
    page.setAttribute("aria-hidden", "true");
  }

  function closeDetails() {
    page.inert = false;
    page.removeAttribute("aria-hidden");
    layer.hidden = true;
    document.body.classList.remove("dialog-open");
    opener?.focus({ preventScroll: true });
    opener = null;
  }

  function bindMethod(trigger, link) {
    if (link) {
      trigger.href = link;
      trigger.target = "_blank";
      trigger.rel = "noopener noreferrer";
      return;
    }
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-controls", "payment-details");
    trigger.addEventListener("click", (event) => {
      event.preventDefault();
      showDetails(trigger);
    });
  }
  bindMethod(instaTrigger, instaLink);
  if (cashLink || !wallet) bindMethod(vodafoneTrigger, cashLink);

  if (wallet) {
    const alternative = byId("cash-without-app");
    const instructions = byId("cash-instructions");
    const transferCode = byId("cash-transfer-code").textContent;
    const copyButton = byId("cash-copy");
    const copyStatus = byId("cash-copy-status");
    const copyField = byId("cash-copy-text");
    const trigger = cashLink ? alternative : vodafoneTrigger;
    byId("cash-wallet").textContent = wallet;
    byId("cash-manual").hidden = false;
    alternative.hidden = !cashLink;
    trigger.href = /Android/i.test(navigator.userAgent) ? "tel:" + encodeURIComponent(transferCode) : "#cash-instructions";
    trigger.setAttribute("aria-controls", instructions.id);
    trigger.setAttribute("aria-expanded", "false");
    trigger.addEventListener("click", () => {
      instructions.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
    });

    copyField.value = `${transferCode}\n${wallet}`;
    copyButton.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(copyField.value);
      } catch {
        copyField.hidden = false;
        copyField.focus();
        copyField.select();
        copyField.setSelectionRange(0, copyField.value.length);
        let copied = false;
        try {
          copied = document.execCommand("copy");
        } catch {
          // Keep both lines selected for the system copy menu.
        }
        if (!copied) {
          copyStatus.textContent = "اختار «نسخ» من قائمة الموبايل لنسخ السطرين.";
          return;
        }
      }
      if (!copyField.hidden) {
        copyButton.focus({ preventScroll: true });
        copyField.hidden = true;
      }
      copyStatus.textContent = "تم نسخ الكود ورقم المحفظة في سطرين.";
    });
  }
  closeButton.addEventListener("click", closeDetails);
  layer.addEventListener("click", (event) => {
    if (event.target === layer) closeDetails();
  });
  layer.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeDetails();
      return;
    }
    if (event.key !== "Tab") return;
    const controls = Array.from(layer.querySelectorAll("a[href], button"))
      .filter((control) => control.getClientRects().length);
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
})();
