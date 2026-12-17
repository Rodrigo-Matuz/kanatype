# In-app updater plan

Status: **plan only, nothing implemented.** KanaType 1.3.0 has no updater plugin, no signing key, no update feed (`uploadUpdaterJson: false`), and the release publishes only a Windows `.msi` and a Linux `.deb`. `flake.nix` is bumped by hand after each release. Every existing install will have to update manually **once**, to the first release that contains the updater.

Reference design: [wallpaper-picker-ui `docs/in-app-updater.md`](https://github.com/Rodrigo-Matuz/wallpaper-picker-ui/blob/main/docs/in-app-updater.md). We reuse its rules: an update being available does not mean we may install it; nothing installs without consent; fail closed when the install kind is unknown. KanaType is simpler: it has no long-running work or unsaved drafts, only the debounced progress saver, which must be flushed before an install.

## Principles

1. **One silent check per launch**, a few seconds after start-up, no automatic retry. Offline or a bad feed means no notice and no error.
2. **Never download or install without a click** on a button that names the version ("Update to 1.5.0"). Dismissing the notice is not consent.
3. **Each install kind gets the channel its owner controls.** We only replace files we own (NSIS per-user install, AppImage, sideloaded APK). Package managers (apt, Nix) and stores (Google Play, App Store) do their own updates; we only tell the user.
4. **Verify before trusting.** Desktop payloads are Minisign-signed and checked by the updater plugin. The sideloaded APK is checked against our signature and its SHA-256, and Android also checks that it was signed with the same key as the installed app.
5. **Treat release notes as untrusted text**: render as plain text, no HTML, no links that run anything.
6. **Secrets live only in GitHub Actions secrets** and the owner's offline backup, never in the repo, logs or chat.
7. **The update logic is a pure TypeScript module** (`src/lib/update/`) with injected adapters (feed fetch, platform plugin, storage), like `src/lib/adaptive/`. The browser, desktop and mobile builds share it and tests can drive it.

## Install matrix

The app detects how it was installed with `getBundleType()` from `@tauri-apps/api/app` (Tauri ≥ 2.5; the bundler stamps the bundle type into the binary), plus two signals the bundle type cannot give:

- **Nix**: the flake repackages the `.deb`, so the stamp says `deb`. The flake's wrapper sets `KANATYPE_INSTALL_KIND=nix` (`gappsWrapperArgs`), and the executable path starting with `/nix/store/` is a fallback check.
- **Android installer**: `PackageManager.getInstallSourceInfo()` tells us whether Google Play (`com.android.vending`) installed the app or it was sideloaded.

| Install | Detected by | Update channel | What the app does |
| --- | --- | --- | --- |
| Windows, NSIS per-user install | bundle type `nsis` | `latest.json`, key `windows-x86_64-nsis` | Downloads and verifies, flushes progress, runs the installer in `passive` mode; Windows closes the app and the installer reopens it. |
| Windows, MSI (1.x installs) | bundle type `msi` | none | Notice with a link: install the new NSIS build once (uninstall the MSI first). Progress lives in the WebView2 profile keyed by the identifier `me.matuz.kanatype`, so it should carry over; **verify during acceptance**. |
| Linux AppImage | bundle type `appimage` | `latest.json`, key `linux-x86_64-appimage` | Downloads and verifies, replaces the AppImage file, relaunches (process plugin). Only if the AppImage file is writable; otherwise a notice. |
| Linux `.deb` installed with apt/dpkg | bundle type `deb`, not Nix | release metadata only | Notice: "KanaType 1.5.0 is available. Update through your package manager or download the new .deb." The updater plugin *can* install `.deb` through `pkexec dpkg -i`; we don't, because the package manager owns those files. |
| **Nix / NixOS / Home Manager** | `KANATYPE_INSTALL_KIND=nix` or `/nix/store/` path | release metadata only | Notice: "Run `nix flake update kanatype` and rebuild." Never writes to the Nix store. If the flake on `main` hasn't been bumped yet, the notice still shows: the user will get the new version once the CI flake bump lands (see the release pipeline below). |
| Android, sideloaded APK from GitHub | Android, installer is not Play | `mobile.json`, `android` entry | Downloads the APK into the app cache, checks its SHA-256 and Minisign signature, flushes progress, opens the system installer. Android always asks the user to confirm and refuses an APK signed with another key. The first time, the user must allow "install unknown apps" for KanaType. |
| Android, Google Play | installer `com.android.vending` | Play In-App Updates API (flexible flow) | Play downloads and installs; the app shows Play's own prompt. Needs a small Kotlin plugin. The Play build must **not** declare `REQUEST_INSTALL_PACKAGES` (Play restricts that permission), so the APK channel is a separate build flavour. |
| iOS (App Store / TestFlight) | iOS | `mobile.json` `ios` entry (or the App Store lookup API) | Notice with an "Open App Store" button. iOS apps cannot install themselves; the App Store does it. |
| Browser | not running in Tauri | none | Nothing. The browser build is development-only today; if it is ever hosted as a PWA, a service-worker "reload to update" prompt replaces this. |
| Development builds | `import.meta.env.DEV` / debug build | none | No checks. |

Unknown or contradictory signals (e.g. bundle type `deb` but running from a writable home directory) are treated as "notice only". The Tauri updater plugin itself is desktop-only (it does not support Android or iOS), so mobile goes through our own small adapter.

## Feeds

Both files are attached to each GitHub release. `https://github.com/Rodrigo-Matuz/kanatype/releases/latest/download/<file>` always points at the newest **published** release; drafts and pre-releases stay invisible.

- **`latest.json`**: the standard Tauri static feed for desktop: `version`, `notes`, `pub_date`, and `platforms` with `windows-x86_64-nsis` and `linux-x86_64-appimage`, each with a URL and the `.sig` content. It also has a generic `windows-x86_64` alias equal to the NSIS entry. The plugin validates every entry in the file, so mobile entries stay out of it.
- **`mobile.json`**: our own format, read by `src/lib/update/`:
  ```json
  {
    "version": "1.5.0",
    "notes": "…",
    "pub_date": "2027-01-10T12:00:00Z",
    "android": { "url": "…/kanatype_1.5.0_universal.apk", "sha256": "…", "signature": "…", "minSdk": 24 },
    "ios": { "appStoreUrl": "https://apps.apple.com/app/id…" }
  }
  ```
  The APK `signature` comes from `tauri signer sign` with the same Minisign key as desktop, and is checked in Rust with the `minisign-verify` crate against the public key already in `tauri.conf.json`.

The feeds are **generated in our own job** from the uploaded `.sig` files, not by tauri-action's `uploadUpdaterJson`. The two desktop builds run in parallel, and tauri-action's merging of `latest.json` races when two jobs write it at once. The reference app avoids that by building one platform at a time. Building the file once, after all builds, avoids it without slowing the release.

## User experience (decided)

1. **Check:** one silent check a few seconds after launch. If a newer version exists, a toast: "KanaType 1.5.0 is available", with a button that opens the reference page. Shown once per version (`kanatype-update-seen`).
2. **Reference page:** a "New update v1.5.0" banner with a **Check it out** button.
3. **Update card** (modal, same style as the reset-progress dialog):
   - **Header:** "New update v1.5.0".
   - **Body:** the release notes, rendered with a small Markdown subset: `#`/`##` headings, `-` lists, `**bold**`, `*italic*` and `` `code` ``. It is a tiny text-to-React parser with no HTML passthrough, links shown as text and a length cap, with tests.
   - **Footer:** what this install can do.
     - NSIS, AppImage or GitHub APK: "You can update here" and an **Update** button. Before installing, the app flushes progress, then downloads, verifies and installs.
     - Nix: "Update your flake to get this version" and a single **Copy command** button that copies `nix flake update kanatype`. Copying shows a short reminder toast, deliberately general because Nix users know their own setup: "Command copied. Run it in your flake's directory, then rebuild."
     - apt `.deb`: "Update through your package manager", and a button that copies the release page link.
4. Failures (offline, bad signature, install cancelled) show inside the card. Nothing is retried automatically. All strings are in `en` and `pt-BR`, and touch targets are ≥44 px.

## Signing and secrets

| Secret (GitHub Actions) | Used for | If lost |
| --- | --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Signing desktop payloads and the APK for the updater | Installed apps reject every future update; everyone must reinstall manually. |
| `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | Signing the APK (Android's own signature) | Android refuses the update; users must uninstall, which **deletes their progress**. |
| Play upload key / App Store Connect API key | Store uploads, if those channels are chosen | Recoverable through the stores. |

The owner generates the Tauri key once (`bunx tauri signer generate -w ~/.tauri/kanatype.key`). Only the **public** key goes into `tauri.conf.json`. Both private keys are backed up offline before the first signed release. Minisign signing is separate from Windows Authenticode: it does not remove SmartScreen warnings.

## Release pipeline (GitHub Actions)

Triggered by pushing a `v*` tag, as today. New or changed jobs are marked *new*/*changed*.

1. **verify**: tag, `package.json`, `tauri.conf.json`, `Cargo.toml` and `RELEASE.md` versions agree; lint, translations, tests, build. *Changed*: also checks `flake.nix` still parses and its hash line has the expected format.
2. **draft**: creates the draft release with `RELEASE.md` as notes.
3. **build** (parallel matrix). Each job uploads its assets and `.sig` files to the draft:
   - Windows `nsis` (*changed*, was `msi`);
   - Linux `deb` and `appimage` (*changed*). This job also reports the `.deb`'s SRI hash as an output;
   - *new*, after the mobile conversion: Android APK for GitHub, and an AAB for Play if chosen;
   - *new*, after the mobile conversion: iOS on a macOS runner if chosen.
4. *new* **feeds**: downloads the `.sig` assets and writes `latest.json` and `mobile.json`. Before uploading, it checks that every signature verifies against the committed public key and that every URL points at this tag. It fails rather than publishing a partial feed.
5. **publish** (*changed*): requires every expected asset including both feeds, then publishes. From this moment, installed apps see the update.
6. *new* **flake**, after publish. Nix users must not get a version whose `.deb` isn't public yet: unauthenticated `fetchurl` gets 404 for draft assets.
   1. Download the **public** `.deb` and compute its SRI hash. It must equal the hash from the build job.
   2. Update `version` and `hash` in `flake.nix`.
   3. Run `nix build .#default` and `nix flake check` (via `cachix/install-nix-action`). This proves the pinned URL and hash work.
   4. Commit `chore(flake): bump to vX.Y.Z` to `main` as `github-actions[bot]`. If `main` is protected, open a PR instead.

   The tagged commit itself still pins the previous version; `github:Rodrigo-Matuz/kanatype` (main) gets the new one.
7. *new* `bun run version X.Y.Z` script: updates the four version files (and `Cargo.lock`) in one commit before tagging. Android `versionCode` is derived from the semver by Tauri.

A tag push is still the only release trigger, and releases still need the owner's explicit approval.

## Batches (each its own tested commits)

1. **Release plumbing** (no UI):
   - signing key (owner action), public key, `createUpdaterArtifacts`, NSIS per-user, AppImage;
   - the feeds job and its script with unit tests on fixture `.sig` files;
   - the flake job, and the version script.

   Released as the bootstrap version that 1.x users install by hand.
2. **Install-kind detection**: a Rust `install_kind` command (bundle type, Nix env and path, AppImage writability), the flake wrapper variable, and unit tests for every row of the matrix.
3. **Desktop updater**: the `src/lib/update/` state machine (idle → checking → available → downloading → ready → installing, plus failures) with fake adapters in tests. Then the updater and process plugins with minimal capabilities (`updater:allow-check`, `allow-download`, `allow-install`; `process:allow-restart`). Then the UI and translations.
4. **Notice-only paths**: apt, Nix, MSI migration, unwritable AppImage.
5. **Mobile**, after the mobile conversion:
   - the Android sideload adapter (download, verify, install intent; reviewing or vendoring [`tauri-plugin-android-installer`](https://github.com/iMalFect/tauri-plugin-android-installer) is an option, but it is new and AI-written, so review it first);
   - the Play flavour with In-App Updates;
   - the iOS notice.
6. **Acceptance on real installs**:
   - Windows VM: NSIS N → N+1 through the button, progress kept;
   - Linux: AppImage replace and relaunch;
   - Nix: flake bump and `nixos-rebuild`;
   - Android device: APK N → N+1 keeps progress, and a wrong-key APK is rejected.

   Signatures and green CI are not this acceptance.

## Decisions (owner, 2026-12-04)

| Question | Decision |
| --- | --- |
| Windows installer | **Drop MSI; ship NSIS `*-setup.exe` (per-user) only.** 1.x MSI users install the NSIS build once (uninstall the MSI first). |
| AppImage | **Ship it**; it is the Linux in-app-update format. `.deb` stays for apt and the Nix flake. |
| `.deb` and Nix | **Notice only**, through the update card above. No `pkexec`, and no writes to the Nix store. |
| Android | **GitHub APK only, from 1.5.0** (sideload channel), **`arm64-v8a` only**; other ABIs on request. Google Play is planned if there is demand (README asks users to say so); it would need a second build flavour without `REQUEST_INSTALL_PACKAGES`. |
| iOS | **Not supported for now.** It is planned if there is demand (README asks for interest or contributors). |
| Release flow and flake bump | See below. |

**Release notes and titles:**

- **`RELEASE.md` at the repo root holds the notes for the *next* release.** Every change that users would notice adds its line there in the same commit, so the notes are ready at release time without going back through the commits.
  - Sections: `## New`, `## Changed` (only for behaviour users must know about, e.g. removed options) and `## Fixes` (fixes and improvements). Use only the sections a release needs; CI requires at least one and rejects unknown ones.
  - One short line per item, about what was added or fixed. No headings with the version, no install instructions, no internal details (tests, CI, refactors).
  - The in-app update card renders this same Markdown.
- **The release title is the version only** (`1.5.0`, no app name or `v`).
- **Retitle every published release to match**, as a one-off owner action: `gh release edit v1.3.0 --title 1.3.0`, and the same for `v1.2.0` and `v1.1.0` (and `1.0.0` if it has a release). Bodies of old releases stay as they are.

**Release flow** (developer-driven; CI never publishes):

1. The developer runs `bun run version X.Y.Z`, commits, tags `vX.Y.Z` and pushes.
2. CI verifies:
   - versions agree;
   - `RELEASE.md` has at least one of `## New`, `## Changed`, `## Fixes`, and no other sections;
   - lint, tests and build pass.
3. CI creates a **draft** titled `X.Y.Z` with `RELEASE.md` as its body, builds every target in parallel and generates the feeds. Assets are checked, but the release stays a draft.
4. The developer reviews or edits the notes on the draft and publishes it.
5. A workflow on `release: published`:
   - copies the published notes into `latest.json` and `mobile.json` and re-uploads them. The signatures cover the payloads, not the notes, so they stay valid;
   - bumps `flake.nix`: it hashes the **public** `.deb`, checks the hash against the build output, and runs `nix build .#default`;
   - resets `RELEASE.md` to an empty template;
   - commits `chore(release): vX.Y.Z flake bump and notes reset` **directly to `main`** as the bot.

   Publishing is the human approval, and the commit is guarded by the hash check and `nix build`, so a PR would add a step without adding a check. If the job fails, the flake simply stays on the previous version and the job can be re-run.

The release pipeline section above still describes the jobs; where it differs, this section wins (e.g. CI no longer publishes).

## Android implementation plan (1.5.0)

Decisions: GitHub APK only, `arm64-v8a` only, portrait, Android 7+ (minSdk 24), name "KanaType", desktop icon. Other ABIs, Google Play and iOS only on demand.

**Done**
- Toolchain on the dev PC (see the `kanatype` skill), Android project in `src-tauri/gen/android`, desktop/mobile capability split, a debug arm64 APK builds locally (commit `fd21527`).
- Signing: release keystore (JKS, alias `kanatype`, cert SHA-256 `92:1A:5E:0B:95:BA:28:A8:4A:C5:A6:91:25:5E:66:36:DA:2F:0F:25:7B:F2:00:3A:82:71:CC:1D:3C:8E:12:FF`), backed up by the owner. Secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEY_ALIAS`, `ANDROID_KEYSTORE_PASSWORD` (also the key password).

**Step 2: signed APK in CI**
- Gradle `signingConfigs.release` in `app/build.gradle.kts`, read from a git-ignored `keystore.properties` (or environment variables). It falls back to unsigned when they are absent, so local builds keep working.
- `release.yml`: a third parallel build job on ubuntu with JDK 21 (`actions/setup-java`), `android-actions/setup-android`, NDK 29, the Rust `aarch64-linux-android` target and the shared Rust cache. It decodes the keystore, runs `bun tauri android build --apk --target aarch64`, renames the APK to `KanaType_<version>_arm64.apk`, verifies it with `apksigner verify --print-certs` against the fingerprint above, and uploads it to the draft.
- `ci.yml` warm-cache: add the Android target so tags reuse it.
- The `ready` job requires the `.apk` and the `.rpm`.

**Step 3: install detection and `mobile.json`**
- `install_kind` on Android returns `android-apk`, or `android-store` if the installer package is a store (`getInstallSourceInfo`). Store installs get a notice only.
- `scripts/release.ts feed` also writes `mobile.json` with `version`, `notes`, `pub_date` and `android: { url, sha256, size, signature }`. The `signature` is `tauri signer sign` over the APK, done in the Android build job with the updater key.
- `mobile.json` and `latest.json` are written once, from RELEASE.md, while the release is a draft; published releases are immutable, so they cannot be refreshed afterwards (notes edited on the release page do not reach the in-app notes).

**Step 4: Android update flow**
- Rust commands (mobile only) in `src-tauri/src/android_update.rs`:
  - `check_mobile_update` fetches `mobile.json` through reqwest, since GitHub's assets don't allow browser CORS;
  - `download_mobile_update` streams the APK to the app cache with progress events, then checks the size, SHA-256 and the Minisign signature against the configured updater pubkey (`minisign-verify` crate).
- A small Kotlin plugin, either reviewed from `tauri-plugin-android-installer` or our own:
  - `canInstall()`;
  - `requestInstallPermission()` (opens "Install unknown apps" for KanaType);
  - `install(path)` (a FileProvider URI and an `ACTION_VIEW` intent).
  - `REQUEST_INSTALL_PACKAGES` goes in the manifest.
- `src/lib/update/android.ts`: an `UpdateAdapter` built on those commands.
  - The first time, a short explanation is shown before the permission screen.
  - The flow ends at "installer opened": Android asks the user to confirm and restarts into the new version.
- UI: the existing update card. Its footer shows the permission step, then "Update to vX.Y.Z" with progress.
- Tests: adapter state tests with fakes, Rust tests for the verification (bad hash, bad signature, wrong size).

**Step 5: acceptance and release**
- Emulator: install the Android emulator and an x86_64 image, about 1.5 GB (tell the owner first). Build an x86_64 debug APK and check the layout, portrait lock, practice and the update card.
- Real phone, `1.5.0-test`-style flow: install an APK built from the previous commit, then update to the next through the app. Check that progress survives and that an APK signed with another key is refused.
- `RELEASE.md`: add Android (arm64 APK, in-app updates) and the `.rpm`, then `bun run version 1.5.0`, tag and publish. 1.4.1 is skipped.

## Sources

- Tauri updater plugin (signing, static feed, Windows install modes): <https://v2.tauri.app/plugin/updater/>. The plugin README lists Android and iOS as unsupported.
- Updater changelog: `.deb`/`.rpm`/MSI support (2.10.0), `install` verifies bytes before installing (2.14): <https://v2.tauri.app/release/updater/all-versions/>
- `getBundleType()`: <https://v2.tauri.app/reference/javascript/api/namespaceapp>
- Process plugin (relaunch): <https://v2.tauri.app/plugin/process/>
- Google Play In-App Updates: <https://developer.android.com/guide/playcore/in-app-updates>
- Play policy on `REQUEST_INSTALL_PACKAGES`: <https://support.google.com/googleplay/android-developer/answer/12085295>
- Wallpaper Picker UI updater guide and release workflow (flake bump step): <https://github.com/Rodrigo-Matuz/wallpaper-picker-ui>
