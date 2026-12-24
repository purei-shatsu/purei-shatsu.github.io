# Drive sync

Each device appends to its own log file in a `Book Reader` folder in Drive: `log-<deviceId>.ndjson`, one event per line, the same events the reader already keeps in IndexedDB. Drive replaces whole files, so no two devices ever write the same one. Merging is reading everyone else's log and folding every event in timestamp order, which is what the reader already does locally, so a device that has never synced behaves exactly as before. The PDF rides along: whoever opens it uploads the bytes once, under the same book id, and the other device downloads them when it sees a book it has no bytes for. Syncing happens on open, three seconds after anything changes, whenever the app comes back to the front, and once a minute while it is open. It shows nothing while it works; a failure puts a red `Sync failed` in the top bar, and clicking it tries again.

## Google setup, once

1. In the Google Cloud console, make a project and enable the **Google Drive API**.
2. Under **OAuth consent screen**, choose External, fill the app name and your email, add only the scope `.../auth/drive.file`, and then **Publish app** so it leaves testing mode. Testing mode would make you sign in again every seven days.
3. Under **Credentials**, create an **OAuth client ID** of type **Web application**. Authorized JavaScript origins: `http://localhost:5173` and `https://<your-github-user>.github.io`. No redirect URIs are needed.
4. Copy the client id into `.env.local` as `VITE_GOOGLE_CLIENT_ID=...` for the local run, and into the repository's **Settings → Secrets and variables → Actions → Variables** under the same name for the published build.

Nothing works before that client id exists: the **Drive** button goes straight to `Sync failed: no VITE_GOOGLE_CLIENT_ID in this build`, because the build is what carries it. Vite reads `.env.local` at startup, so restart `npm run dev` after writing the file, and keep the dev server on port 5173 exactly, since that is the origin Google was given.

## Publishing for the phone

Google rejects `http://192.168.x.x` as a sign-in origin, so the phone cannot sign in against the dev server on the PC; it loads the published build instead, which is also what lets it work with the PC off. Create the GitHub repo named `<your-github-user>.github.io` exactly, set **Settings → Pages → Source** to **GitHub Actions**, and push: the workflow builds and publishes `https://<your-github-user>.github.io/`. The repo has to be the user site rather than a project page because the Android app's verification file is only read from the root of the origin, which a project page at `/BookReader/` cannot serve; `build:pages` publishes at `/` to match.

## Testing it by hand

1. On the PC, open the reader, press **Drive**, and allow access. A `Book Reader` folder appears in your Drive with a `log-*.ndjson` in it and, once the current book has been opened, the PDF.
2. On the phone, open the published URL, press **Drive**, allow access with the same account. The book, the page you were on, the range, the calendar and the notes all arrive; the PDF downloads by itself.
3. Turn the PC's app off. Read a few pages on the phone, then open the PC again: it lands on the page the phone reached.
4. **The case that matters.** Close the app on the phone. On the PC, make a note. Now turn the PC's app off (close the window), and on the phone make a different note on another page. Open both. Each device shows both notes, and the Drive folder has two log files. Nothing has to be pressed for this; give it a few seconds.
5. Aeroplane mode on the phone: reading, notes, the calendar and the range all still work, and everything you did while offline shows up on the PC a few seconds after the phone is back online.

`npm run check` runs the merge itself without a Drive account, including the two-notes case and the one where the same note was edited on both devices.
