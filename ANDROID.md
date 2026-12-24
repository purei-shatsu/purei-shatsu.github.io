# The Android app

The apk is a Trusted Web Activity: a few hundred kilobytes of manifest that tells Chrome to open the published site with no url bar, using the same Chrome engine, the same cookies and the same IndexedDB as the tab would. Nothing of the reader is bundled inside it, so a `git push` that updates the site updates the app, and the apk only has to be rebuilt when something under `app/` changes.

## What the card chose

Sticky immersive: the status and nav bars go while reading, a swipe brings them back over the page and they leave again on their own. Orientation is unlocked, so the reflowed text re-lays out when the phone is turned. The back button walks the page's own history, and each panel pushes an entry (`src/input/useBackClose.ts`), so back closes the plan, the notes list or the note being written, and leaves the app only from the bare reader. The screen is held awake while a book is open and no panel is over it (`src/input/useWakeLock.ts`).

## Building it

```
cd app
./gradlew assembleRelease
```

The apk lands at `book-reader.apk` in the repo root as well as under `app/app/build/outputs/apk/release/`. It is signed with `~/.android/debug.keystore`, which is why it installs by sideload with no keystore of its own.

## The url bar, and why it would appear

Chrome only drops the url bar if the site vouches for the apk. `public/.well-known/assetlinks.json` carries the package name and the SHA-256 fingerprint of the signing key, and `app/app/src/main/res/values/strings.xml` carries the matching `asset_statements` pointing back at the origin. Both must agree, and the file must be served from the root of the origin, which is why the Pages repo is the user site. The fingerprint there is this machine's debug key:

```
keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android -keypass android
```

Regenerate the debug keystore and that fingerprint changes: the app still runs, but with Chrome's url bar over it until `assetlinks.json` is updated and the site republished. Verification is checked at install time and cached, so after fixing the file, reinstall the apk rather than only restarting it.
