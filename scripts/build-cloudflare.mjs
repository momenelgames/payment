import { cp, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = join(root, "dist");

function readProductionSettings(value) {
  if (!value) throw new Error("Set PAYMENT_CONFIG_JSON in the Cloudflare production environment.");
  let settings;
  try {
    settings = JSON.parse(value);
  } catch {
    throw new Error("PAYMENT_CONFIG_JSON must contain valid JSON.");
  }
  const origin = URL.canParse(settings?.liveOrigin) && new URL(settings.liveOrigin);
  if (!origin || origin.protocol !== "https:" || origin.origin !== settings.liveOrigin) {
    throw new Error("Set liveOrigin to the public HTTPS origin without a path or trailing slash.");
  }
  // Only these public receiving details belong in the browser download.
  return {
    liveOrigin: origin.origin,
    instapay: {
      paymentLink: settings.instapay?.paymentLink ?? "",
      address: settings.instapay?.address ?? "",
      transferNumber: settings.instapay?.transferNumber ?? "",
    },
    vodafoneCash: {
      paymentLink: settings.vodafoneCash?.paymentLink ?? "",
      number: settings.vodafoneCash?.number ?? "",
    },
  };
}

const config = process.env.CF_PAGES_BRANCH === "main"
  ? readProductionSettings(process.env.PAYMENT_CONFIG_JSON)
  : {};
await mkdir(output, { recursive: true });
for (const file of ["index.html", "style.css", "script.js", ".nojekyll", "assets"]) {
  await cp(join(root, file), join(output, file), { recursive: true });
}
await writeFile(join(output, "config.js"), `window.PAYMENT_CONFIG = ${JSON.stringify(config)};\n`);
