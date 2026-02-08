/**
 * Optional Playwright bootstrap to obtain cookies for ZYN store locator.
 * Used only when ENABLE_PLAYWRIGHT=true and 403/anti-bot occurs.
 */

import { config } from "./config.js";

export async function getZynCookies(): Promise<string> {
  if (!config.enablePlaywright) {
    throw new Error("Playwright is disabled. Set ENABLE_PLAYWRIGHT=true");
  }

  const playwright = await import("playwright");
  const browser = await playwright.chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  });
  const page = await context.newPage();

  try {
    await page.goto("https://us.zyn.com/find-a-store/", {
      waitUntil: "networkidle",
      timeout: 30000,
    });

    const cookies = await context.cookies();
    const cookieHeader = cookies
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");

    return cookieHeader;
  } finally {
    await browser.close();
  }
}
