// ---------- export / import of everything the page keeps in this browser ----------
// Moves data between copies of the app: the archive opened from a file, another browser, the web version.
const BACKUP_APP = "salary-predictor";
const BACKUP_SKIP = new Set(["sp.section", "sp.welcome", "sp.gdrive"]); // per copy, not data

function savedKeys() {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("sp.")) out.push(k);
    }
  } catch {}
  return out;
}

/** Anything saved besides the open section and the language. */
const hasSavedData = () => savedKeys().some((k) => !BACKUP_SKIP.has(k) && k !== "sp.lang");

// Read before startup code saves anything, so a first visit is still recognized.
const FIRST_VISIT = !hasSavedData() && !store.get("sp.welcome");

/** Everything worth moving to another copy, keyed by localStorage key. */
function collectData() {
  const data = {};
  for (const k of savedKeys()) {
    if (BACKUP_SKIP.has(k)) continue;
    const v = store.get(k);
    if (v !== null) data[k] = v;
  }
  // Company rates built into this copy (the archive has them, the web version doesn't) go along too.
  if (!("sp.company" in data) && parseRates(EMBEDDED.company).length) data["sp.company"] = EMBEDDED.company;
  return data;
}

/** The export file format, also used for the Google Drive copy. */
const backupFile = (data) => ({ app: BACKUP_APP, version: 1, exportedAt: new Date().toISOString(), data });

/** The sp.* entries of an export file, or null if it isn't one. */
function backupData(file) {
  const data = file && file.app === BACKUP_APP && file.data && typeof file.data === "object" ? file.data : null;
  const keys = data ? Object.keys(data).filter((k) => k.startsWith("sp.") && !BACKUP_SKIP.has(k)) : [];
  return keys.length ? Object.fromEntries(keys.map((k) => [k, data[k]])) : null;
}

/** Replace the saved data with the given entries, leaving the keys in `keep` alone. The caller reloads the page. */
function applyData(data, keep = new Set()) {
  for (const k of savedKeys()) if (!BACKUP_SKIP.has(k) && !keep.has(k)) store.del(k);
  for (const k of Object.keys(data)) if (!keep.has(k)) store.set(k, data[k]);
  store.set("sp.welcome", true);
}

function exportData() {
  const name = `salary-predictor-${todayIso()}.json`;
  downloadText(name, JSON.stringify(backupFile(collectData()), null, 2), "application/json");
  setStatus(["stExported", { f: name }]);
}

/** Replace the saved data with an export file's and reload. Returns the status to show. */
function importData(text, name) {
  let file = null;
  try { file = JSON.parse(text); } catch {}
  const data = backupData(file);
  if (!data) return ["stImportBad", { f: name }];
  if (hasSavedData() && !confirm(tr("importConfirm"))) return ["stImportCancelled"];
  applyData(data);
  location.reload();
  return ["stImported", { f: name }];
}

/** First visit with nothing saved: say what the app does and offer to enter a salary or bring saved data over. */
function askWelcome() {
  if (!FIRST_VISIT) return;
  const dlg = $("#welcome");
  dlg.addEventListener("close", () => store.set("sp.welcome", true), { once: true });
  dlg.showModal();
  dlg.focus(); // not the first button: neither answer should look picked
}
