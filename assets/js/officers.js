/* ISO Officer Dashboard (officers/index.html). Officers sign in with Google, then see and manage every request, student
   and family in ISO's Google Sheet (students.js has the Students side). It talks only to ISO's request backend (backend/google-apps-script/Code.gs), which checks each
   sign-in with Google and lets in only the accounts on its officer list. Requests are kept in memory while the page
   is open: never saved on the computer, and cleared at sign-out or when the sign-in expires. */
(() => {
"use strict";
// never inside another site's frame, where a hidden page could trick an officer into clicking something
if (window.top !== window.self) { document.documentElement.textContent = ""; return; }

const D = window.MSTO || {};
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const ENDPOINT = String(D.endpoint || "").trim(), CLIENT = String(D.googleClientId || "").trim();
const STEPS = {booking: ["New", "Contacted", "Matched", "Done", "Cancelled"], message: ["New", "Contacted", "Done"], waitlist: ["New", "Contacted", "Done"]};
const KNOWN = STEPS.booking, CLOSED = ["Done", "Cancelled"]; // a request marked Done or Cancelled needs nothing more from us
const NEWER = "This needs the newest backend. An officer pastes the latest Code.gs into Apps Script and deploys a new version (see backend/README.md).";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const FIELDS = ["id", "kind", "received", "status", "name", "email", "session", "subject", "grade", "format", "day", "time", "guardian", "role", "message", "tutor", "notes", "updated", "updatedBy", "times", "emailed", "requested"];
const wide = matchMedia("(min-width: 1000px)");

// "google": the real sign-in. "emulator": backend/dev/emulator.js on this computer. "sample": made-up requests in this page only.
let mode = ENDPOINT && CLIENT && CLIENT !== "local-emulator" ? "google" : LOCAL && ENDPOINT && CLIENT === "local-emulator" ? "emulator" : "";
let token = "", tokenExp = 0, me = null, items = [], sheetUrl = "", sheetId = null, alerts = true, family = false, familyKnown = false, links = false, reminders = "", lastLoad = 0, loading = false, timers = [], sample = null;
const view = {kind: "all", status: "Open", q: ""};
let selected = null;
const drafts = {}; // what you've typed but not sent, per request, so a refresh never wipes it
const gone = new Set(); // what was deleted here, so a list that was already on its way doesn't bring it back
let side = "requests"; // the side of the board that's showing: "requests", or "students"
const CALLED = {booking: "booking", waitlist: "waitlist request", message: "message"};

/* ---------- small helpers ---------- */
// Elements are built from text nodes only: whatever a family typed into a form is shown as text, never run as code.
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false && kid !== "") el.append(kid instanceof Node ? kid : String(kid));
  return el;
}
function icon(name) {
  const ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), u = document.createElementNS(ns, "use");
  s.setAttribute("class", "ic"); s.setAttribute("aria-hidden", "true"); u.setAttribute("href", "#i-" + name); s.append(u);
  return s;
}
const fail = (code, message) => Object.assign(new Error(message), {code});
const cls = s => (KNOWN.includes(s) ? s : "Other");
const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const tight = s => s.replace(/[ \u202f](?=[AP]M)/g, "\u00a0"); // no "PM" alone on a line
const isoToday = () => { const [m, d, y] = new Date().toLocaleDateString("en-US", {timeZone: "America/Chicago"}).split("/"); return new Date(+y, m - 1, +d); }; // sessions are on Madison's days
const sentence = s => (/[.!?…]$/.test(s) ? s : s + "."); // "for Maya R." stays one period
const clip = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s; };
const initials = s => String(s || "").split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("") || "?";
const draft = id => (drafts[id] = drafts[id] || {});
const isBoard = () => !$("#board").hidden;

// always Madison's clock, like every other time here, wherever the officer is
function when(iso) {
  const d = new Date(iso);
  return isNaN(d) ? "" : tight(d.toLocaleString(undefined, {weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago"}));
}
function ago(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  const s = (Date.now() - d) / 1000;
  if (s < 60) return "Just now";
  if (s < 3600) return Math.floor(s / 60) + " min ago";
  if (s < 86400) return Math.floor(s / 3600) + " hr ago";
  const days = Math.round((startOfDay(new Date()) - startOfDay(d)) / 864e5);
  if (days <= 1) return "Yesterday";
  if (days < 7) return days + " days ago";
  return d.toLocaleDateString(undefined, {month: "short", day: "numeric"});
}
// the day a family asked for, from text like "Monday, December 21, 2026"
function dayOf(s) {
  const m = /(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), (\d{4})/.exec(s || "");
  return m ? new Date(+m[3], MONTHS.indexOf(m[1]), +m[2]) : null;
}
function shortDay(s) {
  const d = dayOf(s);
  return d ? d.toLocaleDateString(undefined, {weekday: "short", month: "short", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric"}) : s;
}
// a booking still waiting on us whose day is close, or already gone
function timing(it) {
  if (it.kind !== "booking" || !(it.status === "New" || it.status === "Contacted")) return "";
  const d = dayOf(it.day);
  if (!d) return "";
  const diff = Math.round((d - isoToday()) / 864e5);
  return diff < 0 ? "Past" : diff <= 3 ? "Soon" : "";
}
const flag = t => t && h("em", {class: "tflag f-" + t}, t);
const subline = it => (it.kind === "booking" ? [it.session, it.subject, it.grade] : it.kind === "waitlist" ? ["Waitlist", it.subject, it.grade] : ["Message", it.role]).filter(Boolean).join(" · ");
// Officer Notes lines look like "2026-12-16 16:40 · Oscar Kim · Called the family."
function notesOf(s) {
  return String(s || "").split("\n").map(l => l.trim()).filter(Boolean).map(l => {
    const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}) · (.+?) · (.+)$/.exec(l);
    if (!m) return {text: l};
    const st = /^Status: (.+)$/.exec(m[7]);
    return {at: new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]), by: m[6], text: m[7], status: st ? st[1] : "", tutor: /^Tutor(: | removed$)/.test(m[7])};
  });
}
// an email address on the page: too long for its line, it breaks after the @
const mailText = e => { const at = String(e).indexOf("@") + 1; return [String(e).slice(0, at), h("wbr"), String(e).slice(at)]; };
// an email address in a mailto: link, with nothing it could smuggle in (like a hidden cc)
const mailAddr = e => encodeURIComponent(e).replace(/%40/g, "@");
function replyLink(it) {
  const first = String((it.kind !== "message" && it.guardian) || it.name || "").split(/\s+/)[0] || "there";
  const subject = it.kind === "booking" ? "Your ISO " + (it.session || "tutoring").toLowerCase() + " request" : it.kind === "waitlist" ? "Your spot on ISO’s waitlist" : "Your message to ISO";
  const intro = it.kind === "booking"
    ? "Thanks for requesting " + (it.session === "Tutoring Session" ? "a tutoring session" : "an initial consultation") + " with ISO" + (it.day ? " on " + it.day + (it.time ? " at " + it.time : "") : "") + "."
    : it.kind === "waitlist" ? "Thanks for joining ISO’s waitlist" + (it.subject ? " for " + it.subject : "") + "."
    : "Thanks for your message to ISO.";
  return "mailto:" + mailAddr(it.email) + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent("Hi " + first + ",\n\n" + intro + "\n\n");
}
const safeSheet = u => (/^https:\/\/docs\.google\.com\//.test(String(u || "")) ? String(u) : "");
const sheetLink = it => (sheetUrl && sheetId != null && it.row ? sheetUrl.replace(/#.*$/, "") + "#gid=" + encodeURIComponent(sheetId) + "&range=A" + it.row : "");
// The Book and Contact forms put one choice on the first line, like "Main goal: Homework Help": it gets a row of its own
const CHOICE = /^(?:Main goal|Topic): ([^\n]{1,60})(?:\n+|$)/;
function tidy(raw) {
  const it = {};
  FIELDS.forEach(k => { it[k] = raw && raw[k] != null ? String(raw[k]) : ""; });
  it.kind = it.kind === "message" || it.kind === "waitlist" ? it.kind : "booking";
  it.row = Number(raw && raw.row) || 0;
  const c = CHOICE.exec(it.message);
  it.choice = c ? c[1] : "";
  if (c) it.message = it.message.slice(c[0].length);
  it.hay = [it.name, it.email, it.guardian, it.subject, it.session, it.grade, it.choice, it.format, it.day, it.time, it.role, it.message, it.times, it.tutor, it.notes, it.status, it.requested].join("\n").toLowerCase();
  return it;
}

let toastT = 0;
function toast(msg, bad) {
  const t = $("#toast");
  t.textContent = msg; t.classList.toggle("bad", !!bad); t.classList.add("on");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), bad ? 6500 : 3400);
}
function say(msg, tone) { const m = $("#gmsg"); m.textContent = msg || ""; m.className = "gmsg" + (tone ? " " + tone : ""); }

/* ---------- light / dark, shared with the rest of the site ---------- */
const dark = () => root.dataset.theme === "dark"; // daylight, unless someone has chosen the night
function syncTheme() {
  const btn = $("#themebtn"), d = dark();
  btn.setAttribute("aria-label", d ? "Switch to light mode" : "Switch to dark mode"); btn.setAttribute("aria-pressed", String(d));
  $('meta[name="theme-color"]').setAttribute("content", getComputedStyle(root).getPropertyValue("--lake").trim());
}
const melt = (kind, change, late) => window.MSTO_MELT ? window.MSTO_MELT(kind, change, late) : change(), soft = change => melt("swap", change), answered = change => melt("swap", change, true); // a click's change melts in, and so does what comes back (press.js)
$("#themebtn").addEventListener("click", () => melt("theme", () => {
  root.classList.add("theming"); root.dataset.theme = dark() ? "light" : "dark";
  try { localStorage.setItem("msto-theme", root.dataset.theme); } catch (_) {}
  syncTheme();
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theming")));
}));

/* ---------- signing in ---------- */
function gate() {
  if (mode === "google") return startGoogle();
  if (mode === "emulator") {
    $("#gbtn").append(h("button", {type: "button", class: "btn", onclick: testSignIn}, "Sign In as Test Officer"));
    say("Local emulator: this test sign-in works only on this computer.");
    return;
  }
  // not connected yet: say what's missing, and on this computer offer a preview with made-up requests
  const box = $("#gset");
  box.hidden = false;
  box.append(h("p", {}, !ENDPOINT
    ? "The dashboard needs ISO’s request backend and a Google sign-in. An officer can set up both by following backend/README.md."
    : "Almost there: the dashboard still needs the Google sign-in Client ID in assets/js/data.js. See backend/README.md."));
  if (LOCAL) box.append(h("p", {class: "gtry"}, "On this computer, you can try the dashboard first with made-up requests."),
    h("button", {type: "button", class: "btn", onclick: startSample}, "Preview With Sample Data"));
}

function startGoogle() {
  const wait = h("span", {class: "gwait"}, "Loading Google sign-in…"); // holds the button's place
  $("#gbtn").append(wait);
  const s = document.createElement("script");
  s.src = "https://accounts.google.com/gsi/client"; s.async = true;
  s.onload = () => {
    try {
      google.accounts.id.initialize({client_id: CLIENT, callback: onCredential, auto_select: true, cancel_on_tap_outside: true, context: "signin", itp_support: true, use_fedcm_for_prompt: true});
      googleButton();
      google.accounts.id.prompt();
    } catch (_) { wait.remove(); say("Google sign-in couldn’t start. Check the Client ID in assets/js/data.js.", "err"); }
  };
  s.onerror = () => { wait.remove(); say("Google sign-in couldn’t load. Check your connection, or anything that blocks it, then reload the page.", "err"); };
  document.head.append(s);
}
// Google draws its button at a fixed width: as wide as the card allows, up to 260 (200 is the least it takes)
let gwidth = 0, gtimer = 0;
const groom = () => Math.max(200, Math.min(260, $("#gbtn").parentElement.clientWidth || 260));
addEventListener("resize", () => { clearTimeout(gtimer); gtimer = setTimeout(() => { if (gwidth && !$("#gate").hidden && groom() !== gwidth) googleButton(); }, 250); });
function googleButton() {
  if (!(window.google && google.accounts && google.accounts.id)) return;
  const box = $("#gbtn");
  box.textContent = "";
  // like the site's own main buttons: white in dark mode, black in light mode
  google.accounts.id.renderButton(box, {type: "standard", theme: "outline", size: "large", shape: "pill", text: "signin_with", logo_alignment: "left", width: gwidth = groom()});
}
function claimsOf(t) {
  try {
    const s = String(t).split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0))));
  } catch (_) { return null; }
}
function onCredential(res) {
  const t = res && res.credential, c = claimsOf(t);
  if (!c || !c.exp) { say("Sign-in didn’t work. Please try again.", "err"); return; }
  token = t; tokenExp = Number(c.exp) * 1000;
  if (!me) me = {name: String(c.name || ""), email: String(c.email || "")};
  if (isBoard()) schedule(); // a fresh sign-in while you work: keep going, now with the new expiry
  load(true);
}
// The emulator's stand-in for Google accepts this made-up token. The real backend never would: Google didn't sign it.
function testSignIn() {
  const enc = o => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), now = Math.floor(Date.now() / 1000);
  onCredential({credential: enc({alg: "none", typ: "JWT"}) + "." + enc({iss: "https://accounts.google.com", aud: CLIENT, email: "officer@example.org", email_verified: true, name: "Test Officer", iat: now, exp: now + 3600}) + ".local"});
}
function startSample() {
  mode = "sample"; sample = makeSample();
  me = {name: (D.team && D.team[0] && D.team[0].name) || "Officer", email: ""};
  load(true);
}

/* ---------- talking to the backend ---------- */
async function api(action, fields = {}) {
  let data = null, answered = false;
  if (mode === "sample") { data = await sampleApi(action, fields); answered = true; }
  else {
    if (!token || Date.now() >= tokenExp) throw fail("signin", "Your sign-in expired. Please sign in again.");
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 25000);
    try {
      // a plain form post, like the site's own forms: browsers send it without a preflight, which Google Apps Script can't answer
      const res = await fetch(ENDPOINT, {method: "POST", body: new URLSearchParams({...fields, action, token}), signal: ctl.signal, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer"});
      answered = true;
      data = await res.json().catch(() => null);
    } catch (_) { /* offline, blocked or too slow */ }
    finally { clearTimeout(timer); }
  }
  if (!data) throw fail("network", answered ? "ISO’s backend answered with an error page. If this keeps happening, an officer may need to redeploy it (see backend/README.md)." : "Couldn’t reach ISO’s backend. Check your connection and try again.");
  if (!data.ok) throw fail(data.error || "server", data.message || (/\s/.test(String(data.error || "")) ? data.error : "Something went wrong on our side. Please try again."));
  return data;
}

async function load(signin) {
  if (loading) return;
  loading = true;
  $("#refresh").classList.add("spin");
  if (signin && !isBoard()) say(mode === "sample" ? "Loading sample requests…" : "Signing you in…");
  try {
    const data = await api("list");
    const before = new Set(items.map(i => i.id)), had = lastLoad > 0;
    items = (data.items || []).map(tidy).filter(i => !gone.has(i.id));
    sheetUrl = safeSheet(data.sheetUrl); sheetId = data.sheetId == null ? null : data.sheetId; alerts = data.alerts !== false;
    family = data.family === true; familyKnown = data.family !== undefined; links = data.links === true; reminders = String(data.reminders || "");
    takeHours(data.hours);
    takeTutors(data.tutorsWaiting);
    if (data.me && data.me.email) me = data.me;
    lastLoad = Date.now();
    const fresh = had ? items.filter(i => !before.has(i.id)) : [];
    if (isBoard()) render(fresh); else melt("page", () => { openBoard(); render(fresh); });
    if (fresh.length) toast(fresh.length === 1 ? "A new request just came in." : fresh.length + " new requests just came in.");
  } catch (err) {
    if (["signin", "denied", "setup"].includes(err.code)) handle(err, signin);
    else if (isBoard()) toast(err.message, true);
    else say(err.message, "err");
  } finally {
    loading = false;
    $("#refresh").classList.remove("spin");
  }
}
function handle(err, signin) {
  if (err.code === "signin") lock(signin && !isBoard() ? "Sign-in didn’t work. Please try again." : "Your sign-in expired. Sign in again to keep working.");
  else if (err.code === "denied") lock("That Google account isn’t on ISO’s officer list. Sign in with another account, or ask an officer to add yours.", true);
  else if (err.code === "setup") lock(err.message, true);
}
const react = err => (["signin", "denied", "setup"].includes(err.code) ? handle(err, false) : toast(err.message, true));

/* ---------- opening and closing the board ---------- */
function openBoard() {
  $("#gate").hidden = true; $("#board").hidden = false;
  $("#me").hidden = false; $("#refresh").hidden = false; $("#sync").hidden = false;
  $("#sampleflag").hidden = mode !== "sample"; root.classList.toggle("sample", mode === "sample");
  const name = (me && me.name) || "";
  $("#mename").textContent = name; $("#me").title = (me && me.email) || name;
  $("#avatar").textContent = initials(name || (me && me.email));
  say("");
  schedule();
  $("#main").focus({preventScroll: true});
  fetchTutors(); // their names, for assigning one
  $('#views [data-v="students"]').hidden = !students();
  if (students()) { S.pull(); if (location.hash === "#students") showSide("students"); }
}
// Back to the sign-in card, with every request, draft and timer cleared from the page.
function showGate(msg, tone) {
  clearTimers();
  items = []; selected = null; me = null; lastLoad = 0; sheetUrl = ""; sheetId = null;
  Object.keys(drafts).forEach(k => delete drafts[k]); gone.clear();
  closeDetail(false);
  showSide("requests"); S.clear();
  $("#list").textContent = ""; $("#tiles").textContent = ""; $("#lcount").textContent = "";
  const det = $("#detail"); det.textContent = ""; det.dataset.key = "";
  $("#q").value = ""; view.q = "";
  hours = null; hdraft = null; hconfirm = null; hmsg = null;
  if ($("#hours").open) $("#hours").close();
  svc = null; sfailed = ""; sconfirm = ""; smsg = null; sbusy = false; syear = null; stutor = ""; sform = {tutor: "", date: "", hours: "1", what: ""};
  if ($("#service").open) $("#service").close();
  tut = null; tfailed = ""; tbusy = ""; tmsg = null; tfilter = ""; takeTutors(0);
  if ($("#tutdlg").open) $("#tutdlg").close();
  family = false; familyKnown = false; links = false; reminders = "";
  closePop();
  $("#printout").textContent = "";
  $("#board").hidden = true; $("#gate").hidden = false;
  $("#me").hidden = true; $("#refresh").hidden = true; $("#sync").hidden = true; $("#sampleflag").hidden = true; root.classList.remove("sample");
  if (mode === "sample") { mode = ""; sample = null; }
  say(msg, tone);
  document.title = "Officer Dashboard – ISO";
  if (mode === "google") googleButton();
}
function lock(msg, forget) {
  token = ""; tokenExp = 0;
  if (forget && mode === "google" && window.google && google.accounts) google.accounts.id.disableAutoSelect();
  showGate(msg, "err");
}
function signOut() {
  const wasSample = mode === "sample";
  if (mode === "google" && window.google && google.accounts) google.accounts.id.disableAutoSelect();
  token = ""; tokenExp = 0;
  melt("page", () => showGate(wasSample ? "" : "You’re signed out, and the requests were cleared from this page.", wasSample ? "" : "ok"));
}
$("#signout").addEventListener("click", signOut);
$("#sampleexit").addEventListener("click", signOut);

function clearTimers() { timers.forEach(t => { clearTimeout(t); clearInterval(t); }); timers = []; }
function schedule() {
  clearTimers();
  timers.push(setInterval(syncLabel, 30000));
  if (mode === "sample") return;
  timers.push(setInterval(() => { if (document.visibilityState === "visible") again(); }, 120000));
  // Google sign-ins last about an hour. Two minutes before the end, ask Google for a fresh one (often without a click);
  // if none comes, the page locks itself and clears the requests.
  const left = tokenExp - Date.now();
  timers.push(setTimeout(() => { if (mode === "google" && window.google) try { google.accounts.id.prompt(); } catch (_) {} }, Math.max(0, left - 120000)));
  timers.push(setTimeout(() => { if (Date.now() >= tokenExp - 1000) lock("Your sign-in expired. Sign in again to keep working."); }, Math.max(0, left)));
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !isBoard() || mode === "sample") return;
  if (Date.now() >= tokenExp) lock("Your sign-in expired. Sign in again to keep working.");
  else if (Date.now() - lastLoad > 45000) again();
});
const again = all => { load(false); if (students() && (all || side === "students")) S.pull(); }; // the latest of what's showing
$("#refresh").addEventListener("click", () => again(true));
function syncLabel() {
  const el = $("#sync"), s = (Date.now() - lastLoad) / 1000;
  el.textContent = !lastLoad ? "" : mode === "sample" ? "Sample data" : s < 60 ? "Updated just now" : "Updated " + Math.floor(s / 60) + " min ago";
}

/* ---------- drawing ---------- */
const inStatus = (it, s) => (s === "Open" ? !CLOSED.includes(it.status) : it.status === s);
const inKind = it => view.kind === "all" || it.kind === view.kind;
const inSearch = it => { const q = view.q.trim().toLowerCase(); return !q || q.split(/\s+/).every(w => it.hay.includes(w)); };
const visible = () => items.filter(it => inKind(it) && inSearch(it) && inStatus(it, view.status));

// refilter: you changed the filters or the search, so a request they hide makes way for the first one they show.
// (After you change a request's status it stays open, even if it moves to another list, so you can add a note.)
function render(fresh = [], refilter = false) {
  if (!isBoard()) return;
  const vis = visible();
  // on wide screens a request is always open beside the list: the one you chose, or else the first
  if (wide.matches && (!items.some(i => i.id === selected) || (refilter && !vis.some(i => i.id === selected)))) selected = vis[0] ? vis[0].id : null;
  drawTiles(); drawList(vis, fresh); drawDetail(); drawAlerts(); drawHoursBtn(); drawNames(); drawClaims(); syncLabel();
  if (side === "students") S.draw();
  const n = items.filter(i => i.status === "New").length;
  document.title = (n ? "(" + n + ") " : "") + "Officer Dashboard – ISO";
}

function drawTiles() {
  const base = items.filter(it => inKind(it) && inSearch(it)), names = ["Open"].concat(STEPS[view.kind] || STEPS.booking);
  if (!names.includes(view.status)) view.status = "Open";
  $("#tiles").replaceChildren(...names.map(s => {
    const n = base.filter(it => inStatus(it, s)).length;
    return h("button", {type: "button", class: "tile s-" + s, "data-s": s, "aria-pressed": String(view.status === s), "aria-label": (s === "Open" ? "Open, not done yet" : s) + ": " + n},
      h("span", {class: "tn"}, String(n)), h("small", {}, s));
  }));
}

// "7 requests still open", "1 booking marked New", "2 open requests match “chem”", "1 Matched booking matches “maya”"
function countLabel(n) {
  const noun = (view.kind === "all" ? "request" : view.kind === "waitlist" ? "waitlist request" : view.kind) + (n === 1 ? "" : "s"), q = view.q.trim();
  if (q) return n + " " + (view.status === "Open" ? "open" : view.status) + " " + noun + " " + (n === 1 ? "matches" : "match") + " “" + clip(q, 40) + "”";
  return n + " " + noun + (view.status === "Open" ? " still open" : " marked " + view.status);
}
function emptyLabel() {
  if (!items.length) return "No requests yet. New bookings, waitlist requests and messages from the website will show up here.";
  if (view.q.trim()) return "Nothing matches your search.";
  if (view.status === "Open") return "Everything’s done. Nice work!";
  return "Nothing is marked " + view.status + " right now.";
}
function drawList(vis, fresh) {
  const ul = $("#list"), focusId = ul.contains(document.activeElement) ? document.activeElement.getAttribute("data-id") : null, isFresh = new Set(fresh.map(i => i.id));
  $("#lcount").textContent = countLabel(vis.length);
  ul.replaceChildren(...(vis.length ? vis.map(it => h("li", {}, itemButton(it, isFresh.has(it.id)))) : [h("li", {class: "empty"}, emptyLabel())]));
  if (focusId) { const b = ul.querySelector('[data-id="' + CSS.escape(focusId) + '"]'); if (b) b.focus({preventScroll: true}); }
}
function itemButton(it, fresh) {
  const t = timing(it);
  return h("button", {type: "button", class: "item s-" + cls(it.status) + (fresh ? " fresh" : ""), "data-id": it.id, "aria-current": it.id === selected ? "true" : null},
    h("span", {class: "idot", "aria-hidden": "true"}),
    h("span", {class: "imain"},
      h("span", {class: "iname"}, it.name || "No Name Given"),
      h("span", {class: "isub"}, subline(it)),
      h("span", {class: "imeta"}, it.kind === "booking" ? [it.day ? "Requested " + shortDay(it.day) + (it.time ? " at " + tight(it.time) : "") : "No day chosen", flag(t)]
        : it.kind === "waitlist" ? (it.times ? "Times that work: " + clip(it.times, 120) : "Any open time works") : clip([it.choice, it.message].filter(Boolean).join(": "), 120))),
    h("span", {class: "iside"}, h("span", {class: "ipill"}, it.status || "New"), h("time", {datetime: it.received, title: when(it.received)}, ago(it.received))));
}

function row(label, value) { return h("div", {}, h("dt", {}, label), h("dd", {}, value)); }
const none = t => h("span", {class: "none"}, t);
const focusOn = f => { const el = $('#detail [data-f="' + CSS.escape(f) + '"]'); if (el) el.focus({preventScroll: true}); };
// "Confirmation (2026-12-17 12:15); Reminder for 2026-12-19 (2026-12-18 16:05)": what we emailed the family, and when
function emailsOf(s) {
  return String(s || "").split(/;\s*/).map(x => x.trim()).filter(Boolean).map(x => {
    const m = /^(.+?) \((\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})\)$/.exec(x);
    const label = (m ? m[1] : x).replace(/\b(\d{4})-(\d{2})-(\d{2})\b/, (_, y, mo, d) => new Date(+y, mo - 1, +d).toLocaleDateString(undefined, {weekday: "short", month: "short", day: "numeric"}));
    return {label, at: m ? new Date(+m[2], m[3] - 1, +m[4], +m[5], +m[6]) : null};
  });
}
// a booking whose day hasn't passed: cancelling it emails the family (when family emails are on)
const ahead = it => { const d = dayOf(it.day); return !!d && d >= isoToday(); };
function drawDetail(force) {
  const box = $("#detail"), it = items.find(i => i.id === selected) || null, dr = it ? drafts[it.id] : null, kid = it && students() ? S.studentOf(it.id) : null;
  const key = it ? JSON.stringify(it) + sheetUrl + hoursKey() + family + (kid ? kid.id + JSON.stringify(kid.now) : "") + JSON.stringify(dr ? [dr.move, dr.cancel, dr.del] : null) : "none:" + items.length;
  if (!force && box.dataset.key === key) return; // nothing changed: leave it alone, so whatever you're typing stays put
  const focusF = box.contains(document.activeElement) ? document.activeElement.getAttribute("data-f") : null;
  box.dataset.key = key;
  box.className = "detail" + (it ? " s-" + cls(it.status) : "");
  if (!it) {
    box.removeAttribute("aria-labelledby");
    box.replaceChildren(h("div", {class: "dempty"}, h("p", {}, items.length ? "Choose a request to see everything about it." : "Requests will show up here as they come in.")));
    return;
  }
  const booking = it.kind === "booking", wl = it.kind === "waitlist", fam = booking || wl, live = booking && !CLOSED.includes(it.status);
  const t = timing(it), d = draft(it.id), free = live && t !== "Past" ? freeAt(it) : null;

  const steps = h("div", {class: "dsteps", role: "group", "aria-label": "Status"}, STEPS[it.kind].map(s =>
    h("button", {type: "button", class: "step s-" + s, "data-f": "st-" + s, "aria-pressed": String(it.status === s), onclick: () => pickStatus(it.id, s)}, s)));
  const confirm = d.cancel && it.status !== "Cancelled" ? h("div", {class: "dconfirm", role: "group", "aria-label": "Cancel this booking"},
    h("p", {}, "Cancel this booking? We’ll email the family to let them know."),
    h("button", {type: "button", class: "btn sm", "data-f": "cyes", onclick: () => { delete draft(it.id).cancel; setStatus(it.id, "Cancelled"); focusOn("st-Cancelled"); }}, "Cancel Booking"),
    h("button", {type: "button", class: "btn ghost sm", "data-f": "cno", onclick: () => soft(() => { delete draft(it.id).cancel; drawDetail(true); focusOn("st-Cancelled"); })}, "Keep It")) : null;

  const erase = d.del ? h("div", {class: "dconfirm", role: "group", "aria-label": "Delete this " + CALLED[it.kind]},
    h("p", {}, "Delete this " + CALLED[it.kind] + " for good? " + (live && ahead(it) ? "The family won’t hear about it. " + (family && it.email ? "To let them know, mark it Cancelled first." : "Let them know yourself if they’re still coming.")
      : booking && it.status === "Done" && it.tutor && dayOf(it.day) ? it.tutor + "’s time for this session leaves Service Hours too." : "It leaves the Google Sheet too.")),
    h("button", {type: "button", class: "btn sm" + (d.del.busy ? " busy" : ""), "data-f": "dyes", "aria-busy": d.del.busy ? "true" : null, onclick: () => doDelete(it.id)}, d.del.busy ? "Deleting…" : "Delete"),
    h("button", {type: "button", class: "btn ghost sm", "data-f": "dno", onclick: () => { if (!pending.has(it.id)) soft(() => { delete draft(it.id).del; drawDetail(true); focusOn("del"); }); }}, "Keep It"),
    d.del.err ? h("p", {class: "dhint err", role: "alert"}, d.del.err) : null) : null;

  const sent = emailsOf(it.emailed);
  const contact = h("section", {class: fam ? "dcard" : "dcard full"}, h("h3", {}, "Contact"),
    h("dl", {},
      row("Email", it.email ? [h("a", {href: "mailto:" + mailAddr(it.email)}, mailText(it.email)), h("button", {type: "button", class: "mini", "data-f": "copy", onclick: () => copy(it.email)}, icon("copy"), "Copy")] : none("Not Given")),
      fam ? row("Parent or Guardian", it.guardian || none("Not Given")) : row("I Am a…", it.role || none("Not Given")),
      !fam && it.choice ? row("Topic", it.choice) : null,
      sent.length ? row("Emails Sent", h("ul", {class: "dmails"}, sent.map(e => h("li", {}, e.label,
        e.at ? h("span", {}, " · " + tight(e.at.toLocaleString(undefined, {month: "short", day: "numeric", hour: "numeric", minute: "2-digit"}))) : null)))) : null),
    h("div", {class: "dacts"}, it.email && h("a", {class: "btn sm", href: replyLink(it)}, "Reply by Email"),
      kid && h("button", {type: "button", class: "btn ghost sm", "data-f": "kid", onclick: () => goSide("students", () => S.open(kid.id))}, "Open " + firstWord(kid.name) + "’s Page")));

  const request = fam && h("section", {class: "dcard"}, h("h3", {}, wl ? "Waitlist" : "Request"),
    h("dl", {},
      row("Session", it.session || none("Not Given")),
      row("Subject", it.subject || none(it.session === "Initial Consultation" ? "Open" : "Not Chosen")),
      row("Grade", it.grade || none("Not Given")),
      it.choice ? row("Main Goal", it.choice) : null,
      row("Format", it.format || none("Not Given")),
      booking && row("When", it.day ? [it.day + (it.time ? " at " + it.time : ""), flag(t),
        live && !d.move ? h("button", {type: "button", class: "mini", "data-f": "move", onclick: () => openMove(it.id)}, icon("cal"), "Move") : null] : none("Not Chosen")),
      wl && row("Times That Work", it.times || none("Any open time")),
      row("Requested Tutor", it.requested ? asked(it.requested) : none("Any Tutor")),
      free && row("Officers Free", free.length ? free.join(", ") : none("No officer has these hours"))),
    live && d.move ? moveForm(it, d.move) : null);

  const theirs = h("section", {class: "dcard full"}, h("h3", {}, fam ? "Their Notes" : "Message"),
    it.message ? h("p", {class: "dtext"}, it.message) : h("p", {class: "none"}, fam ? "They didn’t add any notes." : "No message."));

  let tutor = null;
  if (booking) {
    // the tutor they're matched with, one press away. For this subject first, if they have a few
    const theirs2 = live && kid && !it.tutor ? kid.now.slice().sort((a, b) => b.subjects.includes(it.subject) - a.subjects.includes(it.subject)).slice(0, 2) : [];
    const input = h("input", {type: "text", list: "tutorlist", maxlength: "80", placeholder: it.requested ? "They asked for " + asked(it.requested) : "Tutor’s name", autocomplete: "off", "data-f": "tutor", "aria-label": "Tutor’s name"});
    input.value = d.tutor != null ? d.tutor : it.tutor;
    input.addEventListener("input", () => { draft(it.id).tutor = input.value; });
    tutor = h("section", {class: "dcard"}, h("h3", {}, "Tutor"),
      h("form", {class: "drow", onsubmit: e => { e.preventDefault(); setTutor(it.id, input.value); }}, input, h("button", {type: "submit", class: "btn sm", "data-f": "assign"}, it.tutor ? "Save" : "Assign")),
      theirs2.length ? h("div", {class: "dacts"}, theirs2.map(m => h("button", {type: "button", class: "mini", "data-f": "own-" + m.id, onclick: () => setTutor(it.id, m.name)}, icon("plus"), m.name + ", " + firstWord(kid.name) + "’s Tutor"))) : null,
      h("p", {class: "dhint"}, it.tutor ? "To remove the tutor, clear the name and save." : "Pick one of your tutors, or type a name."));
  }

  const log = notesOf(it.notes), area = h("textarea", {rows: "2", maxlength: "1000", placeholder: "Add a note for the other officers", "data-f": "note", "aria-label": "New note"});
  area.value = d.note || "";
  area.addEventListener("input", () => { draft(it.id).note = area.value; });
  const form = h("form", {class: "dnote", onsubmit: e => { e.preventDefault(); addNote(it.id, area, form); }}, area,
    h("div", {class: "dnrow"}, h("span", {class: "dhint"}, "Notes are signed with your name and the time."), h("button", {type: "submit", class: "btn sm", "data-f": "addnote"}, "Add Note")));
  area.addEventListener("keydown", e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); form.requestSubmit(); } });
  const notes = h("section", {class: "dcard full"}, h("h3", {}, "Officer Notes", log.length ? h("span", {class: "count"}, String(log.length)) : null),
    log.length
      ? h("ol", {class: "log"}, log.map(n => h("li", {class: n.status ? "ev s-" + cls(n.status) : n.tutor ? "tu" : null},
        n.at && h("span", {class: "lby"}, n.by + " · " + tight(n.at.toLocaleString(undefined, {month: "short", day: "numeric", hour: "numeric", minute: "2-digit"}))), h("span", {class: "lt"}, n.text))))
      : h("p", {class: "none"}, "No notes yet. Notes and status changes show up here, so every officer knows what’s happened."),
    form);

  const link = sheetLink(it);
  const foot = h("p", {class: "dfoot"},
    h("span", {}, it.updatedBy ? "Last updated by " + it.updatedBy + (it.updated ? ", " + when(it.updated) : "") + "." : "Not updated yet."),
    link && h("a", {href: link, target: "_blank", rel: "noopener"}, "Open in Google Sheet"));

  box.setAttribute("aria-labelledby", "d-name");
  box.replaceChildren(...[
    h("div", {class: "dtop"},
      h("button", {type: "button", class: "dback", "data-f": "back", onclick: () => closeDetail(true)}, icon("back"), "All Requests"),
      h("p", {class: "dmeta"}, h("b", {}, booking ? "Booking" : wl ? "Waitlist" : "Message"), " ", h("time", {datetime: it.received}, "Received " + when(it.received))),
      h("button", {type: "button", class: "ddel", "data-f": "del", "aria-label": "Delete this " + CALLED[it.kind], onclick: () => askDelete(it.id)}, icon("trash"), "Delete")),
    erase,
    h("h2", {class: "dname", id: "d-name"}, it.name || "No Name Given"),
    h("p", {class: "dsub"}, subline(it)),
    steps, confirm,
    h("div", {class: "dgrid"}, contact, request, theirs, tutor, notes),
    foot].filter(Boolean));
  if (focusF) { const el = box.querySelector('[data-f="' + CSS.escape(focusF) + '"]'); if (el) el.focus({preventScroll: true}); }
}
function pickStatus(id, s) {
  const it = items.find(x => x.id === id);
  if (!it) return;
  // cancelling a booking that's still ahead emails the family, so it asks first
  if (s === "Cancelled" && it.kind === "booking" && it.status !== "Cancelled" && family && it.email && ahead(it)) return soft(() => { delete draft(id).del; draft(id).cancel = true; drawDetail(true); focusOn("cyes"); });
  delete draft(id).cancel; delete draft(id).del;
  setStatus(id, s);
}

/* ---------- deleting a request for good ---------- */
// It asks once, right under the button, with Keep It ready to press. Deleting never emails anyone.
function askDelete(id) {
  if (pending.has(id)) return;
  soft(() => { const d = draft(id); delete d.cancel; d.del = {busy: false, err: ""}; drawDetail(true); focusOn("dno"); });
}
async function doDelete(id) {
  const it = items.find(x => x.id === id), del = draft(id).del;
  if (!it || !del || del.busy || pending.has(id)) return;
  let there = true;
  del.busy = true; del.err = ""; pending.add(id); drawDetail(true);
  try { await api("delete", {id}); } catch (err) {
    if (err.code === "missing") there = false; // another officer got there first, so it's gone either way
    else {
      pending.delete(id); del.busy = false;
      if (["signin", "denied", "setup"].includes(err.code)) return handle(err, false);
      del.err = err.code === "unknown" ? NEWER : err.message;
      drawDetail(true);
      return;
    }
  }
  const vis = visible(), i = vis.findIndex(x => x.id === id), next = i < 0 ? null : vis[i + 1] || vis[i - 1] || null, open = selected === id;
  pending.delete(id); gone.add(id); delete drafts[id];
  items = items.filter(x => x.id !== id);
  items.forEach(x => { if (there && x.row > it.row) x.row--; }); // in the Sheet, everything under it moved up one
  if (svc) svc.sessions = svc.sessions.filter(x => x.id !== id);
  if (students()) S.pull();
  toast(there ? "Deleted " + (it.name ? it.name + "’s " : "the ") + CALLED[it.kind] + "." : "Another officer already deleted it.");
  if (!open) return answered(render); // you've opened another one since
  if (wide.matches) return answered(() => { selected = next && next.id; render(); $("#detail").scrollTop = 0; $("#detail").focus({preventScroll: true}); });
  // on a phone, it slides away and you're back at the list, without it. The list is redrawn under it first, so nothing holds up the slide
  const box = $("#detail");
  selected = null; box.dataset.key = "none:" + items.length;
  render();
  requestAnimationFrame(() => setTimeout(() => {
    if (selected) return; // you've opened another one since
    selected = next && next.id;
    closeDetail(true);
    setTimeout(() => { if (!$("#board").classList.contains("open")) { box.textContent = ""; box.dataset.key = ""; } }, 400);
  }));
}

/* ---------- moving a booking to another day or time ---------- */
// The times offered are the ones open on the Book page, with this booking's own time left free. Before any officer
// has set hours, any half hour from 6:00 AM on can be chosen.
function openMove(id) {
  draft(id).move = {date: "", time: "", times: null, configured: true, loading: false, busy: false, err: ""};
  soft(() => { drawDetail(true); focusOn("mdate"); });
}
function closeMove(id) { soft(() => { delete draft(id).move; drawDetail(true); focusOn("move"); }); }
function anyTimes() { const out = []; for (let t = FIRST; t + sessionLen() <= LAST; t += STEP) out.push(clock(t)); return out; }
function moveForm(it, mv) {
  const date = h("input", {type: "date", min: ymd(new Date()), max: ymd(new Date(Date.now() + 365 * 864e5)), value: mv.date, "data-f": "mdate", "aria-label": "New day"});
  date.addEventListener("change", () => pickMoveDate(it.id, date.value));
  const ts = mv.times || [];
  const sel = h("select", {"data-f": "mtime", "aria-label": "New time", disabled: mv.loading || !ts.length ? true : null},
    h("option", {value: ""}, mv.loading ? "Checking open times…" : !mv.date ? "Choose a day first" : ts.length ? "Choose a time" : "No open times that day"),
    ts.map(x => h("option", {value: x}, x)));
  sel.value = ts.includes(mv.time) ? mv.time : "";
  sel.addEventListener("change", () => { mv.time = sel.value; if (mv.err) { mv.err = ""; drawDetail(true); } });
  const note = mv.err ? mv.err
    : (mv.date && !mv.loading && mv.configured === false ? "No officer has set hours yet, so any time can be chosen. " : "")
      + (family && it.email ? "We’ll email the family the new time." : "Family emails are off, so let the family know yourself.");
  return h("form", {class: "dmove", novalidate: true, onsubmit: e => { e.preventDefault(); doMove(it.id); }},
    h("p", {class: "dmt"}, "Move to Another Time"),
    h("div", {class: "dmrow"}, date, sel),
    h("div", {class: "dmrow"},
      h("button", {type: "submit", class: "btn sm" + (mv.busy ? " busy" : ""), "data-f": "mgo", "aria-busy": mv.busy ? "true" : null}, mv.busy ? "Moving…" : "Move Booking"),
      h("button", {type: "button", class: "btn ghost sm", "data-f": "mx", onclick: () => closeMove(it.id)}, "Never Mind")),
    h("p", {class: "dhint" + (mv.err ? " err" : ""), role: mv.err ? "alert" : null}, note));
}
async function pickMoveDate(id, v) {
  const mv = draft(id).move;
  if (!mv) return;
  const ask = {}; // only the answer for the latest day counts
  Object.assign(mv, {date: v, time: "", times: null, err: "", loading: !!v, ask});
  drawDetail(true);
  if (!v) return;
  try {
    const r = await api("openTimes", {id, date: v});
    if (mv.ask !== ask) return;
    mv.configured = r.configured !== false;
    mv.times = mv.configured ? r.times || [] : anyTimes();
  } catch (err) {
    if (mv.ask !== ask) return;
    if (["signin", "denied", "setup"].includes(err.code)) { handle(err, false); return; }
    mv.err = err.code === "unknown" ? NEWER : err.message;
    mv.times = [];
  }
  mv.loading = false;
  if (draft(id).move === mv) drawDetail(true);
}
async function doMove(id) {
  const it = items.find(x => x.id === id), mv = draft(id).move;
  if (!it || !mv || mv.busy || mv.loading || pending.has(id)) return;
  if (!mv.date || !mv.time) {
    mv.err = mv.date ? "Choose the new time." : "Choose the new day.";
    drawDetail(true); focusOn(mv.date ? "mtime" : "mdate");
    return;
  }
  const mailed = it.emailed;
  let taken = "";
  mv.busy = true; mv.err = ""; pending.add(id); drawDetail(true);
  try {
    const r = await api("move", {id, date: mv.date, time: mv.time});
    const fresh = tidy(r.item);
    swap(fresh);
    delete draft(id).move;
    toast("Moved to " + shortDay(fresh.day) + " at " + fresh.time + "." + (fresh.emailed !== mailed ? " We emailed the family the new time." : ""));
  } catch (err) {
    mv.busy = false;
    if (["signin", "denied", "setup"].includes(err.code)) { pending.delete(id); handle(err, false); return; }
    if (err.code === "taken") taken = err.message;
    else mv.err = err.code === "unknown" ? NEWER : err.message;
  }
  pending.delete(id);
  if (!taken) return answered(() => { render(); focusOn(draft(id).move ? "mgo" : "move"); });
  // someone took that time first: show what's open now
  render();
  await pickMoveDate(id, mv.date);
  if (draft(id).move === mv) { mv.err = taken; drawDetail(true); }
  focusOn(mv.times && mv.times.length ? "mtime" : "mdate");
}

/* ---------- Emails: alerts to ISO, and emails to families ---------- */
const pop = $("#emails"), canPop = typeof pop.showPopover === "function", ebusy = {alerts: false, family: false};
const popOpen = () => (canPop ? pop.matches(":popover-open") : !pop.hidden);
function closePop() { if (!popOpen()) return; if (canPop) pop.hidePopover(); else pop.hidden = true; }
function drawAlerts() {
  const v = $("#alertsv");
  v.textContent = alerts && family ? "On" : alerts ? "Alerts Only" : family ? "Families Only" : "Off";
  v.className = alerts || family ? "" : "off";
  $("#em-alerts").checked = alerts;
  const fs = $("#em-family");
  fs.checked = family; fs.disabled = !familyKnown;
  const lines = [];
  if (!familyKnown) lines.push("Emails to families need the newest backend. An officer pastes the latest Code.gs into Apps Script and deploys a new version (see backend/README.md).");
  else if (family) {
    lines.push(links ? "Their emails have links to move or cancel." : "Links to move or cancel start once the site is online and SITE_URL is set (see backend/README.md). Until then, families reply to the email.");
    const ran = reminders ? new Date(reminders) : null;
    lines.push(!ran || isNaN(ran) ? "Day-before reminders start once the daily trigger is added in Apps Script (see backend/README.md)."
      : Date.now() - ran < 30 * 36e5 ? "Day-before reminders are running. Last check: " + when(reminders) + "."
      : "Day-before reminders haven’t run since " + when(reminders) + ". Check the daily trigger in Apps Script.");
  }
  $("#em-state").replaceChildren(...lines.map(x => h("p", {}, x)));
  placePop();
}
// the box opens under its button (or above it, near the bottom of the window)
function placePop() {
  if (!popOpen()) return;
  const r = $("#alerts").getBoundingClientRect(), w = pop.offsetWidth, ph = pop.offsetHeight;
  let top = r.bottom + 8;
  if (top + ph > innerHeight - 12 && r.top - 8 - ph >= 12) top = r.top - 8 - ph;
  pop.style.left = Math.max(12, Math.min(r.right - w, innerWidth - w - 12)) + "px";
  pop.style.top = Math.max(12, top) + "px";
}
if (canPop) pop.addEventListener("toggle", e => { if (e.newState === "open") drawAlerts(); });
else {
  pop.hidden = true;
  $("#alerts").addEventListener("click", () => { pop.hidden = !pop.hidden; if (!pop.hidden) drawAlerts(); });
}
addEventListener("resize", placePop);
addEventListener("scroll", placePop, {passive: true});
async function setEmails(which, input) {
  if (ebusy[which]) { input.checked = which === "alerts" ? alerts : family; return; }
  ebusy[which] = true;
  try {
    const r = await api(which, {on: input.checked ? "on" : "off"});
    if (which === "alerts") alerts = r.alerts !== false; else family = r.family === true;
    toast(which === "alerts"
      ? (alerts ? "Alerts are on. New requests are emailed to ISO as well as listed here." : "Alerts are off. New requests show up only here.")
      : (family ? "Emails to families are on." : "Emails to families are off. Families won’t get confirmations or reminders until they’re back on."));
  } catch (err) { react(err); }
  finally { ebusy[which] = false; drawAlerts(); render(); }
}
$("#em-alerts").addEventListener("change", e => setEmails("alerts", e.target));
$("#em-family").addEventListener("change", e => setEmails("family", e.target));
// the names to pick from when assigning a tutor or adding their hours: tutors with a card, and anyone already assigned
function drawNames() {
  const names = new Set();
  [].concat(D.leads || [], D.tutors || [], tut ? tut.list.filter(t => t.status !== "Hidden") : []).forEach(p => { if (p && p.name) names.add(p.name); });
  items.forEach(it => { if (it.tutor) names.add(it.tutor); });
  if (svc) svc.entries.forEach(e => { if (e.tutor) names.add(e.tutor); });
  $("#tutorlist").replaceChildren(...[...names].sort((a, b) => a.localeCompare(b)).map(n => h("option", {value: n})));
}

/* ---------- choosing a request ---------- */
function select(id) {
  selected = id;
  $$("#list .item").forEach(b => (b.dataset.id === id ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")));
  drawDetail();
  if (!wide.matches) {
    slide();
    $("#detail").scrollTop = 0;
    $("#detail").focus({preventScroll: true});
  }
}
// on a phone, what you choose slides in over its list, and the back button slides it away again
const setOpen = on => { $("#board").classList.toggle("open", on); root.classList.toggle("dopen", on); };
function slide() { if (!$("#board").classList.contains("open")) { setOpen(true); history.pushState({isoDetail: true}, ""); } }
function closeDetail(byButton) {
  if (!$("#board").classList.contains("open")) return;
  setOpen(false);
  // opened from the other side of the board, it leaves its place in the list: the back button still goes to where you came from
  if (byButton && history.state && history.state.isoDetail) { if (history.state.jumped) history.replaceState(null, ""); else history.back(); }
  if (side === "students") return S.focusList();
  const b = selected && $('#list [data-id="' + CSS.escape(selected) + '"]');
  if (b) b.focus({preventScroll: true});
}
window.addEventListener("popstate", e => {
  const to = students() && location.hash === "#students" ? "students" : "requests", open = !wide.matches && !!(history.state && history.state.isoDetail);
  if (!isBoard() || (to === side && !open)) return closeDetail(false);
  const change = () => { setOpen(open); if (to !== side) showSide(to); };
  if (e.hasUAVisualTransition) change(); else soft(change);
});

/* ---------- the two sides of the board: Requests, and Students ---------- */
const students = () => (mode === "sample" ? null : S); // the made-up preview has no students
const firstWord = s => String(s || "").trim().split(/\s+/)[0] || "Their";
function showSide(v) {
  const st = v === "students";
  side = v;
  ["#kinds", "#tiles", "#qbox", "#reqside"].forEach(x => { $(x).hidden = st; });
  ["#sttiles", "#stqbox", "#stside"].forEach(x => { $(x).hidden = !st; });
  $$("#views button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
  if (st) { S.draw(); if (S.stale()) S.pull(); }
}
// then: what to open there, when it's a way from a request to its student, or back
function goSide(v, then) {
  history.pushState(then && !wide.matches ? {isoDetail: true, jumped: true} : null, "", location.pathname + location.search + (v === "students" ? "#students" : ""));
  soft(() => { showSide(v); if (then) then(); if (wide.matches || !then) window.scrollTo({top: 0, behavior: "instant"}); });
}
$("#views").addEventListener("click", e => { const b = e.target.closest("button"); if (b && b.dataset.v !== side) goSide(b.dataset.v); });
$(".skip").addEventListener("click", e => { e.preventDefault(); $("#main").focus(); }); // the address says which side is open, so it keeps out of that
function openRequest(id) {
  const it = items.find(x => x.id === id);
  if (!it) return;
  goSide("requests", () => {
    view.kind = "all"; view.q = $("#q").value = ""; view.status = inStatus(it, "Open") ? "Open" : it.status;
    $$("#kinds .chip").forEach(c => c.setAttribute("aria-pressed", String(c.dataset.k === "all")));
    selected = id; render();
    $("#detail").scrollTop = 0; $("#detail").focus({preventScroll: true});
  });
}
wide.addEventListener("change", () => { if (wide.matches) closeDetail(false); render(); });
$("#list").addEventListener("click", e => {
  const b = e.target.closest(".item"); if (!b) return;
  if (wide.matches) soft(() => select(b.dataset.id)); else select(b.dataset.id); // on a phone it slides in instead
});
$("#list").addEventListener("keydown", e => {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const all = $$("#list .item"), i = all.indexOf(document.activeElement);
  if (i < 0) return;
  e.preventDefault();
  const next = all[Math.max(0, Math.min(all.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
  next.focus();
  if (wide.matches) select(next.dataset.id);
});
$("#tiles").addEventListener("click", e => { const b = e.target.closest(".tile"); if (b && b.dataset.s !== view.status) soft(() => { view.status = b.dataset.s; render([], true); $("#tiles [aria-pressed=true]").focus({preventScroll: true}); }); });
$("#kinds").addEventListener("click", e => {
  const b = e.target.closest(".chip");
  if (!b || b.dataset.k === view.kind) return;
  soft(() => {
    view.kind = b.dataset.k;
    $$("#kinds .chip").forEach(c => c.setAttribute("aria-pressed", String(c === b)));
    render([], true);
  });
});
let qT = 0;
$("#q").addEventListener("input", e => { clearTimeout(qT); qT = setTimeout(() => { view.q = e.target.value; render([], true); }, 90); });
$("#q").addEventListener("keydown", e => { if (e.key === "Escape" && e.target.value) { e.stopPropagation(); clearTimeout(qT); e.target.value = ""; view.q = ""; render([], true); } });
document.addEventListener("keydown", e => {
  if ($("#hours").open || $("#service").open || $("#tutdlg").open || $("#write").open || popOpen()) return; // the dialogs and the Emails box handle their own keys
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
  if (e.key === "/" && isBoard() && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); $(side === "students" ? "#stq" : "#q").focus(); }
  else if (e.key === "Escape" && $("#board").classList.contains("open")) closeDetail(true);
});

/* ---------- changing a request ---------- */
const pending = new Set();
function swap(fresh) { const i = items.findIndex(x => x.id === fresh.id); if (i >= 0) items[i] = fresh; }
async function change(id, fields) {
  const data = await api("update", {id, ...fields});
  const fresh = tidy(data.item);
  swap(fresh);
  return fresh;
}
// Status and tutor show the change at once, and go back if the backend says no.
async function setStatus(id, s) {
  const it = items.find(x => x.id === id);
  if (!it || it.status === s || pending.has(id)) return;
  const old = it.status, mailed = it.emailed;
  pending.add(id); it.status = s; soft(render);
  try {
    const fresh = await change(id, {status: s});
    // if it no longer fits the list you're looking at, say where it went
    toast("Marked " + s + "." + (fresh.emailed !== mailed ? " We emailed the family to let them know." : "") + (inStatus({status: s}, view.status) ? "" : " It’s listed under " + s + " now."));
  } catch (err) {
    const cur = items.find(x => x.id === id);
    if (cur) cur.status = old;
    react(err);
  } finally { pending.delete(id); answered(render); }
}
async function setTutor(id, raw) {
  const it = items.find(x => x.id === id), name = String(raw || "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!it || pending.has(id)) return;
  if (name === it.tutor) { delete draft(id).tutor; toast(name ? name + " is already the tutor." : "There’s no tutor to remove."); return; }
  const old = it.tutor;
  pending.add(id); it.tutor = name; delete draft(id).tutor; soft(render);
  try {
    await change(id, {tutor: name});
    toast(name ? sentence("Tutor assigned: " + name) : "Tutor removed.");
  } catch (err) {
    const cur = items.find(x => x.id === id);
    if (cur) cur.tutor = old;
    draft(id).tutor = name;
    react(err);
  } finally { pending.delete(id); answered(render); }
}
async function addNote(id, area, form) {
  const text = area.value.replace(/\s+/g, " ").trim(), btn = form.querySelector("button[type=submit]");
  if (!text) { area.focus(); return; }
  if (pending.has(id)) return;
  pending.add(id); btn.disabled = true; btn.textContent = "Adding…";
  try {
    await change(id, {note: text});
    delete draft(id).note;
    toast("Note added.");
  } catch (err) {
    react(err);
  } finally {
    pending.delete(id);
    answered(() => { btn.disabled = false; btn.textContent = "Add Note"; render(); });
  }
}
function copy(text, said) {
  const done = ok => toast(ok ? said || "Email copied." : "Couldn’t copy. Select the email address instead.", !ok);
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => done(true), () => done(false));
  else done(false);
}

/* ---------- Your Hours: when you're free to meet families ---------- */
// A week is seven lists, Sunday first, of [from, until] in minutes after midnight: Monday 3:30 to 6:30 PM is [[], [[930, 1110]], …].
// The Book page offers a time when at least one officer is free for a whole session; the backend works that out.
const DAYN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], DAY3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // shown Monday first, like a school week
const FIRST = 360, LAST = 1320, STEP = 30; // the time lists run from 6:00 AM to 10:00 PM, by half hours
const OLD_BACKEND = "Your hours need the newest backend first. An officer pastes the latest Code.gs into Apps Script and deploys a new version (see backend/README.md).";
let hours = null;     // everyone's hours from the backend, or null before they load (or with an older backend)
let hdraft = null;    // your changes while Your Hours is open: {weekly, off, stash}
let hfocus = "", hoffv = "", hsaving = false, hfailed = "", hconfirm = null, hmsg = null;
const pad2 = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
const clock = t => { const hh = Math.floor(t / 60) % 24; return ((hh + 11) % 12 + 1) + ":" + pad2(t % 60) + " " + (hh < 12 ? "AM" : "PM"); };
// "3:30 PM" → 930
function mins(s) {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*([AP])\.?M\.?\s*$/i.exec(String(s || ""));
  if (!m || +m[1] < 1 || +m[1] > 12 || +(m[2] || 0) > 59) return -1;
  return (+m[1] % 12 + (/p/i.test(m[3]) ? 12 : 0)) * 60 + +(m[2] || 0);
}
// "3:30–6:30 PM", or "10:00 AM–1:00 PM" across noon
const span = r => { const a = clock(r[0]), b = clock(r[1]); return a.slice(-2) === b.slice(-2) ? a.slice(0, -3) + "–" + b : a + "–" + b; };
// "3:30, 4:30 and 5:30 PM" when they're all in the afternoon (or all in the morning), else each time in full
function listTimes(ts) {
  const one = new Set(ts.map(t => clock(t).slice(-2))).size === 1, words = ts.map(t => (one ? clock(t).slice(0, -3) : clock(t)));
  const said = words.length < 2 ? words[0] : words.slice(0, -1).join(", ") + " and " + words[words.length - 1];
  return said + (one ? " " + clock(ts[0]).slice(-2) : "");
}
// in order, with overlapping or touching stretches joined, as the backend saves them
function tidyRanges(list) {
  const out = [];
  list.filter(r => r[1] > r[0]).sort((x, y) => x[0] - y[0]).forEach(r => {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else out.push([r[0], r[1]]);
  });
  return out;
}
const sessionLen = () => (hours && hours.session) || 60;
const lenWords = () => { const L = sessionLen(); return L === 60 ? "an hour" : L % 60 ? L + " minutes" : L / 60 + " hours"; };
function startsIn(ranges) {
  const L = sessionLen(), out = [];
  tidyRanges(ranges).forEach(r => { for (let s = r[0]; s + L <= r[1]; s += L) out.push(s); });
  return out;
}
const emptyWeek = () => [[], [], [], [], [], [], []];
const copyWeek = w => (Array.isArray(w) && w.length === 7 ? w : emptyWeek()).map(d => (Array.isArray(d) ? d : []).map(r => [r[0], r[1]]));
const mine = () => (hours && hours.team.find(t => t.me)) || null;
const savedDraft = () => { const m = mine(); return {weekly: copyWeek(m && m.weekly), off: ((m && m.off) || []).slice(), stash: {}}; };
const sameHours = (a, b) => JSON.stringify(a.weekly.map(tidyRanges)) === JSON.stringify(b.weekly.map(tidyRanges)) && JSON.stringify(a.off.slice().sort()) === JSON.stringify(b.off.slice().sort());
const hdirty = () => !!(hdraft && hours && !sameHours(hdraft, savedDraft()));
const hoursKey = () => (hours ? JSON.stringify(hours.team.map(t => [t.set, t.weekly, t.off])) : "");
function offLabel(k, short) {
  const p = k.split("-"), d = new Date(+p[0], p[1] - 1, +p[2]);
  return d.toLocaleDateString(undefined, {weekday: short ? undefined : "short", month: "short", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric"});
}
// "Mon–Thu, Sat 3:30–6:30 PM · Sun 1:00–3:00 PM"
function weekSummary(w) {
  const groups = [];
  WEEK.forEach((d, i) => {
    const txt = (w[d] || []).map(span).join(", ");
    if (!txt) return;
    let g = groups.find(x => x.txt === txt);
    if (!g) groups.push(g = {txt, at: []});
    g.at.push(i);
  });
  return groups.map(g => {
    const runs = [];
    g.at.forEach(i => { const r = runs[runs.length - 1]; if (r && r[1] === i - 1) r[1] = i; else runs.push([i, i]); });
    return runs.map(r => (r[1] - r[0] >= 2 ? DAY3[WEEK[r[0]]] + "–" + DAY3[WEEK[r[1]]] : WEEK.slice(r[0], r[1] + 1).map(d => DAY3[d]).join(", "))).join(", ") + " " + g.txt;
  }).join(" · ");
}
// Who is free for a booking's whole session, for the request panel. null when there's nothing to say.
function freeAt(it) {
  if (!hours || !hours.configured || it.kind !== "booking") return null;
  const d = dayOf(it.day), t = mins(it.time);
  if (!d || t < 0) return null;
  const k = ymd(d), L = sessionLen();
  return hours.team.filter(o => o.set && !o.off.includes(k) && (o.weekly[d.getDay()] || []).some(r => r[0] <= t && t + L <= r[1])).map(o => o.name || o.email);
}
function takeHours(h) {
  const before = hoursKey();
  hours = h && Array.isArray(h.team) ? h : null;
  if ($("#hours").open && !hsaving && hoursKey() !== before) {
    if (hdraft && !hdirty()) hdraft = savedDraft();
    if (hours && !hdraft) hdraft = savedDraft();
    drawHoursDlg();
  }
}
function drawHoursBtn() {
  const v = $("#hrsv"), b = $("#hrsbtn"), m = mine();
  v.className = "";
  if (!hours) { v.textContent = ""; b.removeAttribute("title"); return; }
  if (!m || !m.set) { v.textContent = "Not Set"; v.className = "unset"; b.title = "Choose when you’re free to meet families."; return; }
  const n = m.weekly.filter(d => d.length).length;
  v.textContent = n ? n + (n === 1 ? " Day" : " Days") : "None";
  b.title = weekSummary(m.weekly) || "No weekly hours right now.";
}

function openHours() {
  const dlg = $("#hours");
  if (dlg.open || !isBoard()) return;
  hconfirm = null; hmsg = null; hfailed = "";
  if (!hdraft && hours) hdraft = savedDraft();
  drawHoursDlg();
  dlg.showModal();
  $("#hrs-t").focus();
  if (!hours) fetchHours();
}
async function fetchHours() {
  try {
    const r = await api("hours");
    hours = r.hours && Array.isArray(r.hours.team) ? r.hours : null;
    if (!hours) hfailed = OLD_BACKEND;
    else if (!hdraft) hdraft = savedDraft();
    drawHoursBtn();
  } catch (err) {
    if (["signin", "denied", "setup"].includes(err.code)) { handle(err, false); return; }
    hfailed = err.code === "unknown" ? OLD_BACKEND : err.message;
  }
  if ($("#hours").open) answered(drawHoursDlg);
}
function tryCloseHours() {
  if (hsaving) return;
  if (hdirty()) {
    hconfirm = {text: "Leave without saving your changes?", no: "Keep Editing", yes: "Discard Changes", run: () => { hdraft = null; $("#hours").close(); }};
    soft(() => { drawHoursFoot(); $("#hno").focus(); });
    return;
  }
  $("#hours").close();
}
$("#hrsbtn").addEventListener("click", openHours);
$("#hclose").addEventListener("click", tryCloseHours);
$("#hours").addEventListener("cancel", e => { e.preventDefault(); tryCloseHours(); });
$("#hours").addEventListener("click", e => { if (e.target === e.currentTarget) tryCloseHours(); });
// however it closes, unsaved changes are kept only if it closed without asking (so nothing you typed is lost by accident)
$("#hours").addEventListener("close", () => { hconfirm = null; hmsg = null; hoffv = ""; if (!hdirty()) hdraft = null; if (isBoard()) $("#hrsbtn").focus({preventScroll: true}); });

function edited(focusKey) { hfocus = focusKey; hconfirm = null; hmsg = null; soft(drawHoursDlg); }
const editing = () => !!(hdraft && hours && !hsaving && $("#hours").open); // nothing changes once Your Hours has closed or while it saves
function prefill(d) {
  // a day you switch on starts with the hours of a day like it, or else the usual after-school or weekend hours
  const near = d === 0 || d === 6 ? [6 - d] : [d - 1, d - 2, d - 3, d - 4, d + 1, d + 2, d + 3, d + 4].filter(x => x >= 1 && x <= 5);
  for (const x of near) if (hdraft.weekly[x].length) return copyWeek([hdraft.weekly[x], [], [], [], [], [], []])[0];
  return d === 0 || d === 6 ? [[600, 780]] : [[930, 1110]];
}
function toggleDay(d, on) {
  if (!editing()) return;
  if (on) hdraft.weekly[d] = hdraft.stash[d] || prefill(d);
  else { hdraft.stash[d] = hdraft.weekly[d]; hdraft.weekly[d] = []; }
  edited("on-" + d);
}
function addRange(d) {
  if (!editing()) return;
  const list = hdraft.weekly[d], L = sessionLen();
  if (!list.length) hdraft.weekly[d] = hdraft.stash[d] || prefill(d);
  else { const a = Math.min(list[list.length - 1][1] + STEP, LAST - STEP); list.push([a, Math.min(a + 2 * L, LAST)]); }
  edited("a-" + d + "-" + (hdraft.weekly[d].length - 1));
}
function removeRange(d, i) {
  if (!editing()) return;
  hdraft.weekly[d].splice(i, 1);
  edited(hdraft.weekly[d].length ? "x-" + d + "-" + Math.max(0, i - 1) : "on-" + d);
}
function setRange(d, i, a, b) {
  if (!editing()) return;
  const r = hdraft.weekly[d][i], L = sessionLen();
  // an end before the start moves the other one along, so a stretch is never backwards
  if (a != null) { r[0] = a; if (r[1] <= a) r[1] = Math.min(1440, a + L); }
  if (b != null) { r[1] = b; if (r[0] >= b) r[0] = Math.max(0, b - L); }
  edited((a != null ? "a-" : "b-") + d + "-" + i);
}
function addOff(v) {
  if (!editing()) return;
  const today = hours.today || ymd(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) { hmsg = {text: "Choose a day first.", tone: "err"}; hfocus = "offday"; drawHoursDlg(); return; }
  if (v < today) { hmsg = {text: "That day has already gone by.", tone: "err"}; hfocus = "offday"; drawHoursDlg(); return; }
  if (!hdraft.off.includes(v)) hdraft.off.push(v);
  hdraft.off.sort(); hoffv = "";
  edited("offday");
}
function removeOff(k) { if (!editing()) return; hdraft.off = hdraft.off.filter(x => x !== k); edited("offday"); }

function timeSelect(from, to, value, label, f) {
  const sel = h("select", {"aria-label": label, "data-f": f}), vals = [];
  for (let t = from; t <= to; t += STEP) vals.push(t);
  if (!vals.includes(value)) { vals.push(value); vals.sort((x, y) => x - y); } // a time typed into the Sheet by hand
  vals.forEach(t => sel.append(h("option", {value: String(t)}, clock(t))));
  sel.value = String(value);
  return sel;
}
function dayRow(d) {
  const ranges = hdraft.weekly[d], on = ranges.length > 0, name = DAYN[d], L = sessionLen();
  const sw = h("input", {type: "checkbox", role: "switch", "data-f": "on-" + d});
  sw.checked = on;
  sw.addEventListener("change", () => toggleDay(d, sw.checked));
  let mid;
  if (!on) mid = h("div", {class: "hranges"}, h("p", {class: "hoff"}, "Not Available"));
  else {
    const short = ranges.some(r => r[1] - r[0] < L), starts = startsIn(ranges);
    mid = h("div", {class: "hranges"}, ranges.map((r, i) => {
      const a = timeSelect(FIRST, LAST - STEP, r[0], name + ", from", "a-" + d + "-" + i), b = timeSelect(FIRST + STEP, LAST, r[1], name + ", until", "b-" + d + "-" + i);
      if (r[1] - r[0] < L) [a, b].forEach(x => x.setAttribute("aria-invalid", "true"));
      a.addEventListener("change", () => setRange(d, i, +a.value, null));
      b.addEventListener("change", () => setRange(d, i, null, +b.value));
      return h("div", {class: "hrange"}, a, h("span", {class: "hto", "aria-hidden": "true"}, "–"), b,
        h("button", {type: "button", class: "hx", "data-f": "x-" + d + "-" + i, "aria-label": "Remove " + name + ", " + clock(r[0]) + " to " + clock(r[1]), title: "Remove", onclick: () => removeRange(d, i)}, icon("x")));
    }), h("p", {class: "hstarts" + (short ? " err" : "")}, short ? "Make each time at least " + lenWords() + " long, so a whole session fits."
      : starts.length ? "Sessions can start at " + listTimes(starts) + "." : ""));
  }
  const last = ranges[ranges.length - 1], room = !last || Math.min(last[1] + STEP, LAST - STEP) + L <= LAST;
  return h("div", {class: "hday", role: "group", "aria-label": name},
    h("label", {class: "hsw"}, sw, h("span", {}, name)), mid,
    h("button", {type: "button", class: "hadd", "data-f": "add-" + d, "aria-label": (on ? "Add more hours on " : "Add hours on ") + name, title: "Add hours", disabled: room ? null : true, onclick: () => addRange(d)}, icon("plus")));
}
function drawHoursDlg() {
  const body = $("#hbody"), was = body.contains(document.activeElement) ? document.activeElement.getAttribute("data-f") : null;
  $("#hrs-d").textContent = "Choose when you’re free to meet families. The Book page offers a time when at least one officer is free for a whole session, which is " +
    lenWords() + ". Once a family books a time, it stays taken until the request is marked Done.";
  if (!hours || !hdraft) {
    body.replaceChildren(h("p", {class: "hmsg" + (hfailed ? " err" : "")}, hfailed || "Loading everyone’s hours…"));
    drawHoursFoot();
    return;
  }
  const today = hours.today || ymd(new Date()), end = new Date(); end.setFullYear(end.getFullYear() + 1);
  const week = h("section", {class: "hsec", "aria-labelledby": "hw-t"}, h("h3", {id: "hw-t"}, "Every Week"), h("div", {class: "hdays"}, WEEK.map(dayRow)));

  const date = h("input", {type: "date", min: today, max: ymd(end), "data-f": "offday", "aria-label": "Day off"});
  date.value = hoffv;
  date.addEventListener("input", () => { hoffv = date.value; });
  const offs = hdraft.off.filter(k => k >= today);
  const off = h("section", {class: "hsec", "aria-labelledby": "ho-t"}, h("h3", {id: "ho-t"}, "Days Off"),
    h("p", {class: "dhint"}, "Days you can’t make it, like a test or a trip. Your hours don’t count on those days."),
    h("form", {class: "hoffadd", onsubmit: e => { e.preventDefault(); addOff(date.value); }}, date, h("button", {type: "submit", class: "btn ghost sm", "data-f": "addoff"}, "Add Day Off")),
    offs.length ? h("ul", {class: "hoffs", "aria-label": "Your days off"}, offs.map(k => h("li", {}, offLabel(k),
      h("button", {type: "button", class: "hx", "data-f": "rm-" + k, "aria-label": "Remove day off, " + offLabel(k), title: "Remove", onclick: () => removeOff(k)}, icon("x"))))) : null);

  const anyone = hours.team.some(t => t.set && t.weekly.some(x => x.length));
  const note = !hours.configured ? "No officer has saved hours yet, so the Book page still offers ISO’s usual times. Once you save yours, it offers only the times officers choose."
    : !anyone ? "No officer has weekly hours right now, so families can’t choose a time on the Book page. They can still email ISO." : "";
  const team = h("section", {class: "hsec", "aria-labelledby": "ht-t"}, h("h3", {id: "ht-t"}, "The Team"),
    note && h("p", {class: "dhint"}, note),
    h("ul", {class: "hteam"}, hours.team.map(t => h("li", {},
      h("b", {}, t.name || t.email, t.me && h("span", {class: "you"}, "You")),
      t.set ? h("span", {class: "hsum"}, (weekSummary(t.weekly) || "No weekly hours") + (t.off.length ? " · Off " + t.off.slice(0, 3).map(k => offLabel(k, true)).join(", ") + (t.off.length > 3 ? " and " + (t.off.length - 3) + " more" : "") : ""))
        : h("span", {class: "none"}, "Hasn’t set hours yet")))));

  body.replaceChildren(week, off, team);
  const want = hfocus || was;
  hfocus = "";
  if (want) { const el = body.querySelector('[data-f="' + CSS.escape(want) + '"]'); if (el && !el.disabled) el.focus(); }
  drawHoursFoot();
}
function drawHoursFoot() {
  const acts = $("#hacts"), st = $("#hstate");
  if (hconfirm) {
    const c = hconfirm;
    st.textContent = c.text; st.className = "hstate dirty";
    acts.replaceChildren(h("button", {type: "button", class: "btn ghost sm", id: "hno", onclick: () => soft(() => { hconfirm = null; drawHoursFoot(); const s = $("#hsave"); if (s && !s.disabled) s.focus(); })}, c.no),
      h("button", {type: "button", class: "btn sm", id: "hyes", onclick: c.run}, c.yes));
    return;
  }
  const dirty = hdirty();
  st.textContent = hmsg ? hmsg.text : dirty ? "Not saved yet." : "";
  st.className = "hstate" + (hmsg ? " " + hmsg.tone : dirty ? " dirty" : "");
  acts.replaceChildren(h("button", {type: "button", class: "btn ghost sm", onclick: tryCloseHours}, dirty ? "Cancel" : "Close"),
    h("button", {type: "button", class: "btn sm" + (hsaving ? " busy" : ""), id: "hsave", "aria-busy": hsaving ? "true" : null, disabled: hours && dirty && !hsaving ? null : true, onclick: () => saveMyHours(false)}, hsaving ? "Saving…" : "Save Hours"));
}
async function saveMyHours(force) {
  if (!hours || !hdraft || hsaving) return;
  const L = sessionLen(), week = hdraft.weekly;
  for (const d of WEEK) for (let i = 0; i < week[d].length; i++) {
    if (week[d][i][1] - week[d][i][0] < L) {
      hmsg = {text: DAYN[d] + ": make each time at least " + lenWords() + " long, or remove it.", tone: "err"};
      hfocus = "b-" + d + "-" + i; drawHoursDlg();
      return;
    }
  }
  const clean = week.map(tidyRanges), others = hours.team.some(t => !t.me && t.set && t.weekly.some(x => x.length));
  if (!force && !clean.some(x => x.length) && !others) {
    hconfirm = {text: "With no hours from any officer, the Book page won’t offer any times. Save anyway?", no: "Keep Editing", yes: "Save Anyway", run: () => { hconfirm = null; saveMyHours(true); }};
    soft(() => { drawHoursFoot(); $("#hno").focus(); });
    return;
  }
  hsaving = true; hconfirm = null; hmsg = null; drawHoursFoot();
  try {
    const r = await api("saveHours", {weekly: JSON.stringify(clean), off: JSON.stringify(hdraft.off.filter(k => k >= (hours.today || "")))});
    hsaving = false;
    hours = r.hours && Array.isArray(r.hours.team) ? r.hours : hours;
    hdraft = null;
    $("#hours").close();
    const w = items.filter(i => i.kind === "waitlist" && !CLOSED.includes(i.status)).length;
    toast("Your hours are saved. The Book page offers them now." + (w ? " " + (w === 1 ? "One family is" : w + " families are") + " on the waitlist, in case these times work for them." : ""));
    drawHoursBtn(); drawDetail(true);
  } catch (err) {
    hsaving = false;
    if (["signin", "denied", "setup"].includes(err.code)) { handle(err, false); return; }
    hmsg = {text: err.code === "unknown" ? OLD_BACKEND : err.message, tone: "err"};
    drawHoursFoot();
  }
}

/* ---------- Tutors: new tutor cards wait here until an officer lists or verifies them ---------- */
// Listed tutors show on the website's Tutors page and map; Verified ones also get the blue check. A tutor who changes their
// card's name, school or bio comes back here as Waiting, and officers get an email. Hidden takes a card off the website.
let tut = null, tfailed = "", tbusy = "", tmsg = null, tfilter = "", waitingN = 0;
const TSTAT = ["Waiting", "Listed", "Verified", "Hidden"];
const TSTAT_SAY = {Waiting: "Waiting for an officer", Listed: "On the website", Verified: "On the website, with the blue check", Hidden: "Hidden from the website"};
// the stored label is "Ana T. (verified) · t1a2b3c4d5e6": the name is what officers need
const asked = label => String(label).replace(/\s*\u00b7\s*t[0-9a-f]{11}$/, "");
function takeTutors(n) {
  waitingN = Number(n) || 0;
  const v = $("#tutv"), b = $("#tutbtn");
  v.textContent = waitingN ? String(waitingN) : ""; v.className = waitingN ? "wait" : "";
  b.title = waitingN ? (waitingN === 1 ? "One tutor is" : waitingN + " tutors are") + " waiting for an officer to check their card." : "Tutor cards for the website.";
  b.setAttribute("aria-label", "Tutors" + (waitingN ? ", " + waitingN + " waiting" : ""));
}
const strs = a => Array.isArray(a) ? a.map(String).filter(Boolean) : [];
const tidyTutor = t => ({id: String(t.id || ""), name: String(t.name || ""), fullName: String(t.fullName || ""), email: String(t.email || ""), age: String(t.age || ""),
  school: String(t.school || ""), year: String(t.year || ""), subjects: strs(t.subjects), levels: strs(t.levels), format: String(t.format || ""), areas: strs(t.areas),
  days: strs(t.days), taking: t.taking !== false, bio: String(t.bio || ""), status: TSTAT.includes(t.status) ? t.status : "Waiting", verifiedBy: String(t.verifiedBy || ""),
  created: t.created ? new Date(t.created) : null});
function openTutors() {
  const dlg = $("#tutdlg");
  if (dlg.open || !isBoard()) return;
  if (!tfilter) tfilter = waitingN ? "Waiting" : "All";
  tmsg = null;
  drawTutors();
  dlg.showModal();
  $("#tut-t").focus();
  fetchTutors();
}
async function fetchTutors() {
  try {
    const r = await api("tutors");
    tut = {list: (r.tutors || []).map(tidyTutor), families: Number(r.families) || 0};
    tfailed = "";
    takeTutors(tut.list.filter(t => t.status === "Waiting").length);
    drawNames();
  } catch (err) {
    if (["signin", "denied", "setup"].includes(err.code)) { handle(err, false); return; }
    tfailed = err.code === "unknown" ? NEWER : err.message;
  }
  if (side === "students") S.draw(); // the matches go by them
  if ($("#tutdlg").open) answered(drawTutors);
}
const tfocus = f => { const el = $('#tutdlg [data-f="' + CSS.escape(f) + '"]'); if (el) el.focus({preventScroll: true}); };
function drawTutors() {
  const dlg = $("#tutdlg"), body = $("#tutbody"), focusF = dlg.contains(document.activeElement) ? document.activeElement.getAttribute("data-f") : null;
  if (tfailed || !tut) body.replaceChildren(h("p", {class: "hmsg" + (tfailed ? " err" : "")}, tfailed || "Loading tutors…"));
  else {
    const n = s => tut.list.filter(t => s === "All" || t.status === s).length;
    const seg = h("div", {class: "seg tseg", role: "group", "aria-label": "Show tutors"}, ["Waiting", "Listed", "Verified", "Hidden", "All"].map(s =>
      h("button", {type: "button", class: "chip", "aria-pressed": String(tfilter === s), "data-f": "tf-" + s, onclick: () => soft(() => { tfilter = s; tmsg = null; drawTutors(); tfocus("tf-" + s); })},
        s, h("span", {class: "tn"}, String(n(s))))));
    const rows = tut.list.filter(t => tfilter === "All" || t.status === tfilter);
    const none = {Waiting: "No tutors are waiting. New sign-ups show up here.", Listed: "No tutors are listed without the check.", Verified: "No verified tutors yet.",
      Hidden: "No hidden tutors.", All: "No tutors have signed up yet. They sign up from Tutor Sign-In in the website’s More menu."}[tfilter];
    body.replaceChildren(seg, rows.length ? h("ul", {class: "tutlist"}, rows.map(tutorRow)) : h("p", {class: "hmsg"}, none));
  }
  const st = $("#tutstate");
  st.textContent = tmsg ? tmsg.text : tut ? (tut.families === 1 ? "One family has" : tut.families + " families have") + " signed up to find tutors." : "";
  st.className = "hstate" + (tmsg && tmsg.tone ? " " + tmsg.tone : "");
  $("#tutacts").replaceChildren(h("button", {type: "button", class: "btn ghost sm", "data-f": "trefresh", disabled: tbusy ? true : null, onclick: () => { tmsg = null; fetchTutors(); }}, icon("refresh"), "Refresh"));
  if (focusF && !dlg.contains(document.activeElement)) tfocus(focusF);
}
function tutorRow(t) {
  const fact = (k, v) => v ? h("p", {class: "tfact"}, h("b", {}, k + ": "), v) : null;
  const signed = t.created && !isNaN(t.created) ? t.created.toLocaleDateString(undefined, {month: "short", day: "numeric", year: t.created.getFullYear() === new Date().getFullYear() ? undefined : "numeric"}) : "";
  return h("li", {class: "tutrow", "data-st": t.status},
    h("div", {class: "tuthead"},
      h("span", {class: "tav sm", style: "--tc:var(--f-science)", "aria-hidden": "true"}, t.name.replace(/[^\p{L}\s]/gu, "").split(/\s+/).map(w => w[0] || "").join("").slice(0, 2).toUpperCase()),
      h("div", {class: "tutwho"}, h("p", {class: "tutname"}, t.name, t.status === "Verified" ? verifiedMark() : null),
        h("p", {class: "tutsub"}, [t.school, t.year].filter(Boolean).join(" · "))),
      h("span", {class: "tutst"}, TSTAT_SAY[t.status])),
    h("div", {class: "tutpriv"},
      h("span", {}, t.fullName || "No name given"), t.email ? h("a", {href: "mailto:" + mailAddr(t.email)}, mailText(t.email)) : null,
      t.age ? h("span", {}, t.age === "13 to 17" ? "13 to 17, with a guardian’s OK" : t.age) : null, signed ? h("span", {}, "Signed up " + signed) : null),
    h("div", {class: "tutfacts"},
      fact("Subjects", t.subjects.join(", ")), fact("Grades", t.levels.join(", ")),
      fact("Meets", (t.format === "In-Person" ? "In person" : t.format === "Online" ? "Online" : "In person or online") + (t.areas.length ? ", near " + t.areas.join(", ") : "")),
      fact("Usually free", t.days.join(", ")), fact("Taking students", t.taking ? "Yes" : "No")),
    t.bio ? h("p", {class: "tutbio"}, "“" + t.bio + "”") : null,
    t.status === "Verified" && t.verifiedBy ? h("p", {class: "tutby"}, "Verified by " + t.verifiedBy) : null,
    h("div", {class: "seg tset", role: "group", "aria-label": "Status for " + t.name}, TSTAT.map(s =>
      h("button", {type: "button", class: "chip", "aria-pressed": String(t.status === s), "data-f": "ts-" + t.id + "-" + s, disabled: tbusy ? true : null,
        onclick: () => { if (t.status !== s) setTutorStatus(t, s); }}, s === "Verified" ? [verifiedMark(), "Verify"] : s === "Listed" ? "List" : s === "Hidden" ? "Hide" : "Waiting"))));
}
function verifiedMark() {
  const ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), u = document.createElementNS(ns, "use");
  s.setAttribute("class", "vbadge"); s.setAttribute("aria-hidden", "true"); u.setAttribute("href", "#i-verified"); s.append(u);
  return s;
}
async function setTutorStatus(t, status) {
  if (tbusy) return;
  tbusy = t.id; tmsg = {text: "Saving…"}; drawTutors();
  try {
    const r = await api("setTutor", {id: t.id, status});
    tut = {list: (r.tutors || []).map(tidyTutor), families: Number(r.families) || 0};
    takeTutors(tut.list.filter(x => x.status === "Waiting").length);
    if (side === "students") S.draw();
    tmsg = {text: t.name + (status === "Verified" ? " is verified, with the blue check on the website." : status === "Listed" ? " is listed on the website." : status === "Hidden" ? " is hidden from the website." : " is back to waiting."), tone: "ok"};
    toast(tmsg.text);
  } catch (err) {
    if (["signin", "denied", "setup"].includes(err.code)) { tbusy = ""; handle(err, false); return; }
    tmsg = {text: err.code === "unknown" ? NEWER : err.message, tone: "err"};
  }
  tbusy = "";
  answered(() => {
    drawTutors();
    tfocus("ts-" + t.id + "-" + status);
    if (!$('#tutdlg [data-f="ts-' + t.id + "-" + status + '"]')) tfocus("tf-" + tfilter);
  });
}
$("#tutbtn").addEventListener("click", openTutors);
$("#tutclose").addEventListener("click", () => $("#tutdlg").close());
$("#tutdlg").addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$("#tutdlg").addEventListener("close", () => { tmsg = null; if (isBoard()) $("#tutbtn").focus({preventScroll: true}); });

/* ---------- Service Hours: the time each tutor has given ---------- */
// Each booking marked Done with a tutor counts as one session. A session a tutor added themselves (with a note about it) waits here until an
// officer counts it. Officers add the rest, or type it straight into the Service Hours tab. School years run July to June, the way schools count service hours.
let svc = null, sfailed = "", sconfirm = "", sbusy = false, smsg = null, syear = null, stutor = "";
let sform = {tutor: "", date: "", hours: "1", what: ""};
const keyDate = k => new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));
const shortKey = k => keyDate(k).toLocaleDateString(undefined, {month: "short", day: "numeric", year: k.slice(0, 4) === String(new Date().getFullYear()) ? undefined : "numeric"});
const longKey = k => keyDate(k).toLocaleDateString(undefined, {year: "numeric", month: "long", day: "numeric"});
const yearOf = k => (+k.slice(5, 7) >= 7 ? +k.slice(0, 4) : +k.slice(0, 4) - 1);
const yearLabel = y => y + "–" + String((y + 1) % 100).padStart(2, "0") + " School Year";
const num = n => String(Math.round(n * 100) / 100);
const hoursWords = n => num(n) + (n === 1 ? " hour" : " hours");
const tkey = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
const focusIn = f => { const el = $('#service [data-f="' + CSS.escape(f) + '"]'); if (el) el.focus({preventScroll: true}); };
const svcAll = () => (svc ? svc.sessions.map(x => ({...x, auto: true})).concat(svc.entries.map(x => ({...x, auto: false}))) : []);
function svcRows() {
  return svcAll().filter(r => (!syear || String(yearOf(r.date)) === syear) && (!stutor || tkey(r.tutor) === stutor))
    .sort((a, b) => b.date.localeCompare(a.date) || a.tutor.localeCompare(b.tutor));
}
function svcTotals(rows) {
  const m = new Map();
  rows.forEach(r => { const k = tkey(r.tutor); if (!m.has(k)) m.set(k, {name: r.tutor, hours: 0, count: 0}); const x = m.get(k); x.hours += r.hours; x.count++; });
  return [...m.values()].sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name));
}
function openService() {
  const dlg = $("#service");
  if (dlg.open || !isBoard()) return;
  if (syear === null) syear = String(yearOf(ymd(new Date())));
  if (!sform.date) sform.date = ymd(new Date());
  sconfirm = ""; smsg = null;
  drawService();
  dlg.showModal();
  $("#svc-t").focus();
  fetchService();
}
const takeService = r => { svc = {session: Number(r.session) || 60, sessions: r.sessions || [], entries: r.entries || [], claims: r.claims || []}; };
function drawClaims() { // how many of those are waiting, on the button
  const n = students() ? S.claims() : 0;
  $("#svcv").textContent = n ? String(n) : "";
  $("#svcbtn").setAttribute("aria-label", "Service Hours" + (n ? ", " + n + (n === 1 ? " session" : " sessions") + " to count" : ""));
}
async function fetchService() {
  try {
    takeService(await api("service"));
    sfailed = "";
    drawNames();
  } catch (err) {
    if (["signin", "denied", "setup"].includes(err.code)) { handle(err, false); return; }
    sfailed = err.code === "unknown" ? NEWER : err.message;
  }
  if ($("#service").open) answered(drawService);
}
function drawService() {
  const dlg = $("#service"), body = $("#sbody"), focusF = dlg.contains(document.activeElement) ? document.activeElement.getAttribute("data-f") : null;
  const L = svc ? svc.session : 60;
  $("#svc-d").textContent = "Each booking marked Done with a tutor counts as " + (L === 60 ? "a one-hour session" : "a " + L + "-minute session") + ". Add other tutoring here, like weekly sessions set up by email.";
  if (sfailed || !svc) body.replaceChildren(h("p", {class: "hmsg" + (sfailed ? " err" : "")}, sfailed || "Loading service hours…"));
  else {
    const all = svcAll(), tutors = svcTotals(all).sort((a, b) => a.name.localeCompare(b.name));
    if (stutor && !tutors.some(x => tkey(x.name) === stutor)) stutor = "";
    const years = [...new Set(all.map(r => yearOf(r.date)).concat(yearOf(ymd(new Date()))))].sort((a, b) => b - a);
    const rows = svcRows(), tot = svcTotals(rows), total = tot.reduce((n, x) => n + x.hours, 0), span = (syear ? " in this school year" : "") + (stutor ? " for this tutor" : "");

    const ysel = h("select", {"data-f": "syear", "aria-label": "School year"}, years.map(y => h("option", {value: String(y)}, yearLabel(y))), h("option", {value: ""}, "All Time"));
    ysel.value = syear;
    ysel.addEventListener("change", () => { syear = ysel.value; sconfirm = ""; soft(drawService); });
    const tsel = h("select", {"data-f": "stutor", "aria-label": "Tutor"}, h("option", {value: ""}, "All Tutors"), tutors.map(x => h("option", {value: tkey(x.name)}, x.name)));
    tsel.value = stutor;
    tsel.addEventListener("change", () => { stutor = tsel.value; sconfirm = ""; soft(drawService); });

    const totals = h("section", {class: "hsec"}, h("h3", {}, "Totals"),
      tot.length ? h("ul", {class: "hteam stot"}, tot.map(x => h("li", {}, h("b", {}, x.name), h("span", {class: "hsum"}, hoursWords(x.hours) + " · " + x.count + (x.count === 1 ? " entry" : " entries")))))
        : h("p", {class: "none"}, "No hours" + (span || " yet") + "."),
      tot.length > 1 ? h("p", {class: "dhint"}, "Together: " + hoursWords(total) + " from " + tot.length + " tutors.") : null);

    const f = sform, field = (label, el, c) => h("label", {class: "sf" + (c ? " " + c : "")}, h("span", {}, label), el);
    // fixing what a message pointed at clears the message
    const fixed = () => { if (smsg && smsg.tone === "err") { smsg = null; const st = $("#sstate"); st.textContent = ""; st.className = "hstate"; } };
    const tin = h("input", {type: "text", list: "tutorlist", maxlength: "80", autocomplete: "off", "data-f": "stname", value: f.tutor});
    tin.addEventListener("input", () => { f.tutor = tin.value; fixed(); });
    const din = h("input", {type: "date", max: ymd(new Date()), "data-f": "sdate", value: f.date});
    din.addEventListener("input", () => { f.date = din.value; fixed(); });
    const hin = h("input", {type: "number", min: "0.25", max: "12", step: "0.25", inputmode: "decimal", "data-f": "shours", value: f.hours});
    hin.addEventListener("input", () => { f.hours = hin.value; fixed(); });
    const win = h("input", {type: "text", maxlength: "200", placeholder: "Like “Weekly algebra”", "data-f": "swhat", value: f.what});
    win.addEventListener("input", () => { f.what = win.value; });
    const add = h("section", {class: "hsec"}, h("h3", {}, "Add Hours"),
      h("form", {class: "sadd", novalidate: true, onsubmit: e => { e.preventDefault(); addHours(); }},
        field("Tutor", tin, "st"), field("Day", din), field("Hours", hin), field("What They Did (optional)", win, "swhat"),
        h("button", {type: "submit", class: "btn sm" + (sbusy ? " busy" : ""), "data-f": "sadd", "aria-busy": sbusy ? "true" : null}, sbusy ? "Adding…" : "Add Hours")));

    const list = h("section", {class: "hsec"}, h("h3", {tabindex: "-1", "data-f": "slist"}, "Entries", rows.length ? h("span", {class: "count"}, String(rows.length)) : null),
      rows.length ? h("ul", {class: "slog"}, rows.map(r => h("li", {class: r.auto ? "auto" : null},
        h("span", {class: "sd"}, shortKey(r.date)),
        h("span", {class: "sx"}, h("b", {}, r.tutor + " · " + hoursWords(r.hours)),
          h("small", {}, [r.what, r.noted ? "Added by the tutor" : r.auto ? "From a booking marked Done" : r.by ? "Added by " + r.by : ""].filter(Boolean).join(" · "))),
        r.auto && !r.noted ? null : sconfirm === r.id
          ? h("span", {class: "sconf"},
            h("button", {type: "button", class: "mini", "data-f": "sdel-yes", onclick: () => removeHours(r.id)}, "Remove"),
            h("button", {type: "button", class: "mini", "data-f": "sdel-no", onclick: () => soft(() => { sconfirm = ""; drawService(); focusIn("sdel-" + r.id); })}, "Keep"))
          : h("button", {type: "button", class: "hx", "data-f": "sdel-" + r.id, "aria-label": "Remove " + hoursWords(r.hours) + " for " + r.tutor + " on " + longKey(r.date),
            onclick: () => soft(() => { sconfirm = r.id; drawService(); focusIn("sdel-yes"); })}, icon("x")))))
        : h("p", {class: "none"}, "Nothing here" + (span || " yet") + "."),
      h("p", {class: "dhint"}, "A booking counts once it’s marked Done with a tutor. To change one, open the booking."));

    const waiting = svc.claims.length ? h("section", {class: "hsec"}, h("h3", {tabindex: "-1", "data-f": "sclaims"}, "Waiting for You", h("span", {class: "count"}, String(svc.claims.length))),
      h("p", {class: "dhint"}, "Tutors added these sessions themselves. Each one counts once an officer says so."),
      h("ul", {class: "slog"}, svc.claims.map(c => h("li", {class: "claim"}, h("span", {class: "sd"}, shortKey(c.date)),
        h("span", {class: "sx"}, h("b", {}, c.tutor + " · " + hoursWords(c.hours)), h("small", {}, String(c.what || "Tutoring").replace(/^Tutoring Session · /, "") + (c.student ? " with " + c.student : ""))),
        h("span", {class: "sconf"}, h("button", {type: "button", class: "mini", "data-f": "sc-" + c.id, disabled: sbusy ? true : null, onclick: () => countIt(c, true)}, "Count It"),
          h("button", {type: "button", class: "mini", "data-f": "sx-" + c.id, disabled: sbusy ? true : null, onclick: () => countIt(c, false)}, "Don’t Count")))))) : null;
    body.replaceChildren(...[h("div", {class: "sbar"}, ysel, tsel), waiting, totals, add, list].filter(Boolean));
  }
  const st = $("#sstate");
  st.textContent = smsg ? smsg.text : "";
  st.className = "hstate" + (smsg && smsg.tone ? " " + smsg.tone : "");
  $("#sacts").replaceChildren(
    h("button", {type: "button", class: "btn ghost sm", "data-f": "sprint", disabled: svc && !sfailed ? null : true, onclick: printService}, icon("print"), "Print"),
    h("button", {type: "button", class: "btn sm", "data-f": "sdone", onclick: () => dlg.close()}, "Done"));
  if (focusF) focusIn(focusF);
}
async function addHours() {
  if (sbusy || !svc) return;
  const f = sform, tutor = f.tutor.replace(/\s+/g, " ").trim(), n = Number(f.hours), today = ymd(new Date());
  const bad = !tutor ? ["stname", "Add the tutor’s name."]
    : !f.date ? ["sdate", "Choose the day they tutored."]
    : f.date > today ? ["sdate", "Hours can be added once the tutoring has happened: today or earlier."]
    : !(n >= 0.25 && n <= 12) || Math.round(n * 4) !== n * 4 ? ["shours", "Hours go from 0.25 to 12, in quarter hours (like 1.5)."] : null;
  if (bad) { smsg = {text: bad[1], tone: "err"}; drawService(); focusIn(bad[0]); return; }
  sbusy = true; smsg = null; drawService();
  try {
    const r = await api("addService", {tutor, date: f.date, hours: String(n), what: f.what.replace(/\s+/g, " ").trim()});
    svc.entries.push(r.entry);
    sform = {tutor: "", date: f.date, hours: "1", what: ""};
    smsg = {text: sentence("Added " + hoursWords(r.entry.hours) + " for " + r.entry.tutor)};
    // show the new entry, whatever was chosen above
    if (syear && String(yearOf(r.entry.date)) !== syear) syear = String(yearOf(r.entry.date));
    if (stutor && stutor !== tkey(r.entry.tutor)) stutor = "";
    sbusy = false; answered(() => { drawService(); focusIn("stname"); });
  } catch (err) {
    sbusy = false;
    if (["signin", "denied", "setup"].includes(err.code)) { handle(err, false); return; }
    smsg = {text: err.code === "unknown" ? NEWER : err.message, tone: "err"};
    drawService();
  }
}
// a session a tutor added: it counts, or it doesn't
async function countIt(c, on) {
  if (sbusy || !svc) return;
  sbusy = true; smsg = null; drawService();
  try {
    takeService(await api("countNote", {id: c.id, on: on ? "yes" : "no"}));
    smsg = {text: sentence(on ? "Counted " + hoursWords(c.hours) + " for " + c.tutor : hoursWords(c.hours).replace(/^./, x => x.toUpperCase()) + " for " + c.tutor + (c.hours === 1 ? " doesn’t count" : " don’t count"))};
    if (students()) S.pull();
  } catch (err) {
    if (["signin", "denied", "setup"].includes(err.code)) { sbusy = false; handle(err, false); return; }
    smsg = {text: err.code === "unknown" ? NEWER : err.message, tone: "err"};
    if (err.code === "missing") fetchService();
  }
  sbusy = false; sconfirm = ""; answered(() => { drawService(); focusIn(svc.claims.length ? "sclaims" : "slist"); });
}
async function removeHours(id) {
  const e = svc && svc.entries.find(x => x.id === id), noted = svc && !e && svc.sessions.find(x => x.id === id && x.noted);
  if (noted) return countIt(noted, false);
  if (sbusy || !e) return;
  sbusy = true;
  try {
    await api("removeService", {id});
    svc.entries = svc.entries.filter(x => x.id !== id);
    smsg = {text: sentence("Removed " + hoursWords(e.hours) + " for " + e.tutor)};
  } catch (err) {
    if (["signin", "denied", "setup"].includes(err.code)) { sbusy = false; handle(err, false); return; }
    if (err.code === "missing") svc.entries = svc.entries.filter(x => x.id !== id);
    smsg = {text: err.message, tone: "err"};
  }
  sbusy = false; sconfirm = ""; answered(() => { drawService(); focusIn("slist"); });
}
// a plain page for a school's service-hour form: the totals, every entry, and a line for an officer to sign
function printService() {
  if (!svc) return;
  const rows = svcRows(), tot = svcTotals(rows), total = tot.reduce((n, x) => n + x.hours, 0);
  const who = stutor && tot[0] ? tot[0].name : "", scope = (syear ? yearLabel(+syear) : "All Time") + (who ? " · " + who : "");
  const table = (head, body) => h("table", {}, h("thead", {}, h("tr", {}, head.map(x => h("th", {}, x)))), h("tbody", {}, body));
  $("#printout").replaceChildren(...[
    h("h1", {}, "ISO Service Hours"),
    h("p", {class: "pmeta"}, scope + " · Printed " + new Date().toLocaleDateString(undefined, {year: "numeric", month: "long", day: "numeric"})),
    tot.length ? table(["Tutor", "Hours", "Entries"], tot.map(x => h("tr", {}, h("td", {}, x.name), h("td", {}, num(x.hours)), h("td", {}, String(x.count))))) : h("p", {}, "No hours for this period."),
    tot.length > 1 ? h("p", {}, "Total: " + hoursWords(total) + " from " + tot.length + " tutors.") : null,
    rows.length ? h("h2", {}, "Entries") : null,
    rows.length ? table(["Date", "Tutor", "Hours", "What"], rows.map(r => h("tr", {}, h("td", {}, longKey(r.date)), h("td", {}, r.tutor), h("td", {}, num(r.hours)),
      h("td", {}, [r.what, r.noted ? "(added by the tutor)" : r.auto ? "(from a booking)" : ""].filter(Boolean).join(" "))))) : null,
    h("p", {class: "psign"}, "Checked by an ISO officer: ______________________________     Date: ______________"),
    h("p", {class: "pfoot"}, "Isthmus Student Organization · Free tutoring for K–12 students in the Madison area")].filter(Boolean));
  window.print();
}
$("#svcbtn").addEventListener("click", openService);
$("#sclose").addEventListener("click", () => $("#service").close());
$("#service").addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$("#service").addEventListener("close", () => { sconfirm = ""; smsg = null; if (isBoard()) $("#svcbtn").focus({preventScroll: true}); });

/* ---------- the preview with made-up requests (on this computer only, before the dashboard is connected) ---------- */
function makeSample() {
  const names = (D.team || []).map(t => t && t.name).filter(Boolean), A = names[0] || "Officer", B = names[1] || A;
  const now = Date.now(), past = hours => new Date(now - hours * 36e5).toISOString(), two = n => String(n).padStart(2, "0");
  const on = (days, time) => { const d = new Date(); d.setDate(d.getDate() + days); return {day: d.toLocaleDateString("en-US", {weekday: "long", month: "long", day: "numeric", year: "numeric"}), time}; };
  const stamp = hours => { const d = new Date(now - hours * 36e5); return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes()); };
  const log = (...lines) => lines.map(([hours, who, text]) => stamp(hours) + " · " + who + " · " + text).join("\n");
  const list = [
    {kind: "booking", received: past(0.4), name: "Priya Shah", guardian: "Anita Shah", email: "anita.shah@example.com", session: "Initial Consultation", subject: "Algebra", grade: "Grade 8", format: "Online", ...on(2, "4:30 PM"), message: "Main goal: Getting Ahead\nPriya is doing well in class but wants to get ahead before the spring unit test.", emailed: "Confirmation (" + stamp(0.4) + ")"},
    {kind: "booking", received: past(3), name: "Marcus Johnson", guardian: "Denise Johnson", email: "djohnson@example.com", session: "Tutoring Session", subject: "Chemistry", grade: "Grade 10", format: "In-Person", ...on(3, "5:30 PM"), message: "Main goal: Homework Help\nBalancing equations and stoichiometry, mostly.", emailed: "Confirmation (" + stamp(3) + ")"},
    {kind: "message", received: past(5.5), name: "Ellie Park", email: "ellie.park@example.com", role: "Student Who Wants to Tutor", message: "Topic: Becoming a Tutor\nHi! I’m a junior and I’d love to volunteer as a Spanish tutor. Is there anything I should do besides the sign-up form?"},
    {kind: "waitlist", received: past(9), name: "Sofia Martinez", guardian: "Lucia Martinez", email: "lucia.m@example.com", session: "Tutoring Session", subject: "Spanish", grade: "Grade 6", format: "Online",
      times: "Mon, Wed, Thu (evenings)", message: "Main goal: Building Confidence\nShe’s in an immersion class and wants more speaking practice.", emailed: "Confirmation (" + stamp(9) + ")"},
    {kind: "booking", received: past(27), status: "Contacted", name: "Sofia Hernández", guardian: "Carmen Hernández", email: "carmen.h@example.com", session: "Initial Consultation", subject: "Reading", grade: "Grade 3", format: "In-Person", ...on(5, "10:00 AM"), message: "She loves graphic novels, if that helps!",
      notes: log([25, B, "Status: Contacted"], [25, B, "Emailed Carmen to confirm Saturday morning."]), updatedBy: B, updated: past(25)},
    {kind: "booking", received: past(50), name: "Noah Fischer", guardian: "Laura Fischer", email: "laura.fischer@example.com", session: "Initial Consultation", grade: "Grade 6", format: "In-Person", ...on(6, "4:30 PM")},
    {kind: "message", received: past(52), status: "Contacted", name: "Rachel Adler", email: "rachel.adler@example.com", role: "Parent/Guardian", message: "Topic: Getting a Tutor\nDo you help with ACT prep? My son is a junior.",
      notes: log([30, A, "Status: Contacted"], [30, A, "Replied: not yet, but test prep is on our list for the spring."]), updatedBy: A, updated: past(30)},
    {kind: "booking", received: past(98), status: "Cancelled", name: "Owen Park", guardian: "Grace Park", email: "grace.park@example.com", session: "Tutoring Session", subject: "Pre-Algebra", grade: "Grade 7", format: "In-Person", ...on(4, "4:30 PM"),
      emailed: "Confirmation (" + stamp(98) + "); Cancellation (" + stamp(20) + ")", notes: log([20, "Family", "Status: Cancelled (by the family, from the link in our email)"]), updatedBy: "Family", updated: past(20)},
    {kind: "booking", received: past(75), status: "Matched", name: "Liam O’Brien", guardian: "Kate O’Brien", email: "kobrien@example.com", session: "Tutoring Session", subject: "Geometry", grade: "Grade 9", format: "Online", ...on(1, "3:30 PM"), message: "Proofs are the hard part.", tutor: "Maya R.",
      notes: log([70, A, "Status: Contacted"], [60, A, "Tutor: Maya R."], [60, A, "Status: Matched"], [59, A, "Maya will start with two-column proofs."]), updatedBy: A, updated: past(59)},
    {kind: "booking", received: past(200), status: "Done", name: "Hannah Nguyen", email: "hannah.nguyen@example.com", session: "Tutoring Session", subject: "Biology", grade: "Grade 11", format: "Online", ...on(-3, "5:30 PM"), message: "Cell respiration unit.", tutor: "Jonah K.",
      notes: log([190, B, "Tutor: Jonah K."], [190, B, "Status: Matched"], [70, B, "Status: Done"], [70, B, "Finished the unit. Hannah says thanks!"]), updatedBy: B, updated: past(70)}
  ];
  const blank = {status: "New", guardian: "", role: "", subject: "", session: "", grade: "", format: "", day: "", time: "", message: "", tutor: "", notes: "", updated: "", updatedBy: "", times: "", emailed: ""};
  const after = [[930, 1110]], late = [[960, 1140]], hrs = {configured: true, session: 60, today: ymd(new Date()), team: [
    {email: "", name: A, me: true, set: true, weekly: [[], after, [], after, [], [], [[600, 780]]], off: []},
    {email: "", name: B, me: false, set: true, weekly: [[], [], late, [], late, [], []], off: [ymd(new Date(now + 9 * 864e5))]},
    {email: "new.officer@example.org", name: "", me: false, set: false, weekly: emptyWeek(), off: []}
  ].filter((t, i) => i !== 1 || B !== A)};
  const day = n => ymd(new Date(now - n * 864e5));
  const service = [{id: "s1", date: day(12), tutor: "Maya R.", hours: 2, what: "Two weekly geometry sessions", by: A}, {id: "s2", date: day(4), tutor: "Jonah K.", hours: 1.5, what: "Biology review before a unit test", by: B}];
  // made-up tutors who signed up on the website: [card name, full name, school, year, subjects, grades, format, schools they meet near, days, bio, status, age]
  const tutors = [
    ["Leo P.", "Leo Park", "Vel Phillips Memorial High School", "10th Grade", ["Pre-Algebra", "Algebra"], ["Middle School"], "In-Person", ["Vel Phillips Memorial High School"], ["Tue", "Fri"], "Math team member. I like games that teach math.", "Waiting", "13 to 17"],
    ["Nora Z.", "Nora Zhang", "Waunakee Community High School", "12th Grade", ["Chemistry", "Physics"], ["High School"], "Online", [], ["Tue", "Thu"], "Chemistry lab assistant. Safety goggles on!", "Waiting", "18 or Older"],
    ["Maya R.", "Maya Rivera", "Madison West High School", "12th Grade", ["Geometry", "Algebra"], ["Middle School", "High School"], "Either", ["Madison West High School", "Edgewood High School"], ["Mon", "Wed"], "Proofs finally clicked for me in 10th grade.", "Verified", "18 or Older"],
    ["Jonah K.", "Jonah Kim", "Madison East High School", "11th Grade", ["Spanish", "Reading"], ["Elementary", "Middle School"], "In-Person", ["Madison East High School"], ["Tue", "Thu"], "Bilingual at home. Patient with beginners.", "Listed", "13 to 17"],
    ["Ravi U.", "Ravi Upadhyay", "Madison West High School", "11th Grade", ["Algebra", "Physics"], ["High School"], "Either", ["Madison West High School"], ["Fri"], "", "Hidden", "13 to 17"]
  ].map(([name, fullName, school, year, subjects, levels, format, areas, days, bio, status, age], i) => ({id: "t" + (0xa1b2c3d4e50 + i).toString(16), name, fullName,
    email: fullName.toLowerCase().replace(/ /g, ".") + "@example.org", school, year, subjects, levels, format, areas, days, taking: true, bio, status, age, created: past(30 + i * 40),
    verifiedBy: status === "Verified" ? A + ", " + day(6) : ""}));
  return {alerts: true, family: true, hours: hrs, service, tutors, families: 4, items: list.map((it, i) => ({...blank, id: "sample" + (i + 1), row: i + 2, ...it}))};
}
function sampleApi(action, f) {
  return new Promise(done => setTimeout(() => done(answer()), 240)); // a short pause, like a real round trip
  function answer() {
    if (action === "list") return {ok: true, me, tutorsWaiting: sample.tutors.filter(t => t.status === "Waiting").length, alerts: sample.alerts, family: sample.family, links: true, reminders: new Date(Date.now() - 20 * 36e5).toISOString(), sheetUrl: "", items: sample.items.map(it => ({...it})), hours: JSON.parse(JSON.stringify(sample.hours))};
    if (action === "hours") return {ok: true, hours: JSON.parse(JSON.stringify(sample.hours))};
    if (action === "tutors") return {ok: true, tutors: sample.tutors.map(t => ({...t})), families: sample.families};
    if (action === "setTutor") {
      const t = sample.tutors.find(x => x.id === f.id);
      if (!t) return {ok: false, error: "missing", message: "That tutor wasn’t found. They may have deleted their account."};
      t.status = f.status; t.verifiedBy = f.status === "Verified" ? me.name + ", " + ymd(new Date()) : "";
      return {ok: true, tutors: sample.tutors.map(x => ({...x})), families: sample.families};
    }
    if (action === "saveHours") {
      const m = sample.hours.team.find(t => t.me);
      m.weekly = JSON.parse(f.weekly).map(tidyRanges); m.off = JSON.parse(f.off); m.set = true; sample.hours.configured = true;
      return {ok: true, hours: JSON.parse(JSON.stringify(sample.hours))};
    }
    if (action === "alerts") { sample.alerts = f.on === "on"; return {ok: true, alerts: sample.alerts}; }
    if (action === "family") { sample.family = f.on === "on"; return {ok: true, family: sample.family}; }
    const stampNow = () => { const d = new Date(), two = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes()); };
    const mailed = (it, label) => { if (sample.family && it.email) it.emailed = [it.emailed, label + " (" + stampNow() + ")"].filter(Boolean).join("; "); };
    if (action === "service") {
      const sessions = sample.items.filter(it => it.kind === "booking" && it.status === "Done" && it.tutor && dayOf(it.day))
        .map(it => ({id: it.id, date: ymd(dayOf(it.day)), tutor: it.tutor, hours: 1, what: [it.session, it.subject, it.grade].filter(Boolean).join(" · ")}));
      return {ok: true, session: 60, sessions, entries: sample.service.map(e => ({...e}))};
    }
    if (action === "addService") {
      const n = Number(f.hours);
      if (!f.tutor || !f.date || f.date > ymd(new Date()) || !(n >= 0.25 && n <= 12)) return {ok: false, error: "bad", message: "Check the tutor, the day and the hours."};
      const e = {id: "s" + Date.now().toString(16), date: f.date, tutor: f.tutor, hours: n, what: f.what || "", by: me.name};
      sample.service.push(e);
      return {ok: true, entry: {...e}};
    }
    if (action === "removeService") {
      const i = sample.service.findIndex(e => e.id === f.id);
      if (i < 0) return {ok: false, error: "missing", message: "Those hours weren’t found. Refresh to see the latest."};
      sample.service.splice(i, 1);
      return {ok: true};
    }
    if (action === "openTimes") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date || "")) return {ok: false, error: "bad", message: "Choose a day."};
      if (!sample.hours.configured) return {ok: true, configured: false, times: []};
      const d = keyDate(f.date), L = sample.hours.session || 60, free = new Map();
      sample.hours.team.forEach(o => { if (o.set && !o.off.includes(f.date)) (o.weekly[d.getDay()] || []).forEach(r => { for (let t = r[0]; t + L <= r[1]; t += L) free.set(t, (free.get(t) || 0) + 1); }); });
      const booked = sample.items.filter(x => x.kind === "booking" && !CLOSED.includes(x.status) && x.id !== f.id && dayOf(x.day) && ymd(dayOf(x.day)) === f.date).map(x => x.time);
      return {ok: true, configured: true, times: [...free.keys()].sort((a, b) => a - b).filter(t => booked.filter(b => b === clock(t)).length < free.get(t)).map(clock)};
    }
    const it = sample.items.find(x => x.id === f.id);
    if (!it) return {ok: false, error: "missing", message: "That request wasn’t found."};
    if (action === "delete") { sample.items = sample.items.filter(x => x !== it); return {ok: true, id: it.id}; }
    if (action === "move") {
      if (it.kind !== "booking" || CLOSED.includes(it.status)) return {ok: false, error: "bad", message: "This booking is marked " + it.status + ". Change its status first to move it."};
      const day = keyDate(f.date).toLocaleDateString("en-US", {weekday: "long", month: "long", day: "numeric", year: "numeric"}), words = (x, t) => x.replace(/, \d{4}$/, "") + " at " + t;
      if (day === it.day && f.time === it.time) return {ok: false, error: "bad", message: "That’s the time it already has."};
      const note = "Moved to " + words(day, f.time) + " (was " + words(it.day, it.time) + ")";
      it.day = day; it.time = f.time;
      it.notes = [it.notes, stampNow() + " · " + me.name + " · " + note].filter(Boolean).join("\n");
      it.updated = new Date().toISOString(); it.updatedBy = me.name;
      mailed(it, "New time");
      return {ok: true, item: {...it}};
    }
    const log = [];
    if (f.status !== undefined && f.status !== it.status) {
      if (!STEPS[it.kind].includes(f.status)) return {ok: false, error: "bad", message: "That status isn’t one of the choices."};
      it.status = f.status; log.push("Status: " + f.status);
      if (f.status === "Cancelled" && it.kind === "booking" && ahead(it)) mailed(it, "Cancellation");
    }
    if (f.tutor !== undefined && f.tutor !== it.tutor) { it.tutor = f.tutor; log.push(f.tutor ? "Tutor: " + f.tutor : "Tutor removed"); }
    if (f.note) log.push(f.note);
    if (log.length) {
      const d = new Date(), two = n => String(n).padStart(2, "0"), stamp = d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes());
      it.notes = [it.notes].concat(log.map(l => stamp + " · " + me.name + " · " + l)).filter(Boolean).join("\n");
      it.updated = d.toISOString(); it.updatedBy = me.name;
    }
    return {ok: true, item: {...it}};
  }
}

/* ---------- the Students side ---------- */
const S = window.MSTO_STUDENTS({$, $$, h, icon, row, none, api, react, toast, soft, answered, wide, clip, CLOSED, NEWER, cls, tight, initials, copy, mailText, mailAddr, shortDay, dayOf, ymd, verifiedMark, isBoard, openRequest, slide,
  items: () => items, tutors: () => tut && tut.list, tutorsFailed: () => tfailed, me: () => me, shown: () => side === "students", today: isoToday, first: firstWord, sessionHours: () => sessionLen() / 60,
  back: () => closeDetail(true), reload: () => load(false), changed: () => { drawDetail(); drawClaims(); },
  forget: ids => { // a student was deleted, and their requests with them
    ids.forEach(id => { gone.add(id); delete drafts[id]; });
    items = items.filter(i => !ids.includes(i.id));
    if (svc) svc.sessions = svc.sessions.filter(x => !ids.includes(x.id));
    if (ids.includes(selected)) selected = null;
    render(); load(false);
  }});

syncTheme();
gate();
})();
