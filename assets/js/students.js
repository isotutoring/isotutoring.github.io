/* The Students side of the Officer Dashboard (officers/): every student and family in one place, to find them, write to them, match each
   student with a tutor, and see how it's going. officers.js signs the officer in, talks to ISO's backend, and hands over what's needed here.
   Like the requests, all of it stays in memory while the page is open, and it's cleared at sign-out. */
window.MSTO_STUDENTS = desk => {
"use strict";
const {$, $$, h, icon, row, none, api, react, toast, soft, answered, wide, clip, CLOSED} = desk, T = window.MSTO_STUDY;
const OWN = "Student 13 or Older"; // they signed up themselves, so the emails go to them
let data = null, failed = "", loading = false, came = 0; // data: {list, left}. left: how many emails Google still lets ISO send today
let chosen = null, group = "all", q = "", pages = {}; // pages: what's open on each student's page, like a match being made
let busy = ""; // the change that's on its way, by its button
const letters = {}; // emails you've started, so closing the window doesn't lose one
let letter = null;

/* ---------- what comes from the backend ---------- */
const str = v => v == null ? "" : String(v), strs = a => Array.isArray(a) ? a.map(String).filter(Boolean) : [];
const step = n => Math.max(1, Math.min(4, Number(n) || 1));
function tidy(s) {
  const x = {id: str(s.id), email: str(s.email), name: str(s.name), guardian: str(s.guardian), grade: str(s.grade), subjects: strs(s.subjects), format: str(s.format), area: str(s.area),
    location: str(s.location), days: strs(s.days), as: str(s.as), account: str(s.account), joined: str(s.joined), asked: strs(s.asked), requests: strs(s.requests),
    matches: (s.matches || []).map(m => ({id: str(m.id), tutor: str(m.tutor), name: str(m.name), subjects: strs(m.subjects), since: str(m.since), by: str(m.by), active: m.active === true, ended: str(m.ended)})),
    notes: (s.notes || []).map(n => ({id: str(n.id), date: str(n.date), tutor: str(n.name), subject: str(n.subject), topics: (n.topics || []).map(t => ({name: str(t.name), step: step(t.step)})),
      next: str(n.next), note: str(n.note), hours: Number(n.hours) || 0, booking: str(n.booking), counted: str(n.counted)})),
    emails: (s.emails || []).map(e => ({at: str(e.at), subject: str(e.subject), message: str(e.message), by: str(e.by)}))};
  x.now = x.matches.filter(m => m.active);
  x.hay = [x.name, x.guardian, x.email, x.grade, x.subjects.join(" "), x.area, x.now.map(m => m.name).join(" ")].join("\n").toLowerCase();
  return x;
}
function take(r) {
  data = {list: (r.students || []).map(tidy).sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email)), left: r.left == null ? null : Number(r.left)};
  failed = ""; came = Date.now();
}
async function pull() {
  if (loading) return;
  loading = true;
  try { take(await api("students")); }
  catch (err) {
    if (["signin", "denied", "setup"].includes(err.code)) return react(err);
    if (!data) failed = err.code === "unknown" ? desk.NEWER : err.message; else if (desk.shown()) toast(err.message, true);
  } finally { loading = false; }
  if (desk.isBoard()) answered(() => { draw(); desk.changed(); });
}
// a change: its button waits, and the answer is the whole list again. Returns the answer, or null if it didn't work
async function change(key, action, fields, page) {
  if (busy) return null;
  busy = key; draw();
  let r = null;
  try { r = await api(action, fields); take(r); }
  catch (err) {
    if (["signin", "denied", "setup"].includes(err.code)) { busy = ""; react(err); return null; }
    if (page) page.err = err.code === "unknown" ? desk.NEWER : err.message; else toast(err.message, true);
    if (err.code === "missing") setTimeout(pull, 0); // it changed since, so get the latest
  }
  busy = "";
  return r;
}

/* ---------- finding a student ---------- */
const askedOf = s => desk.items().filter(i => s.requests.includes(i.id));
// matched, or still without a tutor: they signed up, or asked for tutoring and it isn't cancelled or done with a tutor
const needs = s => !s.now.length && (!!s.account || askedOf(s).some(i => i.kind !== "message" && i.status !== "Cancelled" && !(i.status === "Done" && i.tutor)));
const stateOf = s => s.now.length ? "Matched" : needs(s) ? "Needs" : "Other";
const SAY = {Matched: "Matched", Needs: "Needs a Tutor", Other: ""};
const inGroup = (s, g) => g === "all" || stateOf(s) === g;
const inSearch = s => { const w = q.trim().toLowerCase(); return !w || w.split(/\s+/).every(x => s.hay.includes(x)); };
const visible = () => data ? data.list.filter(s => inGroup(s, group) && inSearch(s)) : [];
const familiesOf = list => new Set(list.map(s => s.email)).size;
const count = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");
const first = s => s.name.split(/\s+/)[0] || "This student";
const parent = s => s.as === OWN ? "Signed up themselves" : s.guardian;

function draw(refilter) {
  if (!desk.isBoard()) return;
  const vis = visible();
  // on wide screens a student is always open beside the list: the one you chose, or else the first
  if (wide.matches && data && (!data.list.some(s => s.id === chosen) || (refilter && !vis.some(s => s.id === chosen)))) chosen = vis[0] ? vis[0].id : null;
  drawTiles(); drawList(vis); drawDetail();
}
function drawTiles() {
  const base = data ? data.list.filter(inSearch) : [];
  $("#sttiles").replaceChildren(...[["all", "Everyone", "Open"], ["Needs", "Needs a Tutor", "Contacted"], ["Matched", "Matched", "Matched"]].map(([g, label, color]) => {
    const n = data ? base.filter(s => inGroup(s, g)).length : "–";
    return h("button", {type: "button", class: "tile s-" + color, "data-g": g, "aria-pressed": String(group === g), "aria-label": label + ": " + n}, h("span", {class: "tn"}, String(n)), h("small", {}, label));
  }));
}
function drawList(vis) {
  const ul = $("#stlist"), focusId = ul.contains(document.activeElement) ? document.activeElement.getAttribute("data-id") : null, fams = familiesOf(vis);
  $("#stcount").textContent = !data ? "" : q.trim() ? count(vis.length, "student") + (vis.length === 1 ? " matches" : " match") + " “" + clip(q, 40) + "”" : count(vis.length, "student") + ", " + count(fams, "family", "families");
  $("#stbar").replaceChildren(...(vis.length ? [
    h("button", {type: "button", class: "mini", "data-f": "all-write", onclick: () => write(vis.map(s => s.id))}, icon("mail"), fams === 1 ? "Write to Them" : "Write to All " + fams),
    h("button", {type: "button", class: "mini", "data-f": "all-copy", onclick: () => desk.copy([...new Set(vis.map(s => s.email))].join(", "), fams === 1 ? "Email copied." : fams + " emails copied. Paste them in the Bcc line, so families don’t see each other’s.")}, icon("copy"), fams === 1 ? "Copy Email" : "Copy Emails")] : []));
  ul.replaceChildren(...(vis.length ? vis.map(s => h("li", {}, itemOf(s))) : [h("li", {class: "empty"}, failed || (!data ? "Loading students and families…" : !data.list.length ? "No students yet. Families who book, join the waitlist or sign up show here."
    : q.trim() ? "Nobody matches your search." : group === "Needs" ? "Every student has a tutor. Nice work!" : "Nobody is matched with a tutor yet."))]));
  if (focusId) { const b = ul.querySelector('[data-id="' + CSS.escape(focusId) + '"]'); if (b) b.focus({preventScroll: true}); }
}
const colorOf = s => ({Matched: "s-Matched", Needs: "s-Contacted", Other: "s-Done"})[stateOf(s)];
function itemOf(s) {
  const st = stateOf(s);
  return h("button", {type: "button", class: "item " + colorOf(s), "data-id": s.id, "aria-current": s.id === chosen ? "true" : null},
    h("span", {class: "idot", "aria-hidden": "true"}),
    h("span", {class: "imain"}, h("span", {class: "iname"}, s.name || s.email),
      h("span", {class: "isub"}, [s.grade, s.subjects.join(", ")].filter(Boolean).join("\u00a0· ") || (st === "Other" ? "Wrote to us" : "No subject yet")),
      h("span", {class: "imeta"}, [parent(s), s.now.length ? "with " + T.words(s.now.map(m => m.name)) : ""].filter(Boolean).join(", ") || s.email)),
    h("span", {class: "iside"}, SAY[st] ? h("span", {class: "ipill"}, SAY[st]) : null));
}

/* ---------- one student's page ---------- */
const pageOf = s => (pages[s.id] = pages[s.id] || {});
const focusOn = f => { const el = $('#stdetail [data-f="' + CSS.escape(f) + '"]'); if (el) el.focus({preventScroll: true}); };
const button = (label, f, run, cls = "btn ghost sm") => h("button", {type: "button", class: cls + (busy === f ? " busy" : ""), "data-f": f, "aria-busy": busy === f ? "true" : null, onclick: run}, label);
const day = k => k ? T.shortDate(k) + (k.slice(0, 4) === String(new Date().getFullYear()) ? "" : ", " + k.slice(0, 4)) : "";
// change what's open on this page, softly, and put the keys where they belong
function turn(s, f, to) { soft(() => { f(pageOf(s)); drawDetail(); if (to) focusOn(to); }); }

function drawDetail() {
  const box = $("#stdetail"), s = data && data.list.find(x => x.id === chosen) || null;
  const focusF = box.contains(document.activeElement) ? document.activeElement.getAttribute("data-f") : null, same = !!s && box.dataset.of === s.id, from = same ? box.scrollTop : 0;
  box.dataset.of = s ? s.id : "";
  box.className = "detail" + (s ? " " + colorOf(s) : "");
  if (!s) {
    box.removeAttribute("aria-labelledby");
    box.replaceChildren(h("div", {class: "dempty"}, h("p", {}, data && data.list.length ? "Choose a student to see their family, their tutor and how it’s going." : failed ? "" : "Students show here once a family books or signs up.")));
    return;
  }
  const p = pageOf(s), joined = s.joined ? new Date(s.joined) : null;
  const theirs = [s.account && "account", s.requests.length && (s.requests.length === 1 ? "request" : s.requests.length + " requests"), s.matches.length && "matches", s.notes.length && "session notes", s.emails.length && "emails"].filter(Boolean);
  box.setAttribute("aria-labelledby", "sd-name");
  box.replaceChildren(...[
    h("div", {class: "dtop"},
      h("button", {type: "button", class: "dback", "data-f": "back", onclick: desk.back}, icon("back"), "All Students"),
      h("p", {class: "dmeta"}, h("b", {}, SAY[stateOf(s)] || "Contact"), " ", (s.account ? "Signed up" + (joined && !isNaN(joined) ? " " + joined.toLocaleDateString(undefined, {month: "long", day: "numeric", year: "numeric"}) : "") : "No account yet").replace(/ /g, "\u00a0")),
      h("button", {type: "button", class: "ddel", "data-f": "del", "aria-label": "Delete " + first(s), onclick: () => turn(s, x => { x.del = true; x.err = ""; }, "dno")}, icon("trash"), "Delete")),
    p.del ? h("div", {class: "dconfirm", role: "group", "aria-label": "Delete " + first(s)},
      h("p", {}, "Delete " + first(s) + " for good? Their " + T.words(theirs) + (theirs.length === 1 && !theirs[0].endsWith("s") ? " leaves" : " leave") + " the Google Sheet too, and the family won’t hear about it." + (s.notes.length ? " Tutors keep their hours." : "")),
      button(busy === "dyes" ? "Deleting…" : "Delete", "dyes", () => erase(s), "btn sm"), button("Keep Them", "dno", () => turn(s, x => { x.del = false; }, "del")),
      p.err ? h("p", {class: "dhint err", role: "alert"}, p.err) : null) : null,
    h("h2", {class: "dname", id: "sd-name"}, s.name || s.email),
    h("p", {class: "dsub"}, [s.grade, s.subjects.join(", ")].filter(Boolean).join("\u00a0· ")),
    h("div", {class: "dgrid stgrid"}, contactCard(s, p), aboutCard(s), tutorCard(s, p), progressCard(s, p), requestsCard(s))].filter(Boolean));
  box.scrollTop = from;
  if (focusF && !box.contains(document.activeElement)) focusOn(focusF);
}

function contactCard(s, p) {
  const sent = s.emails.slice(0, p.mails ? 20 : 2);
  return h("section", {class: "dcard"}, h("h3", {}, "Contact"),
    h("dl", {}, s.as === OWN ? row("Signed Up By", "The student") : row("Parent or Guardian", s.guardian || none("Not Given")),
      row("Email", [h("a", {href: "mailto:" + desk.mailAddr(s.email)}, desk.mailText(s.email)), h("button", {type: "button", class: "mini", "data-f": "copy", onclick: () => desk.copy(s.email)}, icon("copy"), "Copy")])),
    button([icon("mail"), "Write an Email"], "write", () => write([s.id]), "btn sm"),
    s.emails.length ? h("div", {class: "sentbox"}, h("h4", {}, "Emails Sent"),
      sent.map(e => h("details", {}, h("summary", {}, h("b", {}, e.subject), h("small", {}, [day(e.at.slice(0, 10)), e.by].filter(Boolean).join(", ")), icon("plus")), h("p", {class: "dtext"}, e.message))),
      s.emails.length > sent.length ? button("Show All " + s.emails.length, "mails", () => turn(s, x => { x.mails = true; }), "mini") : null) : null);
}
function aboutCard(s) {
  const how = {"In-Person": "In person", Online: "Online", Either: "In person or online"}[s.format];
  return h("section", {class: "dcard"}, h("h3", {}, "About " + first(s)),
    h("dl", {}, row("Grade", s.grade || none("Not Given")), row("Subjects", s.subjects.join(", ") || none("Not Chosen")), row("Meets", how || none("Not Given")),
      row("Near", s.area === "My Location" ? "Their own location, rounded" : s.area || none("Not Given")), row("Free", s.days.join(", ") || none("Not Given"))));
}

/* ---------- the tutor: the match, and who would fit ---------- */
const flat = n => String(n || "").toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim();
const openFor = s => askedOf(s).filter(i => i.kind === "booking" && i.session === "Tutoring Session" && !i.tutor && !CLOSED.includes(i.status) && desk.dayOf(i.day) && desk.dayOf(i.day) >= desk.today());
function tutorCard(s, p) {
  const tutors = desk.tutors(), all = tutors && tutors.filter(t => t.status === "Listed" || t.status === "Verified").map(t => ({...t, verified: t.status === "Verified"}));
  const has = new Set(s.now.map(m => m.tutor)), covered = new Set(s.now.flatMap(m => m.subjects)), left = s.now.some(m => m.subjects.length) ? s.subjects.filter(x => !covered.has(x)) : [];
  const load = {}, sessions = askedOf(s).filter(i => i.tutor && i.status !== "Cancelled").map(i => flat(i.tutor));
  data.list.forEach(x => x.now.forEach(m => { load[m.tutor] = (load[m.tutor] || 0) + 1; }));
  const list = all && T.rank(s, all.filter(t => !has.has(t.id)), t => ({wants: left.length ? left : s.subjects, load: load[t.id], together: sessions.includes(flat(t.name)) || sessions.includes(flat(t.fullName))}));
  const looking = !s.now.length || left.length > 0 || p.more, good = list ? list.filter(x => x.ok) : [], show = p.all ? list : good.slice(0, 3);
  const past = s.matches.filter(m => !m.active);
  return h("section", {class: "dcard full"}, h("h3", {}, s.now.length > 1 ? "Tutors" : "Tutor"),
    s.now.length ? h("ul", {class: "pairs"}, s.now.map(m => pairRow(s, m, p))) : null,
    !looking ? h("div", {class: "dacts"}, button([icon("plus"), "Add Another Tutor"], "more", () => turn(s, x => { x.more = true; })))
      : [h("h4", {}, s.now.length ? left.length ? "Still Needs a Tutor for " + T.words(left) : "Another Tutor" : p.all ? "Every Tutor, Best Fit First" : good.length > 1 ? "Good Fits" : "Good Fit"),
        !list ? h("p", {class: "none"}, desk.tutorsFailed() || "Loading tutors…")
          : !all.length ? h("p", {class: "none"}, "No tutors are on the website yet. They sign up under Tutor Sign-In, and wait in Tutors until an officer checks their card.")
          : !show.length ? h("p", {class: "none"}, list.length ? "No tutor on the website fits yet. You can still choose one yourself." : "Every tutor on the website is already matched with " + first(s) + ".")
          : h("ul", {class: "fitlist"}, show.map((x, i) => fitRow(s, x, p, i))),
        list && list.length > show.length ? h("div", {class: "dacts"}, button("See All " + list.length + " Tutors", "all", () => turn(s, x => { x.all = true; }))) : null,
        p.all && good.length ? h("div", {class: "dacts"}, button("Show Only Good Fits", "fewer", () => turn(s, x => { x.all = false; x.tutor = ""; }))) : null],
    past.length ? h("p", {class: "dhint"}, "Before: " + past.map(m => m.name + (m.ended ? ", until " + day(m.ended) : "")).join("; ") + ".") : null);
}
const face = (name, id) => h("span", {class: "tav sm", style: "--tc:var(--f-" + ["math", "science", "social", "english", "languages", "testprep"][[...String(id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 6] + ")", "aria-hidden": "true"}, desk.initials(name));
function pairRow(s, m, p) {
  const t = (desk.tutors() || []).find(x => x.id === m.tutor);
  return h("li", {}, h("div", {class: "pair"}, face(m.name, m.tutor),
      h("div", {class: "tutwho"}, h("p", {class: "tutname"}, m.name, t && t.status === "Verified" ? desk.verifiedMark() : null),
        h("p", {class: "tutsub"}, [m.subjects.join(", "), "since " + day(m.since)].filter(Boolean).join(", ")), t && t.email ? h("p", {class: "tutsub"}, h("a", {href: "mailto:" + desk.mailAddr(t.email)}, desk.mailText(t.email))) : null),
      p.end === m.id ? null : button("End Match", "end-" + m.id, () => turn(s, x => { x.end = m.id; x.err = ""; }, "eno"), "mini")),
    p.end === m.id ? h("div", {class: "dconfirm", role: "group", "aria-label": "End this match"},
      h("p", {}, "End this match? " + first(s) + " leaves " + m.name + "’s page. The notes so far stay, and nobody gets an email, so let them know yourself."),
      button(busy === "eyes" ? "Ending…" : "End Match", "eyes", () => endMatch(s, m), "btn sm"), button("Keep It", "eno", () => turn(s, x => { x.end = ""; }, "end-" + m.id)),
      p.err ? h("p", {class: "dhint err", role: "alert"}, p.err) : null) : null);
}
function fitRow(s, x, p, i) {
  const t = x.tutor, on = p.tutor === t.id;
  return h("li", {class: on ? "on" : null}, h("div", {class: "pair"}, face(t.name, t.id),
      h("div", {class: "tutwho"}, h("p", {class: "tutname"}, t.name, t.verified ? desk.verifiedMark() : null), h("p", {class: "tutsub"}, [T.shortSchool(t.school), t.year].filter(Boolean).join("\u00a0· ")))),
    h("ul", {class: "fits"}, x.why.map(w => h("li", {}, w)), x.not.map(w => h("li", {class: "no"}, w)), x.load ? h("li", {class: "no"}, "Has " + count(x.load, "student") + " now") : null),
    on ? matchForm(s, x, p) : button("Match", "m-" + t.id, () => begin(s, x), i || p.tutor ? "btn ghost sm" : "btn sm"));
}
function begin(s, x) {
  turn(s, p => Object.assign(p, {tutor: x.tutor.id, subjects: (x.both.length ? x.both : s.subjects.length ? [] : x.tutor.subjects.slice(0, 1)).slice(), email: true, sessions: true, err: ""}), "mgo");
}
function matchForm(s, x, p) {
  const t = x.tutor, names = s.subjects.length ? s.subjects : t.subjects, open = openFor(s);
  const tick = (label, more, k) => h("label", {class: "hsw esw"}, h("input", {type: "checkbox", "data-f": "mk-" + k, checked: p[k] ? true : null, onchange: e => { p[k] = e.target.checked; }}), h("span", {}, h("b", {}, label), h("small", {}, more)));
  return h("form", {class: "mform", novalidate: true, onsubmit: e => { e.preventDefault(); match(s, x, p); }},
    h("p", {class: "dmt"}, "Match " + first(s) + " with " + t.name + (names.length ? " for" : "")),
    names.length ? h("div", {class: "seg", role: "group", "aria-label": "Subjects"}, names.map(n => h("button", {type: "button", class: "chip", "data-f": "ms-" + n, "aria-pressed": String(p.subjects.includes(n)), onclick: e => {
      const on = p.subjects.includes(n); p.subjects = on ? p.subjects.filter(y => y !== n) : p.subjects.concat(n); e.currentTarget.setAttribute("aria-pressed", String(!on)); }}, n))) : null,
    tick("Email Them Both", "The family hears who the tutor is and how to book. The tutor gets " + first(s) + "’s first name, grade, subjects and days, never the family’s email.", "email"),
    open.length ? tick(open.length === 1 ? "Give " + desk.first(t.name) + " the Open Session" : "Give " + desk.first(t.name) + " the " + open.length + " Open Sessions", open.map(i => desk.shortDay(i.day) + (i.time ? " at " + i.time : "")).join("; ") + ", still without a tutor.", "sessions") : null,
    h("div", {class: "dmrow"}, h("button", {type: "submit", class: "btn sm" + (busy === "mgo" ? " busy" : ""), "data-f": "mgo", "aria-busy": busy === "mgo" ? "true" : null}, busy === "mgo" ? "Matching…" : "Match Them"),
      button("Never Mind", "mno", () => turn(s, y => { y.tutor = ""; }, "m-" + t.id))),
    p.err ? h("p", {class: "dhint err", role: "alert"}, p.err) : null);
}
async function match(s, x, p) {
  p.err = "";
  const subjects = (s.subjects.length ? s.subjects : x.tutor.subjects).filter(n => p.subjects.includes(n)), given = p.sessions && openFor(s).length;
  const r = await change("mgo", "match", {student: s.id, tutor: x.tutor.id, subjects: subjects.join(","), sessions: given ? "yes" : "no", email: p.email ? "yes" : "no"}, p);
  if (r) {
    const told = r.told || {}, who = told.family && told.tutor ? " We emailed them both." : told.family ? " We emailed the family." : told.tutor ? " We emailed the tutor." : p.email ? " The emails didn’t go out, so let them know yourself." : "";
    Object.assign(p, {tutor: "", more: false, all: false});
    toast(first(s) + " is matched with " + x.tutor.name + (x.tutor.name.endsWith(".") ? "" : ".") + who);
    if (r.sessions) desk.reload(); // the sessions have their tutor now, so the requests changed too
  }
  answered(() => { draw(); desk.changed(); focusOn(r ? "more" : "mgo"); });
}
async function endMatch(s, m) {
  const p = pageOf(s), r = await change("eyes", "endMatch", {id: m.id}, p);
  if (r) { p.end = ""; toast(m.name + " no longer tutors " + first(s) + "."); }
  answered(() => { draw(); desk.changed(); });
}

/* ---------- how it's going: what the family sees too ---------- */
function sessionsOf(s) {
  const asks = askedOf(s).filter(i => i.kind === "booking"), noted = new Set(s.notes.map(n => n.booking).filter(Boolean));
  const done = asks.filter(i => i.status === "Done" && !noted.has(i.id) && desk.dayOf(i.day)).map(i => ({date: desk.ymd(desk.dayOf(i.day)), type: i.session, subject: i.subject, hours: desk.sessionHours(), tutor: i.tutor, topics: [], next: "", note: ""}));
  const notes = s.notes.map(n => { const b = n.booking && asks.find(i => i.id === n.booking); return {...n, type: b ? b.session : "Tutoring Session"}; });
  return notes.concat(done).filter(x => x.date).sort((a, b) => b.date.localeCompare(a.date));
}
function progressCard(s, p) {
  const list = sessionsOf(s), sum = T.sums(list), show = list.slice(0, p.notes ? list.length : 3);
  return h("section", {class: "dcard full"}, h("h3", {}, "Progress"),
    !list.length ? h("p", {class: "none"}, "Nothing yet. After each session the tutor adds a short note, and it shows here and on the family’s page.")
      : [T.totals(sum), sum.topics ? h("div", {class: "subjs"}, T.subjects(sum, "h4")) : null, h("h4", {}, "Sessions"),
        h("ul", {class: "sns"}, show.map(x => T.entry(x, T.isConsult(x) ? "Initial Consultation" : (x.subject || "Tutoring") + (x.tutor ? " with " + x.tutor : ""), x.id ? noteFoot(s, x, p) : null))),
        list.length > show.length ? h("div", {class: "dacts"}, button("Show All " + list.length, "notes", () => turn(s, y => { y.notes = true; }))) : null]);
}
function noteFoot(s, x, p) {
  return p.drop !== x.id ? h("div", {}, button("Remove Note", "nd-" + x.id, () => turn(s, y => { y.drop = x.id; y.err = ""; }, "nno"), "mini"))
    : h("div", {class: "dconfirm", role: "group", "aria-label": "Remove this note"}, h("p", {}, "Remove this note for good? It leaves the family’s page and " + (x.tutor || "the tutor") + "’s page too."),
      button(busy === "nyes" ? "Removing…" : "Remove", "nyes", async () => {
        const r = await change("nyes", "dropNote", {id: x.id}, p);
        if (r) { p.drop = ""; toast("Note removed."); }
        answered(() => { draw(); desk.changed(); });
      }, "btn sm"), button("Keep It", "nno", () => turn(s, y => { y.drop = ""; }, "nd-" + x.id)), p.err ? h("p", {class: "dhint err", role: "alert"}, p.err) : null);
}
function requestsCard(s) {
  const list = askedOf(s);
  if (!list.length) return null;
  const say = i => i.kind === "booking" ? (i.session || "Booking") + (i.day ? ", " + desk.shortDay(i.day) + (i.time ? " at " + i.time : "") : "") : i.kind === "waitlist" ? "Waitlist" + (i.subject ? " for " + i.subject : "") : "Message" + (i.message ? ": “" + clip(i.message, 70) + "”" : "");
  return h("section", {class: "dcard full"}, h("h3", {}, "Requests"),
    h("ul", {class: "asks"}, list.map(i => h("li", {}, h("button", {type: "button", class: "s-" + desk.cls(i.status), "data-f": "r-" + i.id, onclick: () => desk.openRequest(i.id)},
      h("span", {class: "idot", "aria-hidden": "true"}), h("span", {}, desk.tight(say(i))), h("span", {class: "ipill"}, i.status || "New"))))));
}
async function erase(s) {
  const p = pageOf(s), r = await change("dyes", "deleteStudent", {id: s.id}, p);
  if (!r) return answered(draw);
  const vis = visible(), next = vis[0] || null;
  delete pages[s.id];
  desk.forget(r.removed || []);
  toast(first(s) + " is deleted.");
  if (wide.matches) { chosen = next && next.id; answered(() => { draw(); desk.changed(); $("#stdetail").focus({preventScroll: true}); }); }
  else { chosen = null; drawTiles(); drawList(vis); desk.back(); setTimeout(() => { if (!chosen) drawDetail(); }, 400); desk.changed(); } // it slides away first
}

/* ---------- writing to one family, or to many: each gets an email of their own ---------- */
// {kid} is the student's first name, or "your student" when it goes to several
const STARTS = [
  ["Checking In", "How Is Tutoring Going?", "We’re checking in to see how tutoring is going for {kid}. Is there anything we could do better, or anything you need from us?\n\nYou can reply to this email anytime."],
  ["Choosing a Time", "Let’s Choose a Time", "We’d like to set up the next session for {kid}. Which days and times work best for you?\n\nJust reply with a few that work, and we’ll set it up."],
  ["Still Looking for a Tutor", "We’re Still Looking for a Tutor", "We haven’t forgotten you. We’re still looking for the right tutor for {kid}, and we’ll email you as soon as we have someone.\n\nIf the subjects or the days that work have changed, just reply and let us know."],
  ["A Change to a Session", "A Change to Your Session", "Something came up with the next session for {kid}. Could we find another time?\n\nReply with a day and time that works for you, and we’ll set it up."]
];
const dlg = () => $("#write");
function write(ids) {
  const key = ids.slice().sort().join("\n");
  letter = letters[key] = letters[key] || {key, to: ids.slice(), start: "", subject: "", message: "", from: "", busy: false, msg: ""};
  letter.msg = "";
  drawLetter();
  dlg().showModal();
  const s = $('#write [data-f="wsubject"]'); if (s && !matchMedia("(pointer:coarse)").matches) s.focus(); // on a phone, the keyboard would cover the window
}
const receivers = () => letter.to.map(id => data && data.list.find(s => s.id === id)).filter(Boolean);
const greeting = s => (s.as === OWN ? s.name : s.guardian || s.name) || "there";
function drawLetter() {
  const l = letter, to = receivers(), fams = familiesOf(to), box = dlg(), focusF = box.contains(document.activeElement) ? document.activeElement.getAttribute("data-f") : null;
  const kid = to.length === 1 ? first(to[0]) : "your student";
  const start = h("select", {"data-f": "wstart"}, h("option", {value: ""}, "A Blank Email"), STARTS.map(([n]) => h("option", {value: n, selected: l.start === n ? true : null}, n)));
  start.addEventListener("change", () => {
    const x = STARTS.find(y => y[0] === start.value), text = x ? x[2].replaceAll("{kid}", kid) : "", yours = l.message.trim() && l.message !== l.from ? l.message : ""; // what you typed yourself stays, after it
    l.start = start.value; l.message = [text, yours].filter(Boolean).join("\n\n"); l.from = yours ? "" : text;
    if (x || !yours) l.subject = x ? x[1] : "";
    l.msg = "";
    drawLetter();
  });
  const subject = h("input", {type: "text", maxlength: "120", autocomplete: "off", "data-f": "wsubject", value: l.subject});
  const hush = () => { if (l.msg) { l.msg = ""; foot(); } };
  subject.addEventListener("input", () => { l.subject = subject.value; hush(); });
  const area = h("textarea", {rows: "9", maxlength: "3000", "data-f": "wmessage", "aria-label": "Message"});
  area.value = l.message;
  area.addEventListener("input", () => { l.message = area.value; hush(); });
  $("#wrbody").replaceChildren(...h("div", {},
    h("section", {class: "hsec"}, h("h3", {}, "To"), to.length === 1 ? h("p", {class: "wto"}, h("b", {}, greeting(to[0])), " ", h("span", {}, to[0].email))
      : h("ul", {class: "hoffs wtos"}, to.map(s => h("li", {}, s.name + (s.as !== OWN && s.guardian ? " (" + s.guardian + ")" : ""),
        h("button", {type: "button", class: "hx", "aria-label": "Leave out " + s.name, onclick: () => { l.to = l.to.filter(id => id !== s.id); drawLetter(); }}, icon("x")))))),
    h("section", {class: "hsec wform"}, h("label", {class: "sf"}, h("span", {}, "Start From"), start), h("label", {class: "sf"}, h("span", {}, "Subject"), subject),
      h("div", {class: "sf"}, h("span", {}, "Message"), h("div", {class: "wletter"}, h("p", {}, "Hi " + (to.length === 1 ? greeting(to[0]) : "[their name]") + ","), area, h("p", {}, (desk.me() && desk.me().name) || "Your name", h("small", {}, "ISO, Isthmus Student Organization")))),
      h("p", {class: "dhint"}, (fams > 1 ? "Each family gets an email of their own, so nobody sees another family’s address. " : "") + "Replies come to ISO’s email."))).childNodes);
  foot();
  if (focusF && !box.contains(document.activeElement)) { const el = $('#write [data-f="' + focusF + '"]'); if (el) el.focus({preventScroll: true}); }
}
function foot() {
  const l = letter, fams = familiesOf(receivers()), st = $("#wrstate"), over = data && data.left != null && fams > data.left;
  st.textContent = l.msg || (data && data.left != null ? (over ? "That’s more than Google lets ISO send today: " + data.left + " left." : "Google lets ISO send " + count(data.left, "more email") + " today.") : "");
  st.className = "hstate" + (l.msg || over ? " err" : "");
  $("#wracts").replaceChildren(h("button", {type: "button", class: "btn ghost sm", "data-f": "wclose", onclick: () => dlg().close()}, "Close"),
    h("button", {type: "button", class: "btn sm" + (l.busy ? " busy" : ""), "data-f": "wsend", "aria-busy": l.busy ? "true" : null, disabled: fams && !over ? null : true, onclick: send}, l.busy ? "Sending…" : fams > 1 ? "Send to " + fams + " Families" : "Send Email"));
}
async function send() {
  const l = letter;
  if (l.busy) return;
  const f = !l.subject.trim() ? ["wsubject", "Add a subject."] : !l.message.trim() ? ["wmessage", "Write a message first."] : null;
  if (f) { l.msg = f[1]; foot(); const el = $('#write [data-f="' + f[0] + '"]'); if (el) el.focus(); return; }
  l.busy = true; l.msg = ""; foot();
  try {
    const r = await api("write", {to: l.to.join("\n"), subject: l.subject.trim(), message: l.message.trim()});
    take(r);
    delete letters[l.key];
    if (dlg().open && letter === l) dlg().close();
    toast(r.sent < r.asked ? "Sent to " + r.sent + " of " + r.asked + " families. Google stopped the rest, so try them again tomorrow." : r.sent === 1 ? "Email sent." : "Sent to " + r.sent + " families.", r.sent < r.asked);
    answered(draw);
  } catch (err) {
    l.busy = false;
    if (["signin", "denied", "setup"].includes(err.code)) return react(err);
    l.msg = err.code === "unknown" ? desk.NEWER : err.message;
    if (dlg().open && letter === l) foot(); else toast(l.msg, true);
  }
}
$("#wrclose").addEventListener("click", () => dlg().close());
dlg().addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
dlg().addEventListener("close", () => { if (desk.shown()) { const b = letter && letter.to.length === 1 && $('#stdetail [data-f="write"]') || $('#stbar [data-f="all-write"]'); if (b) b.focus({preventScroll: true}); } });

/* ---------- the list ---------- */
function select(id) {
  chosen = id;
  $$("#stlist .item").forEach(b => (b.dataset.id === id ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")));
  drawDetail();
  $("#stdetail").scrollTop = 0;
  if (!wide.matches) { desk.slide(); $("#stdetail").focus({preventScroll: true}); }
}
$("#stlist").addEventListener("click", e => { const b = e.target.closest(".item"); if (b) { if (wide.matches) soft(() => select(b.dataset.id)); else select(b.dataset.id); } }); // on a phone it slides in instead
$("#stlist").addEventListener("keydown", e => {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  const all = $$("#stlist .item"), i = all.indexOf(document.activeElement);
  if (i < 0) return;
  e.preventDefault();
  const next = all[Math.max(0, Math.min(all.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
  next.focus();
  if (wide.matches) select(next.dataset.id);
});
$("#sttiles").addEventListener("click", e => { const b = e.target.closest(".tile"); if (b && b.dataset.g !== group) soft(() => { group = b.dataset.g; draw(true); $("#sttiles [aria-pressed=true]").focus({preventScroll: true}); }); });
let qT = 0;
const search = v => { clearTimeout(qT); q = v; draw(true); };
$("#stq").addEventListener("input", e => { clearTimeout(qT); qT = setTimeout(() => search(e.target.value), 90); });
$("#stq").addEventListener("keydown", e => { if (e.key === "Escape" && e.target.value) { e.stopPropagation(); e.target.value = ""; search(""); } });

return {
  draw, pull,
  stale: () => Date.now() - came > 60000,
  // the student behind a request, once the list is here
  studentOf: id => data && data.list.find(s => s.requests.includes(id)) || null,
  // sessions tutors added themselves, which an officer still has to count or not
  claims: () => data ? data.list.flatMap(s => s.notes).filter(n => !n.booking && !n.counted).length : 0,
  open(id) { // from a request: this student's page, whatever was chosen before
    group = "all"; q = $("#stq").value = "";
    draw(); select(id);
    const b = $('#stlist [data-id="' + CSS.escape(id) + '"]'); if (b && wide.matches) b.scrollIntoView({block: "nearest"});
  },
  focusList() { const b = chosen && $('#stlist [data-id="' + CSS.escape(chosen) + '"]'); if (b) b.focus({preventScroll: true}); },
  clear() {
    data = null; failed = ""; came = 0; chosen = null; group = "all"; q = ""; pages = {}; busy = ""; letter = null;
    Object.keys(letters).forEach(k => delete letters[k]);
    $("#stq").value = "";
    ["#sttiles", "#stlist", "#stcount", "#stbar", "#stdetail", "#wrbody"].forEach(x => { $(x).textContent = ""; });
    if (dlg().open) dlg().close();
  }
};
};
