// Poster editor for the program store admin. Turns a photo into a 1600x1000 store poster in the
// same style as the app's built-in ones (apps/ios/GymBroApp/scripts/posters/posters.py): the photo
// duotoned in the brand ink, a colour rim light, the Gym Crush row, a two-line title, a tag line and
// three stat chips. Or it uses a finished image as-is, cropped to 16:10.
//
//   PosterEditor.open({ id, name, content }) -> Promise<dataURL | null>
(() => {
  const W = 1600, H = 1000, BG = [6, 16, 20];
  const hex = (h) => [0, 2, 4].map((i) => parseInt(h.slice(1 + i, 3 + i), 16));
  const COLORS = { Cyan: "#8BE3FA", Teal: "#2BD6D9", Blue: "#60A5FA", Green: "#4ADE80", Amber: "#F8C914", Pink: "#FB7185", Coral: "#F97272", Lilac: "#C4B5FD" };
  // The built-in programs' poster text, so a new photo keeps the same title, colour and stats.
  const PRESETS = {
    "store-strength-foundations": [["Strength", "Foundations"], "Cyan", 3, 8, "BEGINNER", 55],
    "store-hypertrophy-ppl": [["Push Pull Legs", "Hypertrophy"], "Blue", 6, 12, "INTERMEDIATE", 65],
    "store-home-dumbbell": [["Home Dumbbell", "Builder"], "Teal", 4, 6, "ALL LEVELS", 45],
    "store-recomp-upper-lower": [["Recomp", "Upper / Lower"], "Coral", 4, 10, "INTERMEDIATE", 60],
    "store-womens-strength-sculpt": [["Strength", "& Sculpt"], "Pink", 4, 8, "FOR WOMEN", 50],
    "store-glute-lab": [["Glute", "Lab"], "Pink", 5, 10, "FOR WOMEN", 50],
    "store-tone-arms-legs": [["Tone", "Arms & Legs"], "Lilac", 3, 6, "FOR WOMEN", 40],
    "store-core-crush": [["Core", "Crush"], "Green", 3, 6, "MEN & WOMEN", 25],
    "store-kettlebell-30": [["Kettlebell", "30"], "Amber", 3, 6, "30-MIN CIRCUITS", 30],
    "store-bodyweight-anywhere": [["Bodyweight", "Anywhere"], "Teal", 4, 6, "NO EQUIPMENT", 35],
  };

  const fonts = Promise.all([
    new FontFace("Poster Inter", "url(../app-store/fonts/InterDisplay-Bold.otf)", { weight: "700" }).load(),
    new FontFace("Poster Inter", "url(../app-store/fonts/InterDisplay-SemiBold.otf)", { weight: "600" }).load(),
  ]).then((list) => list.forEach((f) => document.fonts.add(f))).catch(() => {});
  const loadImage = (src) => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });
  const icon = loadImage("../assets/app-icon.png").catch(() => null);

  // Left-side and bottom shade (darkens behind the type and chips), built once.
  let shade = null;
  function shadeLayer() {
    if (shade) return shade;
    shade = document.createElement("canvas"); shade.width = W; shade.height = H;
    const c = shade.getContext("2d"), img = c.createImageData(W, H), d = img.data;
    const left = new Float32Array(W), bot = new Float32Array(H);
    for (let x = 0; x < W; x++) left[x] = 235 * Math.max(0, 1 - x / W / 0.66) ** 1.3;
    for (let y = 0; y < H; y++) bot[y] = 200 * Math.max(0, (y / H - 0.62) / 0.38) ** 1.5;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      d[i] = BG[0]; d[i + 1] = BG[1]; d[i + 2] = BG[2]; d[i + 3] = Math.max(left[x], bot[y]);
    }
    c.putImageData(img, 0, 0);
    return shade;
  }

  // The photo scaled and duotoned: shadows in the brand ink, highlights warm white with a hint of the colour.
  let duoKey = "", duo = null;
  function duotone(photo, color, k) {
    const key = `${photo.src}|${color}|${k}`;
    if (key === duoKey) return duo;
    const s = (H / photo.naturalHeight) * k;
    const pw = Math.max(1, Math.round(photo.naturalWidth * s)), ph = Math.max(1, Math.round(photo.naturalHeight * s));
    const cv = document.createElement("canvas"); cv.width = pw; cv.height = ph;
    const c = cv.getContext("2d", { willReadFrequently: true });
    c.drawImage(photo, 0, 0, pw, ph);
    const img = c.getImageData(0, 0, pw, ph), d = img.data;
    const col = hex(color), hi = col.map((v) => 255 * 0.88 + v * 0.12);
    const lut = [];
    for (let v = 0; v < 256; v++) { const t = (v / 255) ** 1.08; lut.push(BG.map((b, j) => b + (hi[j] - b) * t)); }
    for (let i = 0; i < d.length; i += 4) {
      const l = lut[Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2])];
      d[i] = l[0]; d[i + 1] = l[1]; d[i + 2] = l[2]; d[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    duoKey = key; duo = cv;
    return cv;
  }

  function tracked(c, text, x, y, spacing) {
    for (const ch of text) { c.fillText(ch, x, y); x += c.measureText(ch).width + spacing; }
    return x;
  }
  const trackedWidth = (c, text, spacing) => c.measureText(text).width + spacing * Math.max(0, [...text].length - 1);
  // PIL draws text from the font's ascender; canvas from the baseline.
  const asc = (c) => c.measureText("Hg").fontBoundingBoxAscent ?? 0;

  async function render(cv, st) {
    const c = cv.getContext("2d");
    c.fillStyle = `rgb(${BG})`; c.fillRect(0, 0, W, H);
    if (st.mode === "asis") {
      if (st.photo) {
        const p = st.photo, s = Math.max(W / p.naturalWidth, H / p.naturalHeight) * st.zoom;
        const dw = p.naturalWidth * s, dh = p.naturalHeight * s;
        c.drawImage(p, (W - dw) * st.fx, (H - dh) * st.fy, dw, dh);
      }
      return;
    }
    const color = hex(st.color);
    if (st.photo) {
      const ph = duotone(st.photo, st.color, st.zoom);
      let ox = Math.round(W * 0.7 - st.fx * ph.width);
      ox = Math.min(Math.max(ox, W - ph.width), Math.round(W * 0.3));
      c.drawImage(ph, ox, Math.round((H - ph.height) * st.fy));
    }
    // Rim light in the program colour, top right.
    c.save();
    c.translate(W * 0.9, H * 0.1); c.scale(1, (H * 0.5) / (W * 0.35));
    const r = W * 0.35 + 220, g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(${color},0.22)`); g.addColorStop(0.55, `rgba(${color},0.17)`); g.addColorStop(1, `rgba(${color},0)`);
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
    c.restore();
    c.drawImage(shadeLayer(), 0, 0);

    await fonts;
    const ic = await icon;
    if (ic) {
      c.save(); c.beginPath(); c.roundRect(96, 92, 72, 72, 17); c.clip(); c.drawImage(ic, 96, 92, 72, 72); c.restore();
    }
    c.textBaseline = "alphabetic";
    c.font = `600 34px "Poster Inter"`; c.fillStyle = "rgba(255,255,255,0.9)";
    tracked(c, "GYM CRUSH  ·  PROGRAM", 188, 110 + asc(c), 3);

    const lines = [st.line1, st.line2].map((l) => l.trim()).filter(Boolean);
    let size = 150;
    c.font = `700 ${size}px "Poster Inter"`;
    while (lines.length && Math.max(...lines.map((l) => c.measureText(l).width)) > 690 && size > 80) { size -= 4; c.font = `700 ${size}px "Poster Inter"`; }
    const ty = lines.length === 2 ? 300 : 330;
    lines.forEach((l, i) => { c.fillStyle = i === 0 ? "#fff" : st.color; c.fillText(l, 90, ty + i * size * 1.02 + asc(c)); });
    const yb = ty + lines.length * size * 1.02 + 30;
    c.font = `600 38px "Poster Inter"`; c.fillStyle = st.color;
    tracked(c, st.tag.toUpperCase(), 96, yb + asc(c), 4);

    let x0 = 96;
    for (const [big, small] of [[st.days, "DAYS / WEEK"], [st.weeks, "WEEKS"], [st.mins, "MIN / SESSION"]]) {
      if (String(big).trim() === "") continue;
      c.font = `700 54px "Poster Inter"`; const bw1 = c.measureText(String(big)).width;
      c.font = `600 26px "Poster Inter"`; const bw2 = trackedWidth(c, small, 2);
      const bw = Math.max(bw1, bw2) + 56;
      c.beginPath(); c.roundRect(x0, 800, bw, 120, 26);
      c.fillStyle = "rgba(6,32,40,0.84)"; c.fill();
      c.lineWidth = 2; c.strokeStyle = "rgba(255,255,255,0.16)"; c.stroke();
      c.font = `700 54px "Poster Inter"`; c.fillStyle = "#fff"; c.fillText(String(big), x0 + 28, 812 + asc(c));
      c.font = `600 26px "Poster Inter"`; c.fillStyle = "rgb(170,196,204)"; tracked(c, small, x0 + 28, 878 + asc(c), 2);
      x0 += bw + 20;
    }
  }

  function defaults(p) {
    const pre = PRESETS[p.id];
    if (pre) return { line1: pre[0][0], line2: pre[0][1], color: COLORS[pre[1]], days: pre[2], weeks: pre[3], tag: pre[4], mins: pre[5] };
    const c = p.content ?? {};
    const words = String(p.name || c.name || "").trim().split(/\s+/).filter(Boolean);
    let cut = 1, best = Infinity; // split the name where the two lines are closest in length
    for (let i = 1; i < words.length; i++) {
      const d = Math.abs(words.slice(0, i).join(" ").length - words.slice(i).join(" ").length);
      if (d < best) { best = d; cut = i; }
    }
    return {
      line1: words.slice(0, cut).join(" "), line2: words.slice(cut).join(" "), color: COLORS.Cyan,
      days: c.daysPerWeek ?? "", weeks: c.weeks ?? "", mins: c.minutes ?? "",
      tag: String(c.audience && c.audience !== "Everyone" ? c.audience : c.level ?? "").toUpperCase(),
    };
  }

  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function open(product) {
    return new Promise((resolve) => {
      const st = { mode: "poster", photo: null, fx: 0.5, fy: 0.5, zoom: 1, ...defaults(product) };
      const dlg = document.createElement("dialog");
      dlg.className = "poster-editor";
      dlg.innerHTML = `
        <form method="dialog">
          <header><h2>Poster · ${esc(product.name || "New program")}</h2><button value="cancel" class="ghost small" type="submit">Close</button></header>
          <div class="pe-body">
            <div class="pe-preview">
              <canvas width="${W}" height="${H}"></canvas>
              <label class="pe-drop"><input type="file" accept="image/jpeg,image/png,image/webp,image/heic" hidden>
                <span>Drop a photo here or <u>choose one</u></span></label>
              <p class="note">Shown in the app at 16:10. Type stays on the left, so put the subject on the right.</p>
            </div>
            <div class="pe-controls">
              <div class="seg">
                <label><input type="radio" name="mode" value="poster" checked> Gym Crush poster</label>
                <label><input type="radio" name="mode" value="asis"> Use my image as-is</label>
              </div>
              <fieldset data-for="poster">
                <div class="grid2">
                  <div><label>Title, line 1 (white)</label><input name="line1"></div>
                  <div><label>Title, line 2 (colour)</label><input name="line2"></div>
                </div>
                <label>Tag line</label><input name="tag" placeholder="FOR WOMEN, BEGINNER, NO EQUIPMENT…">
                <label>Colour</label>
                <div class="swatches">${Object.entries(COLORS).map(([n, c]) => `<button type="button" data-color="${c}" title="${n}" style="background:${c}"></button>`).join("")}</div>
                <div class="grid3">
                  <div><label>Days / week</label><input name="days" inputmode="numeric"></div>
                  <div><label>Weeks</label><input name="weeks" inputmode="numeric"></div>
                  <div><label>Min / session</label><input name="mins" inputmode="numeric"></div>
                </div>
              </fieldset>
              <label>Photo left ↔ right</label><input type="range" name="fx" min="0" max="1" step="0.01">
              <label>Photo up ↕ down</label><input type="range" name="fy" min="0" max="1" step="0.01">
              <label>Zoom</label><input type="range" name="zoom" min="0.6" max="2" step="0.01">
              <p class="error" hidden></p>
              <div class="row end"><button value="cancel" class="ghost" type="submit">Cancel</button><button value="save" type="submit" disabled>Use this poster</button></div>
            </div>
          </div>
        </form>`;
      document.body.append(dlg);
      const $ = (s) => dlg.querySelector(s);
      const cv = $("canvas"), save = $('button[value="save"]'), err = $(".error");
      for (const k of ["line1", "line2", "tag", "days", "weeks", "mins", "fx", "fy", "zoom"]) $(`[name=${k}]`).value = st[k];
      let queued = false;
      const draw = () => {
        if (queued) return; queued = true;
        requestAnimationFrame(async () => { queued = false; await render(cv, st); });
      };
      const pickSwatch = () => dlg.querySelectorAll("[data-color]").forEach((b) => b.classList.toggle("on", b.dataset.color === st.color));
      pickSwatch();
      dlg.addEventListener("input", (e) => {
        const n = e.target.name;
        if (n === "mode") { st.mode = e.target.value; $('[data-for="poster"]').hidden = st.mode !== "poster"; }
        else if (["fx", "fy", "zoom"].includes(n)) st[n] = Number(e.target.value);
        else if (n in st) st[n] = e.target.value;
        draw();
      });
      dlg.querySelectorAll("[data-color]").forEach((b) => b.addEventListener("click", () => { st.color = b.dataset.color; pickSwatch(); draw(); }));
      async function usePhoto(file) {
        if (!file) return;
        err.hidden = true;
        try {
          st.photo = await loadImage(URL.createObjectURL(file));
          save.disabled = false; $(".pe-drop span").innerHTML = `${esc(file.name)} · <u>change photo</u>`;
          draw();
        } catch { err.textContent = "That file couldn't be opened as an image. Try a JPEG or PNG."; err.hidden = false; }
      }
      $("input[type=file]").addEventListener("change", (e) => usePhoto(e.target.files[0]));
      const drop = $(".pe-drop");
      drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
      drop.addEventListener("dragleave", () => drop.classList.remove("over"));
      drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); usePhoto(e.dataTransfer.files[0]); });
      dlg.addEventListener("close", async () => {
        let out = null;
        if (dlg.returnValue === "save" && st.photo) { await render(cv, st); out = cv.toDataURL("image/jpeg", 0.9); }
        dlg.remove();
        resolve(out);
      });
      dlg.showModal();
      draw();
    });
  }

  window.PosterEditor = { open };
})();
