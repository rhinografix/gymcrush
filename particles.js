// Ambient particle field behind the hero.
// Light-blue points drift slowly at three depths; near neighbours are joined by faint
// lines for a "connected data" feel. Kept dim so the copy and the phone stay the focus.
(function () {
  const canvas = document.querySelector(".xparticles");
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext("2d");
  const hero = document.querySelector(".xhero");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const COLORS = ["139,227,250", "43,214,217", "96,165,250"]; // Theme accent, chartLine, progress
  let w = 0, h = 0, dpr = 1, dots = [], running = false, visible = true, last = 0;

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.min(150, Math.round((w * h) / 8000));
    dots = Array.from({ length: count }, () => {
      const z = Math.random();                       // 0 = far, 1 = near
      return {
        x: Math.random() * w, y: Math.random() * h, z,
        vx: (Math.random() - 0.5) * (0.06 + z * 0.18),
        vy: -(0.03 + z * 0.12) - Math.random() * 0.04, // gentle upward drift
        r: 0.8 + z * 2,
        a: 0.3 + z * 0.55,
        c: COLORS[Math.random() < 0.6 ? 0 : Math.random() < 0.6 ? 1 : 2],
        tw: Math.random() * Math.PI * 2,
      };
    });
    draw(0);
  }

  function draw(dt) {
    ctx.clearRect(0, 0, w, h);
    const s = parseFloat(getComputedStyle(hero).getPropertyValue("--s")) || 0; // hero scroll progress
    const link = Math.min(130, w / 9);
    for (const d of dots) {
      d.x += d.vx * dt; d.y += d.vy * dt; d.tw += dt * 0.002;
      if (d.y < -10) { d.y = h + 10; d.x = Math.random() * w; }
      if (d.x < -10) d.x = w + 10; else if (d.x > w + 10) d.x = -10;
      d.py = d.y - s * 120 * d.z;                    // nearer dots move more as you scroll: depth
    }
    ctx.lineWidth = 0.6;
    for (let i = 0; i < dots.length; i++) {
      const a = dots[i];
      if (a.z < 0.3) continue;
      for (let j = i + 1; j < dots.length; j++) {
        const b = dots[j];
        if (b.z < 0.3) continue;
        const dx = a.x - b.x, dy = a.py - b.py, dist = Math.hypot(dx, dy);
        if (dist < link) {
          ctx.strokeStyle = `rgba(139,227,250,${(1 - dist / link) * 0.22})`;
          ctx.beginPath(); ctx.moveTo(a.x, a.py); ctx.lineTo(b.x, b.py); ctx.stroke();
        }
      }
    }
    for (const d of dots) {
      const alpha = d.a * (0.75 + 0.25 * Math.sin(d.tw));
      ctx.fillStyle = `rgba(${d.c},${alpha.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(d.x, d.py, d.r, 0, Math.PI * 2); ctx.fill();
      if (d.z > 0.8) { // soft glow on the nearest few
        ctx.fillStyle = `rgba(${d.c},${(alpha * 0.18).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(d.x, d.py, d.r * 4, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function frame(t) {
    if (!running) return;
    const dt = Math.min(50, t - (last || t)); last = t;
    draw(dt);
    requestAnimationFrame(frame);
  }
  function start() {
    if (running || reduce.matches || !visible || document.hidden) return;
    running = true; last = 0; requestAnimationFrame(frame);
  }
  function stop() { running = false; }

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }).observe(hero);
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  reduce.addEventListener?.("change", () => (reduce.matches ? (stop(), draw(0)) : start()));
  window.addEventListener("resize", () => { resize(); });
  window.addEventListener("scroll", () => { if (!running) draw(0); }, { passive: true });
  resize();
  start();
})();
