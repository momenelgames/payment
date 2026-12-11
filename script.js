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
  const input = byId("recipient-value");
  const label = byId("recipient-label");
  const copyButton = byId("copy-value");
  const status = byId("copy-status");
  const reopen = byId("open-payment-link");
  let opener = null;

  function showDetails(trigger, link) {
    const isInsta = trigger === instaTrigger;
    const name = trigger.querySelector(".method-name").textContent;
    const recipient = isInsta ? instaRecipient : wallet;
    const value = recipient || link;
    let fieldName = "رابط الدفع";
    if (recipient) {
      fieldName = isInsta ? (hasAddress ? "عنوان الدفع" : "رقم التحويل") : "رقم المحفظة";
    }
    let message;
    if (link && !recipient) {
      const appName = isInsta ? "انستا باي" : "أنا فودافون";
      message = "لو الرابط ما فتحش، انسخه وافتحه على موبايل عليه تطبيق «" + appName + "».";
    } else if (recipient) {
      message = isInsta
        ? "انسخ بيانات المكتبة وأدخلها في تطبيق انستا باي لإكمال التحويل."
        : "انسخ رقم محفظة المكتبة لاستخدامه في فودافون كاش.";
    } else {
      message = "الدفع بهذه الطريقة غير متاح حاليًا.";
    }

    byId("detail-title").textContent = name;
    byId("detail-message").textContent = message;
    byId("recipient").hidden = !value;
    label.textContent = fieldName;
    input.value = value;
    copyButton.textContent = "نسخ " + fieldName;
    status.textContent = "";
    reopen.hidden = !link;
    if (link) {
      reopen.href = link;
      reopen.textContent = "فتح رابط " + name;
    } else {
      reopen.removeAttribute("href");
    }
    byId("vodafone-instructions").hidden = isInsta || !wallet;

    const dialer = byId("open-dialer");
    const offerDialer = !isInsta && Boolean(wallet) && /Android/i.test(navigator.userAgent);
    dialer.hidden = !offerDialer;
    if (offerDialer) {
      dialer.href = "tel:*9*7%23";
    } else {
      dialer.removeAttribute("href");
    }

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
    }
    trigger.addEventListener("click", (event) => {
      if (!link) event.preventDefault();
      showDetails(trigger, link);
    });
  }
  bindMethod(instaTrigger, instaLink);
  bindMethod(vodafoneTrigger, cashLink);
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
    const controls = Array.from(layer.querySelectorAll("a[href], button, input"))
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

  copyButton.addEventListener("click", async () => {
    const value = input.value;
    if (!value || !opener) return;
    const trigger = opener;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        copied = true;
      }
    } catch {
      // Browsers can require manual selection even on an HTTPS page.
    }
    if (opener !== trigger || input.value !== value) return;
    if (!copied) {
      input.focus();
      input.select();
      input.setSelectionRange(0, value.length);
      try {
        copied = document.execCommand("copy");
      } catch {
        // Keep the value selected for the system copy menu.
      }
    }
    status.textContent = copied
      ? "تم نسخ " + label.textContent + "."
      : "القيمة محددة. استخدم أمر «نسخ» من قائمة جهازك.";
  });
})();
