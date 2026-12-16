// Gym Crush program store backend (Supabase Edge Function "store").
//
//   GET  /store/catalog                 public: what the app's store shows (cached 5 min)
//   POST /store/purchases               app: { transactions: [signed JWS] } after a purchase/restore
//   POST /store/apple-notifications     App Store Server Notifications V2 (refunds, revokes)
//   /store/admin/...                    gymcrushtraining.com/admin, Bearer admin token
//
// Data lives in the `store` schema (not exposed through the REST API); this function talks to
// Postgres directly. Every Apple payload is verified against Apple's root before it's stored.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "postgres";
import { AppleSignatureError, AppleTransaction, BUNDLE_ID, verifyAppleJWS } from "./apple.ts";
import { applyPriceSchedule } from "./asc.ts";
import { EmailError, sendEmail, Statement, statementEmail } from "./email.ts";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3 });

const ALLOWED_ORIGINS = ["https://gymcrushtraining.com", "https://www.gymcrushtraining.com", "http://localhost:8788", "http://127.0.0.1:8788"];
function cors(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") ?? "";
  const ok = ALLOWED_ORIGINS.includes(origin) || /^https:\/\/[a-z0-9-]+--gymcrush-app\.netlify\.app$/.test(origin);
  return ok
    ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS", Vary: "Origin" }
    : {};
}
const json = (req: Request, body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors(req), ...extra } });

// ---------- catalog ----------

async function catalog() {
  const products = await sql`
    select p.id, p.product_id, p.name, p.enabled, p.featured, p.featured_rank, p.sort,
           p.regular_price_usd::float as regular_price, p.content, p.poster_url,
           c.id as creator_id, c.name as creator_name, c.bio as creator_bio,
           s.id as sale_id, s.title as sale_title, s.sale_price_usd::float as sale_price, s.starts_at, s.ends_at
    from store.products p
    left join store.creators c on c.id = p.creator_id
    left join lateral (
      select * from store.sales s where s.product_id = p.id and now() between s.starts_at and s.ends_at
      order by s.sale_price_usd asc limit 1
    ) s on true
    order by p.sort, p.name`;
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    products: products.map((p) => ({
      id: p.id,
      productId: p.product_id,
      name: p.name,
      enabled: p.enabled,
      featured: p.featured,
      featuredRank: p.featured_rank,
      sort: p.sort,
      regularPrice: p.regular_price,
      creator: p.creator_id ? { id: p.creator_id, name: p.creator_name, bio: p.creator_bio } : null,
      sale: p.sale_id ? { title: p.sale_title, price: p.sale_price, startsAt: p.starts_at, endsAt: p.ends_at } : null,
      content: p.content ?? null,
      posterURL: p.poster_url ?? null,
    })),
  };
}

// ---------- purchases ----------

async function recordTransaction(t: AppleTransaction, source: "app" | "notification", raw: unknown) {
  if (t.bundleId !== BUNDLE_ID) throw new AppleSignatureError("Wrong bundle id");
  const purchasedAt = new Date(t.purchaseDate);
  const [product] = await sql`select id, creator_id, regular_price_usd::float as regular from store.products where product_id = ${t.productId}`;
  const [sale] = product
    ? await sql`select id, sale_price_usd::float as price from store.sales where product_id = ${product.id} and ${purchasedAt} between starts_at and ends_at order by sale_price_usd limit 1`
    : [];
  // Apple reports the price in the buyer's currency. US dollars are exact; other storefronts are
  // counted at the US price of the same tier (Apple equalises tiers across storefronts).
  // A free offer code (or any $0 transaction) is $0 in every currency, so it never counts as revenue.
  const priceUSD = t.price === 0 ? 0 : t.currency === "USD" && t.price != null ? t.price / 1000 : sale?.price ?? product?.regular ?? null;
  const revokedAt = t.revocationDate ? new Date(t.revocationDate) : null;
  await sql`
    insert into store.purchases (transaction_id, original_transaction_id, product_id, store_product, purchased_at,
      price_usd, price_local, currency, storefront, environment, creator_id, sale_id, revoked_at, revocation_reason, source, raw)
    values (${t.transactionId}, ${t.originalTransactionId}, ${t.productId}, ${product?.id ?? null}, ${purchasedAt},
      ${priceUSD}, ${t.price != null ? t.price / 1000 : null}, ${t.currency ?? null}, ${t.storefront ?? null}, ${t.environment},
      ${product?.creator_id ?? null}, ${sale?.id ?? null}, ${revokedAt}, ${t.revocationReason ?? null}, ${source}, ${sql.json(raw as never)})
    on conflict (transaction_id) do update set
      revoked_at = excluded.revoked_at,
      revocation_reason = excluded.revocation_reason,
      updated_at = now()`;
}

async function purchases(req: Request) {
  const body = await req.json().catch(() => null);
  const list: unknown = body?.transactions;
  if (!Array.isArray(list) || list.length === 0 || list.length > 50) return json(req, { error: "transactions must be 1–50 signed transactions" }, 400);
  let recorded = 0;
  for (const jws of list) {
    if (typeof jws !== "string") continue;
    try {
      const t = await verifyAppleJWS<AppleTransaction>(jws);
      await recordTransaction(t, "app", t);
      recorded++;
    } catch (e) {
      if (!(e instanceof AppleSignatureError)) throw e;
      console.warn("rejected transaction:", e.message);
    }
  }
  return json(req, { recorded });
}

async function appleNotification(req: Request) {
  const body = await req.json().catch(() => null);
  if (typeof body?.signedPayload !== "string") return json(req, { error: "signedPayload required" }, 400);
  try {
    const n = await verifyAppleJWS<{ notificationType: string; subtype?: string; data?: { bundleId?: string; signedTransactionInfo?: string } }>(body.signedPayload);
    console.log("notification", n.notificationType, n.subtype ?? "");
    const signed = n.data?.signedTransactionInfo;
    if (signed) {
      const t = await verifyAppleJWS<AppleTransaction>(signed);
      await recordTransaction(t, "notification", t);
      if (n.notificationType === "REFUND_REVERSED") {
        await sql`update store.purchases set revoked_at = null, revocation_reason = null, updated_at = now() where transaction_id = ${t.transactionId}`;
      }
    }
    return json(req, { ok: true });
  } catch (e) {
    if (e instanceof AppleSignatureError) return json(req, { error: e.message }, 400);
    throw e;
  }
}

// ---------- admin ----------

async function isAdmin(req: Request) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (token.length < 32) return false;
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))))
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  const [row] = await sql`select 1 from store.admin_tokens where token_sha256 = ${digest}`;
  return !!row;
}

async function overview() {
  const [settings] = await sql`select apple_commission_pct::float, default_creator_share_pct::float,
    asc_key_id, asc_issuer_id, (asc_private_key is not null and asc_private_key <> '') as has_asc_key,
    (email_api_key is not null and email_api_key <> '') as has_email_key, email_from, email_reply_to from store.settings`;
  const creators = await sql`select id, name, bio, email, payout_method, payout_details, share_pct::float, active, created_at from store.creators order by name`;
  const products = await sql`select id, product_id, asc_iap_id, name, creator_id, enabled, featured, featured_rank, sort,
    regular_price_usd::float as regular_price, content is not null as has_content, poster_url from store.products order by sort, name`;
  const sales = await sql`select s.*, s.sale_price_usd::float as sale_price, p.name as product_name, p.regular_price_usd::float as regular_price
    from store.sales s join store.products p on p.id = s.product_id order by s.starts_at desc limit 200`;
  const totals = await sql`
    select environment,
      count(*) filter (where revoked_at is null)::int as units,
      count(*) filter (where revoked_at is not null)::int as refunds,
      coalesce(sum(price_usd) filter (where revoked_at is null), 0)::float as gross,
      coalesce(sum(price_usd) filter (where revoked_at is null and purchased_at >= date_trunc('month', now())), 0)::float as gross_this_month,
      count(*) filter (where revoked_at is null and purchased_at >= date_trunc('month', now()))::int as units_this_month
    from store.purchases group by environment`;
  const byProduct = await sql`
    select coalesce(store_product, product_id) as product, environment,
      count(*) filter (where revoked_at is null)::int as units,
      coalesce(sum(price_usd) filter (where revoked_at is null), 0)::float as gross
    from store.purchases group by 1, 2 order by gross desc`;
  const byCreator = await sql`
    select c.id, c.name, p.environment,
      count(p.*) filter (where p.revoked_at is null)::int as units,
      coalesce(sum(p.price_usd) filter (where p.revoked_at is null), 0)::float as gross
    from store.creators c left join store.purchases p on p.creator_id = c.id
    group by c.id, c.name, p.environment order by gross desc`;
  const recent = await sql`select transaction_id, product_id, store_product, purchased_at, price_usd::float, currency, price_local::float,
    storefront, environment, revoked_at, source, sale_id from store.purchases order by purchased_at desc limit 100`;
  const payouts = await sql`select p.*, p.amount_usd::float as amount, p.gross_usd::float as gross, p.net_usd::float as net,
    p.apple_fee_usd::float as apple_fee, p.share_pct::float as share, c.name as creator_name, c.email as creator_email, c.payout_method, c.payout_details
    from store.payouts p join store.creators c on c.id = p.creator_id order by p.period desc, c.name`;
  return { settings, creators, products, sales, totals, byProduct, byCreator, recent, payouts };
}

async function saveCreator(b: Record<string, unknown>) {
  const v = {
    name: String(b.name ?? "").trim(), bio: String(b.bio ?? ""), email: b.email ? String(b.email) : null,
    payout_method: String(b.payout_method ?? ""), payout_details: String(b.payout_details ?? ""),
    share_pct: b.share_pct === "" || b.share_pct == null ? null : Number(b.share_pct), active: b.active !== false,
  };
  if (!v.name) throw new UserError("Name is required");
  if (b.id) {
    await sql`update store.creators set ${sql(v)}, updated_at = now() where id = ${String(b.id)}`;
    return { id: b.id };
  }
  const [row] = await sql`insert into store.creators ${sql(v)} returning id`;
  return row;
}

const PRODUCT_FIELDS = ["product_id", "asc_iap_id", "name", "creator_id", "enabled", "featured", "featured_rank", "sort", "regular_price_usd", "content", "poster_url"] as const;
async function saveProduct(b: Record<string, unknown>) {
  const id = String(b.id ?? "").trim();
  if (!/^store-[a-z0-9-]+$/.test(id)) throw new UserError("Id must look like store-my-program");
  const v: Record<string, unknown> = {};
  for (const f of PRODUCT_FIELDS) if (f in b) v[f] = b[f] === "" ? null : b[f];
  if (typeof v.content === "string") {
    try { v.content = JSON.parse(v.content as string); } catch { throw new UserError("Program content isn't valid JSON"); }
  }
  if (v.content) v.content = sql.json(v.content as never);
  const [exists] = await sql`select 1 from store.products where id = ${id}`;
  if (exists) {
    if (Object.keys(v).length) await sql`update store.products set ${sql(v)}, updated_at = now() where id = ${id}`;
  } else {
    if (!v.product_id || !v.name || v.regular_price_usd == null) throw new UserError("New products need an App Store product id, name and price");
    await sql`insert into store.products ${sql({ id, ...v })}`;
  }
  return { id };
}

async function saveSale(b: Record<string, unknown>) {
  const v = {
    product_id: String(b.product_id ?? ""), title: String(b.title || "Flash sale"),
    sale_price_usd: Number(b.sale_price_usd), starts_at: new Date(String(b.starts_at)), ends_at: new Date(String(b.ends_at)),
  };
  if (!(v.sale_price_usd > 0) || isNaN(+v.starts_at) || isNaN(+v.ends_at) || v.ends_at <= v.starts_at) throw new UserError("Check the sale price and dates");
  const [p] = await sql`select regular_price_usd::float as regular from store.products where id = ${v.product_id}`;
  if (!p) throw new UserError("Unknown product");
  if (v.sale_price_usd >= p.regular) throw new UserError("A sale price must be below the regular price");
  const [row] = await sql`insert into store.sales ${sql(v)} returning id`;
  return row;
}

async function applySaleToAppStore(productId: string) {
  const [s] = await sql`select asc_key_id, asc_issuer_id, asc_private_key from store.settings`;
  const [p] = await sql`select asc_iap_id, regular_price_usd::float as regular from store.products where id = ${productId}`;
  if (!s?.asc_key_id || !s.asc_issuer_id || !s.asc_private_key) throw new UserError("Add an App Store Connect API key in Settings first");
  if (!p?.asc_iap_id) throw new UserError("This product has no App Store Connect in-app purchase id");
  const sales = await sql`select id, sale_price_usd::float as price, starts_at, ends_at from store.sales where product_id = ${productId} and ends_at > now()`;
  try {
    const schedule = await applyPriceSchedule({ keyId: s.asc_key_id, issuerId: s.asc_issuer_id, privateKey: s.asc_private_key }, p.asc_iap_id, p.regular,
      sales.map((x) => ({ price: x.price, starts: new Date(x.starts_at), ends: new Date(x.ends_at) })));
    const note = schedule.map((e) => `$${e.price.toFixed(2)} from ${e.start ?? "now"}`).join(", ");
    await sql`update store.sales set app_store_status = 'applied', app_store_note = ${note} where product_id = ${productId} and ends_at > now()`;
    return { schedule };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await sql`update store.sales set app_store_status = 'failed', app_store_note = ${msg} where product_id = ${productId} and ends_at > now()`;
    throw new UserError(msg);
  }
}

async function generatePayouts(period: string) {
  if (!/^\d{4}-\d{2}$/.test(period)) throw new UserError("Period must be YYYY-MM");
  const start = `${period}-01`;
  // Units sold in the month, less refunds that happened in the month (whenever the sale was).
  const rows = await sql`
    with s as (select apple_commission_pct as fee, default_creator_share_pct as share from store.settings),
    sold as (
      select creator_id, count(*)::int as units, coalesce(sum(price_usd), 0) as gross from store.purchases
      where environment = 'Production' and creator_id is not null
        and purchased_at >= ${start}::date and purchased_at < (${start}::date + interval '1 month')
      group by creator_id),
    refunded as (
      select creator_id, count(*)::int as refunds, coalesce(sum(price_usd), 0) as amount from store.purchases
      where environment = 'Production' and creator_id is not null
        and revoked_at >= ${start}::date and revoked_at < (${start}::date + interval '1 month')
      group by creator_id),
    totals as (
      select c.id as creator_id, coalesce(sold.units, 0) as units, coalesce(refunded.refunds, 0) as refunds,
        coalesce(sold.gross, 0) - coalesce(refunded.amount, 0) as gross, coalesce(c.share_pct, s.share) as share, s.fee
      from store.creators c cross join s
      left join sold on sold.creator_id = c.id left join refunded on refunded.creator_id = c.id
      where sold.creator_id is not null or refunded.creator_id is not null)
    insert into store.payouts (creator_id, period, units, refunds, gross_usd, apple_fee_usd, net_usd, share_pct, amount_usd)
    select creator_id, ${start}::date, units, refunds, round(gross, 2), round(gross * fee / 100, 2), round(gross * (1 - fee / 100), 2),
      share, round(gross * (1 - fee / 100) * share / 100, 2)
    from totals
    on conflict (creator_id, period) do update set
      units = excluded.units, refunds = excluded.refunds, gross_usd = excluded.gross_usd, apple_fee_usd = excluded.apple_fee_usd,
      net_usd = excluded.net_usd, share_pct = excluded.share_pct, amount_usd = excluded.amount_usd
      where store.payouts.status = 'pending'
    returning id`;
  return { statements: rows.length };
}

// ---------- posters ----------

const POSTER_BUCKET = "program-posters";
const storageURL = (path: string) => `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/${path}`;

/** Saves a poster (data URL from the admin's poster editor) to public storage and points the product at it. */
async function savePoster(productId: string, b: Record<string, unknown>) {
  const [p] = await sql`select poster_url from store.products where id = ${productId}`;
  if (!p) throw new UserError("Unknown product");
  let url: string | null = null;
  if (!b.clear) {
    const m = String(b.image ?? "").match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
    if (!m) throw new UserError("Pick a JPEG, PNG or WebP image");
    const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
    if (bytes.length > 5 * 1024 * 1024) throw new UserError("Posters must be under 5 MB");
    const ext = m[1] === "image/png" ? "png" : m[1] === "image/webp" ? "webp" : "jpg";
    // A new name each time, so the app and its image cache never show the old poster.
    const name = `${productId}-${Date.now().toString(36)}.${ext}`;
    const res = await fetch(storageURL(`${POSTER_BUCKET}/${name}`), {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`, "Content-Type": m[1], "Cache-Control": "max-age=31536000" },
      body: bytes,
    });
    if (!res.ok) throw new UserError(`Couldn't save the poster (${res.status}): ${(await res.text()).slice(0, 200)}`);
    url = storageURL(`public/${POSTER_BUCKET}/${name}`);
  }
  await sql`update store.products set poster_url = ${url}, updated_at = now() where id = ${productId}`;
  // Tidy up the poster this one replaced, if it was ours.
  const old = String(p.poster_url ?? "").split(`/object/public/${POSTER_BUCKET}/`)[1];
  if (old) {
    await fetch(storageURL(`${POSTER_BUCKET}/${old}`), {
      method: "DELETE", headers: { Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
    }).catch(() => {});
  }
  return { poster_url: url };
}

// ---------- statement emails ----------

async function loadStatement(id: string): Promise<(Statement & { email: string | null; status: string; notifiedAt: Date | null }) | null> {
  const [p] = await sql`
    select p.*, p.gross_usd::float as gross, p.apple_fee_usd::float as apple_fee, p.net_usd::float as net,
      p.share_pct::float as share, p.amount_usd::float as amount, c.name, c.email, c.payout_method, c.payout_details,
      (select apple_commission_pct::float from store.settings) as apple_pct
    from store.payouts p join store.creators c on c.id = p.creator_id where p.id = ${id}`;
  if (!p) return null;
  const start = p.period;
  const lines = await sql`
    select coalesce(pr.name, pu.product_id) as name,
      count(*) filter (where pu.purchased_at >= ${start}::date and pu.purchased_at < ${start}::date + interval '1 month')::int as units,
      coalesce(sum(pu.price_usd) filter (where pu.purchased_at >= ${start}::date and pu.purchased_at < ${start}::date + interval '1 month'), 0)::float as sold,
      count(*) filter (where pu.revoked_at >= ${start}::date and pu.revoked_at < ${start}::date + interval '1 month')::int as refunds,
      coalesce(sum(pu.price_usd) filter (where pu.revoked_at >= ${start}::date and pu.revoked_at < ${start}::date + interval '1 month'), 0)::float as refunded
    from store.purchases pu left join store.products pr on pr.id = pu.store_product
    where pu.environment = 'Production' and pu.creator_id = ${p.creator_id}
      and ((pu.purchased_at >= ${start}::date and pu.purchased_at < ${start}::date + interval '1 month')
        or (pu.revoked_at >= ${start}::date and pu.revoked_at < ${start}::date + interval '1 month'))
    group by 1 order by sold desc, name`;
  return {
    id: p.id, period: new Date(p.period).toISOString().slice(0, 10), creatorName: p.name, units: p.units, refunds: p.refunds,
    gross: p.gross, appleFee: p.apple_fee, applePct: p.apple_pct, net: p.net, share: p.share, amount: p.amount,
    payoutMethod: p.payout_method ?? "", payoutDetails: p.payout_details ?? "", paidAt: p.paid_at, reference: p.reference,
    lines: lines.map((l) => ({ name: l.name, units: l.units, gross: Math.round((l.sold - l.refunded) * 100) / 100, refunds: l.refunds, refunded: l.refunded })),
    email: p.email, status: p.status, notifiedAt: p.notified_at,
  };
}

/** Emails every creator whose statement for the month is marked paid and hasn't been emailed yet. */
async function notifyPaid(period: string) {
  if (!/^\d{4}-\d{2}$/.test(period)) throw new UserError("Period must be YYYY-MM");
  const [s] = await sql`select email_api_key, email_from, email_reply_to from store.settings`;
  if (!s?.email_api_key || !s.email_from) throw new UserError("Set up statement emails in Settings first (email service key and From address)");
  const ids = await sql`select id from store.payouts where period = ${period + "-01"}::date and status = 'paid' and notified_at is null`;
  const sent: string[] = [], skipped: string[] = [], failed: string[] = [];
  for (const { id } of ids) {
    const st = await loadStatement(id);
    if (!st) continue;
    if (!st.email) { skipped.push(`${st.creatorName} (no email)`); continue; }
    const { subject, html, text } = statementEmail(st);
    try {
      await sendEmail(s.email_api_key, { from: s.email_from, to: st.email, replyTo: s.email_reply_to, subject, html, text }, `gymcrush-payout-${id}`);
      await sql`update store.payouts set notified_at = now(), notified_to = ${st.email}, notify_error = null where id = ${id}`;
      sent.push(st.creatorName);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await sql`update store.payouts set notify_error = ${msg} where id = ${id}`;
      failed.push(`${st.creatorName}: ${msg}`);
      if (!(e instanceof EmailError)) throw e;
    }
  }
  return { sent, skipped, failed };
}

/** A made-up statement for the first creator, so the email can be previewed (and test-sent) before any real sales. */
async function sampleStatement(): Promise<Statement> {
  const [c] = await sql`select name, payout_method, payout_details, share_pct::float as share from store.creators where active order by created_at limit 1`;
  const [s] = await sql`select apple_commission_pct::float as fee, default_creator_share_pct::float as share from store.settings`;
  const share = c?.share ?? s.share, gross = 59.80, fee = Math.round(gross * s.fee) / 100, net = Math.round((gross - fee) * 100) / 100;
  const last = new Date(); last.setUTCDate(1); last.setUTCMonth(last.getUTCMonth() - 1);
  return {
    id: "sample", period: last.toISOString().slice(0, 10), creatorName: c?.name ?? "Sample Creator", units: 20, refunds: 0,
    gross, appleFee: fee, applePct: s.fee, net, share, amount: Math.round(net * share) / 100,
    payoutMethod: c?.payout_method || "PayPal", payoutDetails: c?.payout_details || "creator@example.com", paidAt: new Date(), reference: "SAMPLE-123",
    lines: [{ name: "Sample program", units: 20, gross, refunds: 0, refunded: 0 }],
  };
}

class UserError extends Error {}

async function admin(req: Request, path: string) {
  if (!(await isAdmin(req))) return json(req, { error: "Not signed in" }, 401);
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  try {
    if (req.method === "GET" && path === "/admin/overview") return json(req, await overview());
    if (req.method === "POST" && path === "/admin/creators") return json(req, await saveCreator(body));
    if (req.method === "POST" && path === "/admin/products") return json(req, await saveProduct(body));
    if (req.method === "POST" && path === "/admin/sales") return json(req, await saveSale(body));
    let m = path.match(/^\/admin\/sales\/([0-9a-f-]+)$/);
    if (req.method === "DELETE" && m) {
      await sql`delete from store.sales where id = ${m[1]}`;
      return json(req, { ok: true });
    }
    m = path.match(/^\/admin\/products\/(store-[a-z0-9-]+)\/apply-prices$/);
    if (req.method === "POST" && m) return json(req, await applySaleToAppStore(m[1]));
    m = path.match(/^\/admin\/products\/(store-[a-z0-9-]+)\/poster$/);
    if (req.method === "POST" && m) return json(req, await savePoster(m[1], body));
    if (req.method === "GET" && path === "/admin/payouts/sample/email") {
      return json(req, { to: "(sample: not sent)", ...statementEmail(await sampleStatement()) });
    }
    if (req.method === "POST" && path === "/admin/email/test") {
      const [s] = await sql`select email_api_key, email_from, email_reply_to from store.settings`;
      if (!s?.email_api_key || !s.email_from) throw new UserError("Save the Resend API key and a From address first");
      const to = String(body.to ?? s.email_reply_to ?? "").trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) throw new UserError("Enter an address to send the test to");
      const { subject, html, text } = statementEmail(await sampleStatement());
      try {
        await sendEmail(s.email_api_key, { from: s.email_from, to, replyTo: s.email_reply_to, subject: `[Test] ${subject}`, html, text }, `gymcrush-test-${Date.now()}`);
      } catch (e) {
        if (e instanceof EmailError) throw new UserError(e.message);
        throw e;
      }
      return json(req, { sent: to });
    }
    m = path.match(/^\/admin\/payouts\/([0-9a-f-]+)\/email$/);
    if (req.method === "GET" && m) {
      const st = await loadStatement(m[1]);
      if (!st) return json(req, { error: "Not found" }, 404);
      return json(req, { to: st.email, ...statementEmail(st) });
    }
    if (req.method === "POST" && path === "/admin/payouts/notify") return json(req, await notifyPaid(String(body.period ?? "")));
    if (req.method === "POST" && path === "/admin/payouts/generate") return json(req, await generatePayouts(String(body.period ?? "")));
    m = path.match(/^\/admin\/payouts\/([0-9a-f-]+)$/);
    if (req.method === "POST" && m) {
      const status = ["pending", "paid", "void"].includes(body.status) ? body.status : "pending";
      await sql`update store.payouts set status = ${status}, reference = ${body.reference ?? null},
        paid_at = ${status === "paid" ? new Date() : null} where id = ${m[1]}`;
      return json(req, { ok: true });
    }
    if (req.method === "POST" && path === "/admin/settings") {
      const v: Record<string, unknown> = {};
      for (const f of ["apple_commission_pct", "default_creator_share_pct", "asc_key_id", "asc_issuer_id"]) if (f in body) v[f] = body[f];
      if (typeof body.asc_private_key === "string" && body.asc_private_key.includes("PRIVATE KEY")) v.asc_private_key = body.asc_private_key;
      for (const f of ["email_from", "email_reply_to"]) if (f in body) v[f] = String(body[f]).trim() || null;
      if (typeof body.email_api_key === "string" && body.email_api_key.trim().startsWith("re_")) v.email_api_key = body.email_api_key.trim();
      if (Object.keys(v).length) await sql`update store.settings set ${sql(v)}, updated_at = now()`;
      return json(req, { ok: true });
    }
    return json(req, { error: "Not found" }, 404);
  } catch (e) {
    if (e instanceof UserError) return json(req, { error: e.message }, 400);
    throw e;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  const path = new URL(req.url).pathname.replace(/^.*?\/store(?=\/|$)/, "") || "/";
  try {
    if (req.method === "GET" && path === "/catalog") {
      return json(req, await catalog(), 200, { "Cache-Control": "public, max-age=300" });
    }
    if (req.method === "POST" && path === "/purchases") return await purchases(req);
    if (req.method === "POST" && path === "/apple-notifications") return await appleNotification(req);
    if (path.startsWith("/admin/")) return await admin(req, path);
    return json(req, { error: "Not found" }, 404);
  } catch (e) {
    console.error(e);
    return json(req, { error: "Server error" }, 500);
  }
});
