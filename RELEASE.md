## New

- **Motion**: the app now animates: pages and windows coming in, a wrong answer shaking and a right one popping, a caret that slides along the text you type, a smooth change between light and dark, and more. Settings has three levels: **No motion**, **Reduced motion** (only the main things, and only fades) and **Full motion**. Until you choose, it follows your system's reduced-motion setting.
- **Automatic backup**: on desktop and Android, choose a folder and KanaType saves a full copy of your texts, cards and history there every 3 days, keeping the newest 5. It asks once there is something to lose, and a new install can restore the newest copy from that folder.
- **Restore from a backup**: in Settings, Privacy and your data, bring back your texts, cards and history from a file made with Export data. A copy of what you had is saved first.
- **Aggressive adaptive practice**: in Settings, Practice, choose **Aggressive** and a miss comes back almost at once, and keeps coming back until you get it right on the first try. Normal stays as it was.

## Changed

- **Privacy and your data** is laid out like Settings, with the same content: a summary at the top, a side navigation and numbered groups.
- **Android** no longer lets Google back up your KanaType data or copy it to a new phone. Use the new automatic backup or Export data instead; existing installs keep their data.
- **The Discord status is off by default**, so nothing about your practice leaves the app unless you switch it on. If you used it, turn it on again in Settings.
- **Settings**: the Practice group now shows on phones too.

## Fixes

- **Practice history** is kept on one database connection, so a save can no longer be split in two, which could rarely fail with "cannot commit".
- **AI assistants**: switching them off deletes the connection token and tells you when the app cannot listen, and the helper only hands the token to KanaType running as the same user.
- **Android updates** check the size and hash of the download as it arrives, and refuse anything that does not match.
