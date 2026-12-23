// ---------- section navigation ----------
const SECTIONS = { forecast: "navForecast", salary: "navSalary", earnings: "navEarnings", settings: "navSettings" };
/** Views inside the earnings section, in tab order. */
const EARN_VIEWS = ["overview", "calendar", "plan"];
/** Second part of an address (#section/part) that scrolls to a card: element ids. */
const ANCHORS = { "salary/history": "salHistory", "settings/scheme": "scheme", "settings/holidays": "holidays" };
/** Addresses from older versions. */
const OLD_SECTIONS = { "salary-history": "salary/history" };

/** Open "section" or "section/part", e.g. "earnings/calendar" or "settings/scheme". */
function showSection(address) {
  address = OLD_SECTIONS[address] || address;
  let [id, part] = String(address).split("/");
  if (!Object.hasOwn(SECTIONS, id)) id = "forecast";
  const moved = ui.section !== id;
  ui.section = id;
  if (id === "earnings") {
    if (EARN_VIEWS.includes(part)) ui.earnView = part;
    else ui.earnView = ui.earnView || EARN_VIEWS[0];
  }
  document.querySelectorAll("[data-section]").forEach((s) => { s.hidden = s.dataset.section !== id; });
  document.querySelectorAll("[data-nav]").forEach((b) => {
    if (b.dataset.nav === id) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === ui.earnView));
  document.querySelectorAll("[data-in-view]").forEach((el) => { el.hidden = !el.dataset.inView.split(" ").includes(ui.earnView); });
  const title = $("#sectionTitle");
  title.dataset.t = SECTIONS[id];
  title.textContent = tr(SECTIONS[id]);
  const saved = id === "earnings" ? `${id}/${ui.earnView}` : id;
  if (location.hash.slice(1) !== saved) {
    try { history.replaceState(null, "", "#" + saved); } catch { location.hash = saved; } // some browsers restrict history on file://
  }
  store.set("sp.section", saved);
  // Charts drawn while hidden measure 0 px wide, so redraw them now that they are visible
  drawChart();
  drawSalaryChart();
  const anchor = ANCHORS[`${id}/${part}`];
  if (moved) restStatus(); // a message about the previous section makes no sense here
  if (anchor) document.getElementById(anchor).scrollIntoView();
  else if (moved) scrollTo(0, 0);
}

const initialSection = () => location.hash.slice(1) || store.get("sp.section") || "forecast";
