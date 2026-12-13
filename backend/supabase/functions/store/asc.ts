// App Store Connect API: sets an in-app purchase's US price schedule so flash sales change the
// real price people pay. Needs an App Store Connect API key (Users and Access › Integrations)
// saved on the admin page's Settings tab. Prices change on whole days (Apple's rule).
import { importPKCS8, SignJWT } from "jose";

export interface AscCredentials { keyId: string; issuerId: string; privateKey: string }
export interface SaleWindow { price: number; starts: Date; ends: Date }

async function token(c: AscCredentials) {
  const key = await importPKCS8(c.privateKey.trim(), "ES256");
  return await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: c.keyId, typ: "JWT" })
    .setIssuer(c.issuerId)
    .setIssuedAt()
    .setExpirationTime("15m")
    .setAudience("appstoreconnect-v1")
    .sign(key);
}

async function asc(c: AscCredentials, path: string, init: RequestInit = {}) {
  const res = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await token(c)}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`App Store Connect ${res.status}: ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : {};
}

const day = (d: Date) => d.toISOString().slice(0, 10);

/** US price point ids for this purchase, keyed by price in cents. */
async function pricePoints(c: AscCredentials, iapId: string) {
  const points = new Map<number, string>();
  let next: string | null = `/v2/inAppPurchases/${iapId}/pricePoints?filter[territory]=USA&limit=200`;
  while (next) {
    const page = await asc(c, next.replace("https://api.appstoreconnect.apple.com", ""));
    for (const p of page.data ?? []) points.set(Math.round(Number(p.attributes.customerPrice) * 100), p.id);
    next = page.links?.next ?? null;
  }
  return points;
}

/**
 * Replaces the purchase's price schedule: the regular price, with each sale window on top.
 * Sale windows are rounded out to whole days. Returns the schedule that was sent.
 */
export async function applyPriceSchedule(c: AscCredentials, iapId: string, regular: number, sales: SaleWindow[]) {
  const points = await pricePoints(c, iapId);
  const pointFor = (usd: number) => {
    const id = points.get(Math.round(usd * 100));
    if (!id) throw new Error(`$${usd.toFixed(2)} isn't an App Store price point. Pick a price like $0.99, $1.99, $2.49.`);
    return id;
  };
  const windows = sales
    // A sale already running starts "today" (Apple won't take a past date).
    .map((s) => ({ price: s.price, start: [day(s.starts), day(new Date())].sort()[1], end: day(new Date(s.ends.getTime() + 86_399_000)) }))
    .filter((w) => w.end > day(new Date()))
    .sort((a, b) => a.start.localeCompare(b.start));

  type Entry = { price: number; start: string | null; end: string | null };
  const entries: Entry[] = [];
  let cursor: string | null = null;
  for (const w of windows) {
    const start = cursor && w.start < cursor ? cursor : w.start;
    if (start >= w.end) continue;
    entries.push({ price: regular, start: cursor, end: start });
    entries.push({ price: w.price, start, end: w.end });
    cursor = w.end;
  }
  entries.push({ price: regular, start: cursor, end: null });
  // Apple wants the first price to have no start date; drop empty ranges.
  const clean = entries.filter((e) => !(e.start && e.end && e.start >= e.end));
  if (clean[0]) clean[0].start = null;

  const included = clean.map((e, i) => ({
    type: "inAppPurchasePrices",
    id: `\${price${i}}`,
    attributes: { startDate: e.start }, // each price runs until the next one starts
    relationships: { inAppPurchasePricePoint: { data: { type: "inAppPurchasePricePoints", id: pointFor(e.price) } } },
  }));
  await asc(c, "/v1/inAppPurchasePriceSchedules", {
    method: "POST",
    body: JSON.stringify({
      data: {
        type: "inAppPurchasePriceSchedules",
        relationships: {
          inAppPurchase: { data: { type: "inAppPurchases", id: iapId } },
          baseTerritory: { data: { type: "territories", id: "USA" } },
          manualPrices: { data: included.map((p) => ({ type: p.type, id: p.id })) },
        },
      },
      included,
    }),
  });
  return clean;
}
