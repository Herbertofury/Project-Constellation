//! A private-by-default view of the authoritative hub. It never acquires a
//! browser lease, starts another broker, or treats old activity as live work.
use crate::{now_ms, platform};
use serde_json::{Value, json};
use std::{
    collections::{BTreeMap, BTreeSet},
    io,
    path::Path,
};

#[cfg(windows)]
mod windows;

pub const LIVE_EVIDENCE_MS: u64 = 5 * 60 * 1000;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Settings {
    pub enabled: bool,
    pub tray: bool,
    pub private: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            enabled: true,
            tray: true,
            private: true,
        }
    }
}

impl Settings {
    pub fn patch(&self, value: &Value) -> Result<Self, String> {
        let mut result = self.clone();
        for (key, value) in value
            .as_object()
            .ok_or("taskbar settings must be an object")?
        {
            let value = value.as_bool().ok_or("taskbar settings must be booleans")?;
            match key.as_str() {
                "enabled" => result.enabled = value,
                "tray" => result.tray = value,
                "private" => result.private = value,
                _ => return Err(format!("unknown taskbar setting: {key}")),
            }
        }
        Ok(result)
    }

    pub fn json(&self) -> Value {
        json!({"enabled":self.enabled,"tray":self.tray,"private":self.private})
    }

    pub fn load(directory: &Path) -> io::Result<Self> {
        match platform::read_private(&directory.join("activity-settings.json"), 4096) {
            Ok(bytes) => Self::default()
                .patch(&serde_json::from_slice(&bytes)?)
                .map_err(|message| io::Error::new(io::ErrorKind::InvalidData, message)),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(Self::default()),
            Err(error) => Err(error),
        }
    }

    pub fn save(&self, directory: &Path) -> io::Result<()> {
        platform::secure_directory(directory)?;
        platform::atomic_write(
            &directory.join("activity-settings.json"),
            &serde_json::to_vec(&self.json())?,
        )
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FocusTarget {
    pub session_id: String,
    pub browser: String,
    pub profile_id: String,
    pub document_id: String,
    pub run_id: String,
    pub url: String,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Row {
    pub target: FocusTarget,
    pub title: String,
    pub source: String,
    pub status: String,
    pub reason: String,
    pub attention: bool,
    pub focusable: bool,
    pub observed_at: u64,
    pub deadline: Option<u64>,
    has_open_issue: bool,
    preview_priority: u8,
}

impl Row {
    fn display_status(&self) -> std::borrow::Cow<'_, str> {
        // A retained incident can coexist with a newer healthy provider
        // report. Keep the real provider state for counts and automation,
        // but present the unresolved action as text, not just a color.
        if self.attention
            && matches!(
                self.status.as_str(),
                "Running"
                    | "Idle"
                    | "Queued"
                    | "Provider complete"
                    | "Suspended"
                    | "Offline"
                    | "Unknown"
            )
        {
            let action = if self.has_open_issue {
                "Review open issue"
            } else {
                "Needs attention"
            };
            format!("{action} | {}", self.status).into()
        } else {
            self.status.as_str().into()
        }
    }

    pub fn label(&self) -> String {
        format!(
            "{}  |  {}  |  {}",
            self.display_status(),
            self.source,
            self.title
        )
    }
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct View {
    pub rows: Vec<Row>,
    pub attention: usize,
    pub running: usize,
    pub offline: usize,
    pub next_deadline: Option<u64>,
}

fn text(value: &Value, name: &str) -> String {
    value[name].as_str().unwrap_or("").to_owned()
}

fn freshness_at(session: &Value) -> u64 {
    session["activityFreshAt"]
        .as_u64()
        .or_else(|| session["observedAt"].as_u64())
        .unwrap_or(0)
}

impl View {
    pub fn from_snapshot(snapshot: &Value, settings: &Settings, now: u64) -> Self {
        let unresolved: BTreeSet<_> = snapshot["incidents"]
            .as_array()
            .into_iter()
            .flatten()
            .filter(|incident| incident.get("resolvedAt").is_none_or(Value::is_null))
            .filter_map(|incident| {
                Some((
                    incident["sessionId"].as_str()?,
                    incident["documentId"].as_str()?,
                    incident["runId"].as_str()?,
                    incident["url"].as_str()?,
                ))
            })
            .collect();
        let mut sources: BTreeMap<(String, String), usize> = BTreeMap::new();
        let mut unresolved_contexts = BTreeSet::new();
        let mut sessions: BTreeMap<(String, String, String, String, String), &Value> =
            BTreeMap::new();
        for session in snapshot["sessions"].as_array().into_iter().flatten() {
            // Collapse duplicate sensors for the same context only within the
            // exact browser/profile. Other profiles never merge by chat URL.
            let key = (
                text(session, "browser"),
                text(session, "profileId"),
                text(session, "url"),
                text(session, "documentId"),
                text(session, "runId"),
            );
            if unresolved.contains(&(
                session["sessionId"].as_str().unwrap_or(""),
                key.3.as_str(),
                key.4.as_str(),
                key.2.as_str(),
            )) {
                unresolved_contexts.insert(key.clone());
            }
            let priority = |s: &Value| (s["connected"].as_bool().unwrap_or(false), freshness_at(s));
            if sessions
                .get(&key)
                .is_none_or(|old| priority(session) > priority(old))
            {
                sessions.insert(key, session);
            }
        }
        for key in sessions.keys() {
            let next = sources.len() + 1;
            sources
                .entry((key.0.clone(), key.1.clone()))
                .or_insert(next);
        }
        let mut result = Self::default();
        for (key, session) in sessions {
            let retained_attention = unresolved_contexts.contains(&key);
            let (browser, profile_id, url, document_id, run_id) = key;
            let raw_status = session["status"].as_str().unwrap_or("unknown");
            let connected = session["connected"].as_bool().unwrap_or(false);
            let observed = session["observedAt"].as_u64().unwrap_or(0);
            let fresh_at = freshness_at(session);
            let expiry = fresh_at.saturating_add(LIVE_EVIDENCE_MS);
            // A backward local clock change cannot prove that a run is still active.
            let stale =
                raw_status == "running" && (fresh_at == 0 || fresh_at > now || now >= expiry);
            let attention = matches!(
                raw_status,
                "permission_required"
                    | "error"
                    | "rate_limited"
                    | "context_limit"
                    | "waiting_for_user"
                    | "no_visible_progress"
                    | "failed"
                    | "cancelled"
                    | "incomplete"
            ) || stale
                || retained_attention;
            let status = if !connected {
                "Offline"
            } else if raw_status == "suspended" {
                "Suspended"
            } else if stale {
                "Needs fresh evidence"
            } else {
                match raw_status {
                    "running" => "Running",
                    "idle" => "Idle",
                    "completed" => "Provider complete",
                    "permission_required" => "Approval needed",
                    "error" | "failed" => "Failed",
                    "cancelled" => "Cancelled",
                    "incomplete" => "Incomplete",
                    "queued" => "Queued",
                    "waiting_for_user" => "Input needed",
                    "context_limit" => "Context limit",
                    "rate_limited" => "Rate limited",
                    "no_visible_progress" => "Needs attention",
                    _ => "Unknown",
                }
            };
            let deadline = (connected && raw_status == "running" && !stale).then_some(expiry);
            if let Some(deadline) = deadline {
                result.next_deadline = Some(
                    result
                        .next_deadline
                        .map_or(deadline, |old| old.min(deadline)),
                );
            }
            result.attention += usize::from(attention);
            result.running += usize::from(status == "Running");
            result.offline += usize::from(!connected);
            let ordinal = result.rows.len() + 1;
            let source = if settings.private {
                format!(
                    "{} · Profile {}",
                    browser,
                    sources[&(browser.clone(), profile_id.clone())]
                )
            } else {
                format!("{} · {}", browser, profile_id)
            };
            // The hover thumbnail has room for only a few rows. Keep
            // live next actions up top without hiding retained incidents.
            let preview_priority = match (connected, raw_status, attention) {
                (true, "permission_required" | "waiting_for_user", _) => 0,
                (true, _, true) => 1,
                // An exact unresolved incident remains worth reviewing when
                // its browser is offline. A bare old error is not equivalent.
                (false, _, _) if retained_attention => 2,
                (true, "running", _) => 3,
                (true, "queued", _) => 4,
                (false, _, true) => 5,
                _ => 6,
            };

            result.rows.push(Row {
                target: FocusTarget {
                    session_id: text(session, "sessionId"),
                    browser,
                    profile_id,
                    document_id,
                    run_id,
                    url,
                },
                title: if settings.private {
                    format!("Agent {ordinal}")
                } else {
                    text(session, "title")
                },
                source,
                status: status.into(),
                reason: if settings.private {
                    String::new()
                } else {
                    text(session, "reason")
                },
                attention,
                focusable: connected && raw_status != "suspended",
                observed_at: observed,
                deadline,
                has_open_issue: retained_attention,
                preview_priority,
            });
        }
        result.rows.sort_by(|a, b| {
            a.preview_priority
                .cmp(&b.preview_priority)
                .then_with(|| a.source.cmp(&b.source))
                .then_with(|| a.title.cmp(&b.title))
                .then_with(|| a.target.session_id.cmp(&b.target.session_id))
        });
        result
    }

    pub fn summary(&self) -> String {
        format!(
            "Constellation · {} agents · {} need attention · {} running · {} offline",
            self.rows.len(),
            self.attention,
            self.running,
            self.offline
        )
    }

    pub fn json(&self, settings: &Settings) -> Value {
        // Focus identities remain internal even when titles are made visible.
        // This command is a display/diagnostic surface, never an identity dump.
        json!({"available":cfg!(windows),"settings":settings.json(),"summary":self.summary(),
            "agents":self.rows.iter().map(|row| json!({"title":row.title,"source":row.source,"status":row.status,"displayStatus":row.display_status(),
                "reason":row.reason,"attention":row.attention,"focusable":row.focusable})).collect::<Vec<_>>(),
            "completionMeaning":"Provider completion is not verification of deliverables"})
    }
}

#[derive(Clone, Debug)]
pub enum Action {
    Focus(FocusTarget),
    Settings(Value),
}

#[derive(Clone, Default)]
pub struct Publisher {
    #[cfg(windows)]
    inner: windows::Publisher,
}

impl Publisher {
    pub fn status(&self) -> Value {
        #[cfg(windows)]
        {
            self.inner.status()
        }
        #[cfg(not(windows))]
        {
            json!({"available":false,"running":false,"error":null})
        }
    }
    pub fn publish(&self, snapshot: Value, settings: Settings) {
        #[cfg(windows)]
        self.inner.publish(snapshot, settings);
        #[cfg(not(windows))]
        let _ = (snapshot, settings);
    }
}

pub struct Runtime {
    #[cfg(windows)]
    inner: windows::Runtime,
}

impl Runtime {
    pub fn start(action: impl Fn(Action) + Send + 'static) -> io::Result<(Self, Publisher)> {
        #[cfg(windows)]
        {
            let (inner, publisher) = windows::Runtime::start(action)?;
            Ok((Self { inner }, Publisher { inner: publisher }))
        }
        #[cfg(not(windows))]
        {
            let _ = action;
            Ok((Self {}, Publisher::default()))
        }
    }
}

impl Drop for Runtime {
    fn drop(&mut self) {
        #[cfg(windows)]
        self.inner.stop();
    }
}

pub fn inspect(snapshot: &Value, settings: &Settings) -> Value {
    View::from_snapshot(snapshot, settings, now_ms()).json(settings)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn row(profile: &str, session: &str, status: &str) -> Value {
        json!({"sessionId":session,"browser":"chrome","profileId":profile,"url":"https://chatgpt.com/c/private", "documentId":"document-secret","runId":"run-secret","title":"Private account title","reason":"Private reason","status":status,"observedAt":1000,"connected":true})
    }
    #[test]
    fn taskbar_preview_prioritizes_actionable_and_active_over_old_offline_rows() {
        let mut offline = row("a-first", "old-offline", "error");
        offline["connected"] = json!(false);
        let view = View::from_snapshot(
            &json!({"sessions":[
                offline,
                row("b", "done", "completed"),
                row("c", "waiting", "queued"),
                row("d", "active", "running"),
                row("e", "error", "error"),
                row("z-last", "approve", "permission_required"),
            ]}),
            &Settings::default(),
            1_001,
        );
        let order: Vec<_> = view
            .rows
            .iter()
            .map(|r| r.target.session_id.as_str())
            .collect();
        assert_eq!(
            order,
            [
                "approve",
                "error",
                "active",
                "waiting",
                "old-offline",
                "done"
            ]
        );
        assert_eq!((view.attention, view.running, view.offline), (3, 1, 1));
        assert!(!view.rows[4].focusable);
    }

    #[test]
    fn retained_offline_issue_stays_in_preview_ahead_of_healthy_work() {
        let mut offline = row("c", "offline-with-issue", "idle");
        offline["connected"] = json!(false);
        let snapshot = json!({"sessions":[row("a","running","running"),row("b","queued","queued"),
            offline,row("d","input","waiting_for_user")],"incidents":[{"sessionId":"offline-with-issue",
            "documentId":"document-secret","runId":"run-secret","url":"https://chatgpt.com/c/private",
            "resolvedAt":null}]});
        let view = View::from_snapshot(&snapshot, &Settings::default(), 2000);
        assert_eq!((view.attention, view.running, view.offline), (2, 1, 1));
        assert_eq!(view.rows[0].target.session_id, "input");
        assert_eq!(view.rows[1].target.session_id, "offline-with-issue");
        assert!(
            view.rows[1]
                .label()
                .starts_with("Review open issue | Offline")
        );
        assert!(!view.rows[1].focusable);
        let mut resolved = snapshot;
        resolved["incidents"][0]["resolvedAt"] = json!(1700);
        let recovered = View::from_snapshot(&resolved, &Settings::default(), 2000);
        assert_eq!(recovered.attention, 1);
        assert_eq!(recovered.rows[1].target.session_id, "running");
        assert_eq!(recovered.rows[3].target.session_id, "offline-with-issue");
    }

    #[test]
    fn privacy_redacts_every_public_surface_but_retains_exact_internal_focus() {
        let view = View::from_snapshot(
            &json!({"sessions":[row("account-secret","session-secret","error")]}),
            &Settings::default(),
            1001,
        );
        let output = view.json(&Settings::default()).to_string();
        for secret in [
            "account-secret",
            "session-secret",
            "document-secret",
            "run-secret",
            "/c/private",
            "Private account",
            "Private reason",
        ] {
            assert!(!output.contains(secret), "leaked {secret}");
        }
        assert_eq!(view.rows[0].target.profile_id, "account-secret");
        assert_eq!(view.rows[0].target.document_id, "document-secret");
    }
    #[test]
    fn duplicate_sensors_collapse_only_within_exact_profile_and_context() {
        let mut latest = row("a", "new", "running");
        latest["observedAt"] = json!(1002);
        let view = View::from_snapshot(
            &json!({"sessions":[row("a","old","idle"),latest,row("b","other","error")]}),
            &Settings::default(),
            1003,
        );
        assert_eq!(view.rows.len(), 2);
        assert_eq!(view.rows[0].target.session_id, "other");
        assert!(view.rows.iter().any(|row| row.target.session_id == "new"));
    }
    #[test]
    fn running_has_a_finite_evidence_deadline_and_terminal_states_are_honest() {
        let snapshot =
            json!({"sessions":[row("a","running","running"),row("b","done","completed")]});
        let before = View::from_snapshot(&snapshot, &Settings::default(), 1001);
        assert_eq!(before.running, 1);
        assert_eq!(before.next_deadline, Some(1000 + LIVE_EVIDENCE_MS));
        let after = View::from_snapshot(&snapshot, &Settings::default(), 1000 + LIVE_EVIDENCE_MS);
        assert_eq!(after.running, 0);
        assert_eq!(after.attention, 1);
        assert_eq!(after.next_deadline, None);
        assert!(
            after
                .rows
                .iter()
                .any(|row| row.status == "Provider complete")
        );
    }
    #[test]
    fn stopped_and_queued_lifecycles_never_render_as_completed_or_running() {
        let states = [
            ("failed", "Failed", true),
            ("cancelled", "Cancelled", true),
            ("incomplete", "Incomplete", true),
            ("waiting_for_user", "Input needed", true),
            ("queued", "Queued", false),
            ("completed", "Provider complete", false),
        ];
        for (status, label, attention) in states {
            let snapshot = json!({"sessions":[row("a",status,status)]});
            let view = View::from_snapshot(&snapshot, &Settings::default(), 1001);
            assert_eq!(view.rows[0].status, label);
            assert_eq!(view.rows[0].attention, attention);
            assert_eq!(view.running, 0);
            assert_eq!(view.next_deadline, None);
        }
    }
    #[test]
    fn all_records_survive_and_offline_or_suspended_sources_cannot_focus() {
        let rows = (0..128)
            .map(|n| {
                let mut r = row(
                    &format!("p{n}"),
                    &format!("s{n}"),
                    if n % 2 == 0 { "error" } else { "suspended" },
                );
                r["connected"] = json!(n % 2 != 0);
                r
            })
            .collect::<Vec<_>>();
        let view = View::from_snapshot(&json!({"sessions":rows}), &Settings::default(), 2000);
        assert_eq!(view.rows.len(), 128);
        assert_eq!(view.offline, 64);
        assert!(view.rows.iter().all(|row| !row.focusable));
    }
    #[test]
    fn settings_validate_patch_without_mutating_previous_policy() {
        let original = Settings::default();
        assert!(original.patch(&json!({"private":"false"})).is_err());
        assert!(original.patch(&json!({"polling":true})).is_err());
        assert_eq!(
            original.patch(&json!({"private":false})).unwrap(),
            Settings {
                private: false,
                ..original.clone()
            }
        );
        assert!(original.private);
    }

    #[test]
    fn suspended_unresolved_issue_stays_in_attention_without_borrowing_another_context() {
        let snapshot = json!({"sessions":[row("p","s","suspended")],"incidents":[{"sessionId":"s","documentId":"document-secret","runId":"run-secret","url":"https://chatgpt.com/c/private","resolvedAt":null}]});
        let view = View::from_snapshot(&snapshot, &Settings::default(), 2000);
        assert_eq!(view.attention, 1);
        assert!(!view.rows[0].focusable);
        let mut changed = snapshot;
        changed["incidents"][0]["documentId"] = json!("another");
        assert_eq!(
            View::from_snapshot(&changed, &Settings::default(), 2000).attention,
            0
        );
    }

    #[test]
    fn explicitly_labels_an_open_issue_even_if_the_live_report_is_healthy() {
        let mut healthy = row("p", "new", "running");
        healthy["observedAt"] = json!(1600);
        let snapshot = json!({"sessions":[row("p","old","suspended"),healthy,
            row("other-profile","unrelated","idle")],"incidents":[{"sessionId":"old",
            "documentId":"document-secret","runId":"run-secret","url":"https://chatgpt.com/c/private",
            "reason":"private-incident-details","resolvedAt":null}]});
        let view = View::from_snapshot(&snapshot, &Settings::default(), 2000);
        assert_eq!((view.attention, view.running), (1, 1));
        assert_eq!(view.rows[0].status, "Running");
        assert!(
            view.rows[0]
                .label()
                .starts_with("Review open issue | Running")
        );
        assert!(view.rows[0].focusable);
        assert!(!view.rows[1].label().contains("Review open issue"));
        let serial = view.json(&Settings::default());
        assert_eq!(serial["agents"][0]["status"], "Running");
        assert_eq!(
            serial["agents"][0]["displayStatus"],
            "Review open issue | Running"
        );
        assert!(!serial.to_string().contains("private-incident-details"));
        let mut stale_context = snapshot;
        stale_context["incidents"][0]["runId"] = json!("separate-run");
        let view = View::from_snapshot(&stale_context, &Settings::default(), 2000);
        assert_eq!(view.attention, 0);
        assert!(
            view.rows
                .iter()
                .all(|row| !row.label().contains("Review open issue"))
        );
    }

    #[test]
    fn distinguishes_derived_attention_from_a_retained_incident() {
        let mut offline = row("p", "off", "failed");
        offline["connected"] = json!(false);
        let view = View::from_snapshot(&json!({"sessions":[offline]}), &Settings::default(), 2000);
        assert_eq!(view.attention, 1);
        assert!(!view.rows[0].focusable);
        assert!(
            view.rows[0]
                .label()
                .starts_with("Needs attention | Offline")
        );
        assert!(!view.rows[0].label().contains("Review open issue"));
        let permission = row("p", "permission", "permission_required");
        let view = View::from_snapshot(
            &json!({"sessions":[permission]}),
            &Settings::default(),
            2000,
        );
        assert!(view.rows[0].label().starts_with("Approval needed  |"));
    }

    #[test]
    fn unresolved_attention_survives_duplicate_sensor_selection() {
        let mut current = row("p", "new", "idle");
        current["observedAt"] = json!(1100);
        let snapshot = json!({"sessions":[row("p","old","suspended"),current,row("other-profile","unrelated","idle")],"incidents":[{"sessionId":"old","documentId":"document-secret","runId":"run-secret","url":"https://chatgpt.com/c/private","resolvedAt":null}]});
        let view = View::from_snapshot(&snapshot, &Settings::default(), 2000);
        assert_eq!(view.rows.len(), 2);
        assert_eq!(view.attention, 1);
        assert_eq!(view.rows[0].target.session_id, "new");
        assert!(!view.rows[1].attention);
    }
}
