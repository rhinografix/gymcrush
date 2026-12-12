# App Privacy labels for 1.0.1

**No changes needed.** Keep the answers you gave for 1.0.

Why iCloud doesn't change them: Apple counts data as "collected" only when it leaves the device in a way that you (the developer) or a partner can get at it. Gym Crush saves to the user's **private** CloudKit database in their own iCloud account. You can't read it, there is no Gym Crush server involved, and it isn't used for tracking. Apple's guidance says data that stays in the user's iCloud and that you can't access doesn't need to be declared.

The other new pieces don't change them either:
- **Send feedback** opens the Mail app with a draft the person chooses to send. That's the person emailing you, not the app collecting data.
- **Rating prompt** is Apple's own StoreKit sheet. The app gets nothing back.
- **Widgets** read a small summary the app writes on the device (App Group). Nothing leaves the phone.
- **Other wearables via Health** (heart rate, active energy) are read from HealthKit and stay on the device.

What stays declared (unchanged, opt-in telemetry only, not linked to identity, no tracking, purpose Analytics):
- Health & Fitness > Fitness (Watch motion data for improving rep detection)
- User Content > Other User Content (names of exercises people create)
- Identifiers > Device ID (a random install ID they can reset)

Privacy policy: the updated policy (iCloud paragraph, effective December 12, 2026) must be live at https://gymcrushtraining.com/privacy.html before you submit. That means pushing the website repo first.
