// Gym Crush program store admin. Talks to the Supabase "store" function; see
// backend/supabase/functions/store/index.ts. The admin key lives in localStorage.
(() => {
  const API = "https://mhynzhzeqhylygrbkjyu.supabase.co/functions/v1/store";
  const KEY = "gymcrush.admin.token";
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const usd = (n) => (n == null ? "—" : `$${Number(n).toFixed(2)}`);
  const date = (d) => (d ? new Date(d).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "—");
  const localInput = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
  let data = null;

  async function api(path, opts = {}) {
    const res = await fetch(API + path, {
      ...opts,
      headers: { Authorization: `Bearer ${localStorage.getItem(KEY)}`, "Content-Type": "application/json" },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 401) { signOut(); throw new Error("Your admin key wasn't accepted."); }
    if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
    return body;
  }

  function toast(msg, err = false) {
    const t = $("#toast");
    t.textContent = msg; t.className = "toast" + (err ? " err" : ""); t.hidden = false;
    clearTimeout(toast.timer); toast.timer = setTimeout(() => (t.hidden = true), 3500);
  }

  async function act(fn, ok) {
    try { await fn(); if (ok) toast(ok); await load(); } catch (e) { toast(e.message, true); }
  }

  function signOut() {
    localStorage.removeItem(KEY);
    $("#app").hidden = true; $("#signout").hidden = true; $("#signin").hidden = false;
  }

  async function load() {
    data = await api("/admin/overview");
    $("#signin").hidden = true; $("#app").hidden = false; $("#signout").hidden = false;
    renderOverview(); renderProducts(); renderFlash(); renderCreators(); renderPayouts(); renderPurchases(); renderSettings();
  }

  const productName = (id) => data.products.find((p) => p.id === id || p.product_id === id)?.name ?? id;
  const creatorName = (id) => data.creators.find((c) => c.id === id)?.name ?? "—";

  // ---------- Sales overview ----------
  function renderOverview() {
    const prod = data.totals.find((t) => t.environment === "Production") ?? { units: 0, refunds: 0, gross: 0, gross_this_month: 0, units_this_month: 0 };
    const sandbox = data.totals.find((t) => t.environment === "Sandbox");
    const fee = data.settings.apple_commission_pct / 100;
    const owed = data.payouts.filter((p) => p.status === "pending").reduce((a, p) => a + p.amount, 0);
    const paid = data.payouts.filter((p) => p.status === "paid").reduce((a, p) => a + p.amount, 0);
    const byProduct = data.byProduct.filter((r) => r.environment === "Production");
    const byCreator = data.byCreator.filter((r) => r.environment === "Production" || r.environment == null);
    $('[data-panel="overview"]').innerHTML = `
      <div class="stats">
        <div class="stat"><b>${usd(prod.gross_this_month)}</b><span>Sales this month · ${prod.units_this_month} sold</span></div>
        <div class="stat"><b>${usd(prod.gross)}</b><span>All-time sales · ${prod.units} sold</span></div>
        <div class="stat"><b>${usd(prod.gross * (1 - fee))}</b><span>After Apple's ${data.settings.apple_commission_pct}%</span></div>
        <div class="stat"><b>${prod.refunds}</b><span>Refunds</span></div>
        <div class="stat"><b>${usd(owed)}</b><span>Owed to creators</span></div>
        <div class="stat"><b>${usd(paid)}</b><span>Paid to creators</span></div>
      </div>
      <div class="panel"><h2>By program</h2>${byProduct.length ? `
        <table><tr><th>Program</th><th class="num">Sold</th><th class="num">Sales</th></tr>
        ${byProduct.map((r) => `<tr><td>${esc(productName(r.product))}</td><td class="num">${r.units}</td><td class="num">${usd(r.gross)}</td></tr>`).join("")}</table>`
        : `<p class="muted">No App Store sales yet. Purchases show up here as soon as the app reports them.</p>`}</div>
      <div class="panel"><h2>By creator</h2>
        <table><tr><th>Creator</th><th class="num">Sold</th><th class="num">Sales</th></tr>
        ${byCreator.map((r) => `<tr><td>${esc(r.name)}</td><td class="num">${r.units}</td><td class="num">${usd(r.gross)}</td></tr>`).join("")}</table></div>
      ${sandbox ? `<p class="note">TestFlight and sandbox purchases (not counted above): ${sandbox.units} · ${usd(sandbox.gross)}.</p>` : ""}`;
  }

  // ---------- Products ----------
  function renderProducts() {
    const creatorOptions = (sel) => `<option value="">—</option>` + data.creators.map((c) => `<option value="${c.id}" ${c.id === sel ? "selected" : ""}>${esc(c.name)}</option>`).join("");
    $('[data-panel="products"]').innerHTML = `
      <div class="panel"><h2>Programs in the store</h2>
        <p class="muted">Turn a program off to hide it from the store. People who already bought it can still restore and download it. Featured programs show at the top of the store, lowest number first.</p>
        <div class="scroll"><table>
          <tr><th>Program</th><th>Show</th><th>Featured</th><th>Order</th><th>Creator</th><th class="num">Price</th><th></th></tr>
          ${data.products.map((p) => `<tr data-id="${p.id}">
            <td><b>${esc(p.name)}</b><br><span class="muted">${esc(p.product_id)}</span></td>
            <td><input type="checkbox" data-f="enabled" ${p.enabled ? "checked" : ""}></td>
            <td><input type="checkbox" data-f="featured" ${p.featured ? "checked" : ""}> <input type="number" data-f="featured_rank" value="${p.featured_rank}" style="width:64px"></td>
            <td><input type="number" data-f="sort" value="${p.sort}" style="width:64px"></td>
            <td><select data-f="creator_id">${creatorOptions(p.creator_id)}</select></td>
            <td class="num">${usd(p.regular_price)}</td>
            <td><button class="small" data-save>Save</button></td></tr>`).join("")}
        </table></div>
        <p class="note">The price here is the regular App Store price. Change it in App Store Connect too if you change it here.</p>
      </div>
      <div class="panel"><h2>Add a program</h2>
        <p class="muted">For a creator's new program. First create the in-app purchase in App Store Connect (non-consumable, product id starting com.rhinografix.gymbro.program.). The app picks it up from here without an app update.</p>
        <form id="new-product">
          <div class="grid">
            <div><label>Store id</label><input name="id" placeholder="store-my-program" required pattern="store-[a-z0-9-]+"></div>
            <div><label>App Store product id</label><input name="product_id" placeholder="com.rhinografix.gymbro.program.myprogram" required></div>
            <div><label>App Store Connect IAP id (for flash sales)</label><input name="asc_iap_id" placeholder="6846…"></div>
            <div><label>Name</label><input name="name" required></div>
            <div><label>Regular price (USD)</label><input name="regular_price_usd" type="number" step="0.01" required></div>
            <div><label>Creator</label><select name="creator_id">${creatorOptions(null)}</select></div>
            <div><label>Poster image URL (1600×1000)</label><input name="poster_url" type="url"></div>
          </div>
          <label>Program content (JSON: name, summary, about, audience, daysPerWeek, weeks, level, minutes, equipment, highlights, plan)</label>
          <textarea name="content" placeholder='{"summary": "…", "about": "…", "audience": "Everyone", "daysPerWeek": 3, "weeks": 6, "level": "Beginner", "minutes": 45, "equipment": "…", "highlights": ["…"], "plan": {"gymcrush_plan_version": 1, …}}'></textarea>
          <p><button type="submit">Add program</button></p>
        </form>
      </div>`;
    $('[data-panel="products"]').querySelectorAll("[data-save]").forEach((b) => b.addEventListener("click", () => {
      const tr = b.closest("tr"); const body = { id: tr.dataset.id };
      tr.querySelectorAll("[data-f]").forEach((el) => { body[el.dataset.f] = el.type === "checkbox" ? el.checked : el.type === "number" ? Number(el.value) : el.value; });
      act(() => api("/admin/products", { method: "POST", body }), "Saved");
    }));
    $("#new-product").addEventListener("submit", (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target));
      body.regular_price_usd = Number(body.regular_price_usd);
      body.enabled = true; body.sort = 100;
      act(() => api("/admin/products", { method: "POST", body }), "Program added");
    });
  }

  // ---------- Flash sales ----------
  function renderFlash() {
    const now = Date.now();
    const status = (s) => {
      const live = new Date(s.starts_at) <= now && new Date(s.ends_at) >= now;
      const over = new Date(s.ends_at) < now;
      return over ? `<span class="pill">Ended</span>` : live ? `<span class="pill good">Live</span>` : `<span class="pill">Scheduled</span>`;
    };
    const asc = (s) => s.app_store_status === "applied" ? `<span class="pill good">Price set</span>` : s.app_store_status === "failed" ? `<span class="pill bad" title="${esc(s.app_store_note)}">Failed</span>` : `<span class="pill warn">Not set yet</span>`;
    const start = new Date(); start.setMinutes(0, 0, 0); start.setHours(start.getHours() + 1);
    const end = new Date(start.getTime() + 48 * 3600e3);
    $('[data-panel="flash"]').innerHTML = `
      <div class="panel"><h2>New flash sale</h2>
        <form id="new-sale"><div class="grid">
          <div><label>Program</label><select name="product_id">${data.products.map((p) => `<option value="${p.id}">${esc(p.name)} (${usd(p.regular_price)})</option>`).join("")}</select></div>
          <div><label>Headline in the app</label><input name="title" value="Flash sale" maxlength="40"></div>
          <div><label>Sale price (USD)</label><input name="sale_price_usd" type="number" step="0.01" min="0.29" required placeholder="1.99"></div>
          <div><label>Starts</label><input name="starts_at" type="datetime-local" value="${localInput(start)}" required></div>
          <div><label>Ends</label><input name="ends_at" type="datetime-local" value="${localInput(end)}" required></div>
        </div><button type="submit">Schedule sale</button></form>
        <p class="note">The app highlights a sale only while the App Store is actually charging the lower price, so nobody sees a sale price they can't get. After scheduling, press “Set App Store price”. That changes the real price in App Store Connect (it needs your App Store Connect API key in Settings). Apple changes prices on whole days, so a sale runs from the start of its first day to the end of its last.</p>
      </div>
      <div class="panel"><h2>Sales</h2>${data.sales.length ? `<div class="scroll"><table>
        <tr><th>Program</th><th>Headline</th><th class="num">Price</th><th>When</th><th>Status</th><th>App Store</th><th></th></tr>
        ${data.sales.map((s) => `<tr>
          <td>${esc(s.product_name)}</td><td>${esc(s.title)}</td>
          <td class="num">${usd(s.sale_price)} <span class="muted"><s>${usd(s.regular_price)}</s></span></td>
          <td>${date(s.starts_at)} →<br>${date(s.ends_at)}</td><td>${status(s)}</td><td>${asc(s)}</td>
          <td>${new Date(s.ends_at) >= now ? `<button class="small" data-apply="${s.product_id}">Set App Store price</button> ` : ""}<button class="small danger" data-del="${s.id}">Delete</button></td></tr>`).join("")}
      </table></div>` : `<p class="muted">No sales yet.</p>`}</div>`;
    $("#new-sale").addEventListener("submit", (e) => {
      e.preventDefault();
      const b = Object.fromEntries(new FormData(e.target));
      b.sale_price_usd = Number(b.sale_price_usd);
      b.starts_at = new Date(b.starts_at).toISOString(); b.ends_at = new Date(b.ends_at).toISOString();
      act(() => api("/admin/sales", { method: "POST", body: b }), "Sale scheduled. Now set the App Store price.");
    });
    $('[data-panel="flash"]').querySelectorAll("[data-apply]").forEach((b) => b.addEventListener("click", () =>
      act(() => api(`/admin/products/${b.dataset.apply}/apply-prices`, { method: "POST" }), "App Store price schedule updated")));
    $('[data-panel="flash"]').querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
      if (confirm("Delete this sale? If its App Store price was already set, press “Set App Store price” on another sale for this program (or change it in App Store Connect) to put the regular price back.")) {
        act(() => api(`/admin/sales/${b.dataset.del}`, { method: "DELETE" }), "Sale deleted");
      }
    }));
  }

  // ---------- Creators ----------
  function creatorForm(c = {}) {
    return `<form class="creator-form" data-id="${c.id ?? ""}"><div class="grid">
      <div><label>Name shown in the app</label><input name="name" value="${esc(c.name)}" required></div>
      <div><label>Email</label><input name="email" type="email" value="${esc(c.email)}"></div>
      <div><label>Payout method</label><input name="payout_method" value="${esc(c.payout_method)}" placeholder="PayPal, Venmo, bank transfer…"></div>
      <div><label>Payout details</label><input name="payout_details" value="${esc(c.payout_details)}" placeholder="PayPal email, @handle…"></div>
      <div><label>Share of net proceeds (%)</label><input name="share_pct" type="number" step="0.5" value="${c.share_pct ?? ""}" placeholder="Default ${data.settings.default_creator_share_pct}"></div>
      <div><label>Active</label><select name="active"><option value="true">Yes</option><option value="false" ${c.active === false ? "selected" : ""}>No</option></select></div>
    </div><label>Bio shown in the app</label><textarea name="bio" style="min-height:70px">${esc(c.bio)}</textarea>
    <p><button type="submit">${c.id ? "Save" : "Register creator"}</button></p></form>`;
  }
  function renderCreators() {
    $('[data-panel="creators"]').innerHTML = `
      <div class="panel"><h2>Register a creator</h2>${creatorForm()}</div>
      ${data.creators.map((c) => `<div class="panel"><h2>${esc(c.name)} ${c.active ? "" : '<span class="pill">Inactive</span>'}</h2>
        <p class="muted">${data.products.filter((p) => p.creator_id === c.id).map((p) => esc(p.name)).join(" · ") || "No programs yet"}</p>
        <details><summary>Edit</summary>${creatorForm(c)}</details></div>`).join("")}`;
    $('[data-panel="creators"]').querySelectorAll(".creator-form").forEach((f) => f.addEventListener("submit", (e) => {
      e.preventDefault();
      const b = Object.fromEntries(new FormData(f));
      if (f.dataset.id) b.id = f.dataset.id;
      b.active = b.active === "true";
      act(() => api("/admin/creators", { method: "POST", body: b }), f.dataset.id ? "Creator saved" : "Creator registered");
    }));
  }

  // ---------- Payouts ----------
  function renderPayouts() {
    const last = new Date(); last.setDate(1); last.setMonth(last.getMonth() - 1);
    const lastMonth = last.toISOString().slice(0, 7);
    const s = data.settings;
    $('[data-panel="payouts"]').innerHTML = `
      <div class="panel"><h2>Monthly statements</h2>
        <p class="muted">A statement is: App Store sales in the month, less refunds that happened in the month, less Apple's ${s.apple_commission_pct}% commission, times the creator's share (default ${s.default_creator_share_pct}%). Sandbox and TestFlight purchases don't count. Run it after the month ends; running it again updates statements that aren't paid yet. Pay each creator with their payout method, then mark the statement paid.</p>
        <form id="gen" class="row"><div><label>Month</label><input name="period" type="month" value="${lastMonth}"></div><button type="submit">Create statements</button></form>
      </div>
      <div class="panel"><h2>Statements</h2>${data.payouts.length ? `<div class="scroll"><table>
        <tr><th>Month</th><th>Creator</th><th class="num">Sold</th><th class="num">Refunds</th><th class="num">Sales</th><th class="num">Apple</th><th class="num">Share</th><th class="num">Owed</th><th>Pay to</th><th>Status</th><th></th></tr>
        ${data.payouts.map((p) => `<tr data-id="${p.id}">
          <td>${String(p.period).slice(0, 7)}</td><td>${esc(p.creator_name)}</td>
          <td class="num">${p.units}</td><td class="num">${p.refunds}</td><td class="num">${usd(p.gross)}</td><td class="num">${usd(p.apple_fee)}</td>
          <td class="num">${p.share}%</td><td class="num"><b>${usd(p.amount)}</b></td>
          <td>${esc(p.payout_method)}<br><span class="muted">${esc(p.payout_details)}</span></td>
          <td>${p.status === "paid" ? `<span class="pill good">Paid ${date(p.paid_at)}</span><br><span class="muted">${esc(p.reference)}</span>` : p.status === "void" ? `<span class="pill">Void</span>` : `<span class="pill warn">Owed</span>`}</td>
          <td>${p.status === "paid" ? `<button class="small ghost" data-status="pending">Undo</button>` : `<button class="small" data-status="paid">Mark paid</button>`}</td></tr>`).join("")}
      </table></div><p><button class="ghost small" id="csv">Download CSV</button></p>` : `<p class="muted">No statements yet.</p>`}</div>`;
    $("#gen").addEventListener("submit", (e) => {
      e.preventDefault();
      act(async () => { const r = await api("/admin/payouts/generate", { method: "POST", body: { period: new FormData(e.target).get("period") } }); toast(`${r.statements} statement(s) updated`); });
    });
    $('[data-panel="payouts"]').querySelectorAll("[data-status]").forEach((b) => b.addEventListener("click", () => {
      const id = b.closest("tr").dataset.id;
      let reference = null;
      if (b.dataset.status === "paid") { reference = prompt("Payment reference (PayPal transaction id, check number…)", ""); if (reference === null) return; }
      act(() => api(`/admin/payouts/${id}`, { method: "POST", body: { status: b.dataset.status, reference } }), "Updated");
    }));
    $("#csv")?.addEventListener("click", () => {
      const rows = [["month", "creator", "sold", "refunds", "sales_usd", "apple_fee_usd", "net_usd", "share_pct", "owed_usd", "status", "paid_at", "reference"],
        ...data.payouts.map((p) => [String(p.period).slice(0, 7), p.creator_name, p.units, p.refunds, p.gross, p.apple_fee, p.net, p.share, p.amount, p.status, p.paid_at ?? "", p.reference ?? ""])];
      const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: "gym-crush-payouts.csv" });
      a.click();
    });
  }

  // ---------- Purchases ----------
  function renderPurchases() {
    $('[data-panel="purchases"]').innerHTML = `<div class="panel"><h2>Latest purchases</h2>
      <p class="muted">Each purchase is checked against Apple's signature before it's saved. Refunds arrive through App Store Server Notifications.</p>
      ${data.recent.length ? `<div class="scroll"><table>
      <tr><th>When</th><th>Program</th><th class="num">Price</th><th>Store</th><th>Type</th><th>Status</th></tr>
      ${data.recent.map((p) => `<tr><td>${date(p.purchased_at)}</td><td>${esc(productName(p.store_product ?? p.product_id))}</td>
        <td class="num">${usd(p.price_usd)}${p.currency && p.currency !== "USD" ? ` <span class="muted">(${p.price_local} ${esc(p.currency)})</span>` : ""}${p.sale_id ? ' <span class="pill good">Sale</span>' : ""}</td>
        <td>${esc(p.storefront)}</td><td>${p.environment === "Production" ? "App Store" : esc(p.environment)}</td>
        <td>${p.revoked_at ? `<span class="pill bad">Refunded ${date(p.revoked_at)}</span>` : '<span class="pill good">Paid</span>'}</td></tr>`).join("")}
      </table></div>` : `<p class="muted">None yet.</p>`}</div>`;
  }

  // ---------- Settings ----------
  function renderSettings() {
    const s = data.settings;
    $('[data-panel="settings"]').innerHTML = `
      <div class="panel"><h2>Revenue</h2><form id="rev"><div class="grid">
        <div><label>Apple commission (%)</label><input name="apple_commission_pct" type="number" step="0.5" value="${s.apple_commission_pct}"></div>
        <div><label>Default creator share of net (%)</label><input name="default_creator_share_pct" type="number" step="0.5" value="${s.default_creator_share_pct}"></div>
      </div><button type="submit">Save</button></form>
      <p class="note">Apple takes 15% if you're in the App Store Small Business Program, otherwise 30%.</p></div>
      <div class="panel"><h2>App Store Connect API key</h2>
        <p class="muted">Used only to set flash sale prices. Create one in App Store Connect › Users and Access › Integrations › In-App Purchase or Team keys (role: App Manager). ${s.has_asc_key ? "<b>A key is saved.</b> Paste a new one to replace it." : "<b>No key saved yet.</b>"}</p>
        <form id="ascf"><div class="grid">
          <div><label>Key ID</label><input name="asc_key_id" value="${esc(s.asc_key_id)}"></div>
          <div><label>Issuer ID</label><input name="asc_issuer_id" value="${esc(s.asc_issuer_id)}"></div>
        </div><label>Private key (.p8 contents)</label><textarea name="asc_private_key" placeholder="-----BEGIN PRIVATE KEY-----"></textarea>
        <p><button type="submit">Save key</button></p></form></div>
      <div class="panel"><h2>Refund notices</h2>
        <p class="muted">In App Store Connect › App Information › App Store Server Notifications, set both Production and Sandbox URLs to:</p>
        <p><code>${API}/apple-notifications</code> (Version 2)</p></div>`;
    $("#rev").addEventListener("submit", (e) => { e.preventDefault(); act(() => api("/admin/settings", { method: "POST", body: Object.fromEntries(new FormData(e.target)) }), "Saved"); });
    $("#ascf").addEventListener("submit", (e) => { e.preventDefault(); act(() => api("/admin/settings", { method: "POST", body: Object.fromEntries(new FormData(e.target)) }), "Key saved"); });
  }

  // ---------- wiring ----------
  document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll(".tabs button").forEach((x) => x.classList.toggle("on", x === b));
    document.querySelectorAll("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== b.dataset.tab));
  }));
  $("#signin-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    localStorage.setItem(KEY, $("#token").value.trim());
    try { await load(); $("#token").value = ""; $("#signin-error").hidden = true; }
    catch (err) { $("#signin-error").textContent = err.message; $("#signin-error").hidden = false; }
  });
  $("#signout").addEventListener("click", signOut);
  if (localStorage.getItem(KEY)) load().catch(() => signOut()); else signOut();
})();
