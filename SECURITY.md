# Security policy

## Supported versions

Only the **latest release** gets security fixes. The desktop (Windows installer, AppImage) and Android
apps update themselves from inside the app. `.deb`, `.rpm` and Nix installs show a notice instead.

## Reporting a vulnerability

Please **don't** open a public issue for a security problem.

Report it privately through
[GitHub's private vulnerability reporting](https://github.com/Rodrigo-Matuz/kanatype/security/advisories/new).

Please include:

- the KanaType version and platform (Windows, Linux package type, Android),
- what an attacker can do, and what they need first (local access, another user account on the same
  computer, a malicious file, a network position),
- steps to reproduce, or a proof of concept.

This is a project maintained by one person in their spare time. I will answer as soon as I can, but I can't promise a fixed time, and there is no bug bounty.

## What's in scope

- The KanaType app (desktop and Android) and its update channels: the Tauri updater feed `latest.json`, the
  Android feed `mobile.json`, and the signed release assets on GitHub Releases.
- The AI assistant connection (`kanatype --mcp` and the local socket). See
  [docs/MCP_THREAT_MODEL.md](docs/MCP_THREAT_MODEL.md).
- The local database and what the app stores. See [docs/PRIVACY_INVENTORY.md](docs/PRIVACY_INVENTORY.md).
- The GitHub Actions workflows in `.github/workflows/` (release signing, data updates).

## Out of scope

- The browser preview (`bun run dev`). It's a development and demo build, keeps data only in memory, and
  isn't distributed.
- Vulnerabilities in Discord, the AI assistant you connect, or the operating system, unless KanaType makes
  them worse.
- Builds you made yourself from modified sources.

## How releases are protected

- Desktop and Android updates are signed with a Minisign key (Tauri updater). The public key is embedded in
  `src-tauri/tauri.conf.json`, and the app refuses an update whose signature doesn't verify.
- On Android the app also checks the APK's size and SHA-256 against `mobile.json` before installing, and
  Android itself only accepts an update signed with the same certificate as the installed app.
- The content security policy (`src-tauri/tauri.conf.json`) allows no remote scripts or connections besides
  Tauri's IPC.
