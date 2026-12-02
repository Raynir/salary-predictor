// ---------- installable web app ----------
// Served over http(s) (the GitHub Pages copy), the page can be added to a phone's home screen or installed on a
// computer, and the service worker (sw.js at the site root) lets it open offline. On file:// none of this works,
// so the manifest link and the service worker are added only here, at runtime.
const WEB_APP = /^https?:$/.test(location.protocol);
let installPrompt = null; // Chrome/Edge/Android: the browser's install dialog, kept for the "Install" button

const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function initPwa() {
  if (WEB_APP) {
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = "src/manifest.webmanifest";
    document.head.append(link);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
    addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; renderPwa(); });
    addEventListener("appinstalled", () => { installPrompt = null; renderPwa(); });
  }
  renderPwa();
}

function renderPwa() {
  $("#appCard").hidden = !WEB_APP || isStandalone();
  $("#appInstall").hidden = !installPrompt;
  $("#appHow").textContent = installPrompt ? "" : tr(isIos() ? "appIos" : "appOther");
}

async function installApp() {
  if (!installPrompt) return;
  installPrompt.prompt();
  try { await installPrompt.userChoice; } catch {}
  installPrompt = null;
  renderPwa();
}
