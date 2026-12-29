/* ISO interface: the pages, the header and menus, the boat, light and dark, and what loads when. */
{
const D = window.MSTO || {};
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
const root = document.documentElement;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
root.classList.add("js");
// fingers or keys? (base.css shows the focus ring only for keys)
addEventListener("pointerdown", e => root.classList.toggle("touched", e.pointerType !== "mouse"), {capture: true, passive: true});
addEventListener("keydown", e => { if (e.key === "Tab" || String(e.key).startsWith("Arrow")) root.classList.remove("touched"); }, true);

$("#year").textContent = new Date().getFullYear();
// ISO's Instagram, LinkedIn, Facebook and TikTok, at the bottom of every page (data.js: social)
{
  const so = D.social || {}, box = document.getElementById("socials"), safe = u => /^https:\/\/[^\s"<>]+$/.test(String(u || "")) ? String(u) : "";
  const links = [["instagram", "Instagram"], ["linkedin", "LinkedIn"], ["facebook", "Facebook"], ["tiktok", "TikTok"]].filter(([k]) => safe(so[k]));
  if (box && links.length) { box.innerHTML = links.map(([k, n]) => `<a class="soc" href="${esc(safe(so[k]))}" target="_blank" rel="noopener me"><svg class="ic" aria-hidden="true"><use href="#i-${k}"/></svg>${n}</a>`).join(""); box.hidden = false; }
}
$$(".email-text").forEach(el => { el.textContent = D.email || ""; });
$$(".email-link").forEach(a => { if (D.email) a.href = "mailto:" + D.email; });

/* ---------- each page ends with the way to the next one ---------- */
{
  const order = ["home", "mission", "team", "tutors", "resources", "book", "map", "faq", "safety", "news", "terms", "privacy", "contact"];
  order.forEach((id, i) => {
    const pg = document.getElementById(id), to = order[(i + 1) % order.length], h = $("#" + to + " h1"); if (!pg || !h) return;
    const words = (to === "home" ? "Back to the Start" : h.getAttribute("aria-label") || h.textContent.trim()).split(" "), last = words.pop(); // the arrow stays with the last word
    pg.insertAdjacentHTML("beforeend", `<div class="wrap nextwrap"><a class="nextlink" href="#${to}">${to === "home" ? "" : `<span class="nk">Next:</span> `}<span class="nt">${esc(words.map(w => w + " ").join(""))}</span><span class="nw"><span class="nt">${esc(last)}</span><svg class="ic" aria-hidden="true"><use href="#i-arrow"/></svg></span></a></div>`);
  });
}

/* ---------- Home's numbers count up when you reach them: K–12, 17 and 100% (there's nothing to count to at $0) ---------- */
const whole = new Map(); // each number's finished text, exactly as index.html has it
function countUp(dd) {
  if (!whole.has(dd)) whole.set(dd, dd.textContent);
  const end = whole.get(dd), m = end.match(/^(\D*)(\d+)(\D*)$/), turn = dd.turn = (dd.turn || 0) + 1;
  if (reduce || !m || m[2] < 2) return;
  let t0 = 0, was = "";
  const tick = t => {
    if (dd.turn !== turn) return; // the page was opened again, and a newer count has taken over
    t0 = t0 || t;
    const k = Math.min(1, (t - t0) / 750), now = k < 1 ? m[1] + Math.max(1, Math.round(m[2] * (1 - (1 - k) ** 2))) + m[3] : end;
    if (now !== was) dd.textContent = was = now;
    if (k < 1) requestAnimationFrame(tick);
  };
  dd.textContent = m[1] + 1 + m[3]; requestAnimationFrame(tick);
}

/* ---------- the mission types itself in, a word at a time, once it's on screen. A line further down waits until you get there ---------- */
const lit = $("#lit"), words = [];
let typeT = 0, typed = 0;
if (lit && !reduce) {
  const said = lit.textContent.trim().replace(/\s+/g, " ");
  // screen readers get the whole sentence at once
  lit.innerHTML = `<span class="sr">${esc(said)}</span><span aria-hidden="true">${said.split(" ").map(w => `<span class="lw">${esc(w)}</span>`).join(" ")}</span>`;
  words.push(...$$(".lw", lit));
}
function type() {
  typeT = 0;
  if (typed >= words.length || !lit.offsetParent) return;
  const at = words[typed].getBoundingClientRect().top / innerHeight;
  if (at > .88) return; // onScroll asks again
  words[typed++].classList.add("on");
  typeT = setTimeout(type, Math.max(8, Math.min(30, at * 50))); // it hurries when you scroll past quickly
}
function typeAgain() { clearTimeout(typeT); typeT = typed = 0; words.forEach(w => w.classList.remove("on")); }

/* ---------- blocks further down a page come up as you scroll to them ---------- */
const showOne = el => { el.classList.add("in"); if (el.matches(".stats > div")) countUp($("dd", el)); };
const whenSeen = margin => "IntersectionObserver" in window ? new IntersectionObserver((es, io) => es.forEach(e => {
  if (!e.isIntersecting) return;
  io.unobserve(e.target); showOne(e.target);
}), {rootMargin: `0px 0px ${margin} 0px`}) : null;
// most start just before they scroll into view, so there is never an empty gap to wait on. The numbers wait until you can see them count
const revealIO = whenSeen("10%"), countIO = whenSeen("-6%");
// where a part of the page belongs in the window, whatever it's doing on its way there
const topOf = el => { let y = -scrollY; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; };
// blocks side by side arrive as a wave: --w is how far to the right each one stands, from 0 to about 3 (flow.css)
// (all of it is measured first and set after that, so the browser lays the page out only once)
const wave = (scope = document) => $$("[data-stagger],.tgrid", scope).map(g => [g, g.getBoundingClientRect(), [...g.children].map(c => c.getBoundingClientRect().left)])
  .forEach(([g, b, at]) => { if (b.width) at.forEach((x, i) => g.children[i].style.setProperty("--w", Math.max(0, (x - b.left) / b.width * 4).toFixed(2))); });
// browsers that tie movement to scrolling do the rest themselves (flow.css). What the screen shows when a page opens, and what a click has just drawn,
// is already in its place ("here"). What was there before the click (old) stays as it is
const tied = !reduce && !!window.CSS && CSS.supports("animation-timeline", "view()"), moves = scope => $$(".rv,.tcard,.tspots", scope);
const here = (scope, old) => { if (!tied || !scope) return;
  const all = moves(scope).filter(el => !old || !old.has(el)), at = all.map(el => el.offsetHeight ? topOf(el) : NaN);
  all.forEach((el, i) => { if (at[i] < innerHeight && at[i] + el.offsetHeight > 0) el.classList.add("here"); });
};
function reveal(scope) {
  $$(".here", scope).forEach(el => el.classList.remove("here"));
  $$("[data-stagger]", scope).forEach(g => [...g.children].forEach((c, i) => { c.classList.add("rv"); c.style.setProperty("--d", (i % 4) * 25 + "ms"); }));
  wave(scope);
  const els = $$(".rv", scope); els.forEach(el => el.classList.remove("in"));
  // what the screen already shows arrives together with the page; only what's further down rises in as you scroll to it
  const tops = els.map(topOf);
  els.forEach((el, i) => {
    if (!revealIO) return showOne(el);
    const io = el.matches(".stats > div") ? countIO : revealIO;
    if (tops[i] > innerHeight) return io.observe(el);
    io.unobserve(el); el.classList.add("now"); showOne(el);
  });
  requestAnimationFrame(() => requestAnimationFrame(() => els.forEach(el => el.classList.remove("now"))));
  here(scope);
}

const melt = (kind, change, late, turn) => { // what a click changes melts in (press.js)
  const go = kind === "swap" && tied ? () => { const page = $(".page.active"), old = new Set(page ? moves(page) : []); change(); here(page, old); } : change;
  return window.MSTO_MELT ? window.MSTO_MELT(kind, go, late, turn) : go();
};

/* ---------- movement: the numbers for it are in flow.css ---------- */
// scrolls to a part of the page, with a little room between it and the menu bar
const bar = () => parseFloat(getComputedStyle(root).scrollPaddingTop) || 90;
const glide = (el, room = 24) => window.scrollTo({top: Math.max(0, topOf(el) + scrollY - bar() - room), behavior: reduce ? "auto" : "smooth"});
// what moves by itself rests while it's off the screen
if ("IntersectionObserver" in window) {
  const rest = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle("still", !e.isIntersecting)));
  $$(".page .shore, .buoys, .mol").forEach(el => rest.observe(el));
  // near the end of the page, what lies beyond it is water (sections.css)
  new IntersectionObserver(es => document.documentElement.classList.toggle("asea", es[es.length - 1].isIntersecting)).observe($(".foot"));
}
window.MSTOUI = {$, $$, esc, reveal, melt, glide, wave};
// the menu bar's line under the page you're on. It's one line that moves, so it can glide from name to name (a page in the More menu puts it on More)
const nav = $(".nav"), navmark = document.createElement("i");
navmark.className = "navmark"; navmark.setAttribute("aria-hidden", "true"); nav.prepend(navmark);
function markNav(still) {
  const a = $("a[data-nav][aria-current=page]", nav), to = a && a.closest(".menu") ? $("#morebtn") : a;
  if (still) navmark.style.transition = "none";
  navmark.classList.toggle("on", !!(to && to.offsetWidth));
  if (to && to.offsetWidth) { const x = to.getBoundingClientRect(), s = getComputedStyle(to), l = parseFloat(s.paddingLeft); navmark.style.width = x.width - l - parseFloat(s.paddingRight) + "px"; navmark.style.translate = x.left + l - nav.getBoundingClientRect().left + "px"; }
  if (still) { navmark.offsetWidth; navmark.style.transition = ""; }
}
let wide = innerWidth; // a window that gets wider or slimmer puts things in new places. (On phones, scrolling changes the height only)
addEventListener("resize", () => { markNav(true); if (innerWidth === wide) return; wide = innerWidth; const page = $(".page.active"); wave(page); here(page); $$(".phead .boat").forEach(b => { b.style.translate = ""; }); });
if (document.fonts) document.fonts.ready.then(() => markNav(true));

/* ---------- the little boat. Each page has a mooring of its own (--at, in index.html), and the boat sails from one to the next. Press the water, and it comes over ---------- */
const DEEP = [21, 57, 98, 134, 143, 146, 157, 145, 135, 112, 103, 60, 35]; // how far down the deep water goes, from the left end of the drawn shore to the right (of 220)
const sail = (boat, dx, dy, x, y) => { // from dx, dy to x, y, all measured from its mooring. A longer trip takes a little longer
  const far = Math.hypot(x - dx, y - dy);
  if (Math.abs(x - dx) > 6) boat.style.setProperty("--face", x > dx ? -1 : 1);
  boat.style.translate = x || y ? `${x}px ${y}px` : "";
  if (far > 2) boat.animate([{translate: `${dx}px ${dy}px`}, {translate: `${x}px ${y}px`}], {duration: Math.min(3400, 1100 + far * 2.2), easing: "cubic-bezier(.45,.05,.3,1)"});
};
// where the boat is now, from its shore
const moored = page => { const b = page && $(".phead .boat", page), s = b && b.parentNode.getBoundingClientRect(), r = b && b.getBoundingClientRect(); return r && r.width ? {x: r.left - s.left, y: r.bottom - s.bottom, face: b.style.getPropertyValue("--face")} : null; };
if (!reduce) document.addEventListener("click", e => {
  const head = e.target.closest && e.target.closest(".phead"); if (!head || !e.detail || e.target.closest("a,button") || String(getSelection())) return;
  const shore = $(".shore", head), s = shore.getBoundingClientRect(), boat = $(".boat", shore), box = head.getBoundingClientRect();
  if (e.clientY > s.top + 4 && !e.target.closest("svg")) return; // that's land
  const rings = document.createElement("span");
  rings.className = "rings"; rings.setAttribute("aria-hidden", "true"); rings.innerHTML = "<i></i><i></i><i></i>";
  rings.style.left = e.clientX - box.left + "px"; rings.style.top = e.clientY - box.top + "px";
  $$(".rings", head).slice(0, -3).forEach(x => x.remove()); head.append(rings); setTimeout(() => rings.remove(), 2300);
  // it goes to the free water nearest to the press: off the shallows, and out of the words
  const w = boat.offsetWidth, h = boat.offsetHeight, k = Math.max(s.width * 1.04 / 1440, s.height / 220), was = moored(head.parentNode), home = {x: boat.offsetLeft, y: boat.offsetTop + h - s.height};
  const deep = px => { const at = Math.max(0, Math.min(11.999, (720 + (px - s.width / 2) / k) / 120)), i = Math.floor(at); return (DEEP[i] + (DEEP[i + 1] - DEEP[i]) * (at - i) - 220) * k; }; // from the bottom of the shore
  const words = $$("h1,.name,.lead,.btn,.buoy", head).flatMap(el => { if (el.matches("a,button")) return [el.getBoundingClientRect()]; const r = document.createRange(); r.selectNodeContents(el); return [...r.getClientRects()]; });
  const free = (x, y) => x >= 6 && x <= s.width - w - 6 && s.bottom + y - h > box.top + 6 && y < Math.min(deep(x), deep(x + w / 2), deep(x + w)) - 5
    && !words.some(r => r.right > s.left + x - 6 && r.left < s.left + x + w + 6 && r.bottom > s.bottom + y - h + 2 && r.top < s.bottom + y + 2);
  const px = e.clientX - s.left - w / 2, py = e.clientY - s.bottom + h * .3;
  let x, y, found = false;
  for (let far = 0; far < 900 && !found; far += 10) for (let i = 0; i < (far ? 16 : 1) && !found; i++) found = free(x = px + far * Math.cos(i * Math.PI / 8), y = py + far * Math.sin(i * Math.PI / 8));
  if (!found) return;
  sail(boat, was.x - home.x, was.y - home.y, x - home.x, y - home.y);
});

/* ---------- the pages: the address says which one shows ---------- */
const pages = $$(".page").map(p => p.id);
let current = null, coming = null; // coming: the page on its way in
let swiped = false; // a swipe back that the browser has already drawn needs nothing more
addEventListener("popstate", e => { swiped = !!e.hasUAVisualTransition; });
// a link opens its page at the top. Back, Forward and Reload return to where you were: each step of the visit has a number (n), and how
// far down it was left is kept here, or with the step itself (y) while the page reloads
const spots = {};
let step = 0;
const note = extra => history.replaceState({...history.state, ...extra}, "");
history.scrollRestoration = "manual";
let noteT = 0;
addEventListener("scroll", () => { clearTimeout(noteT); noteT = setTimeout(() => note({y: Math.round(scrollY)}), 250); }, {passive: true});
function spot() {
  const s = history.state || {}, y = s.n in spots ? spots[s.n] : s.y;
  if (s.n) step = s.n; else note({n: step = Date.now(), y: 0});
  return s.n && y || 0;
}
function show(id, y, sailed) {
  const from = sailed && !reduce ? moored($(".page.active")) : null;
  $$(".page").forEach(p => p.classList.toggle("active", p.id === id));
  $$("[data-nav]").forEach(a => a.dataset.nav === id ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  markNav(!current);
  const h = $("#" + id + " h1");
  document.title = id === "home" ? "ISO – Isthmus Student Organization" : (h.getAttribute("aria-label") || h.textContent) + " – ISO";
  root.style.scrollBehavior = "auto"; window.scrollTo(0, y); root.style.scrollBehavior = "";
  const page = $("#" + id);
  reveal(page);
  if (id === "home") typeAgain();
  const boat = $(".phead .boat", page);
  if (boat) {
    if (boat.getAnimations) boat.getAnimations().forEach(a => a.cancel()); // a trip from an earlier visit
    boat.style.translate = "";
    const to = from && moored(page); if (to) { if (from.face) boat.style.setProperty("--face", from.face); sail(boat, from.x - to.x, from.y - to.y, 0, 0); }
  }
  if (current) $("#main").focus({preventScroll: true});
  current = id;
  if (root.dataset.first) { root.removeAttribute("data-first"); root.classList.add("ready"); } // the page index.html showed first is ours to switch now
  document.dispatchEvent(new CustomEvent("msto:page", {detail: id}));
  onScroll();
}
function route() {
  let id = location.hash.slice(1);
  if (!pages.includes(id)) {
    const el = id && document.getElementById(id);
    if (el && current) return;
    id = el && el.closest(".page") ? el.closest(".page").id : "home";
  }
  const away = () => { closeDrawer(); moreOpen(false); };
  if (id === (coming || current)) { away(); window.scrollTo({top: 0, behavior: reduce ? "auto" : "smooth"}); return; }
  if (step && !coming) spots[step] = scrollY;
  // the map leaves full screen on "go". That goes in with the next page, or the Map page would flash in between
  const y = spot(), full = root.classList.contains("mapfull"), go = () => document.dispatchEvent(new CustomEvent("msto:go", {detail: id}));
  // the lake at the top is the same lake on every page (flow.css): its shore glides to where the new page has it, and the boat sails on ("sail"). From further down
  // the water comes in from above ("pour"), and the menu on a phone, which is all water, draws back to the shore ("menu")
  const shore = current && $("#" + current + " .phead .shore"), turn = drawer.classList.contains("open") ? "menu" : shore && shore.getBoundingClientRect().bottom > bar() ? "sail" : "pour";
  const change = () => { if (coming === id) { coming = null; if (full) go(); away(); show(id, y, turn === "sail"); } };
  if (!full) go();
  coming = id;
  if (current && !swiped) melt("page", change, false, turn); else change();
  swiped = false;
}
window.addEventListener("hashchange", route);
// left to itself, the browser says that the address has changed only after the next picture. This starts the new page inside the click, so it's on the very next one
const go = to => { if (to === location.hash) return; history.pushState(null, "", to); dispatchEvent(new HashChangeEvent("hashchange")); };
window.MSTOUI.go = go;
document.addEventListener("click", e => {
  const a = e.target.closest && e.target.closest('a[href^="#"]');
  if (!a) return;
  if (a.dataset.type) document.dispatchEvent(new CustomEvent("msto:prefill", {detail: {type: a.dataset.type}}));
  if (a.getAttribute("href") === location.hash) route();
});
window.addEventListener("click", e => { // on the window: after everything else that listens for this click
  const a = e.target.closest && e.target.closest('a[href^="#"]'), to = a && a.getAttribute("href");
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !pages.includes(to.slice(1))) return; // with those keys it opens in a tab of its own
  if (to !== location.hash) { e.preventDefault(); go(to); }
});
$(".skip").addEventListener("click", e => { e.preventDefault(); $("#main").focus(); });

/* ---------- scroll: the button back to the top ---------- */
const totop = $("#totop");
let ticking = false;
function onScroll() {
  totop.classList.toggle("on", scrollY > 800);
  if (!typeT && typed < words.length) type();
  ticking = false;
}
window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, {passive: true});
window.addEventListener("resize", onScroll);
totop.addEventListener("click", () => window.scrollTo({top: 0, behavior: reduce ? "auto" : "smooth"}));

/* ---------- the More menu ---------- */
const moreLi = $("#more"), moreBtn = $("#morebtn");
let moreT = 0, hovered = false; // hovered: the pointer opened the menu by arriving, so the click that often follows leaves it open
function moreOpen(o) { clearTimeout(moreT); hovered = false; moreLi.classList.toggle("open", o); moreBtn.setAttribute("aria-expanded", o); }
moreBtn.addEventListener("click", () => { if (hovered) hovered = false; else moreOpen(!moreLi.classList.contains("open")); });
moreLi.addEventListener("pointerenter", e => { if (e.pointerType !== "mouse") return; const was = moreLi.classList.contains("open"); moreOpen(true); hovered = !was; });
moreLi.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") moreT = setTimeout(() => moreOpen(false), 220); });
moreLi.addEventListener("focusout", e => { if (!moreLi.contains(e.relatedTarget)) moreOpen(false); });
document.addEventListener("click", e => { if (!moreLi.contains(e.target)) moreOpen(false); });

/* ---------- mobile drawer ---------- */
const burger = $("#burger"), drawer = $("#drawer");
function closeDrawer() { drawer.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); burger.setAttribute("aria-label", "Open menu"); root.style.overflow = ""; }
burger.addEventListener("click", () => {
  if (drawer.classList.contains("open")) { closeDrawer(); return; }
  drawer.classList.add("open"); burger.setAttribute("aria-expanded", "true"); burger.setAttribute("aria-label", "Close menu"); root.style.overflow = "hidden";
});
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (drawer.classList.contains("open")) { closeDrawer(); burger.focus(); }
  if (moreLi.classList.contains("open")) { moreOpen(false); moreBtn.focus(); }
});

/* ---------- day and night: every visit starts in daylight, unless the night look was chosen on this device ---------- */
{
  const btn = $("#themebtn"), meta = $('meta[name="theme-color"]'), dark = () => root.dataset.theme === "dark";
  const sync = () => {
    btn.setAttribute("aria-label", dark() ? "Switch to light mode" : "Switch to dark mode"); btn.setAttribute("aria-pressed", String(dark()));
    if (meta) meta.setAttribute("content", getComputedStyle(root).getPropertyValue("--lake").trim()); // what a phone draws around the page: more of the lake
  };
  const set = t => { root.dataset.theme = t; try { localStorage.setItem("msto-theme", t); } catch (_) {} sync(); };
  // everything changes together: "theming" holds back the small fades each part has of its own
  btn.addEventListener("click", () => melt("theme", () => {
    root.classList.add("theming"); set(dark() ? "light" : "dark");
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theming")));
  }));
  sync();
}

/* ---------- loading: the page first, and the 3D map once it's quiet ---------- */
{
  // index.html lists the map's scripts. They run in that order, whichever arrives first, and only once
  const run = () => $$("script[data-later]").forEach(t => {
    t.removeAttribute("data-later");
    const s = document.createElement("script"); s.src = t.dataset.src; s.async = false;
    s.onerror = () => { const b = $("#mapbox"); if (b) b.classList.remove("drawing"); }; // no 3D map is coming: the flat one shows
    document.body.appendChild(s);
  });
  const idle = (fn, most) => window.requestIdleCallback ? requestIdleCallback(fn, {timeout: most}) : setTimeout(fn, 300);
  let painted = false, wantMap = false;
  const map = () => { if (painted) run(); else wantMap = true; };
  // someone on the way to the map (the More menu holds its link) gets it started right away; map3d.js reads these two when it arrives
  const heading = e => {
    const t = e.target.closest && e.target.closest('a[href="#map"], #more, #burger'); if (!t) return;
    window.MSTOUI.nearMap = true; if (t.matches("a")) window.MSTOUI.toMap = true;
    map();
  };
  ["pointerover", "focusin"].forEach(t => document.addEventListener(t, heading, {passive: true}));
  document.addEventListener("msto:go", e => { if (e.detail === "map") map(); });
  // a couple of quiet seconds after the page is up, whatever people ask for next is fetched ahead of time: the map's files here, and the
  // open times and tutors in their own scripts. Not in a background tab, and not for someone saving data
  const ahead = () => {
    if (document.hidden) return document.addEventListener("visibilitychange", ahead, {once: true});
    if (navigator.connection && navigator.connection.saveData) return;
    map(); document.dispatchEvent(new CustomEvent("msto:quiet"));
  };
  const start = () => {
    route();
    // after the page is on the screen: the second frame comes once the first one is really there, so the map never holds it up
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => {
      painted = true;
      if (wantMap) run();
      setTimeout(() => idle(ahead, 3000), 1500);
    })));
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else setTimeout(start);
}

/* ---------- the tutor sign-up form, embedded: every "Become a Tutor" link opens it here instead of in a new tab ---------- */
{
  const tf = $("#tform");
  if (tf && typeof tf.showModal === "function" && D.typeform) {
    const frame = $(".tfframe", tf);
    let opener = null;
    const open = () => {
      opener = document.activeElement;
      if (!frame.querySelector("iframe")) { // loaded the first time someone opens it, so pages never wait on Typeform
        const f = document.createElement("iframe");
        f.src = D.typeform; f.title = "Become a Tutor form";
        f.addEventListener("load", () => frame.classList.add("ready"), {once: true});
        frame.appendChild(f);
      }
      tf.showModal(); root.classList.add("tf-open"); root.style.overflow = "hidden";
    };
    tf.addEventListener("close", () => { root.classList.remove("tf-open"); root.style.overflow = ""; if (opener && opener.focus && document.contains(opener)) opener.focus({preventScroll: true}); });
    document.addEventListener("msto:page", () => { if (tf.open) tf.close(); }); // Back, while it's open
    // a click on the dimmed area around the panel, or on the close button, closes it
    tf.addEventListener("click", e => { if (e.target === tf || e.target.closest("[data-tfclose]")) tf.close(); });
    // plain clicks only: Cmd/Ctrl-click and middle-click still open the form in a new tab
    document.addEventListener("click", e => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest('a[href^="https://form.typeform.com/to/"]');
      if (!a || a.hasAttribute("data-tfout")) return;
      e.preventDefault(); open();
    });
  }
}
}
