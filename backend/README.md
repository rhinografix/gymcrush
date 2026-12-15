# Program store backend

The Program store's server side runs on the **Gym Crush Supabase project** (`mhynzhzeqhylygrbkjyu`):

- `store` schema: `creators`, `products`, `sales` (flash sales), `purchases`, `payouts`, `settings`,
  `admin_tokens`. It isn't exposed through Supabase's REST API; only the function below reads it.
- Edge Function `store` (`supabase/functions/store`, deployed with `verify_jwt = false` because each
  route does its own checks):
  - `GET /functions/v1/store/catalog`: public list the app reads (enabled, featured, sale, creator,
    optional full program content for programs the app doesn't bundle). Cached 5 minutes.
  - `POST /functions/v1/store/apple-notifications`: App Store Server Notifications **V2** URL. Apple
    sends `ONE_TIME_CHARGE` for each purchase and `REFUND` / `REVOKE` / `REFUND_REVERSED`. Every payload
    is verified against Apple Root CA - G3 (pinned in `root.ts`) before it's stored.
  - `POST /functions/v1/store/purchases`: same verification for signed transactions posted by hand
    (backfill). The app does not call it, so the app sends no purchase data (see privacy.html §6).
  - `/functions/v1/store/admin/*`: the admin page at `/admin/`. Requires `Authorization: Bearer <key>`;
    the function compares the key's SHA-256 with `store.admin_tokens`. Ryan's key is in his macOS
    Keychain as "Gym Crush store admin (gymcrushtraining.com/admin)".

Flash sale prices are set in App Store Connect through its API, using the key saved on the admin
Settings tab (`store.settings.asc_*`). The app shows a sale only while StoreKit's live price is below
the regular price, so a sale that hasn't reached the App Store never shows.

Program posters: the admin's poster editor (`admin/poster.js`) renders a 1600×1000 poster in the
app's poster style from a photo (or takes a finished image as-is) and posts it to
`POST /admin/products/<id>/poster`; the function stores it in the public Storage bucket
`program-posters` and sets `products.poster_url`. `{ "clear": true }` goes back to the built-in poster.
App 1.0.4+ prefers `posterURL` over its bundled art. `admin/posters/` holds copies of the built-in posters
for the admin's thumbnails.

Creator statements: `POST /admin/payouts/<id>` marks a statement paid (with an optional reference);
`GET /admin/payouts/<id>/email` returns the branded statement email (`email.ts`) for preview;
`POST /admin/payouts/notify { period: "YYYY-MM" }` emails every paid, not-yet-emailed statement of that
month to its creator through Resend (key, From and Reply-To in `store.settings.email_*`), with an
idempotency key per statement, and records `notified_at`.

Deploy the function with the Supabase CLI (`supabase functions deploy store --no-verify-jwt`) or the
Supabase MCP `deploy_edge_function` with all six files in the folder.
