/* How it's going: what the sign-in pages share (account/ and officers/). The topics in each subject, the four steps from Just Starting to
   Got It, which tutors fit a student, and the drawings of a student's progress. The website's own pages don't load this file. */
(() => {
"use strict";
const D = window.MSTO || {};

/* ---------- what a tutor chooses from after a session ---------- */
// To change a list, change it here. Keep ":" and ";" out of the names, and each under 40 letters: the Sheet keeps them as
// "Graphing: Getting There; Functions: Got It". Notes already written keep the names they were written with.
const TOPICS = {
  "Reading": ["Sounding Out Words", "Vocabulary", "Main Idea", "Making Inferences", "Characters and Theme", "Nonfiction", "Poetry", "Citing Evidence"],
  "Writing": ["Thesis Statements", "Paragraphs", "Essay Structure", "Using Evidence", "Grammar and Punctuation", "Revising", "Research Papers", "Creative Writing"],
  "U.S. History": ["Colonies and Revolution", "The Constitution", "Civil War and Reconstruction", "Industry and Immigration", "World Wars", "Civil Rights", "The Cold War", "Reading Sources"],
  "World History": ["Ancient Civilizations", "World Religions", "The Middle Ages", "Renaissance and Reformation", "Exploration and Empires", "Revolutions", "World Wars", "Reading Sources"],
  "Economics": ["Supply and Demand", "Markets and Prices", "Personal Finance", "Money and Banking", "Taxes and Government", "Trade", "Graphs"],
  "Spanish": ["Vocabulary", "Present Tense", "Past Tenses", "Gender and Agreement", "Conversation", "Reading", "Listening", "Writing"],
  "French": ["Vocabulary", "Present Tense", "Past Tenses", "Gender and Agreement", "Conversation", "Reading", "Listening", "Writing"],
  "Biology": ["Cells", "Genetics", "Evolution", "Ecology", "Body Systems", "Photosynthesis and Respiration", "DNA and Proteins", "Lab Reports"],
  "Chemistry": ["Atoms and Elements", "Periodic Table", "Bonding", "Balancing Equations", "Moles", "Acids and Bases", "Gases", "Lab Reports"],
  "Physics": ["Motion", "Forces", "Energy", "Momentum", "Waves", "Electricity", "Word Problems", "Lab Reports"],
  "Environmental Science": ["Ecosystems", "Climate", "Energy Sources", "Water and Soil", "Pollution", "Human Impact", "Lab Reports"],
  "Pre-Algebra": ["Fractions", "Decimals and Percents", "Ratios", "Integers", "Exponents", "One-Step Equations", "Word Problems"],
  "Algebra": ["Equations", "Inequalities", "Graphing", "Functions", "Systems of Equations", "Factoring", "Quadratics", "Word Problems"],
  "Geometry": ["Angles and Lines", "Triangles", "Proofs", "Similar Shapes", "Circles", "Area and Volume", "Right Triangles", "Transformations"],
  "Trigonometry": ["Right Triangles", "Unit Circle", "Graphs", "Identities", "Solving Equations", "Law of Sines and Cosines"],
  "Precalculus": ["Functions", "Polynomials", "Exponentials and Logs", "Trigonometry", "Vectors", "Sequences and Series", "Limits"],
  "Calculus": ["Limits", "Derivatives", "Applications of Derivatives", "Integrals", "Applications of Integrals", "Series", "Related Rates"]
};
const ANY = ["Homework", "Test Prep", "Study Skills"]; // for every subject
const STEPS = ["Just Starting", "Getting There", "Almost There", "Got It"]; // how well a student knows a topic, first to last. The backend knows the same four
const NEXT = ["Keep Practicing This", "Move On to Something New", "Get Ready for a Test", "Finish the Homework"];
const LENGTHS = [["0.5", "30 Minutes"], ["0.75", "45 Minutes"], ["1", "1 Hour"], ["1.5", "1.5 Hours"], ["2", "2 Hours"]];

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
const dayOf = k => { const [y, m, d] = String(k).split("-"); return new Date(+y, m - 1, +d); };
const inWords = (k, how) => (k instanceof Date ? k : dayOf(k)).toLocaleDateString(undefined, how);
const shortDate = k => inWords(k, {month: "short", day: "numeric"}).replace(/ (?=\d)/, "\u00a0");
const hoursOf = n => String(Math.round(n * 100) / 100) + (n === 1 ? "\u00a0hour" : "\u00a0hours");
const words = (a, and = "and") => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " " + and + " " + a[a.length - 1]; // "Algebra, Biology and Geometry"
// each subject in the color of its family, as in the table of subjects
const HUE = {English: "english", "Social Studies": "social", Languages: "languages", Science: "science", Math: "math"};
const hue = name => { const s = (D.subjects || []).find(x => x.n === name); return "var(--t-" + ((s && HUE[s.g]) || "testprep") + ")"; };
const isConsult = x => x.type === "Initial Consultation";

/* ---------- which tutors fit a student ---------- */
// Each fact counts for or against a tutor, and says so in plain words: the subjects first, then grades, how and where they meet, and days.
// It only suggests. A person always makes the match.
const DAY = {Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday", Sun: "Sunday"};
const SHORT = Object.fromEntries((D.schools || []).map(s => [s.name, s.short || s.name]));
const shortSchool = n => SHORT[n] || String(n || "");
const FAR = 8; // more miles than this, one way, speaks against meeting in person
function levelOf(grade) {
  const n = /^Kinder/i.test(grade || "") ? 0 : Number((/\d+/.exec(grade || "") || [NaN])[0]);
  return isNaN(n) ? "" : n < 6 ? "Elementary" : n < 9 ? "Middle School" : "High School";
}
// miles from the student's rough spot to the nearest school this tutor meets at. The family's own page already has it from the backend
function nearest(s, t) {
  if (t.miles != null) return {miles: t.miles, near: t.near};
  const at = String(s.location || "").split(",").map(Number), r = Math.PI / 180;
  if (!s.location || at.length !== 2 || !at.every(isFinite)) return null;
  let best = null;
  (t.areas || []).forEach(name => {
    const x = (D.schools || []).find(y => y.name === name);
    if (!x) return;
    const miles = 3958.8 * Math.hypot((x.lon - at[1]) * r * Math.cos((x.lat + at[0]) / 2 * r), (x.lat - at[0]) * r);
    if (!best || miles < best.miles) best = {miles, near: name};
  });
  return best && {miles: Math.round(best.miles * 10) / 10, near: best.near};
}
const away = m => m < .5 ? "Under half a mile away" : "About " + (m < 10 ? m.toFixed(1).replace(/\.0$/, "") : Math.round(m)) + (m >= .95 && m < 1.05 ? " mile" : " miles") + " away";
// more: {wants: the subjects to go by, together: they already have a session, load: how many students the tutor has now}
function fit(s, t, more = {}) {
  const want = more.wants || s.subjects || [], both = want.filter(x => (t.subjects || []).includes(x)), rest = want.filter(x => !both.includes(x));
  const meets = !s.format || !t.format || s.format === "Either" || t.format === "Either" || s.format === t.format, level = levelOf(s.grade);
  const why = [], not = [], far = nearest(s, t);
  let n = t.verified ? 5 : 0;
  if ((s.asked || []).includes(t.id)) { n += 30; why.push("The family asked for them"); }
  if (more.together) { n += 25; why.push("They already have a session together"); }
  if (want.length) {
    n += both.length ? 40 * both.length / want.length : -60;
    if (both.length) why.push("Tutors " + words(both));
    if (rest.length) not.push("Doesn’t tutor " + words(rest, "or"));
  }
  if (level && (t.levels || []).length) {
    if (t.levels.includes(level)) { n += 15; why.push("Works with " + (level === "Elementary" ? "elementary" : level.toLowerCase()) + " students"); }
    else { n -= 20; not.push("Doesn’t usually tutor " + s.grade); }
  }
  if (!meets) { n -= 40; not.push(t.format === "Online" ? "Only meets online" : "Only meets in person"); }
  else {
    n += 10;
    if (s.format === "Online" || t.format === "Online") why.push("Meets online");
    else if (far) { n += Math.max(-20, 14 - far.miles * 1.4); (far.miles > FAR ? not : why).push(away(far.miles) + ", " + ("near " + shortSchool(far.near)).replace(/ /g, "\u00a0")); }
  }
  const days = (s.days || []).filter(d => (t.days || []).includes(d));
  if (days.length) { n += Math.min(12, days.length * 4); why.push("Both free " + words(days.map(d => DAY[d] || d))); }
  else if ((s.days || []).length && (t.days || []).length) { n -= 8; not.push("No free days in common"); }
  if (t.taking === false) { n -= 50; not.push("Isn’t taking new students"); }
  n -= 5 * (more.load || 0);
  return {tutor: t, score: n, why, not, both, load: more.load || 0, miles: far ? far.miles : null, ok: meets && t.taking !== false && (!want.length || both.length > 0)};
}
function rank(s, tutors, more = () => ({})) {
  return tutors.map(t => fit(s, t, more(t))).sort((a, b) => b.score - a.score || (a.miles == null ? 99 : a.miles) - (b.miles == null ? 99 : b.miles) || a.tutor.name.localeCompare(b.tutor.name));
}

/* ---------- a student's progress, added up from their sessions (newest first) ---------- */
// A consultation is listed, but it isn't tutoring, so it doesn't count. For each topic, the last word on it is how well it's going now.
function sums(list) {
  const done = list.filter(x => !isConsult(x)), by = new Map();
  done.slice().reverse().forEach(x => {
    const name = x.subject || "Tutoring", s = by.get(name) || {name, hours: 0, sessions: 0, at: "", topics: new Map()};
    by.set(name, s);
    s.hours += x.hours; s.sessions++; s.at = x.date;
    (x.topics || []).forEach(t => {
      const k = t.name.toLowerCase(), was = s.topics.get(k);
      s.topics.set(k, {name: t.name, step: t.step, from: was ? was.from : t.step, at: x.date});
    });
  });
  const subjects = [...by.values()].map(s => ({...s, topics: [...s.topics.values()].sort((a, b) => b.at.localeCompare(a.at) || a.step - b.step || a.name.localeCompare(b.name))}))
    .sort((a, b) => b.at.localeCompare(a.at) || b.sessions - a.sessions);
  const topics = subjects.flatMap(s => s.topics);
  return {sessions: done.length, hours: Math.round(done.reduce((n, x) => n + x.hours, 0) * 100) / 100, subjects, topics: topics.length, got: topics.filter(t => t.step === 4).length};
}

/* ---------- drawing it ---------- */
// the numbers that matter: [what it is, how many, a few words more]
const numbers = list => h("dl", {class: "nums"}, list.map(([label, n, more]) => h("div", {}, h("dt", {}, label), h("dd", {}, String(n), more ? h("small", {}, " " + more) : null))));
function totals(sum) {
  return numbers([[sum.sessions === 1 ? "Session" : "Sessions", sum.sessions], [sum.hours === 1 ? "Hour" : "Hours", String(sum.hours)],
    [sum.got === 1 ? "Topic at Got It" : "Topics at Got It", sum.got, sum.topics ? "of " + sum.topics : ""]]);
}
// four steps, filled up to where the student is. The words beside it say the same
const meter = step => h("span", {class: "mt", "aria-hidden": "true"}, STEPS.map((_, i) => h("i", {class: i < step ? "on" : null})));
const topicRow = (t, more) => h("li", {}, h("span", {class: "tpn"}, t.name), meter(t.step), h("span", {class: "tpw"}, STEPS[t.step - 1], more ? h("small", {}, more) : null));
// each subject with its topics, the ones they worked on last first
function subjects(sum, tag = "h3") {
  return sum.subjects.filter(s => s.topics.length).map(s => h("section", {class: "subj"},
    h(tag, {}, h("span", {class: "fd", style: "--fc:" + hue(s.name), "aria-hidden": "true"}), s.name, h("small", {}, hoursOf(s.hours))),
    h("ul", {class: "tps"}, s.topics.map(t => topicRow(t, t.step > t.from ? "Up from " + STEPS[t.from - 1] : "")))));
}
// hours in each of the last twelve weeks, Monday to Sunday. Point at a week, tap it, or use the arrow keys to read it
function weeks(list, today = new Date()) {
  const first = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (today.getDay() + 6) % 7 - 77);
  const all = Array.from({length: 12}, (_, i) => ({from: new Date(first.getFullYear(), first.getMonth(), first.getDate() + i * 7), hours: 0, count: 0}));
  list.filter(x => !isConsult(x)).forEach(x => {
    const n = Math.round((dayOf(x.date) - first) / 864e5), w = n < 0 ? null : all[Math.floor(n / 7)];
    if (w) { w.hours += x.hours; w.count++; }
  });
  const most = Math.max(...all.map(w => w.hours));
  if (!most) return null; // nothing in these weeks: no empty chart
  const top = most <= 1 ? 1 : Math.ceil(most / 2) * 2, lines = top === 1 ? [1] : [top / 2, top]; // whole hours on both lines
  const cols = all.map((w, i) => {
    const what = w.hours ? hoursOf(w.hours) + (w.count > 1 ? ", " + w.count + " sessions" : "") : "No sessions", when = i === 11 ? "This week" : "Week of " + shortDate(w.from);
    return h("li", {class: "wk" + (i < 3 ? " lo" : i > 8 ? " hi" : ""), style: "--v:" + (w.hours / top).toFixed(4), tabindex: i === 11 ? "0" : "-1"},
      w.hours ? h("i", {"aria-hidden": "true"}) : null,
      h("span", {class: "wtip"}, h("b", {}, what), " ", h("span", {}, when)),
      w.from.getDate() < 8 ? h("small", {"aria-hidden": "true"}, inWords(w.from, {month: "short"})) : null);
  });
  const row = h("ol", {class: "wks", "aria-label": "Hours in each of the last twelve weeks"}, cols);
  row.addEventListener("keydown", e => {
    const i = cols.indexOf(document.activeElement), to = i < 0 ? null : e.key === "ArrowLeft" ? cols[i - 1] : e.key === "ArrowRight" ? cols[i + 1] : null;
    if (!to) return;
    e.preventDefault(); cols[i].tabIndex = -1; to.tabIndex = 0; to.focus();
  });
  return h("div", {class: "wkbox"}, lines.map(n => h("span", {class: "wkl", style: "--v:" + n / top, "aria-hidden": "true"}, h("small", {}, n + " hr"))), row);
}
// a session that has happened: its day, what they worked on, and what the tutor wrote. foot: buttons under it
function entry(x, title, foot) {
  return h("li", {class: "sn"},
    h("p", {class: "snh"}, h("b", {}, title), h("span", {}, inWords(x.date, {weekday: "short"}) + ", " + shortDate(x.date) + (dayOf(x.date).getFullYear() === new Date().getFullYear() ? "" : ", " + x.date.slice(0, 4)) + "\u00a0· " + hoursOf(x.hours))),
    x.topics && x.topics.length ? h("ul", {class: "tps"}, x.topics.map(t => topicRow(t))) : null,
    x.note ? h("p", {class: "snt"}, "“" + x.note + "”") : null,
    x.next ? h("p", {class: "snx"}, h("b", {}, "Next time: "), x.next) : null,
    foot || null);
}

window.MSTO_STUDY = {TOPICS, ANY, STEPS, NEXT, LENGTHS, h, words, hue, hoursOf, dayOf, shortDate, isConsult, levelOf, shortSchool, fit, rank, sums, numbers, totals, meter, subjects, weeks, entry};
})();
