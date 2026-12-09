import "./style.css";
import { mountHero } from "./hero";
import {
  identityKey,
  loadIdentitySnapshot,
  lookupIdentities,
  type PublicIdentity,
} from "./chain/identity";
import { loadCatalogue, ownerMatches, type Catalogue } from "./chain/catalogue";
import { TIERS } from "./lib/tiers";
import { calculateTierFromHash } from "./lib/tier-calculator";
import { howItWorksHtml } from "./content/how-it-works";

const archiveOnly = import.meta.env.VITE_ARCHIVE_ONLY === "true";
const assetBase = new URL(import.meta.url);
assetBase.pathname = assetBase.pathname.replace(/\/[^/]+\/[^/]+$/, "/");
assetBase.search = "";
const app = document.querySelector<HTMLDivElement>("#app")!;
const escape = (value: unknown) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const short = (value: string) =>
  value.length > 20 ? `${value.slice(0, 8)}…${value.slice(-8)}` : value;
const tierImage = (tier: string) =>
  archiveOnly
    ? tierThumbnail(tier, 1024)
    : new URL(
        `tier-images/${tier.toLowerCase().replaceAll(" ", "-")}.png`,
        assetBase,
      ).href;
const tierThumbnail = (tier: string, size: 512 | 1024) =>
  new URL(
    `tier-thumbnails/${tier.toLowerCase().replaceAll(" ", "-")}-${size}.webp`,
    assetBase,
  ).href;
const galleryImageSizes =
  "(min-width: 1328px) 302px, (min-width: 1280px) calc((100vw - 120px) / 4), (min-width: 1024px) calc((100vw - 96px) / 3), (min-width: 768px) calc((100vw - 72px) / 2), (min-width: 640px) calc((100vw - 56px) / 2), calc(100vw - 32px)";
const mediaUrl = (value: string) => {
  if (value.startsWith("ipfs://"))
    return `https://paseo-bulletin-next-ipfs.polkadot.io/ipfs/${value.slice(7).replace(/^(\w+)\?/, "$1/?")}`;
  try {
    const url = new URL(value, location.href);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
};
const viewHref = (hash: string) => `#/view/${encodeURIComponent(hash)}`;
let catalogue: Catalogue | undefined;
let catalogueError = "";
let liveOwners: Record<number, string | null> | undefined;
let ownerStatus = "";
let page = 1;
let query = "";
let tierFilter = "";
let refreshing = false;
const route = () =>
  location.hash.startsWith("#/")
    ? location.hash.slice(1)
    : location.pathname.startsWith(assetBase.pathname)
      ? `/${location.pathname.slice(assetBase.pathname.length)}`
      : location.pathname;
const decodeHash = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return "invalid";
  }
};
const hashFromRoute = () => {
  const path = route().split("?")[0];
  const match = path.match(/\/(?:view|hash-viewer)\/([^/]+)/);
  return match
    ? decodeHash(match[1])
    : new URLSearchParams(
        route().includes("?")
          ? route().split("?")[1]
          : location.hash.startsWith("#/")
            ? ""
            : location.search,
      ).get("hash");
};
let disposeHero: (() => void) | undefined;
let identities: Record<string, PublicIdentity | null> = {};
const queriedIdentities = new Set<string>();
function ownerMarkup(address: string, full = false) {
  const name = identities[identityKey(address)]?.display;
  return `<span class="owner-identity" data-owner="${escape(address)}">${name ? `<span class="identity-name">${escape(name)}</span>` : ""}<span class="owner-address">${escape(full ? address : short(address))}</span></span>`;
}
function updateIdentityLabels() {
  document.querySelectorAll<HTMLElement>("[data-owner]").forEach((element) => {
    const name = identities[identityKey(element.dataset.owner!)]?.display;
    element.querySelector(".identity-name")?.remove();
    if (name) {
      const label = document.createElement("span");
      label.className = "identity-name";
      label.textContent = name;
      element.prepend(label);
    }
  });
}
function requestVisibleIdentities() {
  updateIdentityLabels();
  if (archiveOnly) return;
  const addresses = [...document.querySelectorAll<HTMLElement>("[data-owner]")]
    .map((element) => element.dataset.owner!)
    .filter(
      (address) =>
        identityKey(address) && !queriedIdentities.has(identityKey(address)),
    );
  addresses.forEach((address) => queriedIdentities.add(identityKey(address)));
  if (addresses.length)
    lookupIdentities(addresses).then((result) => {
      for (const address of addresses) {
        if (!(identityKey(address) in result))
          queriedIdentities.delete(identityKey(address));
      }
      Object.assign(identities, result);
      updateIdentityLabels();
    });
}
function shell(content: string) {
  disposeHero?.();
  disposeHero = undefined;
  const navigation = archiveOnly
    ? '<a href="#/gallery">Gallery</a><a href="#/tiers">Tiers</a><a href="#/about">About</a>'
    : '<a href="#/">Home</a><a href="#/tiers">Tiers</a><a href="#/gallery">Gallery</a>';
  app.innerHTML = `<a class="skip" href="#main">Skip to main content</a><canvas id="stars" aria-hidden="true"></canvas><header class="site-header glass"><div class="header-inner"><a class="brand" href="#/" aria-label="${archiveOnly ? "10 Years of Parity Gallery" : "10 Years of Parity Home"}"><img src="${new URL("parity-10-years-logo.png", assetBase).href}" width="120" height="40" alt="10 Years of Parity Anniversary Logo"></a><nav class="desktop-nav" aria-label="Main navigation">${navigation}</nav><button class="menu-toggle" aria-label="Toggle mobile menu" aria-expanded="false" aria-controls="mobile-nav"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M3 12h18M3 18h18"/></svg></button></div><nav id="mobile-nav" aria-label="Mobile navigation" hidden>${navigation}</nav></header><main id="main">${content}</main><footer class="glass"><a href="https://github.com/seadanda/parity-nft" target="_blank" rel="noopener noreferrer" aria-label="View source code on GitHub"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 19c-4.3 1.3-4.3-2.5-6-3m12 6v-3.9a3.4 3.4 0 0 0-1-2.7c3.3-.4 6.7-1.6 6.7-7.3a5.7 5.7 0 0 0-1.5-4 5.3 5.3 0 0 0-.1-4s-1.2-.4-4.1 1.5a14 14 0 0 0-7.5 0C4.6-.3 3.4.1 3.4.1a5.3 5.3 0 0 0-.1 4 5.7 5.7 0 0 0-1.5 4c0 5.7 3.4 6.9 6.7 7.3a3.4 3.4 0 0 0-1 2.7V22" transform="translate(2 1) scale(.9)"/></svg>Code</a></footer>`;
  document.querySelector(".menu-toggle")!.addEventListener("click", (event) => {
    const button = event.currentTarget as HTMLButtonElement;
    const open = button.getAttribute("aria-expanded") !== "true";
    button.setAttribute("aria-expanded", String(open));
    document.querySelector<HTMLElement>("#mobile-nav")!.hidden = !open;
  });
  app.querySelectorAll<HTMLAnchorElement>('nav a, .brand, a[href="#/how-it-works"]').forEach((link) => {
    link.addEventListener("click", () => {
      document.querySelector<HTMLElement>("#mobile-nav")!.hidden = true;
      document.querySelector(".menu-toggle")!.setAttribute("aria-expanded", "false");
      if (location.hash === link.hash) render();
    });
  });
  drawStars();
  requestVisibleIdentities();
  app.querySelectorAll<HTMLImageElement>("img[data-fallback]").forEach((img) =>
    img.addEventListener(
      "error",
      () => {
        const fallback = img.dataset.fallback!;
        if (!img.src.endsWith(fallback.replace("./", "/"))) {
          img.src = fallback;
        } else {
          img.hidden = true;
        }
      },
      { once: true },
    ),
  );
}
function drawStars() {
  const canvas = document.querySelector<HTMLCanvasElement>("#stars");
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return;
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  const palette = getComputedStyle(document.documentElement);
  ctx.fillStyle = palette.getPropertyValue("--background").trim() || "#000";
  const starColour = palette.getPropertyValue("--star-colour").trim() || "255,255,255";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 100; i++) {
    ctx.fillStyle = `rgba(${starColour},${Math.random() * 0.5 + 0.3})`;
    ctx.beginPath();
    ctx.arc(
      Math.random() * canvas.width,
      Math.random() * canvas.height,
      Math.random() * 1.5 + 0.5,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
}
window.addEventListener("resize", drawStars);
function renderHome(showGuide = false) {
  if (!document.querySelector(".home-overview")) {
    const template = document.createElement("template");
    template.innerHTML = howItWorksHtml;
    const intro = document.createElement("div");
    intro.className = "overview-intro";
    const article = document.createElement("article");
    article.className = "home-guide";
    article.id = "how-it-works";
    article.innerHTML = '<div class="guide-heading"><h2>How I built this</h2></div>';
    let section: HTMLElement | undefined;
    for (const child of [...template.content.children]) {
      if (child.tagName === "H1") continue;
      if (child.tagName === "H2") {
        section = document.createElement("section");
        section.className = "glass article-section";
        article.append(section);
      }
      (section ?? intro).append(child);
    }
    shell(
      `<section class="home-overview"><div class="overview-copy"><p class="eyebrow">An NFT collection on Polkadot Hub</p><h1 class="gradient">10 Years of Parity</h1>${intro.outerHTML}<div class="home-actions"><a class="button primary large" href="#/gallery">View collection</a><a href="#/how-it-works">How I built this</a></div></div><div class="overview-art"><div id="hero-art" aria-label="Animated glass Parity logo"></div></div></section>${article.outerHTML}`,
    );
    const container = document.querySelector<HTMLElement>("#hero-art")!;
    Promise.resolve(mountHero(container)).then((cleanup) => {
      if (container.isConnected) disposeHero = cleanup;
      else cleanup?.();
    });
  }
  const guide = document.querySelector<HTMLElement>("#how-it-works")!;
  window.scrollTo({
    top: showGuide ? guide.getBoundingClientRect().top + window.scrollY - 64 : 0,
    behavior: "instant",
  });
}
function renderAbout() {
  const template = document.createElement("template");
  template.innerHTML = howItWorksHtml;
  const article = document.createElement("article");
  article.className = "home-guide about-guide";
  const intro = document.createElement("header");
  intro.className = "article-heading";
  intro.innerHTML = '<h1>How I built this</h1>';
  article.append(intro);
  let section: HTMLElement | undefined;
  for (const child of [...template.content.children]) {
    if (child.tagName === "H1") continue;
    if (child.tagName === "H2") {
      section = document.createElement("section");
      section.className = "glass article-section";
      article.append(section);
    }
    (section ?? intro).append(child);
  }
  shell(article.outerHTML);
}
let rarityTab = "Common";
function renderTiers() {
  const groups = [
    "Common",
    "Uncommon",
    "Rare",
    "Very Rare",
    "Ultra Rare",
    "Legendary",
  ];
  shell(
    `<section class="intro"><h1 class="gradient">Rarity Tiers</h1><p>The collection has twelve tiers, each with its own glass and glow colours. Each NFT’s hash determines its tier.</p></section><div class="rarity-tabs">${groups.map((group) => `<button data-rarity="${group}" class="${group === rarityTab ? "active" : ""}">${group} <small>(${TIERS.filter((t) => t.rarity === group).length})</small></button>`).join("")}</div><div class="grid tier-grid">${TIERS.filter(
      (t) => t.rarity === rarityTab,
    )
      .map(
        (tier) =>
          `<div class="card tier-card glass"><div class="art"><img src="${tierImage(tier.name)}" alt="${tier.name} tier preview"></div><div class="card-info"><div class="tier-title"><h2>${tier.name}</h2><span>${tier.rarity}</span></div><div class="drop-rate"><span>Chance at mint</span><strong>${((tier.weight / TIERS.reduce((sum, t) => sum + t.weight, 0)) * 100).toFixed(1)}%</strong></div></div></div>`,
      )
      .join("")}</div>`,
  );
  document
    .querySelectorAll<HTMLButtonElement>("[data-rarity]")
    .forEach((button) =>
      button.addEventListener("click", () => {
        rarityTab = button.dataset.rarity!;
        renderTiers();
      }),
    );
}
function provenance() {
  return catalogue
    ? `<p class="provenance">Collection ${catalogue.collectionId} · catalogue at block ${catalogue.blockNumber.toLocaleString()} · ${escape(new Date(catalogue.generatedAt).toLocaleDateString())}<details><summary>About these records</summary><dl><dt>Chain identifier (genesis hash)</dt><dd>${escape(catalogue.chainGenesis)}</dd><dt>Finalized block</dt><dd>${escape(catalogue.blockHash)}</dd><dt>Exported</dt><dd>${escape(catalogue.generatedAt)}</dd></dl></details></p>`
    : "";
}
function renderGallery() {
  const items =
    catalogue?.items.filter(
      (item) =>
        (!tierFilter || item.tier === tierFilter) &&
        (!query ||
          String(item.id) === query ||
          item.hash.toLowerCase().includes(query.toLowerCase()) ||
          ownerMatches(
            liveOwners ? (liveOwners[item.id] ?? "") : item.owner,
            query,
          )),
    ) ?? [];
  const pages = Math.max(1, Math.ceil(items.length / 12));
  page = Math.min(page, pages);
  const status = ownerStatus || (catalogue ? "" : catalogueError || "Loading the collection…");
  const content =
    `${archiveOnly ? `<section class="collection-overview"><div class="collection-overview-copy"><p class="eyebrow">An NFT collection on Polkadot Hub</p><h1>10 Years of Parity</h1><p>A glass Parity logo in twelve colour and rarity tiers, made for Parity’s tenth anniversary. The drop has closed. Open a piece below to rotate and explore it.</p><div class="collection-overview-links"><a href="#/about">How I built this</a><a href="#/tiers">Explore the tiers</a></div></div><div class="collection-overview-art"><div id="hero-art" aria-label="Animated glass Parity logo"></div></div></section>` : '<section class="intro gallery-heading"><h1>Collection</h1><p>Open a piece to rotate and explore it.</p></section>'}<section id="collection-results" aria-label="Collection"><div class="toolbar"><label>Find a piece<input id="search" type="search" placeholder="Item number, hash or owner address" value="${escape(query)}"></label><label>Tier<select id="tier"><option value="">All tiers</option>${TIERS.map((t) => `<option ${tierFilter === t.name ? "selected" : ""}>${t.name}</option>`).join("")}</select></label>${archiveOnly ? '' : `<button id="refresh" ${!catalogue || refreshing ? "disabled" : ""}>${refreshing ? "Checking owners…" : "Refresh owners"}</button>`}</div>${status ? `<p class="status" role="status">${escape(status)}</p>` : ""}${catalogue ? `<p class="count">${items.length} pieces${query || tierFilter ? " match your search" : ""}</p>` : ""}<div class="grid gallery-grid">${items
      .slice((page - 1) * 12, page * 12)
      .map(
        (item) =>
          `<div class="card gallery-card"><a class="art" href="${viewHref(item.hash)}"><img loading="lazy" decoding="async" width="512" height="512" src="${tierThumbnail(item.tier, 512)}" srcset="${tierThumbnail(item.tier, 512)} 512w, ${tierThumbnail(item.tier, 1024)} 1024w" sizes="${galleryImageSizes}" alt="${escape(item.tier)} tier preview"></a><div class="card-info"><p class="eyebrow">NFT #${item.id}</p><h2>${escape(item.tier)}</h2><p>${escape(item.rarity)}</p><div class="owner"><span>Owner</span><p>${ownerMarkup(liveOwners ? (liveOwners[item.id] ?? "No current owner") : item.owner)}</p></div><div class="card-actions"><a href="${viewHref(item.hash)}">View artwork</a><a href="https://assethub-polkadot.subscan.io/nft_item/${catalogue!.collectionId}-${item.id}" target="_blank" rel="noopener noreferrer">Subscan</a></div></div></div>`,
      )
      .join(
        "",
      )}</div>${catalogue && !items.length ? '<p class="empty">No pieces match this search.</p>' : ""}<div class="pagination"><button id="prev" ${page <= 1 ? "disabled" : ""}>Previous</button><span>Page ${page} of ${pages}</span><button id="next" ${page >= pages ? "disabled" : ""}>Next</button></div>${provenance()}</section>`;
  const results = document.querySelector("#collection-results");
  if (archiveOnly && results) {
    const template = document.createElement("template");
    template.innerHTML = content;
    results.replaceWith(template.content.querySelector("#collection-results")!);
    requestVisibleIdentities();
  } else {
    shell(content);
    if (archiveOnly) disposeHero = mountHero(document.querySelector<HTMLElement>("#hero-art")!);
  }
  document
    .querySelector<HTMLInputElement>("#search")
    ?.addEventListener("change", (e) => {
      query = (e.target as HTMLInputElement).value.trim();
      page = 1;
      renderGallery();
    });
  document.querySelector("#tier")?.addEventListener("change", (e) => {
    tierFilter = (e.target as HTMLSelectElement).value;
    page = 1;
    renderGallery();
  });
  document.querySelector("#prev")?.addEventListener("click", () => {
    page--;
    renderGallery();
  });
  document.querySelector("#next")?.addEventListener("click", () => {
    page++;
    renderGallery();
  });
  if (!archiveOnly)
    document.querySelector("#refresh")?.addEventListener("click", async () => {
      if (!catalogue) return;
      refreshing = true;
      renderGallery();
      try {
        const { refreshOwners } = await import("./chain/client");
        const result = await refreshOwners(catalogue);
        liveOwners = result.owners;
        ownerStatus = `Owners checked at finalized block ${result.blockNumber.toLocaleString()}.`;
      } catch {
        liveOwners = undefined;
        ownerStatus =
          "Could not refresh owners. Showing the saved records below.";
      } finally {
        refreshing = false;
        if (!hashFromRoute()) render();
      }
    });
}
let archiveViewer: Promise<string> | undefined;
async function mountArchiveViewer(frame: HTMLIFrameElement, hash: string) {
  try {
    archiveViewer ??= (async () => {
      const files = ["viewer.html", "style.css", "p5.min.js", "sketch.js"];
      const responses = await Promise.all(files.map(async (name) => {
        const response = await fetch(new URL(name, assetBase));
        if (!response.ok) throw new Error(`Could not load ${name}`);
        return response.arrayBuffer();
      }));
      let html = new TextDecoder().decode(responses[0]);
      const urls: string[] = [];
      try {
        for (let index = 1; index < files.length; index++) {
          const url = URL.createObjectURL(new Blob([responses[index]], {
            type: index === 1 ? "text/css" : "text/javascript",
          }));
          urls.push(url);
          const reference = index === 1 ? 'href="./style.css"' :
            `src="${index === 2 ? "./" : ""}${files[index]}"`;
          if (!html.includes(reference)) throw new Error(`Missing ${files[index]} reference`);
          html = html.replace(reference, `${index === 1 ? "href" : "src"}="${url}"`);
        }
        // Only the parent has access to archive assets. Keep one shared set of
        // blob URLs for this page; the browser releases them when it unloads.
        return html;
      } catch (error) {
        urls.forEach(url => URL.revokeObjectURL(url));
        throw error;
      }
    })().catch(error => {
      archiveViewer = undefined;
      throw error;
    });
    const html = await archiveViewer;
    if (!frame.isConnected) return;
    const viewerUrl = new URL("viewer.html", assetBase);
    viewerUrl.searchParams.set("hash", hash);
    // Sandbox document navigations start a new app shell. Writing the fetched
    // document preserves its hash without a navigation.
    const document = frame.contentDocument!;
    document.open();
    frame.contentWindow!.history.replaceState(null, "", viewerUrl);
    document.write(html);
    document.close();
  } catch {
    if (frame.isConnected) {
      const message = document.createElement("p");
      message.setAttribute("role", "status");
      message.textContent = "Could not load the animated artwork. Reload to try again, or use the still preview below.";
      frame.replaceWith(message);
    }
  }
}
function renderView(hash: string) {
  if (/^[a-fA-F0-9]{64}$/.test(hash)) hash = `0x${hash}`;
  if (!/^0x[a-fA-F0-9]{64}$/.test(hash)) {
    shell(
      '<h1>Invalid artwork hash</h1><p>The artwork hash in this link is invalid. Choose a piece from the collection.</p><a href="#/gallery">View the collection</a>',
    );
    return;
  }
  const item = catalogue?.items.find(
    (item) =>
      item.hash.toLowerCase().replace(/^0x/, "") ===
      hash.toLowerCase().replace(/^0x/, ""),
  );
  const tier = item?.tier ?? calculateTierFromHash(hash).name;
  const status = item ? "" : catalogue ? "This hash is not in the collection records. You are viewing an artwork preview." : catalogueError ? "Could not load the collection records. This artwork preview has not been matched to an NFT." : "Checking whether this artwork belongs to the collection…";
  const content = `<div class="view-heading"><a href="#/gallery">← Collection</a><p class="eyebrow">${item ? `${escape(item.rarity)} · #${item.id}` : "Artwork preview"}</p><h1>${escape(tier)}</h1>${status ? `<p class="status">${status}</p>` : ""}</div><div class="viewer"><iframe title="Animated ${escape(tier)} artwork" data-hash="${hash}" ${archiveOnly ? '' : `src="${new URL("viewer.html", assetBase).href}?hash=${encodeURIComponent(hash)}"`} allow="fullscreen" sandbox="allow-scripts allow-same-origin"></iframe></div><div id="view-data"><p class="hint">Drag to rotate · scroll to zoom. A still preview is available below.</p><details class="static-preview"><summary>Static tier preview</summary><img src="${tierImage(tier)}" alt="${escape(tier)} tier preview"></details><div class="actions"><button id="copy">Copy link</button>${item?.metadataUri ? `<a class="button" href="${escape(mediaUrl(item.metadataUri))}" target="_blank" rel="noopener noreferrer">NFT metadata ↗</a>` : ""}${item?.animationUrl ? `<a class="button" href="${escape(mediaUrl(item.animationUrl))}" target="_blank" rel="noopener noreferrer">Artwork on Bulletin ↗</a>` : ""}</div><dl><dt>Artwork hash</dt><dd>${escape(hash)}</dd>${item ? `<dt>Recorded owner</dt><dd>${ownerMarkup(item.owner, true)}</dd>` : ""}</dl>${provenance()}</div>`;
  const activeFrame =
    document.querySelector<HTMLIFrameElement>(".viewer iframe");
  if (
    activeFrame &&
    activeFrame.dataset.hash === hash
  ) {
    const template = document.createElement("template");
    template.innerHTML = content;
    for (const selector of [".view-heading", "#view-data"]) {
      document
        .querySelector(selector)!
        .replaceWith(template.content.querySelector(selector)!);
    }
  } else {
    shell(content);
    if (archiveOnly)
      void mountArchiveViewer(document.querySelector<HTMLIFrameElement>(".viewer iframe")!, hash);
  }
  requestVisibleIdentities();
  document.querySelector("#copy")?.addEventListener("click", async (e) => {
    try {
      await navigator.clipboard.writeText(
        archiveOnly
          ? `https://tenyearsofparity.paseo.li/${viewHref(hash)}`
          : location.href,
      );
      (e.target as HTMLButtonElement).textContent = "Link copied";
    } catch {
      if (archiveOnly) {
        const button = e.target as HTMLButtonElement;
        let input = document.querySelector<HTMLInputElement>("#share-link");
        if (!input) {
          input = document.createElement("input");
          input.id = "share-link";
          input.readOnly = true;
          input.setAttribute("aria-label", "Link to this artwork");
          input.value = `https://tenyearsofparity.paseo.li/${viewHref(hash)}`;
          button.after(input);
        }
        button.textContent = "Select link to copy";
        input.focus();
        input.select();
      } else {
        (e.target as HTMLButtonElement).textContent =
          "Copy the address from your browser";
      }
    }
  });
}
function render() {
  const hash = hashFromRoute();
  if (hash) {
    renderView(hash);
    return;
  }
  const path = route().split("?")[0].replace(/\/$/, "");
  if (path.endsWith("/mint")) {
    shell(
      '<section class="intro"><p class="eyebrow">The collection is complete</p><h1>Minting has closed.</h1><p>You can still view every piece in the collection.</p><a class="button" href="#/gallery">View the collection</a></section>',
    );
    return;
  }
  if (archiveOnly && (path.endsWith("/about") || path.endsWith("/how-it-works"))) {
    renderAbout();
    return;
  }
  if (!archiveOnly && path.endsWith("/how-it-works")) {
    renderHome(true);
    return;
  }
  if (path.endsWith("/tiers")) {
    renderTiers();
    return;
  }
  if (!archiveOnly && (path === "" || path === "/index.html")) {
    renderHome();
    return;
  }
  renderGallery();
}
window.addEventListener("hashchange", () => {
  if (location.hash.startsWith("#/")) {
    if (archiveOnly) window.scrollTo({ top: 0, behavior: "instant" });
    render();
  }
});
render();
loadCatalogue(new URL("catalogue.json", assetBase).href)
  .then((value) => {
    catalogue = value;
    if (!document.querySelector(".home-overview, .about-guide")) render();
  })
  .catch(() => {
    catalogueError = "Could not load the collection. Please try again later.";
    if (!document.querySelector(".home-overview, .about-guide")) render();
  });

loadIdentitySnapshot(new URL("identities.json", assetBase).href)
  .then((snapshot) => {
    identities = { ...snapshot.identities, ...identities };
    updateIdentityLabels();
  })
  .catch(() => {});
