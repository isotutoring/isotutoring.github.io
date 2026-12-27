/* ISO Sign-In for students, families and tutors (account/index.html).
   Everyone signs in with Google. Students and families add a rough location (the school nearest them, or their device's location rounded
   to about a kilometer, before it leaves this page) and get pages of their own: their sessions, to move or cancel, their tutor, how it's
   going, and the tutors nearest them. Tutors make a card that an ISO officer checks before families can see it. After that they see their
   sessions, students and service hours here, and write a short note after each session. What this page shares with the Officer Dashboard,
   like the topics and the drawings of someone's progress, is in study.js. The page talks only to ISO's request backend
   (backend/google-apps-script/Code.gs) and keeps nothing on this computer: signing out clears it. */
(() => {
"use strict";
// never inside another site's frame, where a hidden page could trick someone into clicking something
if (window.top !== window.self) { document.documentElement.textContent = ""; return; }

const D = window.MSTO || {}, G = window.MSTO_GEO || null, S = window.MSTO_STUDY;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const ENDPOINT = String(D.endpoint || "").trim(), CLIENT = String(D.googleClientId || "").trim();
const SCHOOL_LIST = D.schools || [], SCHOOLS = SCHOOL_LIST.map(s => s.name);
const SHORT = Object.fromEntries(SCHOOL_LIST.map(s => [s.name, s.short || s.name]));
const SUBJECTS = (D.subjects || []).map(s => s.n);
const GRADES = ["Kindergarten"].concat(Array.from({length: 12}, (_, i) => "Grade " + (i + 1)));
const YEARS = ["9th Grade", "10th Grade", "11th Grade", "12th Grade", "College"];
const LEVELS = ["Elementary", "Middle School", "High School"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const FORMATS = [["Either", "In Person or Online"], ["In-Person", "In Person"], ["Online", "Online"]];
const OTHER = "Another School";
// The schools a tutor can say they go to (moreSchools and colleges are in data.js), so few of them need to type one
const SCHOOL_GROUPS = [
  {group: "High Schools", list: [...new Set(SCHOOLS.concat(D.moreSchools || []))].sort((a, b) => a.localeCompare(b))},
  {group: "Colleges", list: D.colleges || []},
  {group: "Something Else", list: ["Homeschool", "Online School", OTHER]}
];
const KNOWN = SCHOOL_GROUPS.flatMap(g => g.list).filter(s => s !== OTHER);
const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
const TCOL = ["var(--f-math)", "var(--f-science)", "var(--f-social)", "var(--f-english)", "var(--f-languages)", "var(--f-testprep)"];
const STATUS = {
  Waiting: ["var(--f-english)", "Waiting for an Officer", "Thanks for signing up! An ISO officer will check your card soon. Families can’t see it until then. After that, your students, sessions and service hours show here too."],
  Listed: ["var(--f-science)", "Your Card Is on the Website", "Families can find you on the Tutors page and the map. An officer may verify you later."],
  Verified: ["var(--verified)", "Verified by ISO", "Your card is on the website with the blue check, so families know an officer has verified you."],
  Hidden: ["var(--muted)", "Your Card Is Hidden", "An officer has taken your card off the website for now. Contact ISO if you have questions."]
};

// "google": the real sign-in. "emulator": backend/dev/emulator.js on this computer. "sample": made-up tutors in this page only.
let mode = ENDPOINT && CLIENT && CLIENT !== "local-emulator" ? "google" : LOCAL && ENDPOINT && CLIENT === "local-emulator" ? "emulator" : "";
let role = /[?&]as=tutor\b/.test(location.search) ? "tutor" : "student";
let token = "", tokenExp = 0, who = null, me = null, signedIn = false, editing = false, draft = null, confirmDel = false;
let near = null, nearErr = "", busy = false, sample = null, toastT = 0;
// mine: what someone has coming up, and a tutor's hours. change: the session a family is moving or cancelling, {s, to, date, time, msg}
let mine = null, mineErr = "", note = "", change = null;
// tab: the page that's open, as in the address. plain: a backend from before progress and matches (or the sample), so those parts stay away
let tab = "", plain = false;
// pen: the note a tutor is writing. kept: one they were writing when their sign-in ran out. drop: a note they may remove. kid: whose
// progress is showing, in a family with more than one student. all: the lists that are shown in full
let pen = null, kept = null, drop = "", kid = "", all = {};
// null until a family's page first opens: then it starts from their profile (their student's subjects, how they meet)
const filt = {subject: null, how: null};

/* ---------- small helpers ---------- */
// Elements are built from text nodes only: whatever anyone typed is shown as text, never run as code.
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
const NS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v));
  kids.forEach(k => k && el.append(k));
  return el;
}
function icon(name, cls = "ic") { return svgEl("svg", {class: cls, "aria-hidden": "true"}, svgEl("use", {href: "#i-" + name})); }
function badge() { return h("span", {class: "vtip", role: "img", "aria-label": "Verified by ISO", title: "Verified by ISO: an officer has checked this tutor"}, icon("verified", "vbadge")); }
function toast(msg, bad) {
  const t = $("#toast");
  t.textContent = msg; t.classList.toggle("bad", !!bad); t.classList.add("on");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), bad ? 6500 : 3400);
}
function say(msg, tone) { const m = $("#gmsg"); m.textContent = msg || ""; m.className = "gmsg" + (tone ? " " + tone : ""); }
function fail(code, message) { const e = new Error(message); e.code = code; return e; }
// the first letter of a name as a plain capital, so “Élan” gives E
const letter = s => { const l = String(s || "").normalize("NFD").charAt(0).toUpperCase(); return LETTERS.includes(l) ? l : ""; };
const firstName = s => String(s || "").trim().split(/\s+/)[0] || "";
const initials = n => String(n || "?").replace(/[^\p{L}\p{N}\s]/gu, "").trim().split(/\s+/).map(w => w[0] || "").join("").slice(0, 2).toUpperCase() || "?";
function colorOf(id) { let x = 7; for (const c of String(id)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return TCOL[x % TCOL.length]; }
const shortSchool = s => SHORT[s] || s;
const fmtWords = f => f === "In-Person" ? "In person" : f === "Online" ? "Online" : "In person or online";
const milesWords = m => m < .5 ? "Under half a mile away" : "About " + (m < 10 ? m.toFixed(1).replace(/\.0$/, "") : Math.round(m)) + (m >= .95 && m < 1.05 ? " mile" : " miles") + " away";

/* ---------- the theme switch, as on the rest of the site ---------- */
const dark = () => root.dataset.theme === "dark"; // daylight, unless someone has chosen the night
function syncTheme() {
  const btn = $("#themebtn"), d = dark();
  btn.setAttribute("aria-label", d ? "Switch to light mode" : "Switch to dark mode"); btn.setAttribute("aria-pressed", String(d));
  $('meta[name="theme-color"]').setAttribute("content", getComputedStyle(root).getPropertyValue("--lake").trim());
}
// from page to page the lake at the top stays, and its shore glides to where the next one has it. From further down, it comes in from above (flow.css)
const turn = () => { const s = $$(".phead .shore").find(x => x.getClientRects().length); return s && s.getBoundingClientRect().bottom > 72 ? "sail" : "pour"; };
const melt = (kind, change, late) => window.MSTO_MELT ? window.MSTO_MELT(kind, change, late, kind === "page" ? turn() : undefined) : change(), soft = change => melt("swap", change), answered = change => melt("swap", change, true); // a click's change melts in (press.js)
$("#themebtn").addEventListener("click", () => melt("theme", () => {
  root.classList.add("theming"); root.dataset.theme = dark() ? "light" : "dark";
  try { localStorage.setItem("msto-theme", root.dataset.theme); } catch (_) {}
  syncTheme();
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theming")));
}));

/* ---------- signing in ---------- */
function drawGate() {
  const t = role === "tutor";
  $$("#roles .chip").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.role === role)));
  $("#g-t").textContent = (t ? "Tutor" : "Student") + " Sign-In";
  $$("#glead span").forEach((s, i) => s.classList.toggle("on", t === !!i));
  $("#otag").textContent = t ? "Tutors" : "Students";
  document.title = (t ? "Tutor" : "Student") + " Sign-In – ISO";
  if (mode === "emulator") $("#gbtn").replaceChildren(h("div", {class: "gtests"}, TESTERS[role].map(([one, email, name], i) =>
    h("button", {type: "button", class: "btn" + (i ? " ghost" : ""), id: i ? null : "testbtn", onclick: () => testSignIn(email, name)}, "Sign In as " + one))));
}
// Noah's family and Maya come with the emulator's sample data, and already have sessions and notes
const TESTERS = {
  student: [["Test Student", "student@example.org", "Test Parent"], ["Noah’s Family", "gkim@example.com", "Grace Kim"]],
  tutor: [["Test Tutor", "tutor@example.org", "Test Tutor"], ["Maya", "sample.tutor0@example.org", "Maya Rample"]]
};
$("#roles").addEventListener("click", e => {
  const b = e.target.closest(".chip");
  if (!b || b.dataset.role === role) return;
  role = b.dataset.role;
  history.replaceState(null, "", "?as=" + role);
  soft(drawGate);
});

function startUp() {
  drawGate();
  if (mode === "google") return startGoogle();
  if (mode === "emulator") return say("Local emulator: this test sign-in works only on this computer.");
  const box = $("#gset");
  box.hidden = false;
  box.append(h("p", {}, !ENDPOINT
    ? "Signing in needs ISO’s request backend and a Google sign-in. An officer can set up both by following backend/README.md."
    : "Almost there: signing in still needs the Google sign-in Client ID in assets/js/data.js. See backend/README.md."));
  if (LOCAL) box.append(h("p", {class: "gtry"}, "On this computer, you can try this page first with made-up tutors."),
    h("button", {type: "button", class: "btn", onclick: startSample}, "Preview With Sample Data"));
}
function startGoogle() {
  const wait = h("span", {class: "gwait"}, "Loading Google sign-in…"); // holds the button's place
  $("#gbtn").append(wait);
  const s = document.createElement("script");
  s.src = "https://accounts.google.com/gsi/client"; s.async = true;
  s.onload = () => {
    try {
      google.accounts.id.initialize({client_id: CLIENT, callback: onCredential, auto_select: false, cancel_on_tap_outside: true, context: "signin", itp_support: true, use_fedcm_for_prompt: true});
      googleButton();
    } catch (_) { wait.remove(); say("Google sign-in couldn’t start. Please try again later.", "err"); }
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
  who = {name: String(c.name || ""), email: String(c.email || "")};
  load();
}
// The emulator's stand-in for Google accepts this made-up token. The real backend never would: Google didn't sign it.
function testSignIn(email, name) {
  const enc = o => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), now = Math.floor(Date.now() / 1000);
  onCredential({credential: enc({alg: "none", typ: "JWT"}) + "." + enc({iss: "https://accounts.google.com", aud: CLIENT, email, email_verified: true, name, iat: now, exp: now + 3600}) + ".local"});
}
function startSample() {
  mode = "sample"; sample = {acct: null};
  who = {name: role === "tutor" ? "Sample Tutor" : "Sample Parent", email: "you@example.org"};
  load();
}
// ranOut: Google's sign-in lasts an hour. A note a tutor was writing then is still there if they sign in again
function signOut(msg, ranOut) {
  kept = ranOut && pen && who ? {pen, email: who.email} : null;
  if (mode === "google" && window.google && google.accounts) google.accounts.id.disableAutoSelect();
  if (mode === "sample") mode = "";
  token = ""; tokenExp = 0; who = null; me = null; signedIn = false; near = null; nearErr = ""; editing = false; draft = null; confirmDel = false;
  mine = change = pen = null; mineErr = note = drop = kid = tab = ""; plain = false; all = {};
  filt.subject = filt.how = null;
  if (!kept) history.replaceState(null, "", "?as=" + role); // the page they were on goes too
  melt("page", () => {
    $("#app").hidden = true; $("#app").textContent = ""; $("#me").hidden = true; $("#mename").textContent = $("#avatar").textContent = ""; $("#gate").hidden = false;
    drawGate(); say(msg || "", msg && /again|wrong|couldn/.test(msg) ? "err" : "");
    if (mode === "google") googleButton();
    $("#g-t").focus({preventScroll: true}); scrollTo({top: 0, behavior: "instant"});
  });
}
$("#signout").addEventListener("click", () => signOut("You’re signed out."));

/* ---------- talking to the backend ---------- */
async function post(fields) {
  let data = null, answered = false;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 25000);
  try {
    // a plain form post, like the site's own forms: browsers send it without a preflight, which Google Apps Script can't answer
    const res = await fetch(ENDPOINT, {method: "POST", body: new URLSearchParams(fields), signal: ctl.signal, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer"});
    answered = true;
    data = await res.json().catch(() => null);
  } catch (_) { /* offline, blocked or too slow */ }
  finally { clearTimeout(timer); }
  if (!data) throw fail("network", answered ? "ISO’s backend answered with an error page. Please try again in a little while." : "Couldn’t reach ISO. Check your connection and try again.");
  return data;
}
async function api(action, fields = {}) {
  if (mode === "sample") return sampleApi(action, fields);
  if (!token || Date.now() >= tokenExp) throw fail("signin", "Your sign-in expired. Please sign in again.");
  const data = await post({...fields, account: action, token});
  // "unknown": a backend that doesn't know this request. No message at all: a backend from before accounts, which
  // reads the post as a booking, turns it down, and saves nothing. Either way, sign-in isn't on yet.
  if (data.ok === false && (data.error === "unknown" || !data.message)) throw fail("unknown", "Sign-in isn’t switched on yet. Please check back soon.");
  if (!data.ok) throw fail(data.error || "server", data.message || "Something went wrong on our side. Please try again.");
  return data;
}

async function load() {
  say(mode === "sample" ? "Opening the sample…" : "Signing you in…");
  try {
    const r = await api("me", {full: "yes"});
    me = r.me; signedIn = true;
    if (r.mine) take(r.mine); else plain = !!me; // a newer backend sends someone's own page along
    if (kept && kept.email === (who && who.email)) pen = kept.pen;
    kept = null;
    melt("page", () => {
      // an existing account decides which page you see, whichever button you came in with
      if (me && me.role !== role) { role = me.role; history.replaceState(null, "", "?as=" + role + location.hash); drawGate(); }
      say("");
      $("#gate").hidden = true; $("#app").hidden = false;
      $("#avatar").textContent = initials(who && who.name); $("#mename").textContent = (who && who.name) || ""; $("#me").hidden = false;
      draw();
      if (me) { if (!mine) findMine(); if (me.role === "student") findNear(); }
    });
  } catch (err) {
    say(err.message, "err");
    token = ""; signedIn = false;
    if (mode === "sample") mode = "";
  }
}

async function findNear() {
  near = null; nearErr = "";
  try { near = await api("nearby"); }
  catch (err) {
    if (err.code === "signin") return signOut(err.message, true);
    nearErr = err.message;
  }
  if (me && me.role === "student" && !editing) refreshNear();
}

/* ---------- what you see once signed in ---------- */
// Everyone's pages are tabs above the title. Each has its own address, so the back button goes from one to the other
const TABS = {
  student: [["home", "Home"], ["progress", "Progress"], ["tutors", "Tutors"], ["profile", "Profile"]],
  tutor: [["home", "Home"], ["students", "Students"], ["hours", "Hours"], ["card", "My Card"]]
};
const onSite = () => me.status === "Listed" || me.status === "Verified"; // an officer has put this tutor's card on the website
// a tutor who's still waiting for that has one page: where their card stands
const tabs = () => me.role === "student" ? TABS.student.filter(t => !plain || t[0] !== "progress") : onSite() && !plain ? TABS.tutor : [];
function openTab() { const l = tabs(), at = location.hash.slice(1); return l.some(t => t[0] === at) ? at : l.length ? "home" : "one"; }
// each page: its title, what goes under it, and what's on it
const PAGES = {
  student: {
    home: [() => "Hi, " + firstName(me.name) + ".", null, studentHome],
    progress: [() => whose() + " Progress", null, progressPage],
    tutors: [() => "Tutors Near You", null, tutorsPage],
    profile: [() => "Your Profile", null, () => [profile()]]
  },
  tutor: {
    one: [() => "Hi, " + firstName(me.publicName || me.name) + ".", () => onSite() ? "Your sessions, your service hours and your card." : "This is your tutor card and where it stands.", tutorPage],
    home: [() => "Hi, " + firstName(me.publicName || me.name) + ".", null, tutorHome],
    students: [() => "Your Students", null, studentsPage],
    hours: [() => "Service Hours", null, () => [pending() || h("section", {class: "aprof hoursbox", "aria-label": "Service Hours"}, serviceHours(12))]],
    card: [() => "Your Tutor Card", null, () => [cardStatus(), yourCard()]]
  }
};
function draw(focus = true) {
  const app = $("#app"), form = !me || editing;
  tab = form ? "" : openTab();
  const [title, sub] = form ? [] : PAGES[me.role][tab];
  app.replaceChildren(form ? (role === "tutor" ? tutorForm() : studentForm()) : h("div", {}, head(title(), sub && sub(), tabs()), h("div", {class: "wrap abody", id: "page"})));
  if (!form) refresh();
  if (focus) { const t = $("h1", app); if (t) t.focus({preventScroll: true}); window.scrollTo({top: 0, behavior: "instant"}); } // iPhones don’t move the page for a focused heading
}
// what's under the title, drawn again when something in it changes
function refresh() {
  const box = $("#page");
  if (box && me && !editing) box.replaceChildren(...PAGES[me.role][tab][2]().flat().filter(Boolean));
}
function retitle() { $("#app h1").textContent = PAGES[me.role][tab][0](); refresh(); } // when the title may say something else too: another student's name
function go(id) {
  if (id === tab) return;
  history.pushState(null, "", location.pathname + location.search + (id === "home" ? "" : "#" + id));
  melt("page", turnTo);
}
function turnTo() { // the page the address says. A note that's being written stays
  editing = confirmDel = false; draft = change = null; note = drop = ""; all = {};
  draw(false);
  window.scrollTo({top: 0, behavior: "instant"});
  const b = $(".tabs [aria-pressed=true]"); if (b) b.focus({preventScroll: true});
}
history.scrollRestoration = "manual";
addEventListener("popstate", e => {
  if (!me || !signedIn || (!editing && openTab() === tab)) return;
  if (e.hasUAVisualTransition) turnTo(); else melt("page", turnTo);
});
$(".skip").addEventListener("click", e => { e.preventDefault(); $("#main").focus(); }); // the address says which page is open, so it keeps out of that
function edit() { melt("page", () => { editing = true; draft = null; confirmDel = false; draw(); }); }
function cancelEdit() { melt("page", () => { editing = false; draft = null; draw(); if (me && me.role === "student" && !near) findNear(); }); }

// a part of a page: its title, a line under it, and what's in it
const part = (id, title, sub, ...kids) => h("section", {class: "apart", "aria-labelledby": id}, h("h2", {id}, title), sub ? h("p", {class: "asub"}, sub) : null, kids);
const button = (label, run, cls = "btn sm ghost", more = {}) => h("button", Object.assign({type: "button", class: cls, onclick: run}, more), label);
const FEW = 5; // a long list starts with this many
const showAll = (key, n) => h("div", {class: "actions"}, button("Show All " + n, () => soft(() => { all[key] = true; refresh(); })));
// until the answer about this person's sessions is here: a line that says so, or what went wrong and a way to try again
const pending = () => mineErr ? none(mineErr, again(() => { findMine(); refresh(); })) : mine ? null : none("One moment…");

// form parts
function field(label, control, hint) { return h("label", {class: "af"}, h("span", {class: "lab"}, label), control, hint ? h("small", {}, hint) : null); }
function group(label, control, hint, props = {}) { return h("fieldset", Object.assign({class: "af"}, props), h("legend", {}, label), control, hint ? h("small", {}, hint) : null); }
function input(value, set, props = {}) { return h("input", Object.assign({type: "text", value: value || "", oninput: e => set(e.target.value)}, props)); }
function select(opts, value, set, first) {
  const one = o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h("option", {value: v, selected: v === value}, l); };
  return h("select", {onchange: e => set(e.target.value)}, first ? h("option", {value: ""}, first) : null,
    opts.map(o => o.group ? h("optgroup", {label: o.group}, o.list.map(one)) : one(o)));
}
function pills(opts, value, pick) {
  const box = h("div", {class: "achips"});
  opts.forEach(([v, label]) => box.append(h("button", {type: "button", class: "chip", "aria-pressed": String(v === value), onclick: e => {
    const c = e.currentTarget;
    soft(() => { $$(".chip", box).forEach(b => b.setAttribute("aria-pressed", String(b === c))); pick(v); });
  }}, label)));
  return box;
}
function multi(opts, list, max, many) {
  const box = h("div", {class: "achips" + (many ? " many" : "")});
  opts.forEach(o => {
    const [v, label] = Array.isArray(o) ? o : [o, o];
    box.append(h("button", {type: "button", class: "chip", "aria-pressed": String(list.includes(v)), onclick: e => {
      const b = e.currentTarget, on = list.includes(v);
      if (on) list.splice(list.indexOf(v), 1);
      else { if (list.length >= max) { toast("You can choose up to " + max + "."); return; } list.push(v); }
      b.setAttribute("aria-pressed", String(!on));
    }}, label));
  });
  return box;
}
function check(text, on, set) {
  return h("label", {class: "acheck"}, h("input", {type: "checkbox", checked: on, onchange: e => set(e.target.checked)}), h("span", {}, text));
}
const terms = () => ["I agree to ISO’s ", h("a", {href: "../#terms", target: "_blank", rel: "noopener"}, "Terms"), " and ", h("a", {href: "../#privacy", target: "_blank", rel: "noopener"}, "Privacy"), " page"];
// the top of a page: its name on the lake, like everywhere on the site. The water rests while it's off the screen
const rest = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle("still", !e.isIntersecting))) : null;
if (rest) rest.observe($("#gate .shore"));
function head(title, sub, list = []) {
  const shore = $("#gate .shore").cloneNode(true); shore.classList.remove("still");
  $(".boat", shore).style.setProperty("--at", role === "tutor" ? "78%" : "66%"); if (rest) rest.observe(shore);
  return h("div", {class: "phead"}, h("div", {class: "wrap"},
    list.length ? h("div", {class: "seg tabs", role: "group", "aria-label": "Your pages"}, list.map(([id, label]) => h("button", {type: "button", class: "chip", "aria-pressed": String(id === tab), onclick: () => go(id)}, label))) : null,
    h("h1", {tabindex: "-1"}, title), sub ? h("p", {class: "lead"}, sub) : null), shore);
}
function formBar(label, err) {
  const btn = h("button", {type: "submit", class: "btn"}, label);
  return {btn, bar: h("div", {class: "abar"}, btn, me ? h("button", {type: "button", class: "btn ghost", onclick: cancelEdit}, "Cancel") : null), err};
}

async function save(fields, err, btn) {
  if (busy) return;
  busy = true; btn.classList.add("busy"); btn.setAttribute("aria-busy", "true");
  try {
    const first = !me, r = await api("save", fields);
    me = r.me; editing = false; draft = null; kid = ""; filt.subject = filt.how = null;
    toast(first ? (me.role === "tutor" ? "Your card is in! An officer will check it soon." : "You’re signed up!") : "Saved.");
    melt("page", () => { draw(); findMine(); if (me.role === "student") findNear(); });
  } catch (e) {
    btn.classList.remove("busy"); btn.removeAttribute("aria-busy"); // once it's saved, the button goes with the form
    if (e.code === "signin") return signOut(e.message, true);
    err.textContent = e.message;
  } finally { busy = false; }
}

/* ---------- sessions: a family's own, to move or cancel right here; a tutor's, with their service hours ---------- */
const dayOf = k => { const [y, m, d] = k.split("-"); return new Date(+y, m - 1, +d); };
const keyOf = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const inWords = (k, how) => dayOf(k).toLocaleDateString(undefined, how);
const longDay = k => inWords(k, {weekday: "long", month: "long", day: "numeric"});
const tied = s => String(s).replace(/ (?=[AP]M\b|\d|\p{L}\.)/gu, "\u00a0"); // “Grade 8”, “December 27”, “at 1:00 PM” and “Maya R.” each stay on one line

// what the backend sends for someone's own page: their sessions and progress, or a tutor's sessions, students and notes
function take(got) { mine = got; mineErr = ""; plain = me.role === "student" ? !got.history : !!got.checked && !got.notes; }
async function findMine() {
  const asked = token;
  let got = null, bad = "";
  mine = null; mineErr = "";
  try { got = await api("sessions", {full: "yes"}); }
  catch (err) {
    if (asked !== token) return;
    if (err.code === "signin") return signOut(err.message, true);
    if (err.code === "unknown") got = {none: true}; // a backend from before this part of the page, which then stays away
    else bad = err.message;
  }
  if (asked !== token || !me) return; // they signed out before it came
  const had = tabs().length;
  if (got) take(got); else mineErr = bad;
  if (!editing) answered(() => { if (tabs().length === had) retitle(); else draw(false); });
}
// a family's sessions, drawn again in place while they move or cancel one
function drawMine() {
  const box = $("#mine");
  if (!box) return;
  $("#minenote").textContent = note;
  box.replaceChildren(familyList());
}
const familyList = () => pending() || (mine.upcoming.length ? h("ul", {class: "slist"}, mine.upcoming.map(familySession)) : none("Nothing is booked with " + ((who && who.email) || "your email") + " yet.", toBook()));
// one session: the day on a tile, then the time and what it is
function session(s, what, more, open) {
  return h("li", {class: "asess" + (open ? " open" : "")},
    h("span", {class: "sday", "aria-hidden": "true"}, h("i", {}, inWords(s.date, {month: "short"})), h("b", {}, dayOf(s.date).getDate())),
    h("div", {}, h("h3", {}, inWords(s.date, {weekday: "long"}), h("span", {class: "sr"}, ", " + inWords(s.date, {month: "long", day: "numeric"})), s.time ? tied(" at " + s.time) : ""), h("p", {}, tied(what))),
    more ? h("div", {class: "schange"}, more) : null);
}

// The open times, asked for when someone wants to move a session: {"2026-12-28": ["3:30 PM"]}. They come from the hours officers
// set. Until an officer sets theirs, or if the backend can't be reached, they're the usual hours in data.js, as on the Book page.
let times = null, timesAt = 0;
async function openTimes(fresh) {
  if (times && !fresh && Date.now() - timesAt < 300000) return;
  const [m, d, y] = new Date().toLocaleDateString("en-US", {timeZone: "America/Chicago"}).split("/"); // Madison's day, wherever someone is
  const from = new Date(+y, m - 1, +d + (D.minDays ?? 2)), to = new Date(+y, m - 1, +d + (D.maxWeeks ?? 8) * 7);
  let live = null;
  try {
    const u = new URL(ENDPOINT, location.href);
    u.searchParams.set("action", "times"); u.searchParams.set("from", keyOf(from)); u.searchParams.set("to", keyOf(to));
    live = await fetch(u.href, {cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer"}).then(r => r.json());
  } catch (_) { /* the usual hours, then */ }
  const set = live && live.ok && live.configured === true && live.times, all = {};
  for (const day = new Date(from); day <= to; day.setDate(day.getDate() + 1)) {
    const k = keyOf(day), open = (D.blocked || []).includes(k) ? [] : (set ? set[k] : (D.avail || {})[day.getDay()]) || [];
    if (open.length) all[k] = open;
  }
  times = all; timesAt = Date.now();
}
function familySession(s) {
  const c = change && change.s === s ? change : null;
  const act = (label, run, cls = "btn sm ghost") => h("button", {type: "button", class: cls, onclick: run}, label);
  const msg = c ? h("p", {class: "aerr", role: "alert"}, c.msg) : null;
  let more;
  if (!s.key) more = h("p", {class: "hint"}, "To change this one, reply to the email we sent you.");
  else if (!c) more = h("div", {class: "abar"}, act("Choose a New Time", () => begin(s, "move")), act("Cancel This Session", () => begin(s, "cancel")));
  else if (c.to === "cancel") more = [h("p", {class: "sask"}, "Cancel this session?"), msg,
    h("div", {class: "abar"}, act("Yes, Cancel It", e => sendChange(e.currentTarget), "btn sm"), act("Keep My Session", stay))];
  else {
    const days = Object.keys(times || {});
    const hush = () => { c.msg = msg.textContent = ""; }, time = select([], "", v => { c.time = v; hush(); }), fill = () => {
      time.replaceChildren(h("option", {value: ""}, c.date ? "Choose a Time" : "Choose a Day First"), ...((times || {})[c.date] || []).map(t => h("option", {value: t, selected: t === c.time}, t)));
      time.disabled = !c.date;
    };
    const day = select(days.map(k => [k, longDay(k)]), c.date, v => { c.date = v; c.time = ""; fill(); hush(); }, times ? "Choose a Day" : "Checking the open times…");
    day.disabled = !days.length;
    fill();
    more = times && !days.length ? [h("p", {class: "sask"}, "Every time is booked right now. Reply to our email, and we’ll help you find one."), h("div", {class: "abar"}, act("Keep the Current Time", stay))]
      : h("form", {class: "smove", novalidate: true, onsubmit: e => { e.preventDefault(); sendChange($("button", e.currentTarget)); }},
        h("div", {class: "spick"}, field("New Day", day), field("New Time", time)), msg,
        h("div", {class: "abar"}, h("button", {type: "submit", class: "btn sm"}, "Move My Session"), act("Keep the Current Time", stay)));
  }
  return session(s, s.type + (s.subject ? " in " + s.subject : "") + (s.tutor ? " with " + s.tutor : "") + (s.student && kids().length > 1 ? " for " + s.student : "") + ", " + fmtWords(s.format).toLowerCase(), more);
}
async function begin(s, to) {
  const c = change = {s, to, date: "", time: "", msg: ""};
  note = "";
  soft(() => { drawMine(); focusLater(to === "cancel" ? ".schange .btn.ghost" : ".schange select:enabled, .schange button"); });
  if (to !== "move") return;
  const had = !!times;
  await openTimes();
  if (change === c && !had) { drawMine(); focusLater(".schange select:enabled, .schange button"); }
}
function stay() { soft(() => { change = null; drawMine(); focusLater(".schange button"); }); }
// The change goes to ISO's backend with the booking's id and its secret key, as from the links in our emails.
async function sendChange(btn) {
  const c = change, moving = c.to === "move", asked = token;
  if (btn.classList.contains("busy")) return;
  if (moving && !(c.date && c.time)) { c.msg = "Choose a new day and time."; drawMine(); return focusLater(c.date ? ".schange select:last-of-type" : ".schange select"); }
  btn.classList.add("busy"); btn.setAttribute("aria-busy", "true"); btn.textContent = moving ? "Moving…" : "Cancelling…";
  let r;
  try { r = await post({manage: c.to, ref: c.s.ref, key: c.s.key, date: c.date, time: c.time}); }
  catch (err) { r = {ok: false, error: err.message}; }
  if (asked !== token || !mine) return; // they signed out before it came
  if (r.booking) Object.assign(c.s, r.booking); // as it stands now, also when it had already been cancelled
  if (r.taken) { c.time = ""; await openTimes(true); } else if (r.ok) times = null;
  c.msg = r.ok ? "" : r.error || "That didn’t go through. Please try again.";
  if (r.ok) note = moving ? "Done. Your session is now on " + tied(longDay(c.s.date) + " at " + c.s.time) + (r.emailed ? ", and we’ve emailed you the new time." : ".") : "Your session is cancelled, and the time is open for another family.";
  else if (r.booking && r.booking.state !== "active") note = c.msg;
  if (r.ok || c.s.state !== "active") change = null;
  mine.upcoming = mine.upcoming.filter(s => s.state === "active").sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : 0);
  answered(() => { drawMine(); focusLater(change ? ".schange select, .schange button" : "#minenote"); });
}

/* ---------- students and families: signing up ---------- */
function studentForm() {
  const d = draft || (draft = me
    ? {as: me.as, name: me.name, student: me.student, grade: me.grade, subjects: me.subjects.slice(), format: me.format || "Either", days: (me.days || []).slice(),
      area: SCHOOLS.includes(me.area) ? me.area : "", here: me.area === "My Location" ? me.location : "", agree: true}
    : {as: "", name: (who && who.name) || "", student: "", grade: "", subjects: [], format: "Either", days: [], area: "", here: "", agree: false});
  const err = h("p", {class: "aerr", role: "alert"});
  const under = h("p", {class: "astop", hidden: d.as !== "under"}, "Students under 13 need a parent or guardian to sign up for them. Your parent or guardian can sign in here with their own Google account.");
  const body = h("div", {class: "agrid", hidden: d.as === "under"},
    field("Your Name", input(d.name, v => d.name = v, {autocomplete: "name", maxlength: 80})),
    field("Student’s First Name", input(d.student, v => d.student = v, {maxlength: 40, autocomplete: "off"}), "Just a first name is plenty."),
    field("Grade", select(GRADES, d.grade, v => d.grade = v, "Choose a Grade")),
    group("Subjects (optional)", multi(SUBJECTS, d.subjects, 8, true), "Pick what the student wants help with, so we can show the best tutors first."),
    group("How to Meet", pills(FORMATS, d.format, v => d.format = v)),
    group("Days That Usually Work (optional)", multi(DAYS, d.days, 7), "So we can find a tutor who’s free when you are."),
    group("Your Location", locationBlock(d)),
    check(terms(), d.agree, v => d.agree = v));
  const {btn, bar} = formBar(me ? "Save Changes" : "Sign Up", err);
  return h("div", {},
    head(me ? "Edit Your Profile" : "Find a Tutor", me ? null : "Tell us a little about your student. It takes a minute, and you can change it anytime."),
    h("div", {class: "wrap abody"}, h("form", {class: "aform", novalidate: true, onsubmit: e => { e.preventDefault(); saveStudent(d, err, btn); }},
      group("Who’s Signing Up?", pills([["Parent or Guardian", "Parent or Guardian"], ["Student 13 or Older", "Student 13 or Older"], ["under", "Student Under 13"]], d.as,
        v => { d.as = v; under.hidden = v !== "under"; body.hidden = v === "under"; btn.hidden = v === "under"; })),
      under, body, err, bar)));
}
function locationBlock(d) {
  const ok = h("p", {class: "alocok", role: "status"});
  const show = () => { ok.textContent = d.here ? "Using your device’s location, rounded to about a kilometer." : d.area ? "Using " + d.area + "." : ""; };
  const sel = select(SCHOOLS, d.area, v => { d.area = v; if (v) d.here = ""; show(); }, "Nearest School");
  sel.setAttribute("aria-label", "The school nearest you");
  const btn = h("button", {type: "button", class: "btn sm ghost", onclick: () => {
    if (!navigator.geolocation) { ok.textContent = "This browser can’t share a location. Choose the school nearest you instead."; return; }
    btn.classList.add("busy"); ok.textContent = "Asking your browser…";
    navigator.geolocation.getCurrentPosition(p => {
      btn.classList.remove("busy");
      // rounded here, so the exact spot never leaves this page
      const r = n => (Math.round(n * 100) / 100).toFixed(2);
      d.here = r(p.coords.latitude) + "," + r(p.coords.longitude); d.area = ""; sel.value = ""; show();
    }, () => { btn.classList.remove("busy"); ok.textContent = "We couldn’t get your location. Choose the school nearest you instead."; },
    {enableHighAccuracy: false, timeout: 12000, maximumAge: 600000});
  }}, icon("pin"), "Use My Location");
  show();
  return h("div", {class: "aloc"}, btn, h("span", {class: "or"}, "or"), sel, ok,
    h("small", {}, "We keep only your rough area, never your address, and use it only to find tutors near you. Tutors don’t see it."));
}
function saveStudent(d, err, btn) {
  err.textContent = "";
  const miss = !d.as ? "Tell us who’s signing up." : d.as === "under" ? "Students under 13 need a parent or guardian to sign up for them."
    : !d.name.trim() ? "Please add your name." : !d.student.trim() ? "Please add the student’s first name." : !d.grade ? "Please choose the student’s grade."
    : !(d.area || d.here) ? "Please add your location: the school nearest you, or your device’s location." : !d.agree ? "Please agree to the Terms and the Privacy page to sign up." : "";
  if (miss) { err.textContent = miss; return; }
  const ll = d.area ? ["", ""] : d.here.split(",");
  save({role: "student", agree: "yes", as: d.as, name: d.name, student: d.student, grade: d.grade, subjects: d.subjects.join(","), format: d.format, days: d.days.join(","), area: d.area, lat: ll[0], lon: ll[1]}, err, btn);
}

/* ---------- a family's pages: what's next, their tutor, and how it's going ---------- */
const own = () => me.as === "Student 13 or Older"; // they signed up themselves
const same = (a, b) => firstName(a).toLowerCase() === firstName(b).toLowerCase();
const historyOf = k => ((mine && mine.history) || []).filter(x => same(x.student, k));
// whose sessions are under this email, the student in the profile first. Most families have one
function kids() {
  const out = [me.student];
  ((mine && mine.history) || []).forEach(x => { if (x.student && !out.some(k => same(k, x.student))) out.push(x.student); });
  return out;
}
const kidNow = () => kid || kids().find(k => historyOf(k).length) || me.student;
const whose = () => own() ? "Your" : kidNow() + "’s";
function kidPick() {
  const list = kids();
  if (list.length < 2) return null;
  const box = pills(list.map(k => [k, k]), kidNow(), k => { kid = k; all = {}; retitle(); focusLater(".kids [aria-pressed=true]"); });
  box.className += " kids"; box.setAttribute("role", "group"); box.setAttribute("aria-label", "Student");
  return box;
}
const pastSession = x => S.entry(x, S.isConsult(x) ? "Initial Consultation" : tied((x.subject || "Tutoring") + (x.tutor ? " with " + x.tutor : "")));

function studentHome() {
  const ready = !plain && !pending(), tutors = ready ? mine.tutors : [], past = ready ? historyOf(kidNow()) : [];
  const how = ready ? part("pg-t", whose() + " Progress", null, kidPick(), past.length
    ? [S.totals(S.sums(past)), h("h3", {class: "asec"}, "Last Session"), h("ul", {class: "sns"}, pastSession(past[0])), h("div", {class: "actions"}, button("See All Progress", () => go("progress")))]
    : none("After each session, the tutor adds a short note about what you worked on, and " + (own() ? "your" : kidNow() + "’s") + " progress shows here.")) : null;
  if (mine && mine.none) return [none("See the tutors near you, or book a session and we’ll match you.", toBook()), how];
  const who = ready ? h("section", {class: "hwho", "aria-labelledby": "yt-t"}, h("h2", {id: "yt-t"}, tutors.length > 1 ? "Your Tutors" : "Your Tutor"), yourTutors(tutors)) : null;
  return [h("div", {class: "apart" + (ready ? " duo" : "")},
    h("section", {class: "hwhen", "aria-labelledby": "mn-t"}, h("h2", {id: "mn-t"}, "Your Sessions"),
      h("p", {class: "snote", id: "minenote", role: "status", tabindex: "-1"}, note), h("div", {id: "mine", "aria-live": "polite"}, familyList())),
    past.length ? [how, who] : [who, how])]; // on a phone their tutor comes first until there's some progress to show
}
// who they're matched with. Tutors and families reach each other through ISO
function yourTutors(list) {
  if (!list.length) return none("An ISO officer matches every student by hand, and emails you once there’s a good fit. You can also look around and ask for a tutor yourself.", button("See Tutors", () => go("tutors"), "btn sm"));
  return [h("div", {class: "mytut"}, list.map(t => h("article", {class: "tcard", "aria-label": t.name}, thead(t),
      h("p", {class: "tbio"}, (own() ? "Your" : t.student + "’s") + " tutor" + (t.about.length ? " for " + S.words(t.about) : "") + tied(" since " + inWords(t.since, {month: "long", day: "numeric"})) + "."),
      h("p", {class: "tfacts"}, fact("Meets", meets(t)), t.days.length ? fact("Usually free", t.days.join(", ")) : null),
      h("div", {class: "tfoot"}, bookWith(t))))),
    h("p", {class: "hint"}, "Something to tell your tutor" + (list.length > 1 ? "s" : "") + "? ", h("a", {href: "../#contact", target: "_blank", rel: "noopener"}, "Write\u00a0to\u00a0ISO"), ", and an officer will pass it on.")];
}
const bookWith = t => h("a", {class: "btn sm", href: "../?tutor=" + encodeURIComponent(t.id) + "#book"}, "Book with " + firstName(t.name));

function progressPage() {
  const wait = pending();
  if (wait) return [wait];
  const list = historyOf(kidNow()), sum = S.sums(list), chart = S.weeks(list), n = all.past ? list.length : FEW;
  if (!list.length) return [kidPick(), none("Nothing here yet. After each session, the tutor adds a short note: what you worked on, how well it’s going, and what’s next. All of it adds up here.")];
  return [kidPick(), h("div", {class: "apart"}, S.totals(sum)),
    chart ? part("wk-t", "Hours Each Week", null, chart) : null,
    sum.topics ? part("tp-t", "Topics", "Each one goes from Just Starting to Got It. The tutor updates them after a session.", h("div", {class: "subjs"}, S.subjects(sum))) : null,
    part("ps-t", "Sessions", null, h("ul", {class: "sns"}, list.slice(0, n).map(pastSession)), list.length > n ? showAll("past", list.length) : null)];
}

function tutorsPage() {
  if (filt.subject == null) filt.subject = me.subjects.length ? "*" : "";
  if (filt.how == null) filt.how = me.format === "Either" ? "" : me.format;
  const where = me.area === "My Location" ? "your area" : shortSchool(me.area);
  return [h("p", {class: "asub"}, "Nearest ", h("b", {}, where), " first, for ", me.student, ". ", h("button", {type: "button", class: "linkbtn", onclick: edit}, "Change your location")),
    h("div", {class: "ahome"}, h("div", {}, filters(), h("div", {id: "nearlist", "aria-live": "polite"}, nearList())), h("div", {class: "aside", id: "aside"}, miniMap()))];
}
function refreshNear() {
  const list = $("#nearlist"), side = $("#aside");
  if (!list || !side) return;
  list.replaceChildren(nearList());
  side.replaceChildren(...[miniMap()].filter(Boolean));
}
function filters() {
  const mine = me.subjects.length ? [["*", me.student + "\u2019s Subjects"]] : [];
  const subj = select(mine.concat(SUBJECTS), filt.subject, v => soft(() => { filt.subject = v; refreshNear(); }), "Any Subject");
  subj.setAttribute("aria-label", "Subject");
  const how = pills([["", "Any Way"], ["In-Person", "In Person"], ["Online", "Online"]], filt.how, v => { filt.how = v; refreshNear(); });
  how.setAttribute("role", "group"); how.setAttribute("aria-label", "How to meet");
  return h("div", {class: "afilters"}, subj, how);
}
function shown() {
  const teaches = t => filt.subject === "*" ? t.subjects.some(s => me.subjects.includes(s)) : t.subjects.includes(filt.subject);
  return ((near && near.tutors) || []).filter(t => (!filt.subject || teaches(t)) &&
    (!filt.how || (filt.how === "Online" ? t.format !== "In-Person" : t.format !== "Online")));
}
const ours = () => ((mine && mine.tutors) || []).map(t => t.id); // the tutors this family is matched with
// the tutor the page points out: theirs, once they have one. Until then the one who fits best, or with an older backend the nearest who's free
function starOf(list) {
  const yours = list.find(t => ours().includes(t.id)), first = list.find(t => t.taking);
  if (yours) return {t: yours, say: "your tutor"};
  if (plain || !mine) return first ? {t: first, say: "your nearest available tutor"} : null;
  if (ours().length) return null;
  const x = S.rank(me, list, () => ({wants: filt.subject && filt.subject !== "*" ? [filt.subject] : me.subjects})).find(y => y.ok);
  return x ? {t: x.tutor, why: x.why, not: x.not, say: "your best match"} : null;
}
function requestBtn(t) {
  return t.taking
    ? h("a", {class: "btn sm", href: "../?tutor=" + encodeURIComponent(t.id) + "#book"}, "Request " + firstName(t.name))
    : h("span", {class: "tbusy"}, "Not taking new students right now");
}
const none = (text, ...acts) => h("div", {class: "tnone"}, h("p", {}, text), acts.length ? h("div", {class: "actions"}, acts) : null);
const again = run => h("button", {type: "button", class: "btn sm ghost", onclick: run}, "Try Again");
const toBook = () => h("a", {class: "btn sm", href: "../#book"}, "Book a Session");
function nearList() {
  if (nearErr) return none(nearErr, again(findNear));
  if (!near || (!mine && !mineErr)) return none("Finding the tutors nearest you…"); // whose tutor someone is comes with their sessions
  const list = shown(), yours = list.filter(t => ours().includes(t.id)), star = yours.length ? null : starOf(list), best = star && star.t, rest = list.filter(t => t !== best && !yours.includes(t));
  if (!list.length) return none((near.tutors || []).length
    ? "No tutors match that yet. Try Any Subject or Any Way to see more."
    : "Our tutors are signing up now. Check back soon, or ask for a tutor on the Book page and we’ll match you.", toBook());
  const inPerson = rest.filter(t => t.miles != null), online = rest.filter(t => t.miles == null);
  return h("div", {},
    yours.length ? [h("h3", {class: "asec"}, yours.length > 1 ? "Your Tutors" : "Your Tutor"), h("div", {class: "tgrid"}, yours.map(t => tutorCard(t, {foot: bookWith(t)})))] : null,
    best ? h("h3", {class: "asec"}, star.why ? "Best Match for " + (own() ? "You" : me.student) : best.miles != null ? "Nearest Available Tutor" : "An Available Tutor") : null,
    best ? h("div", {class: "tgrid"}, tutorCard(best, {best: true, why: star.why, not: star.not, foot: requestBtn(best)})) : null,
    inPerson.length ? h("h3", {class: "asec"}, best || yours.length ? "More Tutors Near You" : "Tutors Near You", h("small", {}, inPerson.length + "")) : null,
    inPerson.length ? h("div", {class: "tgrid"}, inPerson.map(t => tutorCard(t, {foot: requestBtn(t)}))) : null,
    online.length ? h("h3", {class: "asec"}, "Online Tutors", h("small", {}, online.length + "")) : null,
    online.length ? h("div", {class: "tgrid"}, online.map(t => tutorCard(t, {foot: requestBtn(t)}))) : null);
}
function profile() {
  const row = (k, v) => [h("dt", {}, k), h("dd", {}, v)];
  return h("section", {class: "aprof mine", "aria-label": "Your Profile"},
    h("dl", {}, row("Student", me.student), row("Grade", me.grade), row("Subjects", me.subjects.join(", ") || "Any"), row("Meets", fmtWords(me.format)),
      me.days ? row("Days that work", me.days.join(", ") || "Not given") : null, row("Area", me.area === "My Location" ? "Your location, rounded" : me.area), row("Signed up as", me.as), row("Email", me.email)),
    h("div", {class: "abar"}, button("Edit Profile", edit, "btn sm"), button("Delete Account", askDelete)),
    confirmDel ? deleteBox("Your profile, your location, your tutor and your progress are removed from ISO. Requests you already sent stay with our officers until they’re done.") : null);
}

// the schools tutors meet near, the lakes, and the family's rough spot
function miniMap() {
  if (!G || !G.lakes || !SCHOOL_LIST.length) return null;
  const [LAT0, LON0] = G.origin, KX = 111.32 * Math.cos(LAT0 * Math.PI / 180), KY = 110.574, U = G.unit;
  const P = (lat, lon) => [(lon - LON0) * KX, -(lat - LAT0) * KY];
  const pts = SCHOOL_LIST.map(s => P(s.lat, s.lon));
  const ll = String(me.location || "").split(","), you = ll.length === 2 && isFinite(+ll[0]) && isFinite(+ll[1]) ? P(+ll[0], +ll[1]) : null;
  const all = you ? pts.concat([you]) : pts, xs = all.map(p => p[0]), ys = all.map(p => p[1]), pad = 2.2;
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, w = Math.max(...xs) + pad - x0, hgt = Math.max(...ys) + pad - y0;
  const svg = svgEl("svg", {viewBox: [x0, y0, w, hgt].map(n => n.toFixed(2)).join(" "), role: "img",
    "aria-label": "Map of the Madison area: the schools tutors meet near" + (you ? ", and your rough area" : "")});
  G.lakes.forEach(l => {
    let x = 0, y = 0, d = "";
    for (let i = 0; i < l.p.length; i += 2) { x += l.p[i]; y += l.p[i + 1]; d += (i ? "L" : "M") + (x * U).toFixed(2) + " " + (-y * U).toFixed(2); }
    svg.append(svgEl("path", {class: "lake", d: d + "Z"}));
  });
  G.lakes.filter(l => /Mendota/.test(l.n)).forEach(l =>
    svg.append(svgEl("text", {class: "water", x: l.c[0].toFixed(2), y: (-l.c[1]).toFixed(2), "text-anchor": "middle"}, document.createTextNode(l.n))));
  const list = shown(), count = {}, star = near && starOf(list), best = star && star.t;
  list.forEach(t => (t.areas || []).forEach(a => { count[a] = (count[a] || 0) + 1; }));
  SCHOOL_LIST.forEach((s, i) => {
    const n = count[s.name] || 0;
    svg.append(svgEl("circle", {class: "sch" + (n ? " has" : "") + (best && best.near === s.name ? " on" : ""), cx: pts[i][0].toFixed(2), cy: pts[i][1].toFixed(2), r: n ? .46 : .3},
      svgEl("title", {}, document.createTextNode(s.name + (n ? ": " + n + (n > 1 ? " tutors" : " tutor") : "")))));
  });
  const bi = best && best.near ? SCHOOLS.indexOf(best.near) : -1;
  // "You" above the family's dot; the first name of the tutor it points out beside their school, wherever it fits on the map
  // without touching the family's dot or label
  const boxes = [], inside = b => b[0] > x0 + .2 && b[2] < x0 + w - .2 && b[1] > y0 + .2 && b[3] < y0 + hgt - .2;
  const clear = b => boxes.every(o => b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3]);
  if (you) {
    svg.append(svgEl("circle", {class: "youring", cx: you[0].toFixed(2), cy: you[1].toFixed(2), r: .9}));
    svg.append(svgEl("circle", {class: "you", cx: you[0].toFixed(2), cy: you[1].toFixed(2), r: .26}));
    svg.append(svgEl("text", {class: "yl", x: you[0].toFixed(2), y: (you[1] - 1.25).toFixed(2), "text-anchor": "middle"}, document.createTextNode("You")));
    boxes.push([you[0] - 1, you[1] - 2.05, you[0] + 1, you[1] + 1]);
  }
  if (bi >= 0) {
    const [bx, by] = pts[bi], label = firstName(best.name), wd = label.length * .55 + .2;
    svg.append(svgEl("circle", {class: "ring", cx: bx.toFixed(2), cy: by.toFixed(2), r: 1}));
    const spots = [[bx + 1.3, by + .34, "start"], [bx - 1.3, by + .34, "end"], [bx, by + 2.05, "middle"], [bx, by - 1.35, "middle"]];
    const boxOf = ([x, y, a]) => { const l = a === "start" ? x : a === "end" ? x - wd : x - wd / 2; return [l, y - .75, l + wd, y + .25]; };
    const [x, y, a] = spots.find(sp => inside(boxOf(sp)) && clear(boxOf(sp))) || spots[0];
    svg.append(svgEl("text", {x: x.toFixed(2), y: y.toFixed(2), "text-anchor": a}, document.createTextNode(label)));
  }
  return h("figure", {class: "amap"}, svg, h("figcaption", {}, "Blue dots are schools tutors meet near. " + (best && best.near ? "The ring is " + star.say + ". " : "") + "Your spot is rough, about a kilometer across, and tutors can’t see it. Map data ©\u00a0", h("a", {href: "https://www.openstreetmap.org/copyright", target: "_blank", rel: "noopener"}, "OpenStreetMap"), " contributors."));
}

const askDelete = () => soft(() => { confirmDel = true; refresh(); focusLater(".aconf button"); });
function deleteBox(what) {
  return h("div", {class: "aconf", role: "group", "aria-label": "Delete your account?"},
    h("p", {}, h("b", {}, "Delete your account? "), what),
    h("div", {class: "abar"}, h("button", {type: "button", class: "btn sm", onclick: e => removeAccount(e.currentTarget)}, "Delete My Account"),
      h("button", {type: "button", class: "btn sm ghost", onclick: () => soft(() => { confirmDel = false; refresh(); focusLater(".abar .ghost"); })}, "Keep It")));
}
async function removeAccount(btn) {
  btn.classList.add("busy");
  try {
    await api("delete");
    toast("Your account is deleted.");
    signOut("Your account is deleted. You’re welcome back anytime.");
  } catch (e) {
    btn.classList.remove("busy");
    if (e.code === "signin") return signOut(e.message, true);
    toast(e.message, true);
  }
}
const TOUCH = matchMedia("(pointer:coarse)"), CALM = matchMedia("(prefers-reduced-motion:reduce)");
function focusLater(sel) {
  requestAnimationFrame(() => {
    const el = $(sel);
    if (!el) return;
    if (!TOUCH.matches) return el.focus();
    // a phone would open a list by itself, so the part it belongs to gets the focus instead. And the page only moves once the change has melted in
    const list = el.matches("select"), to = list ? el.closest(".asess,.sn,.stu") || el.closest("form") || el : el, settled = (window.MSTO_MELT && window.MSTO_MELT.settled) || (f => f());
    if (list) to.tabIndex = -1;
    to.focus({preventScroll: true});
    settled(() => { if (to.getBoundingClientRect().top < 70 || el.getBoundingClientRect().bottom > innerHeight * .72) to.scrollIntoView({block: list ? "start" : "nearest", behavior: CALM.matches ? "auto" : "smooth"}); });
  });
}

/* ---------- tutors ---------- */
function tutorForm() {
  const pn = String((me && me.publicName) || "").match(/^(.*?)(?:\s+([A-Za-z])\.)?$/) || [];
  const d = draft || (draft = me
    ? {age: me.age, guardian: true, name: me.name, first: pn[1] || "", initial: letter(pn[2]), school: KNOWN.includes(me.school) ? me.school : OTHER,
      other: KNOWN.includes(me.school) ? "" : me.school, year: me.year, subjects: me.subjects.slice(), levels: me.levels.slice(), format: me.format,
      areas: me.areas.filter(a => SCHOOLS.includes(a)), days: me.days.slice(), taking: me.taking, bio: me.bio || "", agree: true}
    : {age: "", guardian: false, name: (who && who.name) || "", first: firstName(who && who.name), initial: letter(String((who && who.name) || "").trim().split(/\s+/)[1]),
      school: "", other: "", year: "", subjects: [], levels: [], format: "", areas: [], days: [], taking: true, bio: "", agree: false});
  const err = h("p", {class: "aerr", role: "alert"});
  const preview = h("small", {});
  const sayName = () => { preview.textContent = "Families see: " + ((d.first.trim() || "Your first name") + (d.initial.trim() ? " " + d.initial.trim().toUpperCase() + "." : "")); };
  sayName();
  const guard = check("My parent or guardian says I can tutor with ISO.", d.guardian, v => d.guardian = v);
  guard.hidden = d.age !== "13 to 17";
  const initial = select(LETTERS, d.initial, v => { d.initial = v; sayName(); }, "Initial");
  initial.setAttribute("aria-label", "Last initial");
  const other = input(d.other, v => d.other = v, {maxlength: 60, "aria-label": "Your school’s name", placeholder: "Your school’s name"});
  other.hidden = d.school !== OTHER;
  const areas = group("Schools You Can Meet Near", multi(SCHOOLS.map(s => [s, shortSchool(s)]).sort((x, y) => x[1].localeCompare(y[1])), d.areas, 5, true),
    "Up to five. Sessions happen in public places, like a school or public library, near these. Families see the distance to them, never your address.", {hidden: d.format === "Online"});
  const count = h("span", {class: "acount"}, d.bio.length + "/240");
  const bio = h("textarea", {maxlength: 240, rows: 3, oninput: e => { d.bio = e.target.value; count.textContent = d.bio.length + "/240"; }}, d.bio);
  const {btn, bar} = formBar(me ? "Save Changes" : "Send My Card", err);
  return h("div", {},
    head(me ? "Edit Your Card" : "Your Tutor Card", me ? null : "Families see your card once an ISO officer checks it. You can change it anytime."),
    h("div", {class: "wrap abody"}, h("form", {class: "aform", novalidate: true, onsubmit: e => { e.preventDefault(); saveTutor(d, err, btn); }},
      group("Your Age", pills([["13 to 17", "13 to 17"], ["18 or Older", "18 or Older"]], d.age, v => { d.age = v; guard.hidden = v !== "13 to 17"; })),
      guard,
      field("Your Full Name", input(d.name, v => d.name = v, {autocomplete: "name", maxlength: 80}), "Only ISO officers see your full name and email."),
      h("div", {class: "af"}, h("span", {class: "lab"}, "Name on Your Card"),
        h("div", {class: "atwo"}, input(d.first, v => { d.first = v; sayName(); }, {maxlength: 30, "aria-label": "First name", placeholder: "First name"}), initial), preview),
      h("div", {class: "af"}, h("span", {class: "lab"}, "Your School"),
        select(SCHOOL_GROUPS, d.school, v => { d.school = v; other.hidden = v !== OTHER; if (v === OTHER) other.focus(); }, "Choose your school"), other),
      field("Your Year", select(YEARS, d.year, v => d.year = v, "Choose your year")),
      group("Subjects You Can Tutor", multi(SUBJECTS, d.subjects, 8, true), "Up to eight."),
      group("Grades You Can Tutor", multi(LEVELS, d.levels, 3)),
      group("How You Meet", pills(FORMATS, d.format, v => { d.format = v; areas.hidden = v === "Online"; })),
      areas,
      group("Days You’re Usually Free (optional)", multi(DAYS, d.days, 7)),
      h("label", {class: "hsw"}, h("input", {type: "checkbox", checked: d.taking, onchange: e => d.taking = e.target.checked}), h("span", {}, "Taking new students")),
      h("label", {class: "af"}, h("span", {class: "lab"}, "A Little About You (optional)"), bio,
        h("small", {}, "A sentence or two families will see. No phone numbers, emails or links: families reach you through ISO."), count),
      check([...terms(), ", and the ", h("a", {href: "../#safety", target: "_blank", rel: "noopener"}, "Safety & Expectations"), " for tutors"], d.agree, v => d.agree = v),
      err, bar)));
}
function saveTutor(d, err, btn) {
  err.textContent = "";
  const school = d.school === OTHER ? d.other.trim() : d.school;
  const miss = !d.age ? "Please tell us your age group." : d.age === "13 to 17" && !d.guardian ? "Tutors under 18 need a parent’s or guardian’s permission first."
    : !d.name.trim() ? "Please add your full name." : !d.first.trim() ? "Please add the first name to show on your card." : !school ? "Please add your school."
    : !d.year ? "Please choose your year in school." : !d.subjects.length ? "Choose at least one subject you can tutor." : !d.levels.length ? "Choose the grades you can tutor."
    : !d.format ? "Choose in person, online, or either." : d.format !== "Online" && !d.areas.length ? "Choose at least one school you can meet near."
    : !d.agree ? "Please agree to the Terms, the Privacy page and ISO’s tutor expectations." : "";
  if (miss) { err.textContent = miss; return; }
  save({role: "tutor", agree: "yes", age: d.age, guardian: d.guardian ? "yes" : "", name: d.name, first: d.first, initial: d.initial, school, year: d.year,
    subjects: d.subjects.join(","), levels: d.levels.join(","), format: d.format, areas: d.format === "Online" ? "" : d.areas.join(","), days: d.days.join(","),
    taking: d.taking ? "yes" : "no", bio: d.bio}, err, btn);
}
/* ---------- a tutor's pages: notes to write, sessions, students, hours and their card ---------- */
function cardStatus() {
  const st = STATUS[me.status] || STATUS.Waiting;
  return h("div", {class: "astat", style: "--sc:" + st[0], role: "status"}, h("span", {class: "dot", "aria-hidden": "true"}), h("p", {}, h("b", {}, st[1], " ", me.status === "Verified" ? badge() : null), st[2]));
}
function yourCard() {
  const row = (k, v) => [h("dt", {}, k), h("dd", {}, v)];
  return h("div", {class: "atut"},
    h("div", {}, h("p", {class: "lab"}, "How Families See Your Card"), tutorCard(cardOf(me))),
    h("section", {class: "aprof", "aria-labelledby": "td-t"}, h("h2", {id: "td-t"}, "Only ISO Officers See This"),
      h("dl", {}, row("Full name", me.name), row("Email", me.email), row("Age group", me.age), row("Taking students", me.taking ? "Yes" : "No")),
      h("p", {class: "tbusy"}, "Changing your card’s name, school or bio sends it back to an officer to check before families see it."),
      h("div", {class: "abar"}, button("Edit Card", edit, "btn sm"), button("Delete Account", askDelete)),
      confirmDel ? deleteBox("Your card comes off the website, and your account is removed from ISO. The notes you wrote stay with the families, and officers find your students another tutor.") : null));
}
// all on one page: before an officer has checked their card, or with a backend from before notes and matches
function tutorPage() {
  const seen = onSite() && !(mine && (mine.none || !mine.checked));
  return [cardStatus(), seen ? h("div", {class: "apart ahome own"}, comingUp(), mine ? h("section", {class: "aprof", "aria-labelledby": "log-t"}, h("h2", {id: "log-t"}, "Service Hours"), serviceHours(FEW)) : null) : null, yourCard()];
}
const about = s => (s.subject || s.type) + (s.student ? " with " + s.student : "") + (s.grade ? ", " + s.grade : "") + ", " + fmtWords(s.format).toLowerCase();
function comingUp() {
  return part("mn-t", "Upcoming Sessions", ["Can’t make one? ", h("a", {href: "../#contact", target: "_blank", rel: "noopener"}, "Tell an officer"), " as soon as you can."], pending() || [
    mine.upcoming.length ? h("ul", {class: "slist"}, mine.upcoming.map(s => session(s, about(s)))) : none("Nothing is coming up yet. When a family books a session with you, it shows here."),
    mine.shared ? h("p", {class: "hint"}, "Another tutor has the same name on their card, so sessions under that name aren’t shown to either of you. Ask an officer to put your full name on yours.") : null]);
}
function tutorHome() {
  const due = (mine && mine.due) || [], n = all.due ? due.length : 3;
  return [due.length ? part("du-t", "Notes to Write", "It takes a minute after each session, and the family sees how it’s going.", h("ul", {class: "slist"}, due.slice(0, n).map(dueSession)), due.length > n ? showAll("due", due.length) : null) : null, comingUp()];
}
function dueSession(d) {
  const key = "s:" + d.session, m = mine.students.find(x => same(x.student, d.student)), open = !!pen && pen.key === key;
  return session(d, about(d), open ? noteForm() : h("div", {class: "abar"}, button("Write a Note", () => write({key, session: d.session, date: d.date, student: d.student, pair: m ? m.id : "", subject: d.subject}), "btn sm", {"data-f": key})), open);
}
// the total, then what it adds up from
const hoursOf = n => String(Math.round(n * 100) / 100) + (n === 1 ? " hour" : " hours");
function serviceHours(few) {
  const list = all.log ? mine.log : mine.log.slice(0, few), w = mine.waiting || 0;
  return [h("p", {class: "stotal"}, hoursOf(mine.hours)), h("p", {class: "hint"}, "Each session counts once an officer marks it done."),
    w ? h("p", {class: "hint"}, w === 1 ? "One session you added is waiting for an officer to count it." : w + " sessions you added are waiting for an officer to count them.") : null,
    list.length ? h("dl", {class: "slog"}, list.map(x => [h("dt", {}, tied(x.what || "Tutoring").replaceAll(" · ", ", ")), h("dd", {}, hoursOf(x.hours), h("small", {}, inWords(x.date, {month: "short", day: "numeric", year: "numeric"})))])) : null,
    mine.log.length > list.length ? button("Show All " + mine.log.length, () => soft(() => { all.log = true; refresh(); })) : null];
}
function studentsPage() {
  const wait = pending();
  if (wait) return [wait];
  const before = mine.notes.filter(n => !n.pair), n = all.before ? before.length : FEW;
  return [mine.students.length ? mine.students.map(studentPart) : none("No students yet. When an officer matches you with one, we’ll email you, and they’ll show here."),
    before.length ? part("eb-t", "Earlier Sessions", null, h("ul", {class: "sns"}, before.slice(0, n).map(x => noteItem(x, (x.subject || "Tutoring") + " with " + x.student))), before.length > n ? showAll("before", before.length) : null) : null];
}
// one student: what they need, where each topic stands, and the notes so far
function studentPart(s) {
  const key = "m:" + s.id, list = mine.notes.filter(n => n.pair === s.id), sum = S.sums(list), n = all[key] ? list.length : 2;
  return h("section", {class: "stu", "aria-labelledby": "st-" + s.id},
    h("div", {class: "stuh"}, h("div", {}, h("h2", {id: "st-" + s.id}, s.student),
        h("p", {}, tied([s.grade, S.words(s.subjects)].filter(Boolean).join("\u00a0· "))),
        h("p", {class: "tfacts"}, s.format ? fact("Meets", fmtWords(s.format)) : null, s.days.length ? fact("Usually free", s.days.join(", ")) : null, fact("With you since", inWords(s.since, {month: "long", day: "numeric"})))),
      pen && pen.key === key ? null : button([icon("plus"), "Add a Session"], () => write({key, match: s.id, pair: s.id, student: s.student, subjects: s.subjects, subject: s.subjects.length === 1 ? s.subjects[0] : ""}), "btn sm", {"data-f": key})),
    pen && pen.key === key ? noteForm() : null,
    sum.topics ? h("div", {class: "subjs"}, S.subjects(sum)) : null,
    list.length ? [h("h3", {class: "asec"}, "Your Notes"), h("ul", {class: "sns"}, list.slice(0, n).map(x => noteItem(x, x.subject || "Tutoring"))), list.length > n ? showAll(key, list.length) : null]
      : h("p", {class: "hint"}, "No notes yet. After a session, say what you worked on, and " + s.student + "’s progress starts here."));
}

/* ---------- a tutor's note after a session: mostly choices, and a line for the family ---------- */
const blank = () => ({name: "", step: 0});
function write(p) {
  soft(() => { pen = Object.assign({date: "", hours: "1", subject: "", topics: [blank()], next: "", note: "", err: ""}, p); drop = ""; refresh(); focusLater(".nform select"); });
}
// a note that's written: what the family sees, with a way to change it or take it back
function noteItem(n, title) {
  const key = "n:" + n.id;
  if (pen && pen.key === key) return S.entry({date: n.date, hours: n.hours}, title, noteForm());
  return S.entry(n, title, drop !== n.id
    ? h("div", {class: "abar"}, button("Change", () => write({key, id: n.id, date: n.date, student: n.student, pair: n.pair, subject: n.subject, topics: n.topics.map(t => ({...t})), next: n.next, note: n.note}), "linkbtn", {"data-f": key}),
      button("Remove", () => soft(() => { drop = n.id; refresh(); focusLater(".aconf .ghost"); }), "linkbtn", {"data-f": "d" + key}))
    : h("div", {class: "aconf", role: "group", "aria-label": "Remove this note?"}, h("p", {}, h("b", {}, "Remove this note? "), "It leaves the family’s page too." + (n.booked ? "" : " Its " + S.hoursOf(n.hours) + " won’t count anymore.")),
      h("div", {class: "abar"}, button("Remove It", e => removeNote(n, e.currentTarget), "btn sm"), button("Keep It", () => soft(() => { drop = ""; refresh(); focusLater('[data-f="dn:' + n.id + '"]'); })))));
}
// the last four months, a day at a time, the latest first
function pastDays() {
  const now = new Date(), out = [];
  for (let i = 0; i < 120; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i), month = d.toLocaleDateString(undefined, {month: "long", year: "numeric"});
    if (!out.length || out[out.length - 1].group !== month) out.push({group: month, list: []});
    out[out.length - 1].list.push([keyOf(d), (["Today", "Yesterday"][i] || d.toLocaleDateString(undefined, {weekday: "short"})) + ", " + d.toLocaleDateString(undefined, {month: "short", day: "numeric"})]);
  }
  return out;
}
// where each topic stood before that day, for this student and subject, the latest first: {"Triangles": 3}
function soFar(p) {
  const out = {}, day = p.date || "9999";
  mine.notes.filter(n => n.id !== p.id && n.date <= day && n.subject === p.subject && (p.pair ? n.pair === p.pair : same(n.student, p.student))).forEach(n => n.topics.forEach(t => { if (!(t.name in out)) out[t.name] = t.step; }));
  return out;
}
function noteForm() {
  const p = pen, err = h("p", {class: "aerr", role: "alert"}, p.err), hush = () => { if (p.err) p.err = err.textContent = ""; };
  const theirs = (p.subjects || []).concat(p.subject || []).filter((x, i, a) => x && a.indexOf(x) === i), others = SUBJECTS.filter(x => !theirs.includes(x));
  const subject = select(theirs.length ? [{group: p.student + "’s Subjects", list: theirs}, {group: "Other Subjects", list: others}] : others, p.subject, v => {
    p.subject = v; hush();
    p.topics = p.topics.filter(t => t.own || S.ANY.includes(t.name)); // the others belong to the subject before
    fill();
  }, "Choose a Subject");
  const topics = h("div", {class: "ntops"}), fill = () => {
    if (!p.topics.length) p.topics.push(blank());
    const was = soFar(p);
    topics.replaceChildren(...p.topics.map((t, i) => topicField(p, t, i, was, hush, fill)),
      ...(p.topics.length < 3 ? [button([icon("plus"), "Add Another Topic"], () => { p.topics.push(blank()); fill(); if (!TOUCH.matches) $$("select", topics).pop().focus(); }, "linkbtn")] : []));
  };
  fill();
  const count = h("span", {class: "acount"}, p.note.length + "/240"), save = h("button", {type: "submit", class: "btn sm"}, p.id ? "Save Changes" : "Save Note");
  return h("form", {class: "nform", novalidate: true, onsubmit: e => { e.preventDefault(); saveNote(p, err, save); }},
    p.match ? h("p", {class: "hint"}, "For a session that wasn’t booked on the website, like a weekly one you set up together. Its time counts once an officer says so.") : null,
    h("div", {class: "nrow"}, p.match ? [field("Day", select(pastDays(), p.date, v => { p.date = v; hush(); fill(); }, "Choose a Day")), field("How Long", select(S.LENGTHS, p.hours, v => { p.hours = v; hush(); }))] : null, field("Subject", subject)),
    group("What You Worked On", [h("p", {class: "hint"}, "Choose a topic, then how well it’s going now."), topics]),
    field("Next Time (optional)", select(S.NEXT, p.next, v => { p.next = v; hush(); }, "Choose One")),
    h("label", {class: "af"}, h("span", {class: "lab"}, "A Note for the Family (optional)"),
      h("small", {}, "A sentence or two. ISO’s officers see it too. No phone numbers, emails or links."), // above, so Save stays clear of an iPhone's keyboard
      h("textarea", {maxlength: 240, rows: 3, oninput: e => { p.note = e.target.value; count.textContent = p.note.length + "/240"; hush(); }}, p.note), count),
    err, h("div", {class: "abar"}, save, button("Never Mind", () => soft(() => { const k = p.key; pen = null; refresh(); focusLater('[data-f="' + k + '"]'); }))));
}
// one topic and its step. What they've worked on before comes first, and says where it stood
function topicField(p, t, i, was, hush, fill) {
  const seen = Object.keys(was), list = (S.TOPICS[p.subject] || []).filter(x => !seen.includes(x)), any = S.ANY.filter(x => !seen.includes(x)), known = seen.concat(list, any);
  if (t.name && !known.includes(t.name)) t.own = true;
  const last = () => was[t.name] ? "Last time: " + S.STEPS[was[t.name] - 1] + "." : "";
  const hint = h("p", {class: "hint"}, last());
  const other = input(t.own ? t.name : "", v => { t.name = v; hush(); }, {maxlength: 40, placeholder: "What was it?", "aria-label": "The topic, in a few words"});
  other.hidden = !t.own;
  const pick = select([...(seen.length ? [{group: "Already Working On", list: seen}] : []), ...(list.length ? [{group: p.subject, list}] : []), {group: "Any Subject", list: any}, ["*", "Something Else"]], t.own ? "*" : t.name, v => {
    t.own = v === "*"; t.name = t.own ? other.value : v; other.hidden = !t.own; hint.textContent = last(); hush();
    if (t.own) other.focus();
  }, "Choose a Topic");
  pick.setAttribute("aria-label", "Topic " + (i + 1));
  const steps = pills(S.STEPS.map((x, n) => [n + 1, x]), t.step, v => { t.step = v; hush(); });
  steps.className += " nsteps"; steps.setAttribute("role", "group"); steps.setAttribute("aria-label", "How well it’s going");
  return h("div", {class: "ntop"}, h("div", {class: "npick"}, pick, p.topics.length > 1 ? h("button", {type: "button", class: "nx", "aria-label": "Leave out topic " + (i + 1), onclick: () => { p.topics.splice(i, 1); hush(); fill(); }}, icon("x")) : null), other, steps, hint);
}
async function saveNote(p, err, btn) {
  if (busy) return;
  // topics someone types: letters, numbers and simple marks, the same as the backend takes
  const topics = p.topics.map(t => ({name: t.name.replace(/[^\p{L}\p{N} &'’.,()/+-]/gu, " ").replace(/\s+/g, " ").trim(), step: t.step})).filter(t => t.name || t.step);
  const miss = p.match && !p.date ? "Choose the day you met." : !p.subject ? "Choose the subject." : !topics.length || topics.some(t => !t.name) ? "Choose what you worked on."
    : topics.some(t => !t.step) ? "Choose how well it’s going: one of the four steps for each topic." : topics.some((t, i) => topics.findIndex(x => x.name.toLowerCase() === t.name.toLowerCase()) < i) ? "The same topic is there twice." : "";
  err.textContent = p.err = miss;
  if (miss) return;
  const asked = token;
  busy = true; btn.classList.add("busy"); btn.setAttribute("aria-busy", "true");
  try {
    const r = await api("note", {id: p.id || "", session: p.session || "", match: p.match || "", date: p.date, hours: p.hours, subject: p.subject, topics: topics.map(t => t.name + ":" + t.step).join("; "), next: p.next, note: p.note.trim()});
    if (asked !== token) return;
    take(r); pen = null;
    toast(p.id ? "Your changes are saved." : p.match ? "Saved. The family can see it, and an officer will count the time." : "Saved. The family can see it now.");
    answered(() => { refresh(); focusLater(p.session ? '.asess [data-f^="s:"], .tabs [aria-pressed=true]' : '[data-f="' + p.key + '"]'); });
  } catch (e) {
    if (asked !== token) return;
    btn.classList.remove("busy"); btn.removeAttribute("aria-busy");
    if (e.code === "signin") return signOut(e.message, true);
    err.textContent = p.err = e.message;
  } finally { busy = false; }
}
async function removeNote(n, btn) {
  if (busy) return;
  const asked = token;
  busy = true; btn.classList.add("busy"); btn.setAttribute("aria-busy", "true");
  try {
    const r = await api("dropNote", {id: n.id});
    if (asked !== token) return;
    take(r); drop = "";
    toast("Note removed.");
    answered(() => { refresh(); focusLater(".tabs [aria-pressed=true]"); });
  } catch (e) {
    if (asked !== token) return;
    btn.classList.remove("busy"); btn.removeAttribute("aria-busy");
    if (e.code === "signin") return signOut(e.message, true);
    toast(e.message, true);
  } finally { busy = false; }
}
const cardOf = m => ({id: m.id, name: m.publicName, school: m.school, year: m.year, subjects: m.subjects, levels: m.levels, format: m.format,
  areas: m.areas, days: m.days, taking: m.taking, bio: m.bio, verified: m.status === "Verified"});

// a tutor's card, the same as on the website's Tutors page. The one that fits best says why instead of the usual facts
const fact = (k, v) => h("span", {}, h("b", {}, k + ": "), v);
const meets = t => fmtWords(t.format) + (t.areas && t.areas.length && t.miles == null ? ", near\u00a0" + t.areas.map(x => shortSchool(x).replace(/ /g, "\u00a0")).join(", ") : "");
const thead = t => h("div", {class: "thead"}, h("span", {class: "tav", style: "--tc:" + colorOf(t.id), "aria-hidden": "true"}, initials(t.name)),
  h("div", {}, h("h3", {class: "tname"}, t.name, t.verified ? badge() : null), h("p", {class: "tmeta"}, [shortSchool(t.school), t.year].filter(Boolean).join("\u00a0· "))));
function tutorCard(t, opts = {}) {
  const facts = [];
  if (t.miles != null && t.near) facts.push(h("span", {}, h("span", {class: "tnear"}, (milesWords(t.miles) + " ·").replace(/ /g, "\u00a0")), " " + ("near " + shortSchool(t.near)).replace(/ /g, "\u00a0")));
  facts.push(fact("Meets", meets(t)));
  if (t.levels && t.levels.length) facts.push(fact("Grades", t.levels.join(", ")));
  if (t.days && t.days.length) facts.push(fact("Usually free", t.days.join(", ")));
  return h("article", {class: "tcard" + (opts.best ? " best" : ""), "aria-label": t.name + (t.verified ? ", verified" : "")}, thead(t),
    t.subjects && t.subjects.length ? h("ul", {class: "tsubs", "aria-label": "Subjects"}, t.subjects.map(s => h("li", {}, s))) : null,
    t.bio ? h("p", {class: "tbio"}, t.bio) : null,
    opts.why ? h("ul", {class: "fits", "aria-label": "Why they fit"}, opts.why.map(w => h("li", {}, w)), opts.not.map(w => h("li", {class: "no"}, w))) : h("p", {class: "tfacts"}, facts),
    opts.foot ? h("div", {class: "tfoot"}, opts.foot) : null);
}

/* ---------- the sample preview: made-up tutors, kept in this page only ---------- */
const SAMPLE_TUTORS = [
  ["Maya R.", "Madison West High School", "12th Grade", ["Geometry", "Algebra"], ["Middle School", "High School"], "Either", ["Madison West High School", "Edgewood High School"], ["Mon", "Wed"], "Proofs finally clicked for me in 10th grade.", true],
  ["Jonah K.", "Madison East High School", "11th Grade", ["Spanish", "Reading"], ["Elementary", "Middle School"], "In-Person", ["Madison East High School"], ["Tue", "Thu"], "Bilingual at home. Patient with beginners.", true],
  ["Ana T.", "La Follette High School", "12th Grade", ["Chemistry", "Biology"], ["High School"], "Either", ["La Follette High School", "Madison East High School"], ["Mon"], "Future nurse who likes making chemistry less scary.", true],
  ["Leo P.", "Vel Phillips Memorial High School", "10th Grade", ["Pre-Algebra", "Algebra"], ["Middle School"], "In-Person", ["Vel Phillips Memorial High School"], ["Fri"], "I like games that teach math.", false],
  ["Priya S.", "Middleton High School", "12th Grade", ["Calculus", "Physics"], ["High School"], "Either", ["Middleton High School"], ["Thu", "Sun"], "Happy to help with AP test prep.", true],
  ["Sam W.", "Edgewood High School", "11th Grade", ["Writing", "U.S. History"], ["Middle School", "High School"], "Online", [], ["Wed", "Sat"], "I edit our school paper.", false]
].map((t, i) => ({id: "tsample" + String(i).padStart(5, "0"), name: t[0], school: t[1], year: t[2], subjects: t[3], levels: t[4], format: t[5], areas: t[6], days: t[7], taking: i !== 3, bio: t[8], verified: t[9]}));
function sampleApi(action, f) {
  return new Promise(resolve => setTimeout(() => {
    if (action === "me") return resolve({ok: true, me: sample.acct});
    if (action === "sessions") return resolve({ok: true, upcoming: []});
    if (action === "delete") { sample.acct = null; return resolve({ok: true, me: null}); }
    if (action === "save") {
      const list = s => String(s || "").split(",").filter(Boolean);
      const school = SCHOOL_LIST.find(s => s.name === f.area);
      sample.acct = f.role === "student"
        ? {id: "fsample", role: "student", name: f.name, email: who.email, as: f.as, student: f.student, grade: f.grade, subjects: list(f.subjects), format: f.format,
          area: school ? school.name : "My Location", location: school ? school.lat.toFixed(2) + "," + school.lon.toFixed(2) : f.lat + "," + f.lon}
        : {id: "tsample", role: "tutor", status: (sample.acct && sample.acct.status) || "Waiting", name: f.name, email: who.email, publicName: f.first + (f.initial ? " " + f.initial.toUpperCase() + "." : ""),
          school: f.school, year: f.year, subjects: list(f.subjects), levels: list(f.levels), format: f.format, areas: list(f.areas), days: list(f.days), taking: f.taking !== "no", bio: f.bio, age: f.age};
      return resolve({ok: true, me: sample.acct});
    }
    if (action === "nearby") {
      const [lat, lon] = String(sample.acct.location).split(",").map(Number), r = Math.PI / 180;
      const miles = b => { const x = (b.lon - lon) * r * Math.cos((lat + b.lat) / 2 * r), y = (b.lat - lat) * r; return 3958.8 * Math.sqrt(x * x + y * y); };
      const tutors = SAMPLE_TUTORS.map(t => {
        let best = null;
        t.areas.forEach(n => { const s = SCHOOL_LIST.find(x => x.name === n), m = s && miles(s); if (s && (!best || m < best.m)) best = {n, m}; });
        return Object.assign({}, t, {near: best ? best.n : "", miles: best ? Math.round(best.m * 10) / 10 : null});
      }).sort((a, b) => (a.miles === null) - (b.miles === null) || (a.miles || 0) - (b.miles || 0));
      return resolve({ok: true, from: sample.acct.area, tutors});
    }
    resolve({ok: false, error: "unknown"});
  }, 250));
}

syncTheme();
startUp();
})();
