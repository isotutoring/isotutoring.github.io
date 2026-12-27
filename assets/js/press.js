/* What a click feels like, on every page. The button sinks a little and dims under your finger, and eases back when you let go. What the click
   changes melts in, instead of popping. Nothing runs between clicks. People who ask their device for less motion only see the dimming (base.css). */
(() => {
const root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)");
const listen = (type, fn) => addEventListener(type, fn, true);

/* ---------- a soft change: of page ("page"), of light and dark ("theme"), of something on the page ("swap"), of just the words beside the map ("part"),
   or of the map to full screen and back ("full"). The browser keeps the old picture up until the new one is ready, then one melts into the other
   (base.css and flow.css, and for the map, map.css), so nothing blinks and nothing jumps. Browsers without this, and anyone who asked for less
   motion, get the change at once ---------- */
let melting = null, coming = null; // coming: what goes into the new picture, until it's drawn
window.MSTO_MELT = (kind, change, late, turn) => { // turn: which way it goes, like "next" for a month or "sail" for a page (flow.css)
  if (calm.matches || !document.startViewTransition || document.visibilityState !== "visible") return change();
  // late: it comes from the server or a timer, so it never cuts off what a click has just started. It goes in with it, or into the new picture that's melting in
  if (late) { if (coming) return void coming.push(change); if (melting) return change(); }
  // the menu bar stays still, unless the light changes or a window is still up in front of it: then it's part of the picture
  if (kind === "theme" || [...document.querySelectorAll("#kpal,.modal.show,dialog[open]")].some(x => x.getClientRects().length)) kind += " whole";
  if (kind !== "page") root.dataset.melt = kind;
  if (turn) root.dataset.turn = turn; else root.removeAttribute("data-turn");
  const all = coming = [change];
  const t = document.startViewTransition(() => { // "in": the new picture. What closes with it doesn't fade a second time
    if (coming === all) coming = null;
    root.dataset.melt = kind + " in"; all.forEach(f => f());
  });
  const done = () => { if (melting === t) { melting = null; root.removeAttribute("data-melt"); root.removeAttribute("data-turn"); } };
  melting = t; t.finished.then(done, done); t.ready.catch(() => {}); // a newer change cut in
};
// for moving the page after a change: once the new picture is all there, so the two never overlap. Right away if nothing's melting
window.MSTO_MELT.settled = f => { if (melting) melting.finished.then(f, f); else f(); };

/* ---------- every press counts. While something melts, the browser gives many presses to the picture, where they're lost. So the picture finishes at once,
   and the press goes to what's really there ---------- */
const CONTROLS = "a[href],button,input,select,textarea,[role=button],[role=option]";
const control = el => el && el.closest ? el.closest(CONTROLS) : null, at = e => document.elementFromPoint(e.clientX, e.clientY);
const inside = (el, e) => { const b = el.getBoundingClientRect(); return e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom; };
const label = el => el.getAttribute("aria-label") || el.textContent, same = (a, b) => a === b || !!(a && b && a.tagName === b.tagName && label(a) === label(b));
let caught = null, spot = null, first = {}; // caught: what a press like that was on, and spot: where. first: the last click, what it was on and where
listen("pointerdown", e => {
  if (!e.isTrusted) return; // from here, below
  const t = melting || document.activeViewTransition; caught = null;
  if (!t || !e.isPrimary || e.button || control(e.target) && ![...document.querySelectorAll("header.site,.otop,.totop")].some(x => inside(x, e))) return;
  t.skipTransition(); caught = at(e); spot = e;
  if (caught && !control(caught) && !caught.contains(e.target)) caught.dispatchEvent(new PointerEvent("pointerdown", e)); // the map: a press takes hold of it
});
// what the person pressed is what they saw under the pointer, even if the page then settled a few pixels away. Let go somewhere else, and it's no press
const aim = e => {
  if (!caught || Math.hypot(e.clientX - spot.clientX, e.clientY - spot.clientY) > 24) return control(e.target);
  const on = control(caught); return on && on.isConnected && on.getClientRects().length ? on : control(at(e));
};
// the second half of a double-click isn't meant for whatever the first half just opened, and doesn't take the typing spot from it either
const stray = e => e.detail > 1 && Math.hypot(e.clientX - first.x, e.clientY - first.y) < 12 && !same(first.to, aim(e));
listen("mousedown", e => { if (stray(e)) e.preventDefault(); });
listen("click", e => {
  if (!e.isTrusted || !e.detail) return; // from the keyboard, or from here
  const to = aim(e), again = stray(e), stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  const lost = caught && to && !to.contains(e.target) && !to.matches(":disabled"); caught = null;
  if (again) return stop();
  first = {to, x: e.clientX, y: e.clientY};
  if (lost) { stop(); to.focus({preventScroll: true}); to.dispatchEvent(new MouseEvent("click", e)); }
});

/* ---------- the press itself ---------- */
if (!window.PointerEvent || !Element.prototype.animate) return;
// what answers: every link and button, the officer cards and the search results. Not the names on the 3D map (they move with it)
const ANSWERS = "a[href],button,[role=button],[role=option]";
const LEAVE = ".mlab,.slab,.ref button,[aria-disabled=true],:disabled";
const find = t => { const el = t && t.closest && t.closest(ANSWERS); return el && !el.matches(LEAVE) ? el : null; };

// the same few pixels whatever the size, so a wide card doesn't lurch and a small button still feels pressed. Cards dim less than buttons
function pressed(el) {
  const long = Math.max(el.offsetWidth, el.offsetHeight, 1);
  return {scale: 1 - Math.min(.05, 5 / long), opacity: getComputedStyle(el).opacity * (long < 260 ? .7 : .9)};
}
function down(p) {
  p.low = pressed(p.el);
  p.sink = p.el.animate([{}, p.low], {duration: 90, easing: "ease-out", fill: "forwards"});
}
const rise = (el, low) => el.animate([low, {}], {duration: 240, easing: "cubic-bezier(.25,.6,.3,1)"}); // --flow in base.css
function up(p, clicked) {
  clearTimeout(p.wait);
  if (!p.sink) { if (!clicked) return; down(p); } // a quick tap: the whole press at once
  p.sink.finished.then(() => { rise(p.el, p.low); p.sink.cancel(); }, () => {});
}

let now = null, last = null;
const letGo = clicked => { const p = now; now = null; if (p) { up(p, clicked); last = clicked ? p : null; } };
const watch = (type, fn) => addEventListener(type, fn, {capture: true, passive: true});
watch("pointerdown", e => {
  letGo(false); last = null;
  const el = e.isPrimary && !e.button && !calm.matches && find(caught || e.target);
  if (!el) return;
  now = {el, x: e.clientX, y: e.clientY};
  // a finger may only be starting to scroll, so it gets a moment before anything moves
  if (e.pointerType === "mouse") down(now); else now.wait = setTimeout(down, 60, now);
});
watch("pointerup", e => letGo(!!now && now.el.contains(e.target)));
watch("pointercancel", () => letGo(false));
watch("pointerout", e => { if (now && e.pointerType === "mouse" && now.el.contains(e.target) && !now.el.contains(e.relatedTarget)) letGo(false); }); // slid off it
watch("click", e => {
  let p = last; last = null;
  if (calm.matches) return;
  if (!p) { // from the keyboard, or a screen reader
    const el = find(e.target), b = el && el.getBoundingClientRect();
    if (!el || !b.width) return;
    p = {el, x: b.left + b.width / 2, y: b.top + b.height / 2}; up(p, true);
  }
  // if the click drew the button again (a filter in its list), the new one under the pointer eases back instead
  requestAnimationFrame(() => {
    if (p.el.isConnected) return;
    const el = find(document.elementFromPoint(p.x, p.y)); if (same(el, p.el)) rise(el, p.low);
  });
});
})();
