export function mountHero(container: HTMLElement): () => void {
  const frame = document.createElement("iframe");
  const assetRoot = new URL(/* @vite-ignore */ "../", import.meta.url);
  frame.src = new URL("hero-viewer.html", assetRoot).href;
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
  return () => {
    const context = frame.contentWindow as (Window & { disposeHero?: () => void }) | null;
    context?.disposeHero?.();
    frame.remove();
  };
}
