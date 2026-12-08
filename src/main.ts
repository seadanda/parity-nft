import "./style.css";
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
  new URL(
    `tier-images/${tier.toLowerCase().replaceAll(" ", "-")}.png`,
    assetBase,
  ).href;
const mediaUrl = (value: string) => {
  if (value.startsWith("ipfs://"))
    return `https://ipfs.io/ipfs/${value.slice(7)}`;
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
  location.hash.startsWith("#/") ? location.hash.slice(1) : location.pathname;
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
function shell(content: string) {
  app.innerHTML = `<a class="skip" href="#main">Skip to content</a><header><a class="brand" href="#/">PARITY <span>10 YEARS</span></a><nav aria-label="Main navigation"><a href="#/gallery">Collection</a><a href="#/tiers">The tiers</a><a href="#/how-it-works">How I built this</a></nav></header><main id="main">${content}</main><footer><span>Parity · 2015–2025</span><span>The drop is complete. Viewing is open.</span></footer>`;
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
function provenance() {
  return catalogue
    ? `<p class="provenance">Collection ${catalogue.collectionId} · catalogue at block ${catalogue.blockNumber.toLocaleString()} · ${escape(new Date(catalogue.generatedAt).toLocaleDateString())}<details><summary>Catalogue provenance</summary><dl><dt>Chain genesis</dt><dd>${escape(catalogue.chainGenesis)}</dd><dt>Finalized block</dt><dd>${escape(catalogue.blockHash)}</dd><dt>Exported</dt><dd>${escape(catalogue.generatedAt)}</dd></dl></details></p>`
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
  shell(
    `<section class="intro"><p class="eyebrow">NFTs on Polkadot Hub</p><h1>Ten years of Parity.</h1><p>The drop is complete. Browse the artwork, or <a href="#/how-it-works">read how I launched the collection and built this viewer</a>.</p></section><section aria-label="Collection"><div class="toolbar"><label>Find a piece<input id="search" type="search" placeholder="Item number, hash or owner address" value="${escape(query)}"></label><label>Tier<select id="tier"><option value="">All tiers</option>${TIERS.map((t) => `<option ${tierFilter === t.name ? "selected" : ""}>${t.name}</option>`).join("")}</select></label>${archiveOnly ? '<span class="status">Archive edition · saved catalogue</span>' : `<button id="refresh" ${!catalogue || refreshing ? "disabled" : ""}>${refreshing ? "Checking owners…" : "Refresh owners"}</button>`}</div><p class="status" role="status">${escape(ownerStatus || (catalogue ? "Owners shown from the saved catalogue. Images are tier previews; open a piece for its animation." : catalogueError || "Loading the collection…"))}</p>${catalogue ? `<p class="count">${items.length} pieces${query || tierFilter ? " match your search" : ""}</p>` : ""}<div class="grid">${items
      .slice((page - 1) * 12, page * 12)
      .map(
        (item) =>
          `<a class="card" href="${viewHref(item.hash)}"><div class="art"><img loading="lazy" src="${tierImage(item.tier)}" data-fallback="${tierImage(item.tier)}" alt="${escape(item.tier)} tier preview"></div><div class="card-info"><span class="eyebrow">${escape(item.rarity)}</span><h2>${escape(item.tier)} <span>#${item.id}</span></h2><p>${escape(short(liveOwners ? (liveOwners[item.id] ?? "No current owner") : item.owner))}</p></div></a>`,
      )
      .join(
        "",
      )}</div>${catalogue && !items.length ? '<p class="empty">No pieces match this search.</p>' : ""}<div class="pagination"><button id="prev" ${page <= 1 ? "disabled" : ""}>Previous</button><span>Page ${page} of ${pages}</span><button id="next" ${page >= pages ? "disabled" : ""}>Next</button></div>${provenance()}</section>`,
  );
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
          "Owner refresh is unavailable. Showing owners from the saved catalogue.";
      } finally {
        refreshing = false;
        if (!hashFromRoute()) render();
      }
    });
}
function renderView(hash: string) {
  if (/^[a-fA-F0-9]{64}$/.test(hash)) hash = `0x${hash}`;
  if (!/^0x[a-fA-F0-9]{64}$/.test(hash)) {
    shell(
      '<h1>Invalid artwork hash</h1><p>This link does not contain a valid artwork hash.</p><a href="#/gallery">View the collection</a>',
    );
    return;
  }
  const item = catalogue?.items.find(
    (item) =>
      item.hash.toLowerCase().replace(/^0x/, "") ===
      hash.toLowerCase().replace(/^0x/, ""),
  );
  const tier = item?.tier ?? calculateTierFromHash(hash).name;
  const content = `<div class="view-heading"><a href="#/gallery">← Collection</a><p class="eyebrow">${item ? `${escape(item.rarity)} · #${item.id}` : "Artwork preview"}</p><h1>${escape(tier)}</h1><p class="status">${item ? "Listed in the saved collection catalogue." : catalogue ? "This hash is not in the catalogue. This preview is not proof of a minted item." : catalogueError ? "The catalogue is unavailable. This preview is not proof of a minted item." : "Checking the catalogue. This preview is not proof of a minted item."}</p></div><div class="viewer"><iframe title="Animated ${escape(tier)} artwork" src="${new URL("viewer.html", assetBase).href}?hash=${encodeURIComponent(hash)}" allow="fullscreen" sandbox="allow-scripts allow-same-origin"></iframe></div><div id="view-data"><p class="hint">Drag to rotate · scroll to zoom. If animation is unavailable, use the static preview below.</p><details class="static-preview"><summary>Static tier preview</summary><img src="${tierImage(tier)}" alt="${escape(tier)} tier preview"></details><div class="actions"><button id="copy">Copy link</button>${item?.metadataUri ? `<a class="button" href="${escape(mediaUrl(item.metadataUri))}" target="_blank" rel="noopener noreferrer">Published metadata ↗</a>` : ""}${item?.animationUrl ? `<a class="button" href="${escape(mediaUrl(item.animationUrl))}" target="_blank" rel="noopener noreferrer">Original animation ↗</a>` : ""}</div><dl><dt>Artwork hash</dt><dd>${escape(hash)}</dd>${item ? `<dt>Owner in saved catalogue</dt><dd>${escape(item.owner)}</dd>` : ""}</dl>${provenance()}</div>`;
  const activeFrame =
    document.querySelector<HTMLIFrameElement>(".viewer iframe");
  if (
    activeFrame &&
    new URL(activeFrame.src).searchParams.get("hash") === hash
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
  }
  document.querySelector("#copy")?.addEventListener("click", async (e) => {
    try {
      await navigator.clipboard.writeText(location.href);
      (e.target as HTMLButtonElement).textContent = "Link copied";
    } catch {
      (e.target as HTMLButtonElement).textContent =
        "Copy the address from your browser";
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
      '<section class="intro"><p class="eyebrow">The collection is complete</p><h1>Minting has closed.</h1><p>Explore the artwork and the story behind it.</p><a class="button" href="#/gallery">View the collection</a></section>',
    );
    return;
  }
  if (path.endsWith("/how-it-works")) {
    shell(`<article>${howItWorksHtml}</article>`);
    return;
  }
  if (path.endsWith("/tiers")) {
    shell(
      `<section class="intro"><p class="eyebrow">Twelve variations</p><h1>The tiers</h1><p>Each artwork hash determines its material and colour.</p></section><div class="grid">${TIERS.map((tier) => `<div class="card"><div class="art"><img loading="lazy" src="${tierImage(tier.name)}" alt="${tier.name} tier preview"></div><div class="card-info"><p class="eyebrow">${tier.rarity}</p><h2>${tier.name}</h2></div></div>`).join("")}</div>`,
    );
    return;
  }
  renderGallery();
}
window.addEventListener("hashchange", render);
render();
loadCatalogue(new URL("catalogue.json", assetBase).href)
  .then((value) => {
    catalogue = value;
    render();
  })
  .catch(() => {
    catalogueError = "The catalogue is unavailable. Please try again later.";
    render();
  });
