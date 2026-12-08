// Scroll-driven exploded-view hero.
// Sets --p on .xhero from 0 (layers apart) to 1 (one flat screen) as the hero scrolls
// past, and places a label beside each floating layer while it's exploded.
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

  // Ease so the layers settle gently, and finish assembling with scroll to spare.
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  let ticking = false;

  function update() {
    ticking = false;
    if (reduce.matches) { hero.style.setProperty("--p", "1"); return; }
    const rect = hero.getBoundingClientRect();
    const travel = hero.offsetHeight - window.innerHeight;
    const raw = Math.min(1, Math.max(0, -rect.top / (travel * 0.8)));
    const p = ease(raw);
    hero.style.setProperty("--p", p.toFixed(4));

    // Labels: fade out over the first half of the assembly.
    const box = labelsBox.getBoundingClientRect();
    const fade = Math.max(0, 1 - p * 2.2);
    const narrow = window.innerWidth <= 900;
    layers.forEach((layer, i) => {
      const r = layer.getBoundingClientRect();
      const label = labels[i];
      label.style.opacity = fade.toFixed(3);
      label.style.visibility = fade > 0 ? "visible" : "hidden";
      if (fade <= 0) return;
      label.style.left = Math.min(r.right - box.left + 6, box.width - (narrow ? 120 : 200)) + "px";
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
