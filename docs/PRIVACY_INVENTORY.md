# Privacy inventory

What KanataType stores on the device and what it sends over the network, with the code that does it. The privacy wording in the app and the README must match this file, and `src/lib/privacyInventory.test.ts` fails when a new storage key appears in the code without an entry here.

There are no accounts, no analytics and no tracking.

## Stored on the device (`localStorage`)

| Key | Holds | Written by |
|---|---|---|
| `kanatype-progress-v1` | The adaptive practice model: per character, how well it is known, last-seen times and the wrong answers given | `src/lib/adaptive/storage.ts` |
| `kanatype-practice-selection` | JLPT level and scope for kanji practice | `src/lib/preferences.ts` |
| `kanatype-answer-settings` | Typing or multiple choice, and the number of choices | `src/lib/preferences.ts` |
| `kanatype-language` | The chosen language | `src/i18n/LanguageProvider.tsx` |
| `theme` | Light, dark or system | `next-themes` (`src/components/theme-provider.tsx`) |
| `kanatype-window-buttons` | Whether the desktop window buttons are shown | `src/lib/preferences.ts` |
| `kanatype-auto-update` | Whether the app checks for updates by itself (absent means yes) | `src/lib/preferences.ts` |
| `kanatype-keyboard-hints` | Whether hints about keyboard shortcuts are shown (absent means shown; never shown on touch screens) | `src/lib/preferences.ts` |
| `kanatype-kana-mode` | Whether hiragana and katakana are practised mixed or as pairs (absent means mixed) | `src/lib/preferences.ts` |
| `kanatype-zoom` | The desktop zoom level, 1 to 5 (absent means the normal size) | `src/lib/preferences.ts` |
| `kanatype-zoom-factors` | Development only: other zoom factors to try (ignored in production builds) | `src/lib/preferences.ts` |
| `kanatype-update-seen` | The last version whose update notice was shown | `src/lib/update/updater.ts` |
| `kanatype-update-preview` | Development only: fakes an update to preview the update screens (not in production builds) | `src/components/update/UpdateProvider.tsx` |

## Sent over the network

| What | When | To | Data sent | Code |
|---|---|---|---|---|
| Update check (desktop) | A few seconds after start-up, unless turned off in Settings, and when the user taps Check now | GitHub Releases (`latest.json`) | The request itself: IP address, app version and platform in the request | `src/lib/update/native.ts`, `src/components/update/UpdateProvider.tsx` |
| Update check (Android) | The same | GitHub Releases (`mobile.json`) | The same | `src/lib/update/android.ts` |
| Update download | Only after the user taps Update | GitHub Releases | The same | `src/lib/update/*` |
| Links | Only when the user opens one | The default browser | Nothing from the app | `src/lib/openExternal.ts` |

No learning data (answers, progress, settings) is part of any request. Nothing else is sent.
