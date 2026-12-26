/* The periodic table on the Mission page. Every tile is see-through glass with a little of the lake in it (pages.css). Point at one and the water comes up
   to the brim, turning the letters white as it passes them, with a few bubbles in it. The rest of its family fills a little too, and the tiles around it
   rock as the wave goes by, the way things float on a lake. Move along and the water follows you. Each surface is worked out here, frame by frame, like
   real water, and only while something moves: a table nobody touches costs nothing. For people who ask their device for less motion a tile simply fills. */
(() => {
const grid = document.getElementById("groups"), legend = document.getElementById("legend"); if (!grid || !legend || !window.PointerEvent) return;
const calm = matchMedia("(prefers-reduced-motion: reduce)"), wavy = !!window.CSS && CSS.supports("clip-path", 'path("M0 0")');

/* ---------- to make it livelier or calmer, change these ---------- */
const REST = .25;   // how full a tile is by itself (1 is to the brim). When you point at one, its family fills up to just over the name
const LIFT = 6;     // how far the one you point at comes up, in px
const ROCK = 165;   // how hard the tiles around it rock
const STIR = 6;     // how much the pointer stirs the water
const SPEED = 1100; // how fast a wave runs through the table, in px a second
const LATEST = .5;  // but a family's water never comes later than this, in seconds, however far away the tile is
const FIZZ = 700;   // while you stay on a tile, a bubble comes up about this often, in ms
const CALM = 6000;  // a pointer that rests this long, in ms, and the water goes quiet until it moves again

const N = 15; // a surface is this many points, side by side
const tiles = [...grid.querySelectorAll(".el")].map(el => ({
  el, f: el.dataset.f, glass: el.querySelector(".glass"), low: el.querySelector(".low"), deep: el.querySelector(".deep"), name: el.querySelector(".nm"),
  h: new Float32Array(N), v: new Float32Array(N),   // the surface: how far each point is from level, and how fast it moves
  up: 0, upV: 0, upTo: 0,                           // the deep water: 0 is none, 1 is to the brim. Where it is, how fast it goes, and where to
  pale: REST, paleV: 0, paleTo: REST,               // the shallows in front of it, the same way
  y: 0, yV: 0, yTo: 0, r: 0, rV: 0,                 // the tile itself: up and down, and its tilt
  w: 0, t: 0, left: 0, top: 0, row: 0, at: 0, kin: .3, rest: REST, due: []})); // its size and place, how full it is otherwise, and what's still to come
const of = new Map(tiles.map(t => [t.el, t]));

/* ---------- drawing ---------- */
let phase = 0, drift = 0;
const swell = x => Math.sin(x / 25 + phase) * 1.9 + Math.sin(x / 44 - phase * .7) * 1.6; // one lake for a whole row: the line goes on from tile to tile
function under(t, y, much, far) { // everything under the surface: y is how far down it starts, much is how much of the waves
  const W = t.w, k = Math.min(1.25, W / 150), at = i => y - (t.h[i] * much + swell((t.left + i * W / (N - 1)) / k + t.row + far)) * k;
  if (!wavy) return `inset(${Math.max(0, y).toFixed(1)}px 0 0)`;
  let d = `M0 ${at(0).toFixed(1)}`, step = W / (N - 1);
  for (let i = 1; i < N - 1; i++) { const a = at(i); d += `Q${(i * step).toFixed(1)} ${a.toFixed(1)} ${((i + .5) * step).toFixed(1)} ${((a + at(i + 1)) / 2).toFixed(1)}`; }
  return `path("${d}L${W} ${at(N - 1).toFixed(1)}V${t.t}H0Z")`;
}
const brim = t => 3 + t.t * .012; // what stays free at the top of a full one
const lowAt = (t, pale) => t.t - pale * (t.t - brim(t)), deepAt = (t, up) => t.t + 8 - up * (t.t + 8 - brim(t) * 2.1); // how far down the water starts
function draw(t) {
  if (!t.w) return;
  const deep = t.up > .004;
  t.low.style.clipPath = under(t, lowAt(t, t.pale), .8, 60);
  if (deep !== !!t.wet) { t.wet = deep; t.deep.style.visibility = deep ? "visible" : ""; }
  if (deep) t.deep.style.clipPath = under(t, deepAt(t, t.up), 1, 0);
  t.glass.style.transform = t.y || t.r ? `translateY(${t.y.toFixed(2)}px) rotate(${t.r.toFixed(3)}deg)` : "";
}

/* ---------- moving ---------- */
function move(t, s) { // s: this much of a second
  const {h, v} = t; let mid = 0;
  for (let i = 0; i < N; i++) v[i] += ((h[i ? i - 1 : 0] + h[i < N - 1 ? i + 1 : i] - 2 * h[i]) * 2600 - h[i] * 70 - v[i] * 3.4) * s;
  for (let i = 0; i < N; i++) mid += (h[i] += v[i] * s) / N;
  for (let i = 0; i < N; i++) h[i] -= mid; // water moves around in its glass, there's never more or less of it
  t.upV += ((t.upTo - t.up) * (t.upTo > t.up ? 95 : 62) - t.upV * 16) * s; t.up += t.upV * s;
  t.paleV += ((t.paleTo - t.pale) * (t.paleTo > t.pale ? 125 : 55) - t.paleV * 17) * s; t.pale += t.paleV * s;
  t.yV += ((t.yTo - t.y) * 210 - t.yV * 15) * s; t.y = Math.max(-12, Math.min(9, t.y + t.yV * s));
  t.rV += (-t.r * 190 - t.rV * 11) * s; t.r = Math.max(-2, Math.min(2, t.r + t.rV * s));
}
const near = (a, b, by) => Math.abs(a - b) < by;
const still = t => !t.due.length && near(t.up, t.upTo, .002) && near(t.upV, 0, .01) && near(t.pale, t.paleTo, .002) && near(t.paleV, 0, .01)
  && near(t.y, t.yTo, .03) && near(t.yV, 0, .3) && near(t.r, 0, .01) && near(t.rV, 0, .1) && t.v.every(x => near(x, 0, 1.2)) && t.h.every(x => near(x, 0, .12));
function settle(t) { t.due.forEach(d => d.go()); t.due = []; t.up = t.upTo; t.pale = t.paleTo; t.y = t.yTo; t.upV = t.paleV = t.yV = t.r = t.rV = 0; t.h.fill(0); t.v.fill(0); }

let over = null, fam = null, stirred = 0, leaving = 0, frame = 0, last = 0, clock = 0, beat = 0; // over: the tile you point at, fam: the family that's lit
const lively = () => !!fam && performance.now() - stirred < CALM;
function tick(now) { // a slow computer shows fewer frames, not slower water
  const gone = Math.max(.001, Math.min(.25, (now - last) / 1000)), steps = Math.max(1, Math.round(gone * 120)); last = now; clock += gone;
  drift += ((lively() ? 1.5 : 0) - drift) * Math.min(1, gone * 2.5); phase += drift * gone;
  let busy = lively() || drift > .03; beat++;
  tiles.forEach((t, n) => {
    if (t.due.length) t.due = t.due.filter(d => d.at > clock || (d.go(), false));
    const quiet = still(t);
    if (quiet) settle(t); else { busy = true; for (let i = 0; i < steps; i++) move(t, gone / steps); }
    if (!quiet || !t.quiet || !((beat + n) % 3)) draw(t); // the water of a quiet one only drifts, a fraction of a pixel at a time, so every third picture is enough
    t.quiet = quiet;
  });
  if (busy) frame = requestAnimationFrame(tick); else { frame = 0; grid.classList.remove("awake"); tiles.forEach(draw); }
}
function wake() {
  if (calm.matches) return tiles.forEach(t => { settle(t); draw(t); });
  if (!frame) { last = performance.now(); grid.classList.add("awake"); frame = requestAnimationFrame(tick); }
}

/* ---------- what you point at ---------- */
const middle = t => [t.left + t.w / 2, t.top + t.t / 2];
const measure = () => tiles.forEach(t => { const b = t.el.getBoundingClientRect(); t.left = b.left; t.top = b.top; });
function light(f) { // a family steps forward, the rest steps back
  fam = f; stirred = performance.now(); clearInterval(fizz); grid.classList.toggle("fam-on", !!f);
  tiles.forEach(t => t.el.classList.toggle("on", t.f === f));
  legend.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.f === f)));
}
const after = far => LATEST * (1 - Math.exp(-far / (SPEED * LATEST)));
function fill(from, full) { // full: is this one to go to the brim? The change runs out from here, like the wave
  tiles.forEach(t => {
    const [x, y] = middle(t), on = full(t), kin = !!fam && t.f === fam;
    t.el.classList.toggle("full", on); t.el.classList.remove("aim"); t.due = t.due.filter(d => !d.level);
    const go = () => { t.upTo = on ? 1 : kin ? t.kin : 0; t.paleTo = on ? 1 : kin ? t.kin + .1 : t.rest; t.yTo = on ? -LIFT : 0; };
    if (t === over || !on && !kin) go(); else t.due.push({at: clock + after(Math.hypot(x - from[0], y - from[1])), go, level: true});
  });
}
function ring(from, but, much = 1, fade = 230) { // a wave runs out from here, and every tile it reaches rocks. fade: how far it gets, in px
  if (calm.matches) return;
  tiles.forEach(t => {
    const [x, y] = middle(t), dx = x - from[0], far = Math.hypot(dx, y - from[1]), hit = much * Math.exp(-far / fade); if (t === but || hit < .03) return;
    t.due.push({at: clock + far / SPEED, go: () => {
      t.yV += ROCK * hit; t.rV += Math.sign(dx || 1) * 26 * hit;
      for (let i = 0; i < N; i++) t.v[i] += 330 * hit * Math.exp(-(dx > 0 ? i : N - 1 - i) / 2.6); // it comes in on the side it comes from
    }});
  });
}
let fizz = 0;
function bubble(t, wait = 0) {
  if (calm.matches || !t.deep.animate || !lively()) return;
  const b = document.createElement("b"), size = 5 + Math.random() * 7, side = (Math.random() - .5) * 16; t.deep.prepend(b);
  b.style.cssText = `left:${(8 + Math.random() * 78).toFixed(1)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px`;
  b.animate([{translate: "0 0", opacity: 0}, {translate: `${side * .3}px ${-t.t * .15}px`, opacity: 1, offset: .15}, {translate: `${side * .8}px ${-t.t * .85}px`, opacity: 1, offset: .88}, {translate: `${side}px ${-t.t}px`, opacity: 0}],
    {duration: 1000 + Math.random() * 700, delay: wait, easing: "cubic-bezier(.3,.1,.6,1)", fill: "backwards"}).onfinish = () => b.remove();
}
const place = (t, x) => (x - t.left) / t.w * (N - 1);
function splash(t, x, much) { const c = place(t, x); if (!calm.matches) for (let i = 0; i < N; i++) t.v[i] += much * Math.exp(-(((i - c) / 2.4) ** 2)); }
function point(t, x) {
  clearTimeout(leaving); if (over === t) return;
  measure(); over = t; stirred = performance.now(); if (fam !== t.f) light(t.f);
  const [mx, my] = middle(t), from = [x === undefined ? mx : x, my];
  fill(from, o => o === t); t.el.classList.add("aim"); splash(t, from[0], 420); ring(from, t); wake();
  for (let i = 0; i < 5; i++) bubble(t, 60 + i * 70); clearInterval(fizz); fizz = setInterval(bubble, FIZZ, t);
}
function family(f, b) {
  clearTimeout(leaving); if (fam === f && !over) return;
  measure(); over = null; light(f); const r = b.getBoundingClientRect();
  fill([r.left + r.width / 2, r.top + r.height / 2], o => o.f === f); wake();
}
const nothing = () => { over = null; light(null); fill([0, 0], () => false); };
const leave = () => { clearTimeout(leaving); leaving = setTimeout(() => { if (fam) { nothing(); wake(); } }, 70); }; // there's a gap between tiles: crossing it isn't leaving

const tile = e => of.get(e.target.closest(".el")), finger = e => e.pointerType === "touch";
grid.addEventListener("pointerover", e => { if (finger(e)) return; const t = tile(e); if (t) point(t, e.clientX); else leave(); });
grid.addEventListener("pointermove", e => { // the water goes along with the pointer
  if (!over || calm.matches || finger(e)) return;
  const c = place(over, e.clientX), within = v => Math.max(-26, Math.min(26, v || 0)), by = within(e.movementX), down = within(e.movementY); stirred = performance.now();
  for (let i = 0; i < N; i++) { const d = (i - c) / 1.9; over.v[i] += (by * d * 1.3 - down * .8) * Math.exp(-d * d) * STIR; }
  wake();
});
grid.addEventListener("pointerleave", e => { if (!finger(e)) leave(); });
grid.addEventListener("pointerdown", e => { // a press goes into the water, a finger's too
  const t = tile(e); if (!t) return;
  if (finger(e)) measure(); splash(t, e.clientX, -520); ring([e.clientX, e.clientY], t, .7); wake();
});
// with keys
grid.addEventListener("focusin", e => { const t = tile(e); if (t && t.el.matches(":focus-visible")) point(t); });
grid.addEventListener("focusout", e => { if (!grid.contains(e.relatedTarget)) leave(); });
legend.addEventListener("focusin", e => { const b = e.target.closest("button"); if (b && b.matches(":focus-visible")) family(b.dataset.f, b); });
legend.addEventListener("focusout", e => { if (!legend.contains(e.relatedTarget)) leave(); });
// a family's name, above the table
legend.addEventListener("pointerover", e => { const b = e.target.closest("button"); if (b && !finger(e)) family(b.dataset.f, b); });
legend.addEventListener("pointerleave", e => { if (!finger(e)) leave(); });
let touched = false; legend.addEventListener("pointerdown", e => { touched = finger(e); });
legend.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if (touched && fam === b.dataset.f) { nothing(); wake(); } else family(b.dataset.f, b); touched = false; });

/* ---------- sizes, and other pages ---------- */
const sized = new ResizeObserver(() => { // a name counts too: long ones shrink to fit (features.js)
  let any = false;
  tiles.forEach(t => {
    const w = t.el.offsetWidth, h = t.el.offsetHeight, y = t.name.offsetTop; if (w === t.w && h === t.t && y === t.at) return;
    any = true; t.w = w; t.t = h; t.at = y; t.row = t.el.offsetTop * .37; if (!h) return;
    const over = y - 2 - h * .025, b = brim(t); // just over the name, so it's always all in the water or all out of it
    t.kin = (h + 8 - over) / (h + 8 - b * 2.1); t.rest = Math.max(REST, (h - over) / (h - b)); if (t.f !== fam) t.pale = t.paleTo = t.rest;
  });
  if (any) { measure(); tiles.forEach(draw); }
});
[grid, ...tiles.map(t => t.name)].forEach(el => sized.observe(el));
// the first time you see the table, a wave runs through it once
if (window.IntersectionObserver) {
  const see = new IntersectionObserver(all => { if (!all.some(e => e.isIntersecting)) return; see.disconnect(); setTimeout(() => { if (!fam && tiles[0].w) { measure(); ring([tiles[0].left, tiles[0].top], null, .6, 3000); wake(); } }, 300); }, {rootMargin: "0px 0px -40% 0px"});
  see.observe(grid);
}
document.addEventListener("msto:page", () => { clearTimeout(leaving); nothing(); tiles.forEach(t => { settle(t); draw(t); }); });
})();
