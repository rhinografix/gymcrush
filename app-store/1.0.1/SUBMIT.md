# Gym Crush 1.0.1 (build 18): submit to the App Store

Everything for the update is in this folder.

| File / folder | What it is |
|---|---|
| whats-new.txt | "What's New in This Version" text |
| promotional-text.txt | Optional Promotional Text (can change any time without review) |
| review-notes.txt | App Review Information > Notes |
| privacy-labels.md | App Privacy check: no changes needed |
| iphone-6.9in_1320x2868/ | 10 iPhone 6.9" screenshots (01–07 same as 1.0, 08–10 new) |
| iphone-6.3in_1206x2622/ | 10 iPhone 6.3" screenshots, same set |
| ipad-13in_2064x2752/ | 8 iPad 13" screenshots (01–06 same as 1.0, 07–08 new) |
| captures/, render_new.py | Source images and the script that made 08–10. Re-run: `python3 render_new.py` |

Apple Watch screenshots don't change; leave the 1.0 ones.

## Before you upload

1. **Push the website.** The privacy policy with the iCloud paragraph is committed in the gymcrush repo (commit daba631) but not pushed. It must be live at gymcrushtraining.com/privacy.html before review. While you're there, the FAQ still says the app is "in App Store review"; that's out of date.
2. **Test sync on two devices.** Install a debug build on your iPhone and iPad (both signed into the same iCloud), log a set on one and check it shows on the other within a minute. The Production CloudKit schema is already deployed.

## Upload the build

3. Open Xcode > Window > Organizer > Archives. Pick **GymBro 1.0.1 (18)** (dated Dec 11). Ignore the (17) archive: build 18 has a fix for the share card cutting off five-digit volumes ("13,1… lb").
4. Distribute App > App Store Connect > Upload. Keep the defaults (automatic signing, upload symbols). Wait for the "processing complete" email (10–30 min).

## Fill in the version in App Store Connect

5. App Store Connect > Apps > Gym Crush > the **+** next to iOS App in the sidebar > version **1.0.1**.
6. **What's New in This Version:** paste whats-new.txt.
7. **Promotional Text** (optional): paste promotional-text.txt.
8. **Screenshots:** in the 1.0.1 page, under Previews and Screenshots:
   - iPhone 6.9" Display: drag in 08-share, 09-widgets, 10-icloud from iphone-6.9in_1320x2868 (or delete all and drag in all 10 in order).
   - iPhone 6.5"/6.3" slot, if you filled one for 1.0: same from iphone-6.3in_1206x2622.
   - iPad 13" Display: add 07-share and 08-widgets from ipad-13in_2064x2752.
9. **Build:** in the Build section, click **+** and choose 1.0.1 (18). Answer the export compliance question "No" if it asks (the app already declares no non-exempt encryption).
10. **App Review Information > Notes:** paste review-notes.txt. Sign-in required: leave unchecked.
11. **App Privacy:** nothing to change (see privacy-labels.md).
12. **Version Release:** pick "Automatically release" or "Manually release" as you like.
13. **Add for Review**, then **Submit to App Review**.

## After it's live

- Widgets and iCloud only show for people on iOS 17 or later (the app's minimum already).
- The first launch on 1.0.1 asks existing users once whether to turn on iCloud backup; new installs get it on during onboarding.
