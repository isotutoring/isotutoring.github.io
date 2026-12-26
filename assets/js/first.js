/* The sign-in pages' first look (account/ and officers/). It runs in the head, right after the styles: the page stays hidden until its lettering
   and its own words are ready, 1.2 seconds at most, so nothing changes in front of the person. Where the browser can (blocking="render" on the
   scripts), the page you came from stays up until then, so there's no blank picture in between. */
(() => {
  const root = document.documentElement, fonts = document.fonts, show = () => { void root.offsetWidth; root.classList.remove("wait"); };
  // fingers or keys? (base.css shows the focus ring only for keys)
  addEventListener("pointerdown", e => root.classList.toggle("touched", e.pointerType !== "mouse"), {capture: true, passive: true});
  addEventListener("keydown", e => { if (e.key === "Tab" || String(e.key).startsWith("Arrow")) root.classList.remove("touched"); }, true);
  if (!fonts || !fonts.load) return;
  root.classList.add("wait");
  setTimeout(show, 1200);
  Promise.all([fonts.load('600 20px "Shantell Sans"'),
    new Promise(ready => document.addEventListener("DOMContentLoaded", ready, {once: true}))]).then(show, show);
})();
