// Scroll-driven exploded-view hero.
// Starts as one flat screen (--p = 1) and pulls the layers apart in 3D as the hero scrolls
// past (--p -> 0), placing a label beside each floating layer once it has separated.
(function () {
  const hero = document.querySelector(".xhero");
  if (!hero) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const labelsBox = hero.querySelector(".xlabels");
  const layers = [...hero.querySelectorAll(".xlayer")];
  const labels = layers.map((layer) => {
    const el = document.createElement("div");
    el.className = "xlabel";
    el.innerHTML = "<span></span>";
    el.firstChild.textContent = layer.dataset.label;
    labelsBox.appendChild(el);
    return el;
  });

  // Ease so the layers separate smoothly, and finish exploding with scroll to spare.
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  let ticking = false;

  function update() {
    ticking = false;
    if (reduce.matches) { hero.style.setProperty("--p", "1"); return; }
    const rect = hero.getBoundingClientRect();
    const travel = hero.offsetHeight - window.innerHeight;
    const raw = Math.min(1, Math.max(0, -rect.top / (travel * 0.8)));
    const p = 1 - ease(raw);
    hero.style.setProperty("--p", p.toFixed(4));
    hero.style.setProperty("--s", raw.toFixed(4));

    // Labels: fade in over the second half of the explosion.
    const box = labelsBox.getBoundingClientRect();
    const fade = Math.min(1, Math.max(0, (1 - p - 0.45) / 0.4));
    layers.forEach((layer, i) => {
      const r = layer.getBoundingClientRect();
      const label = labels[i];
      label.style.opacity = fade.toFixed(3);
      label.style.visibility = fade > 0 ? "visible" : "hidden";
      if (fade <= 0) return;
      // Keep each label fully on screen: clamp by its real width against the viewport edge.
      const maxLeft = document.documentElement.clientWidth - 12 - box.left - label.offsetWidth;
      label.style.left = Math.max(0, Math.min(r.right - box.left + 6, maxLeft)) + "px";
      label.style.top = (r.top + r.height / 2 - box.top) + "px";
    });
  }

  function onScroll() {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  reduce.addEventListener?.("change", onScroll);
  update();
})();
