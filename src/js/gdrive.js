// ---------- sync through the person's own Google Drive ----------
// After "Sign in with Google" the data (the same format as an export file) is kept as one file in the hidden
// appDataFolder of the person's Drive. Only this app can see that folder; nobody else gets the data.
// Needs an OAuth client ID (README → Web version) and an http(s) page: Google sign-in doesn't work on file://.
const GOOGLE_CLIENT_ID = "157745406248-lv9pooqpu8skc0142e13bd330rkvsokd.apps.googleusercontent.com";
const DRIVE_FILE = "salary-predictor.json";
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3";
const SYNC_SKIP = new Set(["sp.cbr"]); // CBR rates are fetched again on every device
const SYNC_DELAY = 3000;

const syncOn = () => !!GOOGLE_CLIENT_ID && /^https?:$/.test(location.protocol);
/** Saved per copy (in BACKUP_SKIP): {connected, email, token, exp, fileId, syncedAt, hash, at}. */
const gdState = () => store.get("sp.gdrive") || {};
const gdSave = (patch) => store.set("sp.gdrive", { ...gdState(), ...patch });
// ready: startup is over, so saves are the person's edits; err: last problem; tap: a click is needed for a new token;
// pending: both copies changed, waiting for the person's choice
const gd = { ready: false, busy: false, again: false, err: null, tap: false, pending: null, timer: 0, checked: 0 };

const syncData = () => Object.fromEntries(Object.entries(collectData()).filter(([k]) => !SYNC_SKIP.has(k)));
const hasOwnData = (data) => Object.keys(data).some((k) => k !== "sp.lang");

/** Short fingerprint of the synced data, to tell whether it changed since the last sync. */
function hashData(data) {
  const s = JSON.stringify(Object.keys(data).sort().map((k) => [k, data[k]]));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16);
}

// Every save of synced data schedules an upload a few seconds later.
for (const m of ["set", "del"]) {
  const orig = store[m];
  store[m] = (k, ...rest) => {
    orig(k, ...rest);
    if (gd.ready && k.startsWith("sp.") && !BACKUP_SKIP.has(k) && !SYNC_SKIP.has(k)) syncSoon();
  };
}

function syncSoon() {
  if (!syncOn() || !gdState().connected) return;
  clearTimeout(gd.timer);
  gd.timer = setTimeout(() => { gd.timer = 0; syncDrive(); }, SYNC_DELAY);
}

// ---------- Google sign-in (Google Identity Services, loaded only when sync is available) ----------
let gisLoad = null;
function loadGis() {
  gisLoad = gisLoad || new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = ok;
    s.onerror = () => { gisLoad = null; s.remove(); fail(new Error("offline")); };
    document.head.append(s);
  });
  return gisLoad;
}

/** Opens Google's sign-in window, so it must run straight from a click (browsers block it otherwise). */
function requestToken() {
  return new Promise((ok, fail) => {
    const oauth = window.google && google.accounts && google.accounts.oauth2;
    if (!oauth) return fail(new Error(gisLoad ? "loading" : "offline"));
    const client = oauth.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: DRIVE_SCOPE,
      login_hint: gdState().email || undefined,
      callback: (r) => {
        if (r.error) return fail(new Error("denied"));
        if (!oauth.hasGrantedAllScopes(r, DRIVE_SCOPE)) return fail(new Error("denied"));
        ok(r);
      },
      error_callback: (e) => fail(new Error(e && e.type === "popup_failed_to_open" ? "popup" : "denied")),
    });
    client.requestAccessToken({ prompt: "" });
  });
}

const tokenValid = () => { const s = gdState(); return !!s.token && Date.now() < (s.exp || 0); };

/** Click on "Sign in with Google" or "Sync now" when the token has run out. */
async function connectDrive() {
  gd.err = null;
  try {
    const r = await requestToken();
    gdSave({ connected: true, token: r.access_token, exp: Date.now() + (r.expires_in - 60) * 1000 });
    gd.tap = false;
    if (!gdState().email) {
      try {
        const a = await driveJson(`${DRIVE_API}/about?fields=user(emailAddress)`);
        gdSave({ email: a.user.emailAddress });
      } catch {}
    }
  } catch (e) {
    gd.err = e.message;
    return renderSync();
  }
  syncDrive();
}

function disconnectDrive() {
  const s = gdState();
  if (s.token && window.google && google.accounts && google.accounts.oauth2) google.accounts.oauth2.revoke(s.token, () => {});
  clearTimeout(gd.timer);
  store.del("sp.gdrive");
  Object.assign(gd, { err: null, tap: false, pending: null });
  if ($("#syncChoice").open) $("#syncChoice").close();
  renderSync();
}

async function deleteDriveData() {
  if (!confirm(tr("gdDeleteConfirm"))) return;
  if (!tokenValid()) { gd.tap = true; return renderSync(); }
  try {
    const f = await findRemote(gdState().fileId);
    if (f) await driveFetch(`${DRIVE_API}/files/${f.id}`, { method: "DELETE" });
    disconnectDrive();
    setStatus(["stDriveDeleted"]);
  } catch (e) {
    gd.err = e.auth ? null : "failed";
    gd.tap = !!e.auth;
    renderSync();
  }
}

// ---------- Drive REST calls ----------
async function driveFetch(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: `Bearer ${gdState().token}` } });
  if (r.status === 401) {
    gdSave({ token: null, exp: 0 });
    throw Object.assign(new Error("auth"), { auth: true });
  }
  if (r.status === 404) throw Object.assign(new Error("missing"), { missing: true });
  if (!r.ok) throw new Error("failed");
  return r;
}
const driveJson = (url, opts) => driveFetch(url, opts).then((r) => (r.status === 204 ? null : r.json()));

/** {id, modifiedTime} of the data file, or null if there is none yet. */
async function findRemote(id) {
  if (id) {
    try { return await driveJson(`${DRIVE_API}/files/${id}?fields=id,modifiedTime`); } catch (e) { if (!e.missing) throw e; }
  }
  const q = encodeURIComponent(`name='${DRIVE_FILE}'`);
  const r = await driveJson(`${DRIVE_API}/files?spaces=appDataFolder&q=${q}&orderBy=modifiedTime desc&fields=files(id,modifiedTime)`);
  return r.files[0] || null;
}

async function upload(id, data, hash) {
  const body = JSON.stringify(backupFile(data));
  const keepalive = body.length < 60000; // lets the upload finish when the page is closing
  let r;
  if (id) {
    r = await driveJson(`${DRIVE_UPLOAD}/files/${id}?uploadType=media&fields=id,modifiedTime`,
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body, keepalive });
  } else {
    const b = "sp" + Math.random().toString(36).slice(2);
    const meta = JSON.stringify({ name: DRIVE_FILE, parents: ["appDataFolder"], mimeType: "application/json" });
    const multipart = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
      `--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`;
    r = await driveJson(`${DRIVE_UPLOAD}/files?uploadType=multipart&fields=id,modifiedTime`,
      { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${b}` }, body: multipart, keepalive });
  }
  gdSave({ fileId: r.id, syncedAt: r.modifiedTime, hash, at: new Date().toISOString() });
}

function takeRemote(remote, data) {
  gd.ready = false; // these saves come from Drive, nothing to upload
  applyData(data, SYNC_SKIP);
  gdSave({ fileId: remote.id, syncedAt: remote.modifiedTime, hash: hashData(syncData()), at: new Date().toISOString() });
  location.reload();
}

// ---------- sync ----------
async function syncOnce() {
  const s = gdState();
  const local = syncData(), lh = hashData(local);
  const remote = await findRemote(s.fileId);
  if (!remote) return upload(null, local, lh);
  const remoteChanged = remote.modifiedTime !== s.syncedAt, localChanged = lh !== s.hash;
  if (!remoteChanged && !localChanged) return gdSave({ fileId: remote.id, at: new Date().toISOString() });
  if (!remoteChanged) return upload(remote.id, local, lh);
  const file = await driveJson(`${DRIVE_API}/files/${remote.id}?alt=media`);
  const data = Object.fromEntries(Object.entries(backupData(file) || {}).filter(([k]) => !SYNC_SKIP.has(k)));
  if (hashData(data) === lh) return gdSave({ fileId: remote.id, syncedAt: remote.modifiedTime, hash: lh, at: new Date().toISOString() });
  // Take Drive's copy when nothing changed here since the last sync, or on the first sign-in from an empty copy.
  if (s.syncedAt ? !localChanged : !hasOwnData(local)) return takeRemote(remote, data);
  gd.pending = { remote, data };
  askSyncChoice();
}

async function syncDrive() {
  if (!syncOn() || !gdState().connected || gd.pending) return renderSync();
  if (!tokenValid()) { gd.tap = true; return renderSync(); }
  if (gd.busy) { gd.again = true; return; }
  gd.busy = true;
  gd.checked = Date.now();
  renderSync();
  try {
    await syncOnce();
    gd.err = null;
  } catch (e) {
    if (e.auth) gd.tap = true;
    else gd.err = navigator.onLine === false ? "offline" : "failed";
  } finally {
    gd.busy = false;
    renderSync();
    if (gd.again) { gd.again = false; syncDrive(); }
  }
}

function askSyncChoice() {
  const p = gd.pending;
  if (!p) return;
  $("#syncChoiceWhen").textContent = tr("gdChoiceWhen", { t: new Date(p.remote.modifiedTime).toLocaleString(locale()) });
  if (!$("#syncChoice").open) $("#syncChoice").showModal();
  $("#syncChoice").focus();
}

async function resolveSyncChoice(useDrive) {
  const p = gd.pending;
  $("#syncChoice").close();
  if (!p) return;
  gd.pending = null;
  if (useDrive) return takeRemote(p.remote, p.data);
  gdSave({ syncedAt: p.remote.modifiedTime }); // so the next sync overwrites Drive's copy with this one
  syncDrive();
}

/** "Sync now" in the header: whatever the current state needs. */
function syncNowClick() {
  if (gd.pending) return askSyncChoice();
  if (!tokenValid()) return connectDrive();
  syncDrive();
}

function renderSync() {
  const on = syncOn(), s = gdState();
  $("#syncCard").hidden = !on;
  $("#welcomeGoogle").hidden = $("#welcomeGoogleNote").hidden = !on;
  const attention = on && s.connected && !gd.busy && (gd.tap || gd.pending || gd.err);
  $("#syncNow").hidden = !attention;
  if (!on) return;
  $("#syncNow").textContent = tr(gd.pending ? "gdChoose" : "gdSyncNow");
  $("#gdConnect").hidden = !!s.connected;
  $("#gdDisconnect").hidden = $("#gdDelete").hidden = !s.connected;
  const key = gd.busy ? "gdBusy"
    : gd.err && !s.connected ? "gdErr_" + gd.err
    : !s.connected ? "gdOff"
    : gd.pending ? "gdPending"
    : gd.tap ? "gdTap"
    : gd.err ? "gdErr_" + gd.err
    : s.at ? "gdSynced" : "gdBusy";
  $("#gdState").textContent = tr(key, {
    who: s.email || "Google",
    t: s.at ? new Date(s.at).toLocaleString(locale()) : "",
  });
  $("#gdState").classList.toggle("bad", !!gd.err || !!gd.pending);
}

/** Called once at the end of startup. */
function initSync() {
  gd.ready = true;
  renderSync();
  if (!syncOn()) return;
  loadGis().catch(() => {});
  syncDrive();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (gd.timer) { clearTimeout(gd.timer); gd.timer = 0; syncDrive(); } // phones may close the tab any moment
    } else if (Date.now() - gd.checked > 30000) {
      syncDrive(); // pick up changes made on another device meanwhile
    }
  });
}
