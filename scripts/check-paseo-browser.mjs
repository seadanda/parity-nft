import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { chromium } from '@playwright/test';

const root = path.resolve(process.env.PASEO_APP_DIR ?? 'paseo-package/app');
let viewerNavigations = 0;
let viewerFetches = 0;
const catalogue = JSON.parse(await readFile(path.join(root, 'catalogue.json'), 'utf8'));
const hash = catalogue.items[0].hash;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer(async (request, response) => {
  let name = new URL(request.url, 'http://localhost').pathname;
  if (name === '/viewer.html' || name === '/hero-viewer.html') {
    if (request.headers['sec-fetch-mode'] === 'navigate') {
      viewerNavigations++;
      response.setHeader('Content-Type', 'text/html');
      response.end("<h1>Couldn't start the app</h1><p>The host did not deliver the sandbox contract</p>");
      return;
    }
    viewerFetches++;
  }
  if (!path.extname(name) || name === '/') name = '/index.html';
  try {
    const file = path.join(root, name);
    assert(file.startsWith(`${root}/`));
    response.setHeader('Content-Type', types[path.extname(file)] ?? 'application/octet-stream');
    response.end(await readFile(file));
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  const failures = [];
  const parentRendererFetches = new Set();
  page.on('response', response => { if (response.status() >= 400) failures.push(response.url()); });
  page.on('requestfailed', request => { if (request.failure()?.errorText !== 'net::ERR_ABORTED') failures.push(request.url()); });
  page.on('websocket', socket => failures.push(`WebSocket: ${socket.url()}`));
  page.on('pageerror', error => failures.push(error.message));
  await page.route('**/*', route => {
    const request = route.request();
    const url = request.url();
    if (url.startsWith(origin) && request.frame() !== page.mainFrame()) {
      failures.push(`Child archive request: ${url}`);
      return route.fulfill({ status: 404, body: 'Archive resources are available only in the app frame' });
    }
    if (url.startsWith(origin) && ['/viewer.html', '/style.css', '/p5.min.js', '/sketch.js'].includes(new URL(url).pathname)) {
      if (request.frame() !== page.mainFrame()) {
        failures.push(`Child archive request: ${url}`);
        return route.fulfill({ status: 404, body: 'Archive resources are available only in the app frame' });
      }
      assert.equal(request.resourceType(), 'fetch');
      parentRendererFetches.add(new URL(url).pathname);
    }
    if (url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    failures.push(`External request: ${url}`);
    return route.abort();
  });
  await page.addInitScript(() => {
    window.renderedArtwork = [];
    window.addEventListener('message', event => {
      if (event.data?.type === 'kodahash/render/completed') window.renderedArtwork.push(event.data.payload);
    });
  });
  await page.goto(origin);
  await page.locator('.gallery-card').first().waitFor();
  assert.equal(await page.locator('h1').textContent(), '10 Years of Parity');
  assert.deepEqual(await page.locator('.desktop-nav a').allTextContents(), ['Gallery', 'Tiers', 'About']);
  assert.deepEqual(await page.locator('#mobile-nav a').allTextContents(), ['Gallery', 'Tiers', 'About']);
  assert.equal(await page.locator('#refresh').count(), 0);
  assert.equal(await page.locator('#hero-art iframe').count(), 1);
  assert.match(await page.locator('.collection-overview').innerText(), /tenth anniversary/);
  await page.waitForFunction(() => document.querySelector('#hero-art iframe')?.contentDocument?.body.dataset.ready === 'true');
  const hero = page.frameLocator('#hero-art iframe');
  const firstRotation = await hero.locator('canvas').screenshot();
  await hero.locator('canvas').evaluate(() => new Promise(resolve => {
    let frames = 0;
    const step = () => ++frames >= 30 ? resolve() : requestAnimationFrame(step);
    requestAnimationFrame(step);
  }));
  assert(!firstRotation.equals(await hero.locator('canvas').screenshot()), 'The hero must rotate rather than display a still');
  const heroElement = await page.locator('#hero-art iframe').elementHandle();
  await page.locator('#tier').selectOption('Bronze');
  assert(await heroElement.evaluate(element => element.isConnected), 'Filtering must preserve the rotating hero');
  await page.locator('#tier').selectOption('');
  await page.locator('#next').click();
  assert(await heroElement.evaluate(element => element.isConnected), 'Pagination must preserve the rotating hero');
  await page.locator('#prev').click();
  await page.locator('.desktop-nav').getByText('About', { exact: true }).click();
  await page.locator('.about-guide').waitFor();
  assert.equal(await page.locator('#hero-art iframe').count(), 0);
  assert.equal(await page.locator('h1').textContent(), 'How I built this');
  assert(await page.locator('.about-guide .article-diagram').count() >= 3);
  assert.match(await page.locator('.about-guide').innerText(), /ship quickly/);
  await page.goto(`${origin}/#/how-it-works`);
  await page.locator('.about-guide').waitFor();
  await page.locator('.desktop-nav').getByText('Gallery', { exact: true }).click();
  await page.locator('.desktop-nav').getByText('Tiers', { exact: true }).click();
  await page.locator('.tier-card').first().waitFor();
  assert.equal(await page.locator('#hero-art iframe').count(), 0);
  for (const rarity of ['Common', 'Uncommon', 'Rare', 'Very Rare', 'Ultra Rare', 'Legendary']) {
    await page.locator(`[data-rarity="${rarity}"]`).click();
    await page.waitForFunction(() => [...document.querySelectorAll('.tier-card img')].every(img => img.complete && img.naturalWidth > 0));
    for (const src of await page.locator('.tier-card img').evaluateAll(images => images.map(img => img.src))) assert(src.endsWith('.webp'));
  }
  for (const route of [`/#/view/${hash}`, `/#/view/${hash.slice(2)}`, `/#/view?hash=${hash}`, `/index.html?hash=${hash}`, `/#/hash-viewer/${hash}`]) {
    await page.goto(`${origin}${route}`);
    await page.getByText('Recorded owner', { exact: true }).waitFor();
    await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.querySelector('#tier-info'));
    const frame = page.frames().find(frame => frame.url().includes('viewer.html'));
    assert(frame);
    assert.equal(new URL(frame.url()).searchParams.get('hash'), hash);
    await frame.waitForFunction(() => document.querySelector('#tier-info')?.textContent.includes('Current NFT tier:'));
    assert(await frame.locator('#container canvas').count());
    assert.deepEqual(await frame.locator('script[src], link[rel="stylesheet"]').evaluateAll(elements => elements.map(element => (element.src ?? element.href).startsWith('blob:'))), [true, true, true]);
    assert.equal(await frame.locator('.skip-link').evaluate(element => getComputedStyle(element).position), 'absolute');
    assert(await frame.evaluate(() => {
      const canvas = document.querySelector('#container canvas');
      const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
      return gl && !gl.isContextLost() && gl.drawingBufferWidth > 0 && gl.drawingBufferHeight > 0;
    }));
    await page.waitForFunction(expected => window.renderedArtwork.some(art => art.hash === expected && art.image?.startsWith('data:image/png;base64,')), hash);
    const rendered = await page.evaluate(() => window.renderedArtwork.at(-1));
    assert.equal(rendered.hash, hash);
    assert.equal(new URLSearchParams(rendered.search).get('hash'), hash);
    assert.equal(rendered.attributes.tier, catalogue.items[0].tier);
  }
  await page.getByText('Static tier preview', { exact: true }).click();
  const artworkUrl = new URL(await page.getByRole('link', { name: 'Artwork on Bulletin' }).getAttribute('href'));
  assert.equal(artworkUrl.origin, 'https://paseo-bulletin-next-ipfs.polkadot.io');
  assert.equal(artworkUrl.pathname, `/ipfs/${catalogue.items[0].animationUrl.slice(7).split('?')[0]}/`);
  assert.equal(artworkUrl.searchParams.get('hash'), hash);
  assert.equal(await page.getByRole('link', { name: 'NFT metadata' }).getAttribute('href'), `https://paseo-bulletin-next-ipfs.polkadot.io/ipfs/${catalogue.items[0].metadataUri.slice(7)}`);
  await page.waitForFunction(() => document.querySelector('.static-preview img')?.naturalWidth > 0);
  const canonical = `https://tenyearsofparity.paseo.li/#/view/${hash}`;
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => { window.copiedLink = value; } } }));
  await page.locator('#copy').click();
  assert.equal(await page.evaluate(() => window.copiedLink), canonical);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('Blocked'); } } }));
  await page.locator('#copy').click();
  assert.equal(await page.locator('#share-link').inputValue(), canonical);
  assert.equal(await page.locator('#share-link').evaluate(input => input.selectionEnd - input.selectionStart), canonical.length);
  assert.equal(viewerNavigations, 0);
  assert(viewerFetches > 0);
  assert.deepEqual([...parentRendererFetches].sort(), ['/p5.min.js', '/sketch.js', '/style.css', '/viewer.html']);
  assert.deepEqual(failures, []);
  console.log('Paseo package passed: gallery overview, About article, tiers, legacy hash routes, original renderer, canonical sharing, no missing assets or external requests.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
