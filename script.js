(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const text = (value) => typeof value === "string" ? value.trim() : "";
  const config = window.PAYMENT_CONFIG || {};
  const live = location.protocol === "https:"
    && !/(^|\.)github\.io$/i.test(location.hostname)
    && text(config.liveOrigin).replace(/\/$/, "") === location.origin;

  function paymentLink(value) {
    try {
      const url = new URL(value);
      if (url.protocol === "https:" && url.origin === "https://ipn.eg"
          && !url.username && !url.password && url.pathname !== "/") {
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

  const insta = live ? config.instapay || {} : {};
  const link = paymentLink(insta.paymentLink);
  const address = text(insta.address);
  const hasAddress = /^[a-z\d._-]+@instapay$/i.test(address);
  const instaRecipient = hasAddress ? address : mobileNumber(insta.transferNumber);
  const wallet = live ? mobileNumber(config.vodafoneCash?.number) : "";
  const page = byId("page");
  const layer = byId("payment-layer");
  const closeButton = byId("close-details");
  const instaTrigger = byId("instapay-trigger");
  const vodafoneTrigger = byId("vodafone-trigger");
  const input = byId("recipient-value");
  const label = byId("recipient-label");
  const copyButton = byId("copy-value");
  const status = byId("copy-status");
  let opener = null;

  byId("demo-badge").hidden = live;
  if (link) {
    instaTrigger.href = link;
    instaTrigger.target = "_blank";
    instaTrigger.rel = "noopener noreferrer";
    byId("open-instapay").href = link;
  }

  function showDetails(trigger) {
    const isInsta = trigger === instaTrigger;
    const value = isInsta ? instaRecipient : wallet;
    const fieldName = isInsta ? (hasAddress ? "عنوان الدفع" : "رقم التحويل") : "رقم المحفظة";
    let message;
    if (!live) {
      message = isInsta
        ? "هذه نسخة تجريبية. سيظهر هنا رابط انستا باي وعنوان المكتبة عند تفعيل الدفع."
        : "هذه نسخة تجريبية. سيظهر هنا رقم محفظة المكتبة عند تفعيل الدفع.";
    } else if (isInsta && link) {
      message = value
        ? "لو رابط انستا باي ما فتحش، انسخ بيانات المكتبة واستخدمها داخل التطبيق."
        : "أكمل التحويل داخل انستا باي. يمكنك فتح الرابط مرة أخرى من هنا.";
    } else if (value) {
      message = isInsta
        ? "انسخ بيانات المكتبة وأدخلها في تطبيق انستا باي لإكمال التحويل."
        : "انسخ رقم محفظة المكتبة لاستخدامه في فودافون كاش.";
    } else {
      message = "لم تُضف المكتبة بيانات هذه الخدمة بعد.";
    }

    byId("detail-title").textContent = trigger.querySelector(".method-name").textContent;
    byId("detail-message").textContent = message;
    byId("recipient").hidden = !value;
    label.textContent = fieldName;
    input.value = value;
    copyButton.textContent = "نسخ " + fieldName;
    status.textContent = "";
    byId("open-instapay").hidden = !isInsta || !link;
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

  instaTrigger.addEventListener("click", (event) => {
    if (!link) event.preventDefault();
    showDetails(instaTrigger);
    // On the live site the anchor's native navigation opens the app-issued link.
  });
  vodafoneTrigger.addEventListener("click", () => showDetails(vodafoneTrigger));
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
