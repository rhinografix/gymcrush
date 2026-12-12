# Gym Crush website

Static one-page landing site. No build step: open `index.html` or deploy this folder as-is
(for example to Netlify, which reads netlify.toml here).

- `index.html` – landing page
- `privacy.html` – Gym Crush privacy policy (same text as docs/privacy-policy.html in the gymbro app repo; keep them in sync)
- `terms.html` – Terms of Use (effective December 8, 2026)
- `styles.css` – colours, radii and type taken from the app's `Theme.swift` (dark appearance)
- `assets/` – app icon and simulator screenshots of the real app

## App Store link

Gym Crush is live on the App Store (Apple ID 6842166466). The ID is set as `APP_STORE_ID` near the
bottom of `index.html` and in the `apple-itunes-app` meta tag; every `.js-app-store` button links there.
If `APP_STORE_ID` is ever emptied, the buttons fall back to a "coming soon" toast instead.
