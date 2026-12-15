/*
 * WordBoost UI audit — paste into the browser console (or run via a browser
 * automation tool) on any page, then call `wbAudit()`.
 *
 * Returns:
 *   width, height     viewport size
 *   overflowX         elements that stick out past the right/left edge
 *   smallTargets      tappable elements smaller than 44px (only below 1024px)
 *   practiceFits      practice view: are the answer buttons inside the
 *                     viewport without scrolling? (null on other views)
 *   termPx            practice card term font size in px (null elsewhere)
 *
 * Not loaded by the app; it is a development tool only.
 */
(function () {
  function label(el) {
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
    const txt = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24);
    return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""}${txt ? ` "${txt}"` : ""}`;
  }

  function isHidden(el) {
    if (el.closest(".nav-menu-drawer:not(.open)")) return true;
    if (el.closest("[aria-hidden='true']")) return true;
    const cs = getComputedStyle(el);
    return cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0;
  }

  function inFixedLayer(el) {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (getComputedStyle(n).position === "fixed") return true;
    }
    return false;
  }

  window.wbAudit = function wbAudit() {
    const W = document.documentElement.clientWidth;
    const H = window.innerHeight;
    const overflowX = new Set();
    const smallTargets = new Set();

    document.querySelectorAll("body *").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || isHidden(el)) return;
      if ((r.right > W + 1 || r.left < -1) && !inFixedLayer(el)) overflowX.add(label(el));
    });

    if (W < 1024) {
      document.querySelectorAll("button, a[href], select, input:not([type=hidden]), [role=button]").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || isHidden(el)) return;
        if (r.width < 44 || r.height < 44) smallTargets.add(`${label(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
      });
    }

    const answers = document.querySelector(".answer-buttons");
    const term = document.querySelector(".flashcard-term, .card-front h2");
    return {
      width: W,
      height: H,
      docWidth: document.documentElement.scrollWidth,
      overflowX: [...overflowX].slice(0, 25),
      smallTargets: [...smallTargets].slice(0, 25),
      practiceFits: answers ? Math.round(answers.getBoundingClientRect().bottom + window.scrollY) <= H : null,
      termPx: term ? parseFloat(getComputedStyle(term).fontSize) : null,
    };
  };
})();
