import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const base = process.env.SHORE_URL ?? "http://127.0.0.1:43123";
const out = process.env.SHORE_OUT ?? "/opt/cursor/artifacts";
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"],
});

async function shot(name, viewport) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto(`${base}/?shore=1&shot=${name}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-shore-ready="1"]', { timeout: 20000 });
  await page.waitForTimeout(900);
  const path = `${out}/koh-shore-${name}.png`;
  await page.screenshot({ path });
  const ready = await page.locator('[data-shore-ready="1"]').count();
  await page.close();
  if (!ready || errors.length) {
    throw new Error(`${name} shore shot failed: ${errors.join(" | ") || "shore not ready"}`);
  }
  return path;
}

const desktop = await shot("desktop", { width: 1280, height: 800 });
const phone = await shot("phone", { width: 390, height: 844 });
await browser.close();
console.log(JSON.stringify({ desktop, phone }));
