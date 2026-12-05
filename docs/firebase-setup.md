# Firebase setup for Dices with Friends (Phase 2)

For the owner of the Firebase project. About 20 minutes, no payment card, nothing to install (the command-line part at the end is optional).
Facts marked ✔ were read from Firebase's own documentation on 2026-12-05. Button names in the consoles can change slightly; the meaning stays the same.

## 0. Before you start
- Use a Google account you will keep. It becomes the **owner** of the project (owners can add other owners later in Project settings > Users and permissions).
- Stay on the free **Spark** plan. ✔ Spark needs no payment method. **If any step asks you to upgrade to Blaze or add a card, stop and tell me.**
- Decide the **database location** now: it **cannot be changed after the database is created** ✔. Recommended: **`europe-west3` (Frankfurt)**, close to Czechia. Alternative: multi-region `eur3` (Belgium and Netherlands) for higher availability.
- Google Analytics is **not** used (the app has no analytics): switch it off when asked.

## 1. Create the project
1. Open <https://console.firebase.google.com> and sign in.
2. **Create a project** (or "Add project") and name it `dices-with-friends`. Google adds a suffix and shows the **project ID** (for example `dices-with-friends-a1b2c`). **Write it down**; it cannot be changed later.
3. When asked about **Google Analytics**, turn it **off**. Click **Create project**, then **Continue**.
4. Check the plan: **Project settings** (gear icon) > **Usage and billing** should show **Spark (no-cost)**.

## 2. Create the Firestore database
1. In the left menu open **Build > Firestore** (in newer consoles: **Databases & Storage > Firestore**) ✔.
2. Click **Create database**.
3. Choose the **Standard edition** if asked, in **Native mode**, not "MongoDB compatibility".
4. Choose the **location** you decided on (see section 0). Click **Next**.
5. Starting rules: choose **Production mode** (everything denied until we publish our rules). ✔ The console offers "test mode" and "production mode"; do not use test mode, it opens the database to everyone.
6. Click **Create**. It takes about a minute.

## 3. Publish the security rules
1. In **Firestore**, open the **Rules** tab.
2. Delete what is there and paste the whole content of `firebase/firestore.rules` from the repository (open the file on GitHub, click "Raw", select all, copy).
3. Click **Publish**. ✔ Rules take up to a minute to apply to new requests.
4. These are draft rules. I will test them with the first spike and send a corrected file if needed; publishing the final version works the same way.

## 4. Get the two values the app needs
1. **Project settings** (gear) > **General** > **Your apps** > click the **Web** icon (`</>`).
2. App nickname: `Dices with Friends`. **Do not** tick "Also set up Firebase Hosting" now (see section 7). Click **Register app**.
3. The screen shows a `firebaseConfig` block. Copy these two lines:
   - `apiKey: "AIza..."`
   - `projectId: "dices-with-friends-a1b2c"`
   You can ignore the rest and close the dialog. ✔ These values are **public by design**: they identify the project; protection comes from the security rules, not from hiding the key.

## 5. Restrict the API key (recommended, 5 minutes)
This keeps other websites from using your quota.
1. Open <https://console.cloud.google.com/apis/credentials> with the same Google account and select the project at the top.
2. Open the key named **"Browser key (auto created by Firebase)"** ✔ (it is already limited to Firebase-related APIs).
3. Under **Application restrictions** choose **Websites** and add these referrers:
   - `https://josefjukldev.github.io/*` (the GitHub Pages address of the app; add your own address instead if you host elsewhere)
   - `http://localhost:*` (only if you want to develop locally)
4. Under **API restrictions** keep **Restrict key** with the Firebase APIs, and make sure **Cloud Firestore API** is in the list. Click **Save**. Changes can take a few minutes.
5. Do not use this key for any other Google service.

## 6. What to send me
| Send (safe, public values) | Never send |
|---|---|
| `projectId` | Service account files (`*.json` with a private key) |
| `apiKey` (the `AIza...` value) | Passwords, login codes, Firebase CLI tokens |
| The location you chose | Anything from the Billing section |
| The address where the app runs (for the referrer list) | |

I then run the spike: create, list and read encrypted test documents from the real app address, test the rules and see what happens near the free daily limits.

## 7. Optional: host the app on Firebase too (stable address)
This would end the "different address, different archive" problem because everyone opens the same address `https://<project-id>.web.app`.
- ✔ Firebase **Hosting** on Spark: 10 GB storage and 360 MB/day data transfer, custom domain and SSL included. The app is about 0.5 MB, so this is plenty. Do **not** use "App Hosting" (a different product that needs a billing account ✔).
- Needs a computer with Node.js (not required for the sections above):
  1. `npm install -g firebase-tools`, then `firebase login`.
  2. In the project folder: `firebase init hosting`; choose your project; **public directory: `dist`**; single-page app rewrite: **No** (the app uses `#/` routes); do not overwrite `index.html`.
  3. `npm run build`, then `firebase deploy --only hosting`.
- If you do this, add the new address to the key's allowed referrers (section 5) and tell me; the existing GitHub Pages address can stay as a second copy.

## 8. Optional: deploy rules from the repository with the CLI
`firebase use <project-id>`, then `firebase deploy --only firestore:rules`. ✔ Rules deployed with the CLI **overwrite** whatever is in the console, so use one method consistently (the repository file is the source of truth once we start building).

## 9. Day-to-day
- **Usage**: Firestore > **Usage** tab shows reads, writes and storage against the free quota (20K writes/day, 50K reads/day, 1 GiB stored ✔).
- **If the daily limit is hit**: on Spark the requests fail until the quota resets; nothing is billed. The app keeps working offline and Phase 1 sharing still works.
- **Removing data**: documents cannot be deleted by the app (create-only rules). The owner deletes data in the console (Firestore > Data) if ever needed. Automatic clean-up with TTL policies exists ✔ (deletes within about 24 hours after the expiry time); whether it is available on the free plan is checked in the spike.
- **If the invite link of a group leaks**: nothing to do in Firebase; the app creates a new group (new id and key).

## 10. Checklist
- [ ] Project created, ID written down, Analytics off, plan shows Spark
- [ ] Firestore created in Standard edition, Native mode, chosen location, production mode
- [ ] Rules from `firebase/firestore.rules` published
- [ ] Web app registered; `apiKey` and `projectId` copied
- [ ] Key restricted to the app address and the Firebase APIs (including Cloud Firestore API)
- [ ] `projectId`, `apiKey`, location and app address sent to the developer
