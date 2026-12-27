/* ISO tutors on the main site: the Tutors page, the tutors who meet near each high school on the Map page, and the
   tutor a family picked, on the Book page. The list comes from ISO's request backend. It holds only tutors an officer
   has listed or verified, each with a first name and last initial, never an email or a full name. It loads when one of
   those pages opens, or a moment after the first page has settled, so it's usually there already. */
(() => {
"use strict";
const D = window.MSTO || {}, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ENDPOINT = String(D.endpoint || "").trim(), soft = change => window.MSTOUI.melt("swap", change, false, "sort"); // a click's change melts in (press.js), and the cards that stay glide to their new places (flow.css)
const SCH = D.schools || [], SHORT = Object.fromEntries(SCH.map(s => [s.name, s.short || s.name])), SCHOOLS = SCH.map(s => s.name).sort((a, b) => SHORT[a].localeCompare(SHORT[b]));
const SUBJECTS = (D.subjects || []).map(s => s.n);
const TCOL = ["var(--f-math)", "var(--f-science)", "var(--f-social)", "var(--f-english)", "var(--f-languages)", "var(--f-testprep)"];
const ID = /^t[0-9a-f]{11}$/, FIRST = matchMedia("(max-width:640px)").matches ? 6 : 12; // cards shown before "Show More"
let list = null, listAt = 0, loading = null, failed = false, more = 0;
const filt = {subject: "", school: "", verified: false, online: false};

/* ---------- small helpers: elements are built from text, so whatever a tutor typed is shown, never run ---------- */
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
function icon(name, cls = "ic") { const s = document.createElementNS(NS, "svg"), u = document.createElementNS(NS, "use"); s.setAttribute("class", cls); s.setAttribute("aria-hidden", "true"); u.setAttribute("href", "#i-" + name); s.append(u); return s; }
const badge = () => h("span", {class: "vtip", role: "img", "aria-label": "Verified by ISO", title: "Verified by ISO: an officer has checked this tutor"}, icon("verified", "vbadge"));
const firstName = s => String(s || "").trim().split(/\s+/)[0] || "";
const initials = n => String(n || "?").replace(/[^\p{L}\p{N}\s]/gu, "").trim().split(/\s+/).map(w => w[0] || "").join("").slice(0, 2).toUpperCase() || "?";
function colorOf(id) { let x = 7; for (const c of String(id)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return TCOL[x % TCOL.length]; }
const shortSchool = s => SHORT[s] || s;
const fmtWords = f => f === "In-Person" ? "In person" : f === "Online" ? "Online" : "In person or online";
const strs = a => Array.isArray(a) ? a.map(x => String(x)).filter(Boolean) : [];
// only what a card needs, in the shape it needs
const clean = t => t && ID.test(t.id) && typeof t.name === "string" && t.name ? {id: t.id, name: t.name.slice(0, 40), school: String(t.school || "").slice(0, 60),
  year: String(t.year || ""), subjects: strs(t.subjects), levels: strs(t.levels), format: String(t.format || ""), areas: strs(t.areas), days: strs(t.days),
  taking: t.taking !== false, bio: String(t.bio || "").slice(0, 240), verified: t.verified === true} : null;

/* ---------- the list, from the backend. A page left open asks again after five minutes, and keeps showing what it has meanwhile ---------- */
function load() {
  if (list && Date.now() - listAt < 300000) return Promise.resolve(list);
  if (loading) return loading;
  if (!ENDPOINT) { list = []; changed(); return Promise.resolve(list); }
  failed = false;
  const ctl = "AbortController" in window ? new AbortController() : null, timer = ctl ? setTimeout(() => ctl.abort(), 20000) : 0;
  loading = fetch(ENDPOINT + (ENDPOINT.includes("?") ? "&" : "?") + "action=tutors", {cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: ctl ? ctl.signal : undefined})
    .then(r => r.json())
    // a backend from before tutor accounts answers without a list: no tutors yet
    .then(d => { list = d && d.ok && Array.isArray(d.tutors) ? d.tutors.map(clean).filter(Boolean) : []; listAt = Date.now(); })
    .catch(() => { failed = true; })
    .then(() => { clearTimeout(timer); loading = null; changed(); return list; });
  if (!list) changed();
  return loading;
}
// everything that shows tutors draws again: the Tutors page, the open school on the map, the Book form and the 3D map's tags
function changed() {
  drawPage(); drawSchool(); drawRequest();
  if (!list) return;
  const counts = {};
  list.forEach(t => t.areas.forEach(a => { counts[a] = (counts[a] || 0) + 1; }));
  D.tutorCounts = counts;
  document.dispatchEvent(new CustomEvent("msto:tutorcounts", {detail: counts}));
}

/* ---------- a tutor's card, as on the Sign-In page ---------- */
function card(t) {
  const facts = [h("span", {}, h("b", {}, "Meets: "), fmtWords(t.format) + (t.areas.length ? ", near " + t.areas.map(shortSchool).join(", ") : ""))];
  if (t.levels.length) facts.push(h("span", {}, h("b", {}, "Grades: "), t.levels.join(", ")));
  if (t.days.length) facts.push(h("span", {}, h("b", {}, "Usually free: "), t.days.join(", ")));
  return h("article", {class: "tcard", "aria-label": t.name + (t.verified ? ", verified" : "")},
    h("div", {class: "thead"}, h("span", {class: "tav", style: "--tc:" + colorOf(t.id), "aria-hidden": "true"}, initials(t.name)),
      h("div", {}, h("h3", {class: "tname"}, t.name, t.verified ? badge() : null), h("p", {class: "tmeta"}, [shortSchool(t.school), t.year].filter(Boolean).join(" · ")))),
    t.subjects.length ? h("ul", {class: "tsubs", "aria-label": "Subjects"}, t.subjects.map(s => h("li", {}, s))) : null,
    t.bio ? h("p", {class: "tbio"}, t.bio) : null,
    h("p", {class: "tfacts"}, facts),
    h("div", {class: "tfoot"}, t.taking ? h("a", {class: "btn sm treq", href: "?tutor=" + t.id + "#book", "data-tutor": t.id}, "Request " + firstName(t.name))
      : h("span", {class: "tbusy"}, "Not taking new students right now")));
}

/* ---------- an open spot: the empty card a subject keeps until a tutor for it is listed ---------- */
function spot(name) {
  const U = window.MSTOUI, look = U && U.subjectLook ? U.subjectLook(name) : {sym: name.slice(0, 2), color: "var(--muted)"};
  return h("article", {class: "tcard tspot", "aria-label": "Open spot: " + name + " tutor"},
    h("div", {class: "thead"}, h("span", {class: "tav", style: "--tc:" + look.color, "aria-hidden": "true"}, look.sym),
      h("div", {}, h("h3", {class: "tname"}, name + " Tutor"), h("p", {class: "tmeta"}, "Open spot"))),
    h("div", {class: "tfoot"}, h("a", {class: "btn sm ghost", href: "account/?as=tutor"}, "Make Your Card")));
}

/* ---------- the Tutors page ---------- */
function bar() {
  const box = $("#tbar");
  if (!box || box.childElementCount) return;
  const sel = (label, opts, key, first) => {
    const s = h("select", {"aria-label": label, onchange: e => { soft(() => { filt[key] = e.target.value; more = 0; drawPage(); }); }}, h("option", {value: ""}, first),
      opts.map(([v, l]) => h("option", {value: v}, l)));
    s.value = filt[key];
    return s;
  };
  const chip = (label, key) => h("button", {type: "button", class: "chip", "aria-pressed": String(filt[key]), "data-k": key, onclick: () => soft(() => { filt[key] = !filt[key]; more = 0; drawPage(); })}, label);
  box.append(sel("Subject", SUBJECTS.map(s => [s, s]), "subject", "Any Subject"), sel("Meets near", SCHOOLS.map(s => [s, "Near " + shortSchool(s)]), "school", "Any School"),
    chip(h("span", {class: "vchip"}, icon("verified", "vbadge"), "Verified"), "verified"), chip("Online", "online"), h("span", {class: "tcount", id: "tcount", "aria-live": "polite"}));
}
function syncBar() {
  const box = $("#tbar");
  if (!box) return;
  const [subj, sch] = $$("select", box);
  if (subj) subj.value = filt.subject;
  if (sch) sch.value = filt.school;
  $$(".chip", box).forEach(c => c.setAttribute("aria-pressed", String(!!filt[c.dataset.k])));
}
const matches = t => (!filt.subject || t.subjects.includes(filt.subject)) && (!filt.school || t.areas.includes(filt.school)) &&
  (!filt.verified || t.verified) && (!filt.online || t.format !== "In-Person");
function none(text, ...actions) { return h("div", {class: "tnone"}, h("p", {}, text), actions.length ? h("div", {class: "actions"}, actions) : null); }
function drawPage() {
  const out = $("#tlist");
  if (!out || !$("#tutors.active, #tutors.on, #tutors[data-seen]")) return;
  bar(); syncBar();
  const count = $("#tcount");
  if (!list) {
    if (count) count.textContent = "";
    out.replaceChildren(failed ? none("We couldn’t load our tutors just now. Check your connection and try again.", h("button", {type: "button", class: "btn sm ghost", onclick: load}, "Try Again"))
      : none("Loading our tutors…"));
    return;
  }
  const shown = list.filter(matches);
  // the subjects no listed tutor teaches yet keep an empty card; a school, Verified or Online filter is about real tutors only
  const spots = filt.school || filt.verified || filt.online ? [] : SUBJECTS.filter(s => (!filt.subject || s === filt.subject) && !list.some(t => t.subjects.includes(s)));
  const many = (n, one, more) => n + " " + (n === 1 ? one : more);
  if (count) count.textContent = [shown.length === list.length ? (list.length ? many(list.length, "tutor", "tutors") : "") : shown.length ? shown.length + " of " + list.length : "",
    spots.length ? many(spots.length, "open spot", "open spots") : ""].filter(Boolean).join(" · ");
  if (!shown.length && !spots.length) {
    out.replaceChildren(none(list.length ? "No tutors match those filters yet." : "Our tutors are signing up now. Check back soon, or book a session and we’ll match you with a tutor.",
      h("button", {type: "button", class: "btn sm ghost", onclick: () => soft(() => { Object.assign(filt, {subject: "", school: "", verified: false, online: false}); more = 0; drawPage(); })}, "Clear Filters")));
    return;
  }
  const all = shown.map(card).concat(spots.map(spot)), upto = FIRST + more, grid = h("div", {class: "tgrid"}, all.slice(0, upto));
  // before any tutor is listed, say why the cards are empty and how to get help meanwhile
  const intro = list.length ? null : h("div", {class: "tspots"},
    h("p", {}, "Our tutors are signing up now, so these cards are still empty. Until they fill in, book a session and we’ll match you with a tutor."),
    h("a", {class: "btn sm", href: "#book"}, "Book a Session"));
  out.replaceChildren(...[intro, grid, all.length > upto ? h("div", {class: "actions center tmore"}, h("button", {type: "button", class: "btn ghost", onclick: () => window.MSTOUI.melt("swap", () => { // more cards under the ones that are there, which stay as they are
    const next = $$(".tcard", grid).length;
    more += FIRST; drawPage();
    const first = $$("#tlist .tcard")[next];
    if (first) { first.tabIndex = -1; ($("a, button", first) || first).focus({preventScroll: false}); } // carry on from the first new card
  })}, "Show More", h("span", {class: "tmuted"}, " (" + (all.length - upto) + ")"))) : null].filter(Boolean));
  window.MSTOUI.wave(out);
}

/* ---------- the Map page: who meets near the school that's open ---------- */
function drawSchool() {
  const box = $("#mtut");
  if (!box) return;
  const s = SCH[+box.dataset.s];
  if (!s) return;
  if (!list) {
    box.replaceChildren(h("p", {class: "label"}, "Tutors Near Here"), h("p", {class: "mtmsg"}, failed ? "We couldn’t load tutors just now." : "Looking for tutors…"));
    return;
  }
  const near = list.filter(t => t.areas.includes(s.name));
  const head = h("p", {class: "label"}, "Tutors Near Here", near.length ? h("span", {class: "mtn"}, String(near.length)) : null);
  const find = h("a", {class: "mtlink", href: "account/?as=student"}, "Find the Nearest Tutor");
  if (!near.length) { box.replaceChildren(head, h("p", {class: "mtmsg"}, "No tutors list this school yet."), find); return; }
  const rows = near.slice(0, 4).map(t => h("li", {}, h("span", {class: "tav sm", style: "--tc:" + colorOf(t.id), "aria-hidden": "true"}, initials(t.name)),
    h("span", {class: "mtw"}, h("span", {class: "mtname"}, t.name, t.verified ? badge() : null), h("span", {class: "mtsub"}, t.subjects.slice(0, 3).join(", ")))));
  box.replaceChildren(head, h("ul", {class: "mtl"}, rows),
    h("div", {class: "mtacts"}, h("a", {class: "mtlink", href: "#tutors", "data-school": s.name}, near.length > 4 ? "See All " + near.length : "See Their Cards"), find));
}
document.addEventListener("msto:schoolshown", () => { drawSchool(); load(); });
document.addEventListener("click", e => {
  const a = e.target.closest && e.target.closest("a[data-school]");
  if (a) { Object.assign(filt, {subject: "", school: a.dataset.school, verified: false, online: false}); more = 0; syncBar(); }
});

/* ---------- the Book page: the tutor a family asked for ---------- */
const askedFor = () => { const t = new URLSearchParams(location.search).get("tutor") || ""; return ID.test(t) ? t : ""; };
function setAsked(id) {
  const u = new URL(location.href);
  if (id) u.searchParams.set("tutor", id); else u.searchParams.delete("tutor");
  history.replaceState(history.state, "", u.pathname + u.search + u.hash);
}
function drawRequest() {
  const box = $("#reqtutor");
  if (!box) return;
  const id = askedFor();
  if (!id) { box.hidden = true; box.replaceChildren(); return; }
  box.hidden = false;
  if (!list) { box.replaceChildren(h("p", {class: "label"}, "Requested Tutor"), h("p", {class: "reqmsg"}, failed ? "We’ll pass your request along." : "Finding your tutor…")); return; }
  const t = list.find(x => x.id === id);
  if (!t) {
    setAsked("");
    box.replaceChildren(h("p", {class: "reqmsg"}, "The tutor you picked isn’t on our list right now, so we’ll match you with another great tutor."));
    return;
  }
  box.replaceChildren(h("p", {class: "label"}, "Requested Tutor"),
    h("div", {class: "reqchip"}, h("span", {class: "tav sm", style: "--tc:" + colorOf(t.id), "aria-hidden": "true"}, initials(t.name)),
      h("span", {class: "mtname"}, t.name, t.verified ? badge() : null),
      h("button", {type: "button", class: "reqx", "aria-label": "Don’t ask for " + t.name, title: "Don’t ask for " + t.name, onclick: () => { setAsked(""); drawRequest(); const f = $("#type .chip[aria-pressed=true]") || $("#subject"); if (f) f.focus(); }}, "×")),
    h("p", {class: "reqmsg"}, "We’ll ask " + firstName(t.name) + " first and confirm by email. " + (t.taking ? "" : "They’re not taking new students right now, so unless they already tutor you, we may suggest someone else.")));
}
// "Request" on a card opens the Book page in place, keeping the tutor in the address so a reload remembers it
document.addEventListener("click", e => {
  const a = e.target.closest && e.target.closest("a.treq[data-tutor]");
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault();
  setAsked(a.dataset.tutor);
  if (location.hash === "#book") drawRequest(); else window.MSTOUI.go("#book");
});

/* ---------- when to load ---------- */
function onPage(id) {
  if (id === "tutors") { $("#tutors").dataset.seen = "1"; drawPage(); load(); }
  if (id === "map") load();
  if (id === "book" && askedFor()) { drawRequest(); load(); }
}
document.addEventListener("msto:page", e => onPage(e.detail));
// ahead of time (ui.js says when), a moment after the booking page has asked for its open times
document.addEventListener("msto:quiet", () => setTimeout(load, 1200));
window.addEventListener("hashchange", () => { if (location.hash === "#book") drawRequest(); });
const first = ($(".page.active") || {}).id || location.hash.slice(1);
if (first) onPage(first);
if (askedFor()) { drawRequest(); load(); }
})();
