//! Discord Rich Presence: a status line in the user's Discord profile ("Practising kana · Typing"),
//! only while the user has switched it on. Desktop only.
//!
//! The web side builds the payload (`src/lib/discord/payload.ts`, which holds the privacy
//! allow-list) and this module only re-checks the limits and delivers it. A worker thread owns the
//! connection to the local Discord app, so a missing, closed or frozen Discord can never slow or
//! break the app: every failure is swallowed and retried later with a growing delay.
//!
//! The state machine (`Presence`) takes the time as a number and the connection as a trait, so its
//! rules (one update per 15 s, reconnecting, clearing) are tested with a fake client and clock.

use serde::Deserialize;

/// The Discord application's ID. Public, not a secret.
#[cfg(desktop)]
const APPLICATION_ID: &str = "1581082088646512662";
/// Discord limits how often a status may change; later changes are folded into one.
const MIN_INTERVAL_MS: u64 = 15_000;
/// Wait before the first reconnect after a failure, in ms; doubled after each further failure.
const FIRST_BACKOFF_MS: u64 = 15_000;
/// The longest wait between reconnect attempts, in ms (5 minutes).
const MAX_BACKOFF_MS: u64 = 300_000;
/// Longest free text (details, state, image captions) in UTF-8 bytes.
const TEXT_LIMIT_BYTES: usize = 128;
/// Longest image key in bytes.
const KEY_LIMIT_BYTES: usize = 32;
/// Longest button label, in characters (not bytes).
const LABEL_LIMIT_CHARS: usize = 32;
/// Longest button URL in bytes.
const URL_LIMIT_BYTES: usize = 512;

/// The status's one button, as the page sends it. Only `https://` links survive `sanitised`.
#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ButtonPayload {
    pub label: String,
    pub url: String,
}

/// The status as the page sends it (camelCase JSON, built in `src/lib/discord/payload.ts`). Pass it
/// through `sanitised` before using it.
#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityPayload {
    pub details: String,
    #[serde(default)]
    pub state: Option<String>,
    pub large_image: String,
    #[serde(default)]
    pub large_text: Option<String>,
    #[serde(default)]
    pub small_image: Option<String>,
    #[serde(default)]
    pub small_text: Option<String>,
    /// When the activity started, in milliseconds since 1970.
    #[serde(default)]
    pub start_ms: Option<i64>,
    #[serde(default)]
    pub button: Option<ButtonPayload>,
}

/// At most `limit` bytes, never cutting a character in half.
fn truncate_bytes(text: &str, limit: usize) -> String {
    if text.len() <= limit {
        return text.to_string();
    }
    let mut end = limit;
    while !text.is_char_boundary(end) {
        end -= 1;
    }
    text[..end].to_string()
}

/// An image key Discord accepts: short, lowercase letters, digits and underscores.
fn valid_key(key: &str) -> bool {
    !key.is_empty()
        && key.len() <= KEY_LIMIT_BYTES
        && key
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_')
}

impl ActivityPayload {
    /// The payload cut down to Discord's limits. Text Discord would reject is shortened or
    /// dropped here, so a bad value from the page can never make an update fail.
    pub fn sanitised(self) -> ActivityPayload {
        let text = |value: String| {
            let cut = truncate_bytes(value.trim(), TEXT_LIMIT_BYTES);
            // Discord rejects text shorter than 2 characters.
            (cut.chars().count() >= 2).then_some(cut)
        };
        ActivityPayload {
            details: text(self.details).unwrap_or_else(|| "KanaType".to_string()),
            state: self.state.and_then(text),
            large_image: if valid_key(&self.large_image) {
                self.large_image
            } else {
                "logo".to_string()
            },
            large_text: self.large_text.and_then(text),
            small_image: self.small_image.filter(|key| valid_key(key)),
            small_text: self.small_text.and_then(text),
            start_ms: self.start_ms.filter(|ms| *ms > 0),
            button: self.button.and_then(|button| {
                let label: String = button.label.chars().take(LABEL_LIMIT_CHARS).collect();
                (!label.trim().is_empty()
                    && button.url.starts_with("https://")
                    && button.url.len() <= URL_LIMIT_BYTES)
                    .then_some(ButtonPayload {
                        label,
                        url: button.url,
                    })
            }),
        }
    }
}

/// The connection to Discord, so the state machine can be tested without it.
pub trait Client {
    /// Opens the connection to Discord; `Err` carries the reason, e.g. Discord is not running.
    fn connect(&mut self) -> Result<(), String>;
    /// Shows `activity`, replacing the previous one. `Err` when the connection is gone.
    fn set(&mut self, activity: &ActivityPayload) -> Result<(), String>;
    /// Removes the status. `Err` when the connection is gone.
    fn clear(&mut self) -> Result<(), String>;
    /// Drops the connection. Cannot fail; harmless when already closed.
    fn close(&mut self);
}

/// What the user wants shown, and what Discord has been told. `step` brings the two together.
pub struct Presence<C: Client> {
    client: C,
    enabled: bool,
    desired: Option<ActivityPayload>,
    /// What Discord holds since the last connection: `None` = nothing sent yet.
    sent: Option<Option<ActivityPayload>>,
    connected: bool,
    last_sent: Option<u64>,
    next_connect: u64,
    backoff: u64,
}

impl<C: Client> Presence<C> {
    /// A presence that is switched off and wants nothing shown. It may connect as soon as it is
    /// enabled.
    pub fn new(client: C) -> Self {
        Presence {
            client,
            enabled: false,
            desired: None,
            sent: None,
            connected: false,
            last_sent: None,
            next_connect: 0,
            backoff: FIRST_BACKOFF_MS,
        }
    }

    /// Switches the status on or off; the effect comes at the next `step`. Turning it on resets the
    /// reconnect delay so the first attempt is immediate; turning it off makes `step` clear and
    /// close.
    pub fn enable(&mut self, on: bool) {
        if on && !self.enabled {
            // Try at once; only failures are spaced out.
            self.next_connect = 0;
            self.backoff = FIRST_BACKOFF_MS;
        }
        self.enabled = on;
    }

    /// The latest wanted status; `None` clears it. Earlier unsent ones are simply replaced.
    pub fn update(&mut self, activity: Option<ActivityPayload>) {
        self.desired = activity.map(ActivityPayload::sanitised);
    }

    /// Drops the connection after a failure and returns when to try again. The delay doubles each
    /// time up to `MAX_BACKOFF_MS`. What Discord holds is forgotten, so the status is sent again
    /// afterwards.
    fn lost(&mut self, now: u64) -> Option<u64> {
        self.client.close();
        self.connected = false;
        self.sent = None;
        self.next_connect = now + self.backoff;
        self.backoff = (self.backoff * 2).min(MAX_BACKOFF_MS);
        Some(self.next_connect)
    }

    /// Does whatever is due at time `now` (milliseconds on any steady clock) and returns when to
    /// look again, or `None` when there is nothing to wait for.
    pub fn step(&mut self, now: u64) -> Option<u64> {
        if !self.enabled {
            if self.connected {
                let _ = self.client.clear();
                self.client.close();
                self.connected = false;
            }
            self.sent = None;
            self.last_sent = None;
            return None;
        }
        if !self.connected {
            if now < self.next_connect {
                return Some(self.next_connect);
            }
            if self.client.connect().is_err() {
                return self.lost(now);
            }
            self.connected = true;
            self.backoff = FIRST_BACKOFF_MS;
            self.sent = None;
        }
        let in_sync = match &self.sent {
            Some(sent) => *sent == self.desired,
            None => self.desired.is_none(),
        };
        if in_sync {
            return None;
        }
        if let Some(last) = self.last_sent {
            if now < last + MIN_INTERVAL_MS {
                return Some(last + MIN_INTERVAL_MS);
            }
        }
        let result = match &self.desired {
            Some(activity) => self.client.set(activity),
            None => self.client.clear(),
        };
        match result {
            Ok(()) => {
                self.sent = Some(self.desired.clone());
                self.last_sent = Some(now);
                None
            }
            Err(_) => self.lost(now),
        }
    }

    /// Clears the status and closes the connection, for when the app is quitting.
    pub fn shutdown(&mut self) {
        self.enabled = false;
        self.step(0);
    }
}

/// The thread that owns the real Discord connection, and the handle that talks to it.
#[cfg(desktop)]
mod worker {
    use super::*;
    use discord_rich_presence::activity::{Activity, Assets, Button, Timestamps};
    use discord_rich_presence::{DiscordIpc, DiscordIpcClient};
    use std::sync::mpsc::{self, RecvTimeoutError, Sender};
    use std::sync::Mutex;
    use std::thread;
    use std::time::{Duration, Instant};

    /// The real connection to the Discord app on this computer.
    struct IpcClient(Option<DiscordIpcClient>);

    impl Client for IpcClient {
        /// Makes a new IPC client for `APPLICATION_ID` and connects it, replacing any earlier one.
        fn connect(&mut self) -> Result<(), String> {
            let mut client = DiscordIpcClient::new(APPLICATION_ID);
            client.connect().map_err(|e| e.to_string())?;
            self.0 = Some(client);
            Ok(())
        }

        /// Sends `a` as the Rich Presence activity. `Err("not connected")` before `connect`
        /// succeeds.
        fn set(&mut self, a: &ActivityPayload) -> Result<(), String> {
            let client = self.0.as_mut().ok_or("not connected")?;
            let mut assets = Assets::new().large_image(a.large_image.as_str());
            if let Some(text) = &a.large_text {
                assets = assets.large_text(text.as_str());
            }
            if let Some(key) = &a.small_image {
                assets = assets.small_image(key.as_str());
            }
            if let Some(text) = &a.small_text {
                assets = assets.small_text(text.as_str());
            }
            let mut activity = Activity::new().details(a.details.as_str()).assets(assets);
            if let Some(state) = &a.state {
                activity = activity.state(state.as_str());
            }
            if let Some(start) = a.start_ms {
                activity = activity.timestamps(Timestamps::new().start(start));
            }
            if let Some(button) = &a.button {
                activity = activity.buttons(vec![Button::new(
                    button.label.as_str(),
                    button.url.as_str(),
                )]);
            }
            client.set_activity(activity).map_err(|e| e.to_string())
        }

        /// Clears the activity. `Err("not connected")` before `connect` succeeds.
        fn clear(&mut self) -> Result<(), String> {
            let client = self.0.as_mut().ok_or("not connected")?;
            client.clear_activity().map_err(|e| e.to_string())
        }

        /// Closes the IPC connection and forgets it; errors from closing are ignored.
        fn close(&mut self) {
            if let Some(mut client) = self.0.take() {
                let _ = client.close();
            }
        }
    }

    /// What the commands ask the worker thread to do.
    enum Message {
        Enable(bool),
        Update(Option<Box<ActivityPayload>>),
        Shutdown,
    }

    /// A started worker: the way to send it messages, and a signal that fires when it has finished.
    struct Running {
        tx: Sender<Message>,
        done: mpsc::Receiver<()>,
    }

    /// The worker thread, started the first time Discord status is used.
    #[derive(Default)]
    pub struct DiscordHandle(Mutex<Option<Running>>);

    /// Starts the worker thread. It sleeps until a message arrives or the time `Presence::step`
    /// asked for, and on `Shutdown` (or when every sender is gone) clears the status, signals
    /// `done` and exits.
    fn spawn() -> Running {
        let (tx, rx) = mpsc::channel::<Message>();
        let (done_tx, done) = mpsc::channel::<()>();
        thread::spawn(move || {
            let started = Instant::now();
            let elapsed = || started.elapsed().as_millis() as u64;
            let mut presence = Presence::new(IpcClient(None));
            let mut wake: Option<u64> = None;
            loop {
                let received = match wake {
                    Some(at) => {
                        rx.recv_timeout(Duration::from_millis(at.saturating_sub(elapsed())))
                    }
                    None => rx.recv().map_err(|_| RecvTimeoutError::Disconnected),
                };
                match received {
                    Ok(Message::Enable(on)) => presence.enable(on),
                    Ok(Message::Update(activity)) => presence.update(activity.map(|boxed| *boxed)),
                    Ok(Message::Shutdown) | Err(RecvTimeoutError::Disconnected) => {
                        presence.shutdown();
                        let _ = done_tx.send(());
                        return;
                    }
                    Err(RecvTimeoutError::Timeout) => {}
                }
                wake = presence.step(elapsed());
            }
        });
        Running { tx, done }
    }

    impl DiscordHandle {
        /// Queues an enable/disable for the worker, starting it if needed. Does not wait for
        /// Discord.
        pub(super) fn send_enable(&self, on: bool) {
            self.send(Message::Enable(on));
        }

        /// Queues a new wanted status (`None` clears it) for the worker, starting it if needed.
        /// Does not wait.
        pub(super) fn send_update(&self, activity: Option<ActivityPayload>) {
            self.send(Message::Update(activity.map(Box::new)));
        }

        /// Sends to the worker, starting it on first use. Does nothing if the lock is poisoned or
        /// the worker has already stopped.
        fn send(&self, message: Message) {
            let Ok(mut guard) = self.0.lock() else { return };
            let running = guard.get_or_insert_with(spawn);
            let _ = running.tx.send(message);
        }

        /// Clears the status and stops the worker, waiting briefly so quitting stays quick.
        pub fn shutdown(&self) {
            let Ok(mut guard) = self.0.lock() else { return };
            if let Some(running) = guard.take() {
                let _ = running.tx.send(Message::Shutdown);
                let _ = running.done.recv_timeout(Duration::from_millis(1500));
            }
        }
    }
}

#[cfg(desktop)]
pub use worker::DiscordHandle;

// The commands live here, not in `worker`: Tauri's command macro does not survive a re-export.
/// Switches the Discord status on or off. Desktop only; returns at once and never fails, because
/// the worker thread does the connecting (started on first call) and turning it off clears the
/// status.
#[cfg(desktop)]
#[tauri::command]
pub fn discord_set_enabled(state: tauri::State<DiscordHandle>, enabled: bool) {
    state.send_enable(enabled);
}

/// Sets the status to show, or clears it with `None`. Desktop only; returns at once and never
/// fails. The payload is cut to Discord's limits, shown only while enabled, and sent at most every
/// 15 s.
#[cfg(desktop)]
#[tauri::command]
pub fn discord_update(state: tauri::State<DiscordHandle>, payload: Option<ActivityPayload>) {
    state.send_update(payload);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Default)]
    struct Fake {
        /// Connecting fails while this is true.
        down: bool,
        /// The next `set` fails once.
        fail_set: bool,
        log: Vec<String>,
    }

    impl Client for Fake {
        fn connect(&mut self) -> Result<(), String> {
            if self.down {
                self.log.push("connect-failed".into());
                return Err("no discord".into());
            }
            self.log.push("connect".into());
            Ok(())
        }
        fn set(&mut self, a: &ActivityPayload) -> Result<(), String> {
            if std::mem::take(&mut self.fail_set) {
                self.log.push("set-failed".into());
                return Err("broken pipe".into());
            }
            self.log.push(format!("set:{}", a.details));
            Ok(())
        }
        fn clear(&mut self) -> Result<(), String> {
            self.log.push("clear".into());
            Ok(())
        }
        fn close(&mut self) {
            self.log.push("close".into());
        }
    }

    fn activity(details: &str) -> ActivityPayload {
        ActivityPayload {
            details: details.into(),
            state: None,
            large_image: "logo".into(),
            large_text: None,
            small_image: None,
            small_text: None,
            start_ms: None,
            button: None,
        }
    }

    fn presence() -> Presence<Fake> {
        Presence::new(Fake::default())
    }

    #[test]
    fn nothing_happens_while_off() {
        let mut p = presence();
        p.update(Some(activity("Practising")));
        assert_eq!(p.step(0), None);
        assert!(p.client.log.is_empty());
    }

    #[test]
    fn turning_on_connects_at_once_and_shows_the_latest_status() {
        let mut p = presence();
        p.update(Some(activity("one")));
        p.enable(true);
        assert_eq!(p.step(100), None);
        assert_eq!(p.client.log, ["connect", "set:one"]);
    }

    #[test]
    fn quick_changes_are_folded_into_one_update_every_15_seconds() {
        let mut p = presence();
        p.enable(true);
        p.update(Some(activity("alpha")));
        assert_eq!(p.step(0), None);
        p.update(Some(activity("beta")));
        p.update(Some(activity("gamma")));
        // Too soon: wait until 15 s after the last one, send only the latest.
        assert_eq!(p.step(5_000), Some(15_000));
        assert_eq!(p.step(14_999), Some(15_000));
        assert_eq!(p.step(15_000), None);
        assert_eq!(p.client.log, ["connect", "set:alpha", "set:gamma"]);
        // Nothing changed: nothing sent.
        assert_eq!(p.step(60_000), None);
        assert_eq!(p.client.log.len(), 3);
    }

    #[test]
    fn a_missing_discord_is_retried_with_growing_delays_and_never_fails() {
        let mut p = Presence::new(Fake {
            down: true,
            ..Fake::default()
        });
        p.update(Some(activity("alpha")));
        p.enable(true);
        assert_eq!(p.step(0), Some(15_000));
        assert_eq!(p.step(10_000), Some(15_000)); // not yet: no new attempt
        assert_eq!(p.step(15_000), Some(45_000)); // +30 s
        assert_eq!(p.step(45_000), Some(105_000)); // +60 s
        let mut now = 105_000;
        for _ in 0..8 {
            now = p.step(now).unwrap();
        }
        // The delay stops growing at 5 minutes.
        assert_eq!(p.step(now), Some(now + 300_000));
        // Discord starts: the status appears at the next attempt.
        p.client.down = false;
        assert_eq!(p.step(now + 300_000), None);
        assert!(p.client.log.last().unwrap().starts_with("set:alpha"));
    }

    #[test]
    fn turning_off_clears_the_status_and_closes_and_turning_on_shows_it_again() {
        let mut p = presence();
        p.enable(true);
        p.update(Some(activity("alpha")));
        p.step(0);
        p.enable(false);
        assert_eq!(p.step(1_000), None);
        assert_eq!(p.client.log, ["connect", "set:alpha", "clear", "close"]);
        p.enable(true);
        p.step(2_000);
        assert_eq!(&p.client.log[4..], ["connect", "set:alpha"]);
    }

    #[test]
    fn a_failed_send_reconnects_later_and_sends_again() {
        let mut p = presence();
        p.enable(true);
        p.update(Some(activity("alpha")));
        p.client.fail_set = true;
        assert_eq!(p.step(0), Some(15_000));
        assert_eq!(p.step(15_000), None);
        assert_eq!(
            p.client.log,
            ["connect", "set-failed", "close", "connect", "set:alpha"]
        );
    }

    #[test]
    fn no_activity_clears_what_was_shown_and_a_fresh_connection_sends_nothing() {
        let mut p = presence();
        p.enable(true);
        p.step(0); // connected, nothing wanted
        assert_eq!(p.client.log, ["connect"]);
        p.update(Some(activity("alpha")));
        p.step(0);
        p.update(None);
        assert_eq!(p.step(1_000), Some(15_000));
        assert_eq!(p.step(15_000), None);
        assert_eq!(p.client.log, ["connect", "set:alpha", "clear"]);
    }

    #[test]
    fn shutdown_clears_and_closes() {
        let mut p = presence();
        p.enable(true);
        p.update(Some(activity("alpha")));
        p.step(0);
        p.shutdown();
        assert_eq!(&p.client.log[2..], ["clear", "close"]);
    }

    #[test]
    fn limits_are_enforced_again_on_this_side() {
        let long = "あ".repeat(60); // 180 bytes
        let a = ActivityPayload {
            details: long,
            state: Some("x".into()), // too short for Discord
            large_image: "Bad Key!".into(),
            large_text: Some("KanaType".into()),
            small_image: Some("mode_typing".into()),
            small_text: None,
            start_ms: Some(-5),
            button: Some(ButtonPayload {
                label: "L".repeat(40),
                url: "https://example.com".into(),
            }),
        }
        .sanitised();
        assert!(a.details.len() <= 128 && a.details.chars().all(|c| c == 'あ'));
        assert_eq!(a.details.len(), 126); // 42 whole characters, never half of one
        assert_eq!(a.state, None);
        assert_eq!(a.large_image, "logo");
        assert_eq!(a.small_image.as_deref(), Some("mode_typing"));
        assert_eq!(a.start_ms, None);
        assert_eq!(a.button.unwrap().label.chars().count(), 32);
    }

    #[test]
    fn only_https_buttons_are_kept() {
        let mut a = activity("hello");
        a.button = Some(ButtonPayload {
            label: "Open".into(),
            url: "http://example.com".into(),
        });
        assert_eq!(a.clone().sanitised().button, None);
        a.button = Some(ButtonPayload {
            label: "Open".into(),
            url: "javascript:alert(1)".into(),
        });
        assert_eq!(a.sanitised().button, None);
    }
}
