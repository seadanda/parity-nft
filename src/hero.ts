let archiveHero: Promise<string> | undefined;

function loadArchiveHero(assetRoot: URL): Promise<string> {
  archiveHero ??= (async () => {
    // Dependencies precede their importers so every reference can use a blob URL.
    const files = [
      "hero-lib/build/three.core.js",
      "hero-lib/build/three.module.js",
      "hero-lib/examples/jsm/utils/BufferGeometryUtils.js",
      "hero-lib/examples/jsm/loaders/GLTFLoader.js",
      "hero-lib/examples/jsm/loaders/HDRLoader.js",
      "logo3d-joined_uv.glb",
      "royal_esplanade_2k.hdr",
      "hero-scene.js",
      "hero-viewer.html",
    ];
    const responses = await Promise.all(files.map(async (file) => {
      const response = await fetch(new URL(file, assetRoot));
      if (!response.ok) throw new Error(`Could not load ${file}`);
      return response.arrayBuffer();
    }));
    const urls = new Map<string, string>();
    try {
      for (let index = 0; index < files.length; index++) {
        const file = files[index];
        let bytes: BlobPart = responses[index];
        if (file.endsWith(".js") || file.endsWith(".html")) {
          // Rewrite only resource references in memory; archived artwork stays unchanged.
          bytes = new TextDecoder().decode(responses[index]).replace(
            /(["'])(\.{1,2}\/[^"']+)\1/g,
            (reference, quote: string, relative: string) => {
              const url = urls.get(new URL(relative, new URL(file, assetRoot)).href);
              return url ? `${quote}${url}${quote}` : reference;
            },
          );
          if (file.endsWith(".html")) return bytes;
        }
        urls.set(new URL(file, assetRoot).href, URL.createObjectURL(new Blob([bytes], {
          type: file.endsWith(".js") ? "text/javascript" : "application/octet-stream",
        })));
      }
      throw new Error("Missing hero document");
    } catch (error) {
      urls.forEach(url => URL.revokeObjectURL(url));
      throw error;
    }
    // Successful URLs are shared by subsequent mounts until the page unloads.
  })().catch(error => {
    archiveHero = undefined;
    throw error;
  });
  return archiveHero;
}

export function mountHero(container: HTMLElement): () => void {
  const frame = document.createElement("iframe");
  const assetRoot = new URL(/* @vite-ignore */ "../", import.meta.url);
  const archiveOnly = import.meta.env.VITE_ARCHIVE_ONLY === "true";
  if (!archiveOnly) frame.src = new URL("hero-viewer.html", assetRoot).href;
  frame.title = "Animated glass Parity logo";
  frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
  Object.assign(frame.style, {
    width: "100%",
    height: "100%",
    border: "0",
    display: "block",
    background: "transparent",
    pointerEvents: "none",
  });
  container.appendChild(frame);
  if (archiveOnly) {
    void loadArchiveHero(assetRoot).then(html => {
      if (!frame.isConnected) return;
      // A nested navigation starts another Paseo shell. Use the existing document.
      const child = frame.contentDocument!;
      child.open();
      child.write(html);
      child.close();
    }).catch(() => {
      if (!frame.isConnected) return;
      const message = document.createElement("p");
      message.setAttribute("role", "status");
      message.textContent = "Could not load the animated logo. Reload to try again.";
      frame.replaceWith(message);
    });
  }
  return () => {
    const context = frame.contentWindow as (Window & { disposeHero?: () => void }) | null;
    context?.disposeHero?.();
    frame.remove();
  };
}
