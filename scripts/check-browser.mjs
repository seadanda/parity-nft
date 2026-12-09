import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const catalogue = JSON.parse(await readFile("public/catalogue.json", "utf8"));
assert(
  catalogue.items.length,
  "A verified catalogue is required for browser checks",
);
const hash = catalogue.items[0].hash;
const csp = JSON.parse(await readFile("vercel.json", "utf8")).routes[0].headers[
  "Content-Security-Policy"
];
const server = spawn("npm", ["run", "preview", "--", "--port", "4179"], {
  stdio: "pipe",
});
let browser;
try {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      if ((await fetch("http://127.0.0.1:4179")).ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  browser = await chromium.launch({
    headless: true,
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({
    viewport: { width: 1200, height: 900 },
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  let recordingGalleryRequests = false;
  const galleryImageRequests = [];
  page.on("request", (request) => {
    if (recordingGalleryRequests && request.resourceType() === "image")
      galleryImageRequests.push(request.url());
  });
  await page.route("**/catalogue.json", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    await route.continue();
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /Content Security Policy/i.test(message.text())
    )
      errors.push(message.text().slice(0, 300));
  });
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") {
      await route.fallback();
      return;
    }
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), "Content-Security-Policy": csp },
    });
  });
  for (const path of [
    `/view/${hash}`,
    `/view?hash=${hash}`,
    `/index.html?hash=${hash}`,
    `/hash-viewer/${hash}`,
  ]) {
    await page.goto(`http://127.0.0.1:4179${path}`);
    await page.locator("iframe").waitFor();
    assert.equal(
      new URL(
        await page.locator("iframe").getAttribute("src"),
      ).searchParams.get("hash"),
      hash,
    );
    const initialFrame = await page.locator("iframe").elementHandle();
    await page.locator("#view-data [data-owner]").waitFor();
    assert(
      await initialFrame.evaluate((element) => element.isConnected),
      "Catalogue loading must preserve the active renderer",
    );
  }
  const frame = page
    .frames()
    .find((frame) => frame.url().includes("viewer.html"));
  const artworkUrl = new URL(await page.getByRole('link', { name: 'Artwork on Bulletin' }).getAttribute('href'));
  assert.equal(artworkUrl.origin, 'https://paseo-bulletin-next-ipfs.polkadot.io');
  assert.equal(artworkUrl.pathname, `/ipfs/${catalogue.items[0].animationUrl.slice(7).split('?')[0]}/`);
  assert.equal(artworkUrl.searchParams.get('hash'), hash);
  assert.equal(await page.getByRole('link', { name: 'NFT metadata' }).getAttribute('href'), `https://paseo-bulletin-next-ipfs.polkadot.io/ipfs/${catalogue.items[0].metadataUri.slice(7)}`);
  await frame.waitForFunction(() =>
    document
      .querySelector("#tier-info")
      ?.textContent.includes("Current NFT tier:"),
  );
  assert(
    await frame.locator("#container canvas").count(),
    "The renderer must create its WebGL canvas",
  );
  await page.screenshot({ path: "/tmp/parity-static-viewer.png" });
  await page.goto(`http://127.0.0.1:4179/view/${hash.slice(2)}`);
  await page.locator("iframe").waitFor();
  assert.equal(
    new URL(await page.locator("iframe").getAttribute("src")).searchParams.get(
      "hash",
    ),
    hash,
  );
  await page
    .frames()
    .find((frame) => frame.url().includes("viewer.html"))
    .waitForFunction(() =>
      document
        .querySelector("#tier-info")
        ?.textContent.includes("Current NFT tier:"),
    );
  await page.goto("http://127.0.0.1:4179/#/view/%zz");
  assert.match(await page.locator("h1").textContent(), /Invalid artwork hash/);
  await page.goto(`http://127.0.0.1:4179/view?hash=${hash}`);
  await page.locator("iframe").waitFor();
  await page.locator(".desktop-nav").getByText("Gallery").click();
  await page.locator(".card").first().waitFor();
  assert.equal(
    await page.locator("iframe").count(),
    0,
    "Fragment gallery navigation must override a legacy hash query",
  );
  recordingGalleryRequests = true;
  await page.goto("http://127.0.0.1:4179/gallery");
  await page.locator(".card").first().waitFor();
  assert((await page.locator(".card").count()) <= 12);
  assert.equal(
    await page.locator("iframe").count(),
    0,
    "Gallery must not start WebGL viewers",
  );
  for (const image of await page.locator(".gallery-card img").all()) {
    await image.scrollIntoViewIfNeeded();
    await image.evaluate((image) => image.decode());
    assert.match(
      await image.evaluate((image) => image.currentSrc),
      /tier-thumbnails\/[^/]+-(512|1024)\.webp$/,
    );
  }
  const artworkLink = await page
    .locator(".gallery-card .art")
    .first()
    .getAttribute("href");
  assert.equal(artworkLink, `#/view/${hash}`);
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator(".identity-name").first().waitFor();
  await page.screenshot({
    path: "/tmp/parity-gallery-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "/tmp/parity-gallery-mobile.png",
    fullPage: true,
  });
  recordingGalleryRequests = false;
  assert(
    !galleryImageRequests.some((url) => /\/tier-images\/.*\.png/.test(url)),
    "Gallery must not request original tier PNGs",
  );
  assert(
    galleryImageRequests.some((url) => /\/tier-thumbnails\/.*\.webp/.test(url)),
    "Gallery must load generated thumbnails",
  );
  await page.goto("http://127.0.0.1:4179/tiers");
  assert.equal(await page.locator(".card").count(), 2);
  await page.getByRole("button", { name: "Legendary (3)" }).click();
  assert.equal(await page.locator(".card").count(), 3);
  await page.goto("http://127.0.0.1:4179/");
  await page.locator("#hero-art iframe").waitFor();
  await page
    .frameLocator("#hero-art iframe")
    .locator('body[data-ready="true"]')
    .waitFor();
  assert.equal(await page.locator("h1").textContent(), "10 Years of Parity");
  await page.screenshot({
    path: "/tmp/parity-home-mobile.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Toggle mobile menu" }).click();
  await page.locator("#mobile-nav").getByText("Gallery").click();
  await page.locator(".card").first().waitFor();
  assert.equal(await page.locator("#hero-art").count(), 0);
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto("http://127.0.0.1:4179/");
  await page.locator("#hero-art iframe").waitFor();
  await page
    .frameLocator("#hero-art iframe")
    .locator('body[data-ready="true"]')
    .waitFor();
  await page.screenshot({
    path: "/tmp/parity-home-desktop.png",
    fullPage: true,
  });
  const guideSource = await readFile("src/content/how-it-works.ts", "utf8");
  const sectionCount = (guideSource.match(/<h2>/g) ?? []).length;
  for (const path of ["/how-it-works", "/#/how-it-works"]) {
    const catalogueResponse = page.waitForResponse("**/catalogue.json");
    await page.goto(`http://127.0.0.1:4179${path}`, {
      waitUntil: "domcontentloaded",
    });
    await page.locator("#hero-art iframe").waitFor();
    assert.equal(await page.locator("h1").count(), 1);
    assert.equal(await page.locator("h1").textContent(), "10 Years of Parity");
    assert.equal(await page.locator(".overview-intro > p").count(), 2);
    assert.equal(await page.locator(".home-guide").count(), 1);
    assert.equal(await page.locator(".article-section > h2").count(), sectionCount);
    assert.match(await page.locator(".overview-intro").textContent(), /Parity/);
    await page.waitForFunction(() =>
      Math.abs(document.querySelector("#how-it-works").getBoundingClientRect().top - 64) < 2,
    );
    const homeFrame = await page.locator("#hero-art iframe").elementHandle();
    const guideScroll = await page.evaluate(() => scrollY);
    await catalogueResponse;
    await page.waitForTimeout(100);
    assert(await homeFrame.evaluate((element) => element.isConnected));
    assert.equal(await page.evaluate(() => scrollY), guideScroll,
      "Catalogue loading must preserve the guide scroll position");
    await page.locator(".desktop-nav").getByText("Home", { exact: true }).click();
    await page.waitForFunction(() => scrollY === 0);
    assert(await homeFrame.evaluate((element) => element.isConnected),
      "Returning home must preserve the hero renderer");
    await page.locator(".home-actions").getByText("How I built this", { exact: true }).click();
    await page.waitForFunction(() =>
      Math.abs(document.querySelector("#how-it-works").getBoundingClientRect().top - 64) < 2,
    );
    assert(await homeFrame.evaluate((element) => element.isConnected),
      "Opening the guide must preserve the hero renderer");
    await page.evaluate(() => scrollTo(0, 0));
    await page.locator(".home-actions").getByText("How I built this", { exact: true }).click();
    await page.waitForFunction(() =>
      Math.abs(document.querySelector("#how-it-works").getBoundingClientRect().top - 64) < 2,
    );
  }
  await page.goto("http://127.0.0.1:4179/mint");
  assert.match(await page.locator("h1").textContent(), /Minting has closed/);
  assert.deepEqual(errors, []);
  console.log(
    "Browser checks passed: legacy links, hash prefix, malformed path, renderer with CSP, static gallery, homepage guide routes and renderer preservation, tiers and closed mint.",
  );
} finally {
  await browser?.close();
  server.kill();
}
