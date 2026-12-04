# Install Driftpad as a real iPad app (Windows, no Mac)

Two parts: a free cloud Mac builds the app file (`Driftpad.ipa`), then **Sideloadly** on your PC
installs it on the iPad using your Apple ID. With a free Apple ID the app has to be re-installed
**every 7 days** (your notes stay; see part 3).

---

## Part 1 · Get the app file (about 15 minutes the first time)

1. **Make a GitHub account** at https://github.com/signup (free).
2. **Create a repository:** the **+** at the top right → *New repository* → name it `driftpad` →
   **Public** (unlimited free build minutes) or *Private* (about 20 builds a month free) →
   *Create repository*. Don't tick "Add a README".
3. **Put the code in it.** Either:
   - tell Claude the repository address and it will upload it for you (you sign in to GitHub once in a browser window), or
   - on the new repository page click **uploading an existing file**, then drag in everything inside
     `D:\claude\driftpad` **except** the `node_modules` and `www` folders (include the `.github` folder) → *Commit changes*.
4. Open the **Actions** tab. A run called **Build iPad app** starts by itself (press *Enable workflows* if GitHub asks).
   It takes about 10 minutes.
5. When it has a green tick, click it, scroll to **Artifacts** and download **Driftpad-ipa**.
   Unzip it: inside is `Driftpad.ipa`.

## Part 2 · Install it on the iPad (about 10 minutes)

1. Install **iTunes** and **iCloud for Windows** from apple.com, the versions downloaded from Apple's website,
   **not** the Microsoft Store versions. Sideloadly needs them to talk to the iPad.
2. Download and install **Sideloadly** from https://sideloadly.io
3. Connect the iPad with a USB cable. On the iPad tap **Trust** and enter your passcode.
4. Open Sideloadly:
   - drag `Driftpad.ipa` onto it,
   - pick your iPad in the device list,
   - type your Apple ID email,
   - press **Start**, then enter your Apple ID password and the 6-digit code if asked.
     (It's used to sign the app with Apple. If you'd rather not use your main account, make a free second Apple ID for this.)
5. On the iPad, turn on **Developer Mode**: *Settings → Privacy & Security → Developer Mode → On*.
   The iPad restarts; confirm **Turn On** afterwards.
6. Trust your own app: *Settings → General → VPN & Device Management* → tap your Apple ID under
   *Developer App* → **Trust**.
7. Open **Driftpad** from the home screen.

## Part 3 · Every 7 days

Apps signed with a free Apple ID stop opening after 7 days. Before that happens:
connect the iPad, open Sideloadly, drag in the same `Driftpad.ipa`, press **Start**.
It replaces the app in place and **your notes are kept**.
If you miss it, the app just won't open until you do this; nothing is deleted.

Free Apple IDs can have up to 3 sideloaded apps at a time.

## Updating to a newer Driftpad

When the code changes, upload the changed files (or let Claude push them). GitHub builds a new
`Driftpad.ipa` automatically. Install it the same way as Part 3, and your notes stay.

## Good to know

- Your notes live inside the app on the iPad and are included in your normal iPad/iCloud backup.
- **Deleting the app deletes its notes.** Back up important files with *Share → PDF* or *Driftpad file*.
- The web version (Safari → Add to Home Screen) is a separate copy with its own notes.
- Prefer an open-source installer? **AltStore** (altstore.io) does the same job and can refresh
  the app over Wi-Fi while AltServer runs on your PC.
