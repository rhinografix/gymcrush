# Gym Crush website

Static one-page landing site. No build step: open `index.html` or deploy this folder as-is
(for example to Netlify, which reads netlify.toml here).

- `index.html` – landing page
- `privacy.html` – Gym Crush privacy policy (same text as docs/privacy-policy.html in the gymbro app repo; keep them in sync)
- `terms.html` – Terms of Use (effective December 8, 2026)
- `styles.css` – colours, radii and type taken from the app's `Theme.swift` (dark appearance)
- `assets/` – app icon and simulator screenshots of the real app

## Before launch (placeholders)

1. In `index.html`, set `APP_STORE_URL` near the bottom to the App Store link. Until then every
   download button shows a "coming soon" message.
2. Replace the `.store` buttons with Apple's official "Download on the App Store" badge
   (https://developer.apple.com/app-store/marketing/guidelines/).
3. Uncomment the `apple-itunes-app` meta tag in `index.html` and add the app ID.
4. Remove the "Coming soon" notes (they disappear automatically once `APP_STORE_URL` is set).
