// ---------- events ----------
$("#fileCbr").addEventListener("change", (e) => readFile(e.target, (rows) => {
  const extra = store.get("sp.cbr") || {};
  for (const [d, v] of rows) { S.cbr.set(d, v); extra[d] = v; }
  store.set("sp.cbr", extra);
}));
$("#fileCompany").addEventListener("change", (e) => readFile(e.target, (rows, text) => {
  S.company = new Map(rows.map(([d, v]) => [d.slice(0, 7), v]));
  store.set("sp.company", text);
  store.del("sp.companyAdded"); // the file is the full list now
}));
$("#reset").addEventListener("click", () => {
  store.del("sp.cbr"); store.del("sp.company"); store.del("sp.companyAdded");
  ui.expectedEdited = false;
  loadData(); fillMonths(); render();
  setStatus(["stEmbedded"]);
});
$("#refresh").addEventListener("click", () => refreshOnline());
$("#crSave").addEventListener("click", () => {
  const ym = $("#crMonth").value, v = num($("#crRate").value);
  if (!ym || !(v > 0)) return setStatus(["stCompanyBad"]);
  S.company.set(ym, v);
  store.set("sp.companyAdded", { ...(store.get("sp.companyAdded") || {}), [ym]: v });
  $("#crRate").value = "";
  fillMonths(); render();
  setStatus(["stCompanySaved", { mm: showMonth(ym), v: fmt(v) }]);
});
$("#crExport").addEventListener("click", () => downloadText("company_rates.csv", companyCsv()));
$("#useLatest").addEventListener("click", () => { ui.expectedEdited = false; render(); });
$("#expected").addEventListener("input", () => { ui.expectedEdited = true; render(); });
["#month", "#nMonths"].forEach((s) => $(s).addEventListener("change", render));
$("#kOverride").addEventListener("input", render);
document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => {
  lang = b.dataset.lang; store.set("sp.lang", lang); applyLang();
}));
Object.values(SAL_FIELDS).forEach((sel) => $(sel).addEventListener("input", () => { saveSal(); renderSalary(ui.salPred); }));
$("#salRate").addEventListener("input", () => { ui.salRateEdited = true; renderSalary(ui.salPred); });
$("#useSalPred").addEventListener("click", () => { ui.salRateEdited = false; renderSalary(ui.salPred); });
document.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
  ui.salMode = b.dataset.mode; saveSal(); renderSalary(ui.salPred);
}));
$("#salReset").addEventListener("click", () => {
  const x = $("#salary").value, raise = $("#salRaise").value;
  store.del("sp.salary"); loadSal(); $("#salary").value = x; $("#salRaise").value = raise;
  saveSal(); renderSalary(ui.salPred);
});
const taxChanged = (rows) => { saveTax(); if (rows) renderTaxEditor(); else checkTax(); renderSalary(ui.salPred); };
$("#taxOn").addEventListener("change", (e) => {
  ui.tax.on = e.target.checked;
  $("#taxBody").classList.toggle("off", !ui.tax.on);
  taxChanged(false);
});
$("#taxRows").addEventListener("input", (e) => {
  const { i, k } = e.target.dataset;
  if (i == null) return;
  ui.tax.brackets[+i][k] = e.target.value;
  taxChanged(false);
});
$("#taxRows").addEventListener("click", (e) => {
  const b = e.target.closest("[data-remove]");
  if (!b) return;
  ui.tax.brackets.splice(+b.dataset.remove, 1);
  taxChanged(true);
});
$("#taxAdd").addEventListener("click", () => {
  ui.tax.brackets.push({ from: "", rate: "" });
  taxChanged(true);
  $("#taxRows").querySelector(`[data-i="${ui.tax.brackets.length - 1}"]`).focus();
});
$("#taxReset").addEventListener("click", () => {
  ui.tax.brackets = TAX_DEFAULTS.brackets.map((b) => ({ ...b }));
  taxChanged(true);
});
document.querySelectorAll("[data-taxview]").forEach((b) => b.addEventListener("click", () => {
  ui.tax.view = b.dataset.taxview; saveTax(); renderSalary(ui.salPred);
}));
const earnChanged = (rows) => { saveEarnings(); if (rows) renderEarnEditors(); else updateVacDays(); renderEarnings(); };
const earnInput = (e) => {
  const { list, i, k } = e.target.dataset;
  if (!list || i == null || !k) return;
  ui.earn[list][+i][k] = e.target.value;
  earnChanged(false);
};
["#erPeriods", "#erVacs", "#erExtra"].forEach((s) => {
  $(s).addEventListener("input", earnInput);
  $(s).addEventListener("change", earnInput);
  $(s).addEventListener("click", (e) => {
    const b = e.target.closest("[data-remove]");
    if (!b) return;
    ui.earn[b.dataset.list].splice(+b.dataset.remove, 1);
    earnChanged(true);
  });
});
$("#erStart").addEventListener("input", () => { ui.startEdited = true; $("#startBad").textContent = ""; });
$("#erStart").addEventListener("submit", (e) => {
  e.preventDefault();
  const from = earnDate($("#startFrom").value), salary = $("#startSalary").value.trim();
  if (!from || !(num(salary) > 0)) { $("#startBad").textContent = tr("startBad"); return; }
  ui.earn.periods = ui.earn.periods.filter((p) => p.from); // rows added but left without a date
  ui.earn.periods.push({ from, salary, system: $("#startSystem").value });
  ui.startEdited = false;
  earnChanged(true);
  scrollTo(0, 0);
});
$("#predLoad").addEventListener("click", () => $("#fileCompany").click());
$("#predType").addEventListener("click", () => $("#crRate").focus());
$("#erAddPeriod").addEventListener("click", () => {
  const last = ui.earn.periods[ui.earn.periods.length - 1];
  ui.earn.periods.push({ from: "", salary: last ? last.salary : "", system: last ? last.system : "new" });
  earnChanged(true);
  $("#erPeriods").querySelector(`[data-i="${ui.earn.periods.length - 1}"]`).focus();
});
$("#erAddVac").addEventListener("click", () => {
  ui.earn.vacations.push({ from: "", to: "", kind: "vac" });
  earnChanged(true);
  $("#erVacs").querySelector(`[data-i="${ui.earn.vacations.length - 1}"]`).focus();
});
$("#erAddExtra").addEventListener("click", () => {
  ui.earn.extra.push({ date: "" });
  earnChanged(true);
  $("#erExtra").querySelector(`[data-i="${ui.earn.extra.length - 1}"]`).focus();
});
/** Clicking a day off in the calendar marks it as worked, or unmarks it. */
const toggleWorkedDay = (cell) => {
  const d = cell?.dataset.date;
  if (!d) return;
  const i = ui.earn.extra.findIndex((x) => earnDate(x.date) === d);
  if (i >= 0) ui.earn.extra = ui.earn.extra.filter((x) => earnDate(x.date) !== d);
  else ui.earn.extra.push({ date: d });
  earnChanged(true);
  $(`#erCal [data-date="${d}"]`)?.focus();
};
$("#erCal").addEventListener("click", (e) => toggleWorkedDay(e.target.closest("[data-date]")));
$("#erCal").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  e.preventDefault();
  toggleWorkedDay(e.target.closest("[data-date]"));
});
/** Phones show one month of the calendar at a time. */
const stepMonth = (n) => {
  const m = ui.earn.month + n;
  if (m < 1 || m > 12) ui.earn.year += n;
  ui.earn.month = m < 1 ? 12 : m > 12 ? 1 : m;
  renderEarnings();
};
$("#calPrev").addEventListener("click", () => stepMonth(-1));
$("#calNext").addEventListener("click", () => stepMonth(1));
$("#erYear").addEventListener("change", (e) => { ui.earn.year = +e.target.value; renderEarnings(); });
$("#loadTimeOff").addEventListener("click", () => $("#fileVac").click());
$("#fileVac").addEventListener("change", (e) => readAnyFile(e.target, loadTimeOff));
$("#pastePay").addEventListener("click", openPasteDialog);
$("#pasteGo").addEventListener("click", readPastedPay);
$("#pasteCancel").addEventListener("click", () => $("#pasteDlg").close());
$("#pasteText").addEventListener("input", () => { $("#pasteBad").textContent = ""; });
$("#pasteText").addEventListener("paste", (e) => {
  const d = e.clipboardData;
  if (d && !d.getData("text") && d.files.length) $("#pasteBad").textContent = tr("pasteImage");
});
$("#importCancel").addEventListener("click", () => $("#importDlg").close());
$("#fileHol").addEventListener("change", (e) => readTextFile(e.target, (text, f) => {
  const h = parseHolidays(text);
  if (!h.years.size) return ["stBadHol", { f }];
  saveHolidays(h);
  calendarChanged();
  return ["stHolLoaded", { f, y: [...h.years].sort().join(", ") }];
}));
const calendarChanged = () => { loadCalendar(); renderEarnEditors(); renderEarnings(); };
$("#holReset").addEventListener("click", () => { store.del("sp.holidays"); calendarChanged(); });
$("#holFetch").addEventListener("click", refreshCalendars);
$("#holTemplate").addEventListener("click", () => downloadText(`holidays-${ui.earn.year}.csv`, holidayTemplate(ui.earn.year)));
$("#vacTemplate").addEventListener("click", () => downloadText("vacations.csv", vacationTemplate()));
document.querySelectorAll("[data-nav]").forEach((b) => b.addEventListener("click", () => showSection(b.dataset.nav)));
document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => showSection("earnings/" + b.dataset.view)));
// Links between sections. Some are rendered later, so listen on the page.
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-goto]");
  if (b) showSection(b.dataset.goto);
});
$("#exportData").addEventListener("click", exportData);
$("#importData").addEventListener("click", () => $("#fileImport").click());
$("#fileImport").addEventListener("change", (e) => {
  if ($("#welcome").open) $("#welcome").close();
  readTextFile(e.target, importData);
});
$("#welcomeImport").addEventListener("click", () => $("#fileImport").click());
$("#welcomeStart").addEventListener("click", () => { $("#welcome").close(); showSection("salary"); $("#salary").focus(); });
$("#welcomeSkip").addEventListener("click", () => $("#welcome").close());
$("#welcomeGoogle").addEventListener("click", () => { $("#welcome").close(); connectDrive(); });
$("#gdConnect").addEventListener("click", connectDrive);
$("#gdDisconnect").addEventListener("click", disconnectDrive);
$("#gdDelete").addEventListener("click", deleteDriveData);
$("#syncNow").addEventListener("click", syncNowClick);
$("#syncUseDrive").addEventListener("click", () => resolveSyncChoice(true));
$("#syncKeepLocal").addEventListener("click", () => resolveSyncChoice(false));
$("#appInstall").addEventListener("click", installApp);
window.addEventListener("hashchange", () => showSection(location.hash.slice(1)));
let resizeTimer;
window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { drawChart(); drawSalaryChart(); }, 100); });

loadData();
loadSal();
loadTax();
loadCalendar();
loadEarnings();
applyLang();
const startAt = initialSection();
showSection(startAt);
// Once loaded, the browser scrolls to the element whose id matches the address, and #salary is also a field's id
if (ANCHORS[OLD_SECTIONS[startAt] || startAt] || document.getElementById(ui.section)) {
  // A slow script can hold "load" back for a while; by then the user may be busy elsewhere
  let touched = false;
  for (const ev of ["pointerdown", "keydown", "wheel", "touchstart"]) addEventListener(ev, () => { touched = true; }, { once: true, passive: true });
  addEventListener("load", () => requestAnimationFrame(() => {
    if (touched) return;
    scrollTo(0, 0);
    showSection(startAt);
  }), { once: true });
}
store.del("sp.stats"); // left by the removed salary statistics
initPwa();
initSync();
refreshOnline(true);
askWelcome();
