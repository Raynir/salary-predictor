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
  if (/unpaid|not paid|без\s+(сохранения|оплаты|содержания)|неоплач|за\s+сво[йи]/i.test(type)) return null;
  if (/non-?\s*work|нерабоч/i.test(type)) return null;
  // Only vacation compensation: there are others, such as for sports
  if (/^\s*(compensation|компенсация)\s*$|(vacation|leave|отпуск).*(compensation|компенсац)|(compensation|компенсац).*(vacation|leave|отпуск)/i.test(type)) return "comp";
  if (/work(ing|ed)?\s*day|рабоч|отработ/i.test(type)) return "work";
  if (/vacation|annual leave|отпуск/i.test(type)) return "vac";
  return null;
}

/**
 * Time off from a table's rows, or null if it has no header with a type, a first and a last day.
 * Returns {vacations: [{from, to, kind, type}], extra: [{date, type}], skipped: Map(type → count), refused, bad, people,
 * order: "mdy" / "dmy" if the file's slashed dates can be read both ways, template: the app's own vacation list}.
 */
function parseTimeOff(rows) {
  const find = (r, re) => r.findIndex((c) => re.test(c));
  let head = -1, iType, iFrom, iTo;
  for (let i = 0; i < Math.min(rows.length, 20) && head < 0; i++) {
    iType = find(rows[i], /^((event|leave|request|absence)\s+)?type$|^тип/i);
    iFrom = find(rows[i], /^((date )?from|start(\s+date)?|first[ _]day|с|начало|дата начала|первый день)$/i);
    iTo = find(rows[i], /^(until|(date )?to|end(\s+date)?|last[ _]day|по|окончание|конец|дата окончания|последний день)$/i);
    if (iType >= 0 && iFrom >= 0 && iTo >= 0) head = i;
  }
  if (head < 0) return null;
  const iWho = find(rows[head], /^(employee|name|сотрудник)/i);
  // Several columns may tell: "Status", or "Approvers" with each one's answer
  const states = rows[head].map((c, i) => (/approv|status|state|соглас|утвержд|статус/i.test(c) ? i : -1)).filter((i) => i >= 0);
  const refused = /reject|declin|denied|cancel|withdrawn|not approved|отклон|отказ|отмен|отозван|не\s*соглас|не\s*утвержд|^no$|^нет$/i;
  const body = rows.slice(head + 1);
  // 02/03/2026 is 3 February or 2 March. A number above 12 anywhere settles it; otherwise take the order that gives
  // shorter absences, month first if they are equal, and let the preview say so.
  const slashed = body.flatMap((r) => [r[iFrom], r[iTo]]).map((s) => String(s).match(/^(\d{1,2})\/(\d{1,2})\/\d{4}/)).filter(Boolean);
  const length = (asDmy) => body.reduce((t, r) => {
    const a = tableDate(r[iFrom], asDmy), b = tableDate(r[iTo], asDmy);
    return t + (a && b && a <= b ? (toUTC(b) - toUTC(a)) / 864e5 : 1000);
  }, 0);
  const sure = slashed.some((m) => +m[1] > 12 || +m[2] > 12);
  const dmy = sure ? slashed.some((m) => +m[1] > 12) : slashed.length > 0 && length(true) < length(false);
  const out = { vacations: [], extra: [], skipped: new Map(), refused: 0, bad: 0, people: new Set() };
  out.order = sure || !slashed.length ? "" : dmy ? "dmy" : "mdy";
  out.template = /^first_day$/i.test(rows[head][iFrom]);
  const days = new Map();
  for (const r of body) {
    const type = r[iType] || "", from = tableDate(r[iFrom], dmy), to = tableDate(r[iTo], dmy);
    if (!type && !from) continue;
    if (iWho >= 0 && r[iWho]) out.people.add(r[iWho]);
    if (states.some((i) => refused.test(r[i] || ""))) { out.refused++; continue; }
    const kind = out.template && !type ? "vac" : timeOffKind(type);
    if (!kind) { out.skipped.set(type, (out.skipped.get(type) || 0) + 1); continue; }
    if (!from || !to || to < from || to > addDays(from, 366)) { out.bad++; continue; }
    if (kind !== "work") out.vacations.push({ from, to, kind, type });
    else for (let d = from; d <= to; d = addDays(d, 1)) days.set(d, type);
  }
  out.vacations.sort((a, b) => (a.from < b.from ? -1 : 1));
  out.extra = [...days].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, type]) => ({ date, type }));
  return out;
}

/** A list without a header: first day, optional last day, optional type. Null if some row doesn't fit. */
function parseDayList(rows) {
  const body = tableDate(rows[0]?.[0]) ? rows : rows.slice(1); // an unknown header
  if (!body.length || !body.every((r) => tableDate(r[0]) && (!r[1] || tableDate(r[1])))) return null;
  return parseTimeOff([["first_day", "last_day", "type"], ...body.map((r) => [r[0], r[1] || r[0], r[2] || ""])]);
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
  let text = "";
  if (!zip) {
    // Excel in Russian Windows saves CSV as windows-1251
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { text = new TextDecoder("windows-1251").decode(buf); }
  }
  const sheets = zip ? await readXlsx(buf) : [parseCsvTable(text)];
  const found = sheets.map(parseTimeOff).find(Boolean) || sheets.map(parseDayList).find(Boolean);
  if (!found) return ["stBadVac", { f }];
  if (found.people.size > 1) return ["stManyPeople", { f }];
  const { vacations, extra, skipped } = found;
  if (!vacations.length && !extra.length) return ["stBadVac", { f }];
  const original = (x) => (x.type ? ` (${x.type})` : "");
  const only = found.template; // the app's own list has no worked days off, so those stay
  previewImport(tr("impTimeOff"), [
    ...vacations.map((v) => `${showDate(v.from)} – ${showDate(v.to)}: ${tr(v.kind === "comp" ? "vacKindComp" : "vacKindVac")}${original(v)}`),
    ...extra.map((x) => `${showDate(x.date)}: ${tr("lgXwork")}${original(x)}`),
  ], [
    tr("impCounts", { v: vacations.length, x: extra.length }),
    found.order ? tr(found.order === "dmy" ? "impDmy" : "impMdy") : "",
    skipped.size ? tr("impSkipped", { t: [...skipped].map(([t, n]) => `${t || "–"} (${n})`).join(", ") }) : "",
    found.refused ? tr("impRefused", { n: found.refused }) : "",
    found.bad ? tr("impBad", { n: found.bad }) : "",
    only && ui.earn.vacations.length ? tr("impReplaceVac", { v: ui.earn.vacations.length }) : "",
    !only && (ui.earn.vacations.length || ui.earn.extra.length) ? tr("impReplaceTimeOff", { v: ui.earn.vacations.length, x: ui.earn.extra.length }) : "",
  ], () => {
    ui.earn.vacations = vacations.map(({ from, to, kind }) => ({ from, to, kind }));
    if (!only) ui.earn.extra = extra.map(({ date }) => ({ date }));
    earnChanged(true);
    setStatus(only ? ["stVacLoaded", { f, n: vacations.length }] : ["stTimeOffLoaded", { f, v: vacations.length, x: extra.length }]);
  });
  return null;
}

// ---------- salary periods from a pasted compensation history ----------
const MONTH_NAMES = [["jan", "янв"], ["feb", "фев"], ["mar", "мар"], ["apr", "апр"], ["may", "ма[йя]"], ["jun", "июн"], ["jul", "июл"], ["aug", "авг"], ["sep", "сен"], ["oct", "окт"], ["nov", "ноя"], ["dec", "дек"]];

/** Dates in free text as [{d, at, len}]: "Oct 1, 2025", "1 окт. 2025", 10/01/2025, 01.10.2025, 2025-10-01. */
function datesIn(text) {
  const out = [];
  const month = (s) => MONTH_NAMES.findIndex(([en, ru]) => new RegExp(`^(${en}|${ru})`, "i").test(s)) + 1;
  const add = (d, m) => { if (earnDate(d)) out.push({ d, at: m.index, len: m[0].length }); };
  for (const m of text.matchAll(/([a-z]{3,9})\.?\s*(\d{1,2})\s*[,.]\s*(\d{4})/gi)) if (month(m[1])) add(iso(+m[3], month(m[1]), +m[2]), m);
  for (const m of text.matchAll(/(\d{1,2})\s+([a-zа-яё]{3,9})\.?,?\s+(\d{4})/gi)) if (month(m[2])) add(iso(+m[3], month(m[2]), +m[1]), m);
  for (const m of text.matchAll(/\d{1,2}[/.]\d{1,2}[/.]\d{4}|\d{4}-\d{2}-\d{2}/g)) add(parseDate(m[0]) || "", m);
  return out.sort((a, b) => a.at - b.at);
}

/**
 * Salary periods from the text of a compensation history table, copied from the page or recognized from a screenshot:
 *   $15,000.00 / year   RUB 100,000/mo - USD 1,250/mo RUB 50,000 - Fix, 50%   Nov 1, 2026   —
 *   ₽1,440,000.00 / year   RUB 120,000/mo   Oct 1, 2025   Oct 31, 2026
 * Text recognition may return the table by columns instead of rows, so amounts and dates are matched by their order.
 * The ruble amount per month is the salary, or the yearly one ÷ 12 if no monthly amounts are given. A dollar amount per
 * month or a fixed share next to it means the new system.
 * Returns {periods, loose}, or null if amounts and dates don't add up. `loose`: a new-system mark belongs to no row.
 */
function parsePayHistory(text) {
  text = String(text || "").replace(/[\u00a0\u202f\u2009]/g, " ");
  const dates = datesIn(text);
  // Amounts are looked for with the dates blanked out, so a year can't join the number after it
  let rest = text;
  for (const x of dates) rest = rest.slice(0, x.at) + "\n".repeat(x.len) + rest.slice(x.at + x.len);

  const amount = (s) => {
    const cents = (s.match(/[.,](\d{1,2})$/) || [])[1] || "";
    return +(s.slice(0, s.length - (cents ? cents.length + 1 : 0)).replace(/[ ,.]/g, "") + "." + (cents || "0"));
  };
  const NUM = "(\\d{1,3}(?:[ ,.]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)", RUB = "(?:RUB|RUR|руб\\.?|₽)";
  const grab = (unit, k) => {
    const per = `\\s*(?:/|per|в)\\s*${unit}`;
    const re = new RegExp(`${RUB}\\s*${NUM}${per}|(?:^|[^\\d.,])${NUM}\\s*${RUB}${per}`, "gi");
    return [...rest.matchAll(re)].map((m) => ({ salary: Math.round((amount(m[1] || m[2]) / k) * 100) / 100, at: m.index, end: m.index + m[0].length }))
      .filter((x) => x.salary > 0);
  };
  let pays = grab("(?:mo|мес)", 1);
  if (!pays.length) pays = grab("(?:y|год)", 12);

  // In date order the table reads start, end, start, end…; only the current period has no end
  const sorted = [...dates].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.at - b.at));
  const starts = new Set(sorted.filter((_, i) => i % 2 === 0));
  if (!pays.length || starts.size !== pays.length) return null;
  // Each period starts right after the previous one. If not, there is a foreign date, such as the hire date, among them.
  for (let i = 2; i < sorted.length; i += 2) {
    if (sorted[i].d <= sorted[i - 1].d || sorted[i].d > addDays(sorted[i - 1].d, 7)) return null;
  }
  const from = dates.filter((x) => starts.has(x)).map((x) => x.d);

  const MARK = /\bUSD\b|\$|\bfix/gi;
  const YEARLY = /(?:[$₽€]|USD|RUB)?\s*\d[\d ,.]*(?:USD|RUB|₽|\$)?\s*(?:\/|per|в)\s*(?:y|год)/gi;
  const notes = rest.replace(YEARLY, (s) => "\n".repeat(s.length)); // $ / year belongs to the pay rate, not to the note
  // Without dates between the amounts the text came by columns, and only the amount's own line is its note
  const byColumns = pays.length > 1 && !dates.some((x) => x.at > pays[0].at && x.at < pays[pays.length - 1].at);
  let marked = 0;
  const periods = pays.map((p, i) => {
    const stop = Math.min(pays[i + 1]?.at ?? text.length, ...dates.filter((x) => x.at >= p.end).map((x) => x.at));
    let note = notes.slice(p.end, stop);
    if (byColumns) note = note.split("\n", 1)[0];
    const marks = (note.match(MARK) || []).length;
    marked += marks;
    return { from: from[i], salary: String(p.salary), system: marks ? "new" : "old" };
  }).sort((a, b) => (a.from < b.from ? -1 : 1));
  return { periods, loose: (notes.match(MARK) || []).length > marked };
}

function openPasteDialog() {
  $("#pasteText").value = "";
  $("#pasteBad").textContent = "";
  $("#pasteDlg").showModal();
  $("#pasteText").focus();
}

function readPastedPay() {
  const found = parsePayHistory($("#pasteText").value);
  if (!found) { $("#pasteBad").textContent = tr("pasteBad"); return; }
  const { periods, loose } = found;
  $("#pasteDlg").close();
  previewImport(tr("impPay"), periods.map((p) => tr("impPayRow", { d: showDate(p.from), v: fmt(+p.salary, +p.salary % 1 ? 2 : 0), s: tr(p.system === "new" ? "sysNewLong" : "sysOldLong") })), [
    loose ? tr("impPayLoose") : "",
    tr("impPayCheck"),
    ui.earn.periods.length ? tr("impReplacePay", { n: ui.earn.periods.length }) : "",
  ], () => {
    ui.earn.periods = periods;
    earnChanged(true);
    setStatus(["stPayLoaded", { n: periods.length }]);
  });
}
