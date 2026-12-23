// ---------- importing time off from an HR system's export ----------
// The export is a table (CSV or XLSX) with one request per row: event type, first day, last day. It is read here in the
// browser, without libraries, and nothing is saved until the user confirms the preview.

/** CSV text → rows of cells. Quoted cells may hold separators, doubled quotes and line breaks. */
function parseCsvTable(text) {
  text = String(text || "").replace(/^\uFEFF/, "");
  const line = text.split(/\r?\n/, 1)[0];
  const sep = line.includes(";") ? ";" : line.includes("\t") ? "\t" : ",";
  const rows = [];
  let row = [], cell = "", quoted = false;
  const endCell = () => { row.push(cell.trim()); cell = ""; };
  const endRow = () => { endCell(); if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) endCell();
    else if (ch === "\n") endRow();
    else if (ch !== "\r") cell += ch;
  }
  endRow();
  return rows;
}

/** The files of a zip archive whose names pass `want`: Map(name → text). */
async function unzipText(buf, want) {
  const v = new DataView(buf), out = new Map(), utf8 = new TextDecoder();
  let end = buf.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip");
  let at = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error("bad zip");
    const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), local = v.getUint32(at + 42, true);
    const nameLen = v.getUint16(at + 28, true);
    const name = utf8.decode(new Uint8Array(buf, at + 46, nameLen));
    at += 46 + nameLen + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    if (!want(name)) continue;
    const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = new Blob([new Uint8Array(buf, from, size)]);
    if (method !== 0 && method !== 8) throw new Error("unknown compression");
    out.set(name, await (method === 0 ? data.text() : new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()));
  }
  return out;
}

/** XLSX → rows of cells for each sheet. Dates stored as numbers stay numbers (see tableDate). */
async function readXlsx(buf) {
  const files = await unzipText(buf, (n) => /^xl\/(sharedStrings|worksheets\/[^/]+)\.xml$/.test(n));
  const xml = (s) => new DOMParser().parseFromString(s, "text/xml");
  const all = (el, tag) => [...el.getElementsByTagNameNS("*", tag)];
  // Phonetic hints (rPh) are not part of the text
  const text = (el) => all(el, "t").filter((t) => t.parentNode.localName !== "rPh").map((t) => t.textContent).join("");
  const shared = files.has("xl/sharedStrings.xml") ? all(xml(files.get("xl/sharedStrings.xml")), "si").map(text) : [];
  return [...files.keys()].filter((n) => n.includes("worksheets/")).sort().map((n) => all(xml(files.get(n)), "row").map((r) => {
    const cells = [];
    for (const c of all(r, "c")) {
      // "AB12" → column 27; cells without an address follow the previous one
      const col = (c.getAttribute("r") || "").match(/^[A-Z]+/);
      const i = col ? [...col[0]].reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1 : cells.length;
      const type = c.getAttribute("t"), raw = all(c, "v")[0]?.textContent ?? "";
      cells[i] = (type === "inlineStr" ? text(c) : type === "s" ? shared[+raw] ?? "" : raw).trim();
    }
    return Array.from(cells, (x) => x ?? "");
  }));
}

/** A date cell: text in any format parseDate() knows, or Excel's day number. `dmy` reads 31/12/2026 instead of 12/31/2026. */
function tableDate(s, dmy) {
  s = String(s ?? "").trim();
  if (/^\d{5}(\.\d+)?$/.test(s)) return earnDate(addDays("1899-12-30", Math.floor(+s)));
  const m = dmy && s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return earnDate(m ? `${m[2]}/${m[1]}/${m[3]}` : s);
}

/** What an event type means here, or null if the app has nothing like it. */
function timeOffKind(type) {
  if (/unpaid|без\s+(сохранения|оплаты)|неоплач/i.test(type)) return null;
  if (/compensation|компенсац/i.test(type)) return "comp";
  if (/work(ing|ed)?\s*day|рабоч|отработ/i.test(type)) return "work";
  if (/vacation|annual leave|отпуск/i.test(type)) return "vac";
  return null;
}

/**
 * Time off from a table's rows, or null if it has no header with a type, a first and a last day.
 * Returns {vacations: [{from, to, kind}], extra: [{date}], skipped: Map(type → count), refused, bad, people}.
 */
function parseTimeOff(rows) {
  const find = (r, re) => r.findIndex((c) => re.test(c));
  let head = -1, iType, iFrom, iTo;
  for (let i = 0; i < Math.min(rows.length, 20) && head < 0; i++) {
    iType = find(rows[i], /^((event|leave|request|absence)\s+)?type$|^тип/i);
    iFrom = find(rows[i], /^(from|start(\s+date)?|с|начало|дата начала)$/i);
    iTo = find(rows[i], /^(until|to|end(\s+date)?|по|окончание|конец|дата окончания)$/i);
    if (iType >= 0 && iFrom >= 0 && iTo >= 0) head = i;
  }
  if (head < 0) return null;
  const iWho = find(rows[head], /^(employee|name|сотрудник)/i), iState = find(rows[head], /approv|status|state|соглас|статус/i);
  const body = rows.slice(head + 1);
  // Slashes mean month first, unless some date in the file can't be read that way
  const dmy = body.some((r) => [r[iFrom], r[iTo]].some((s) => +(String(s).match(/^(\d{1,2})\/\d{1,2}\/\d{4}/) || [])[1] > 12));
  const out = { vacations: [], extra: [], skipped: new Map(), refused: 0, bad: 0, people: new Set() };
  const days = new Set();
  for (const r of body) {
    const type = r[iType] || "", from = tableDate(r[iFrom], dmy), to = tableDate(r[iTo], dmy);
    if (!type && !from) continue;
    if (iWho >= 0 && r[iWho]) out.people.add(r[iWho]);
    if (iState >= 0 && /reject|declin|denied|cancel|отклон|отказ|отмен/i.test(r[iState] || "")) { out.refused++; continue; }
    const kind = timeOffKind(type);
    if (!kind) { out.skipped.set(type, (out.skipped.get(type) || 0) + 1); continue; }
    if (!from || !to || to < from || to > addDays(from, 366)) { out.bad++; continue; }
    if (kind !== "work") out.vacations.push({ from, to, kind });
    else for (let d = from; d <= to; d = addDays(d, 1)) days.add(d);
  }
  out.vacations.sort((a, b) => (a.from < b.from ? -1 : 1));
  out.extra = [...days].sort().map((date) => ({ date }));
  return out;
}

/** Show what was found and ask before replacing anything. `apply` runs if the user agrees. */
function previewImport(title, lines, notes, apply) {
  const dlg = $("#importDlg");
  $("#importTitle").textContent = title;
  // File contents go in as text, never as HTML
  const fill = (el, tag, list) => el.replaceChildren(...list.map((s) => Object.assign(document.createElement(tag), { textContent: s })));
  fill($("#importList"), "li", lines);
  fill($("#importNotes"), "p", notes.filter(Boolean));
  $("#importApply").onclick = () => { dlg.close(); apply(); };
  dlg.showModal();
  $("#importList").scrollTop = 0;
}

/**
 * Load a vacations file: an HR system's export (CSV or XLSX), or this app's own template.
 * Returns the status to show, or null when the preview takes over.
 */
async function loadTimeOff(file) {
  const f = file.name, buf = await file.arrayBuffer();
  const zip = buf.byteLength > 4 && new DataView(buf).getUint32(0, true) === 0x04034b50;
  if (zip && typeof DecompressionStream === "undefined") return ["stNoXlsx"];
  const text = zip ? "" : new TextDecoder().decode(buf);
  const sheets = zip ? await readXlsx(buf) : [parseCsvTable(text)];
  const found = sheets.map(parseTimeOff).find(Boolean);
  if (!found) {
    const v = parseVacations(zip ? sheets.flat().map((r) => r.join(";")).join("\n") : text);
    if (!v.length) return ["stBadVac", { f }];
    ui.earn.vacations = v;
    earnChanged(true);
    return ["stVacLoaded", { f, n: v.length }];
  }
  if (found.people.size > 1) return ["stManyPeople", { f }];
  const { vacations, extra, skipped } = found;
  if (!vacations.length && !extra.length) return ["stBadVac", { f }];
  previewImport(tr("impTimeOff"), [
    ...vacations.map((v) => `${showDate(v.from)} – ${showDate(v.to)}: ${tr(v.kind === "comp" ? "vacKindComp" : "vacKindVac")}`),
    ...extra.map((x) => `${showDate(x.date)}: ${tr("lgXwork")}`),
  ], [
    tr("impCounts", { v: vacations.length, x: extra.length }),
    skipped.size ? tr("impSkipped", { t: [...skipped].map(([t, n]) => `${t || "–"} (${n})`).join(", ") }) : "",
    found.refused ? tr("impRefused", { n: found.refused }) : "",
    found.bad ? tr("impBad", { n: found.bad }) : "",
    ui.earn.vacations.length || ui.earn.extra.length ? tr("impReplaceTimeOff", { v: ui.earn.vacations.length, x: ui.earn.extra.length }) : "",
  ], () => {
    ui.earn.vacations = vacations;
    ui.earn.extra = extra;
    earnChanged(true);
    setStatus(["stTimeOffLoaded", { f, v: vacations.length, x: extra.length }]);
  });
  return null;
}

// ---------- salary periods from a pasted compensation history ----------
const MONTH_NAMES = [["jan", "янв"], ["feb", "фев"], ["mar", "мар"], ["apr", "апр"], ["may", "ма[йя]"], ["jun", "июн"], ["jul", "июл"], ["aug", "авг"], ["sep", "сен"], ["oct", "окт"], ["nov", "ноя"], ["dec", "дек"]];

/** Dates in free text as [{d, at}]: "Oct 1, 2025", "1 окт. 2025", 10/01/2025, 01.10.2025, 2025-10-01. */
function datesIn(text) {
  const out = [];
  const month = (s) => MONTH_NAMES.findIndex(([en, ru]) => new RegExp(`^(${en}|${ru})`, "i").test(s)) + 1;
  const add = (d, at) => { if (earnDate(d)) out.push({ d, at }); };
  for (const m of text.matchAll(/([a-z]{3,9})\.?\s*(\d{1,2})\s*[,.]\s*(\d{4})/gi)) if (month(m[1])) add(iso(+m[3], month(m[1]), +m[2]), m.index);
  for (const m of text.matchAll(/(\d{1,2})\s+([a-zа-яё]{3,9})\.?,?\s+(\d{4})/gi)) if (month(m[2])) add(iso(+m[3], month(m[2]), +m[1]), m.index);
  for (const m of text.matchAll(/\d{1,2}[/.]\d{1,2}[/.]\d{4}|\d{4}-\d{2}-\d{2}/g)) add(parseDate(m[0]) || "", m.index);
  return out.sort((a, b) => a.at - b.at);
}

/**
 * Salary periods from the text of a compensation history table, copied from the page or recognized from a screenshot:
 *   $15,000.00 / year   RUB 100,000/mo - USD 1,250/mo RUB 50,000 - Fix, 50%   Nov 1, 2026   —
 *   ₽1,440,000.00 / year   RUB 120,000/mo   Oct 1, 2025   Oct 31, 2026
 * Text recognition may return the table by columns instead of rows, so amounts and dates are matched by their order.
 * The ruble amount per month is the salary, or the yearly one ÷ 12 if no monthly amounts are given. A dollar amount or a
 * fixed share next to it means the new system. Returns periods sorted by date, or null if the text can't be matched up.
 */
function parsePayHistory(text) {
  text = String(text || "").replace(/[\u00a0\u202f\u2009]/g, " ");
  const amount = (s) => +s.replace(/[.,]\d{2}$/, "").replace(/[\s,.]/g, "");
  const grab = (re, k) => [...text.matchAll(re)].map((m) => ({ salary: Math.round((amount(m[1] || m[2]) / k) * 100) / 100, at: m.index, end: m.index + m[0].length }))
    .filter((x) => x.salary > 0);
  const NUM = "(\\d[\\d ,.]*\\d)", RUB = "(?:RUB|RUR|руб\\.?|₽)";
  const per = (unit) => new RegExp(`${RUB}\\s*${NUM}\\s*(?:/|per|в)\\s*${unit}|${NUM}\\s*${RUB}\\s*(?:/|per|в)\\s*${unit}`, "gi");
  let pays = grab(per("(?:mo|мес)"), 1);
  if (!pays.length) pays = grab(per("(?:y|год)"), 12);
  const dates = datesIn(text);
  // In date order the table reads start, end, start, end…; only the current period has no end
  const sorted = [...dates].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.at - b.at));
  const starts = new Set(sorted.filter((_, i) => i % 2 === 0));
  if (!pays.length || starts.size !== pays.length) return null;
  const from = dates.filter((x) => starts.has(x)).map((x) => x.d);
  return pays.map((p, i) => {
    const note = text.slice(p.end, pays[i + 1]?.at ?? text.length);
    return { from: from[i], salary: String(p.salary), system: /\bUSD\b|\bfix/i.test(note) ? "new" : "old" };
  }).sort((a, b) => (a.from < b.from ? -1 : 1));
}

function openPasteDialog() {
  $("#pasteText").value = "";
  $("#pasteBad").textContent = "";
  $("#pasteDlg").showModal();
  $("#pasteText").focus();
}

function readPastedPay() {
  const periods = parsePayHistory($("#pasteText").value);
  if (!periods) { $("#pasteBad").textContent = tr("pasteBad"); return; }
  $("#pasteDlg").close();
  previewImport(tr("impPay"), periods.map((p) => tr("impPayRow", { d: showDate(p.from), v: fmt(+p.salary, +p.salary % 1 ? 2 : 0), s: tr(p.system === "new" ? "sysNewLong" : "sysOldLong") })), [
    tr("impPayCheck"),
    ui.earn.periods.length ? tr("impReplacePay", { n: ui.earn.periods.length }) : "",
  ], () => {
    ui.earn.periods = periods;
    earnChanged(true);
    setStatus(["stPayLoaded", { n: periods.length }]);
  });
}
