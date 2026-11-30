# Agent Monitor

Agent Monitor brings current chat problems, audible alerts, and browser coverage
into one view. Open **Agent Monitor** from the extension popup, Home, or side
panel. The existing Command Center, Chat Vault, project memory, capture, desktop
bridge, and recovery tools remain available.

## What it observes

| State | What appears | Next step |
| --- | --- | --- |
| Permission request | Approval needed, with the affected chat | Review permission opens the chat; choose the provider's permission yourself |
| Provider error | Error evidence from a live provider surface | Open the chat to inspect or retry |
| Rate limit | Rate-limited incident | Follow the provider's cooldown |
| Conversation limit | Capacity warning or limit incident | Preserve a checkpoint and use the existing continuation tools |
| Waiting for input/sign-in | A review or sign-in incident | Open the provider and finish the requested step |
| Corroborated stalled activity | A qualified warning with observed evidence | Inspect the chat; quiet work alone is not treated as failure |
| Suspended/discarded/closed tab | Unavailable or closed source | Restore or reopen the tab; stale saved state is not live coverage |
| Completed work | Completed state, optional completion alert | Review the response |

ChatGPT and the existing supported-provider adapters supply rich observations
in the Chromium extension. The Firefox sensor uses visible current-turn
controls and live provider alert surfaces. It does not inspect hidden reasoning,
private server job state, or another browser's internal profile databases.

An empty inbox means no current problem has been reported. It cannot prove that
an inaccessible or disconnected chat is healthy. Browser coverage shows that
distinction explicitly.

Chat Guardian rechecks a recoverable conversation after waiting for its composer
or Send control. If the draft changes, a permission/review hold appears, the
conversation changes, or the provider resumes or finishes, it cancels that
continuation. These cancellations preserve the current draft and never trigger
a reload or switch the active tab.

## Audible alerts that survive a closed dashboard

Sound and desktop notifications are separate channels. Chromium playback uses
an extension offscreen document; Firefox playback uses its background document.
The monitor records whether each channel accepted delivery and exposes errors.
**Test alert** explicitly checks both channels in the current browser, even
when normal delivery is muted or disabled; it uses the selected volume and
reports those conditions. A successful browser receipt does not
verify speaker volume, the selected audio device, or Windows/macOS focus mode.

The first observed problem creates an incident immediately. Repeated snapshots
of the same problem update that incident instead of producing repeated alerts.
Incidents, acknowledgements, snoozes, and preferences persist through service
worker restarts. Tabs restored from saved state begin as unavailable until a
fresh observation arrives.

Use these controls:

- **Automatic alerts** enables or pauses delivery while observations continue.
- **Acknowledge** records that you have seen a problem and stops its reminders.
- **Snooze 10 min** schedules a one-shot reminder for that incident.
- **Mute for 1 hour** stops delivery while keeping the inbox up to date.
- **Repeat unresolved alerts** is off by default. Optional repeats are bounded.
- **Completion alerts** are off by default and require an observed transition
  from active work to a completed response.
- **Open chat** uses the original tab and conversation identity. It refuses a
  stale tab that now contains a different conversation.

The hub elects one connected browser to deliver shared alerts. While connected,
alert preferences are shared: mute, sound, volume, desktop notifications,
completion alerts and reminder preferences apply to the elected delivery
browser. A connected dashboard updates the hub policy, and ownership changes
retain that policy. The first profile initializes the policy from its existing
preferences once; later profiles cannot silently overwrite it. Other connected
browsers continue collecting observations. When the hub disconnects, the
extension returns to local monitoring and marks remote sources unavailable.

## Triage a selection

1. Use search and the browser, profile, provider and inbox filters to show the incidents you want. Search also matches the full recorded chat URL.
2. Select individual incident checkboxes or choose **Select visible**. Changing search or filters clears the selection and stops undispatched batch actions. Already-sent requests finish with their individual outcomes.
3. Choose **Acknowledge selected**, or select 5, 10, 30 or 60 minutes and choose **Snooze selected**.
4. Read the result: completed, unconfirmed and unsent/already-handled counts are separate. Failed items remain selected when their original context is still available.

**Stop remaining** prevents unsent requests from starting and allows already-sent requests to finish. At most four actions run together. A missing reply stops the remaining batch because the request may have completed; refresh and inspect current state before retrying. An incident that resolves or changes document/run/context no longer keeps an old selection. These controls only manage monitoring records; they do not approve provider permissions or alter a conversation.

All matching rows remain rendered. Live changes reuse unchanged rows and keyboard focus. A one-shot local render updates controls at an existing mute or snooze deadline; it performs no provider work or background status polling.

### Profile drafts and delivery details

Changing **This browser** or **Profile name** creates a draft that survives live status updates and read failures. **Save** submits the displayed values; edits made while that save is pending remain a newer draft. A failed save keeps the draft available. **Reset** returns to the latest accepted configuration.

An incident's **Last delivery recorded in this browser** text shows its recorded sound and notification outcomes, errors and retry deadline when known. Native incidents show this only for an unambiguous exact context match. **Interrupted; playback is uncertain** means audio might have started before its reply was lost; Constellation will not automatically replay it. Historical delivery text does not establish current speaker or notification visibility.

## Cross-browser setup

**Install one native companion, then enable a sensor in each browser/profile
you want to monitor.** A Chrome extension cannot inspect Firefox, Edge, or Opera
GX tabs through Chrome's own Tabs API. The Rust companion combines authorized
sensor observations; it does not bypass browser isolation.

### Windows

1. Run **Constellation-0.26.0-Windows-Setup.exe** from the matching GitHub release and choose **Install / Repair**.
2. Use the button for Chrome, Edge or Opera GX. Setup opens its extension page and copies the sensor path. Enable Developer mode, choose **Load unpacked**, and select that folder.
3. Open **Agent Monitor**, choose **Connect browser hub**, and approve the browser's native-messaging permission yourself.
4. Repeat sensor setup in each browser/profile. Use a clear name such as `Chrome · Work` or `Edge · Testing`.
5. Open a supported chat, use **Refresh**, inspect browser coverage, and use **Test alert**. Confirm sound on your actual output device.

Setup registers the native host for your Windows user and provides diagnostics,
repair, rollback and uninstall. Its **Computer Tools** button opens the migrated
native desktop application. See [Windows setup](WINDOWS-SETUP.md) for portable
paths, updating, and which actions remain in the browser.

The Windows release packages the hub in Setup. For a standalone hub built from
source, follow the [native CLI build instructions](../native/constellation-monitor/README.md#build-and-connect),
then run `constellation-monitor.exe install --browser all` and `doctor` from its
permanent folder. Load the separately packaged sensors in each browser/profile.
Keep the hub folder in place or register its new path after moving it.

### Firefox

The Firefox package is a lightweight monitoring sensor. Extract it, open
`about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and
select `manifest.json`. Its toolbar button opens Agent Monitor. Connect it to
the same hub as your Chromium browser.

**This development sensor is unsigned.** Temporary Firefox extensions are
removed when Firefox restarts. A permanent Firefox distribution needs Mozilla
signing. No installer or native host bypasses that requirement.

### Linux and portable locations

```sh
./constellation-monitor install --browser all
./constellation-monitor doctor
```

The default state directory is `constellation-data` beside the native binary.
`--data-dir PATH` selects another location. Re-run `install` after moving the
portable folder so native host manifests point to its new path. Custom portable
browser profile directories may require their documented native host location.

Opera's documented native messaging lookup uses Chrome-compatible locations.
The package prepares those registrations, but actual Opera GX installation
must be verified on the destination system. A detected executable is never
displayed as a connected sensor.

## Approval prompts

Constellation detects active permission controls and can bring the affected chat into view. Approval Autopilot requires both **Enable** and explicit acknowledgement in **Settings**. It recognizes GitHub and Google Drive prompts and may choose the exact **Allow for this conversation** control. The separately enabled one-time fallback may choose **Allow once**. Unknown connectors, broader/account-wide grants, sign-in and ambiguous scopes remain manual. Existing drafts are preserved.

The provider dialog must close before a scoped decision is recorded as accepted. An uncertain click stops for review. Approval recovery does not submit a message, click provider Retry or claim the provider operation completed. See [conversation runway and approval policy](CONVERSATION-RUNWAY.md).

## Diagnostics and shutdown

| Command/action | Purpose |
| --- | --- |
| `constellation-monitor doctor` | Browser discovery, registration and broker readiness |
| `constellation-monitor discover` | Known browser installation locations, without reading chat databases |
| `constellation-monitor snapshot` | Local merged metadata as JSON |
| `constellation-monitor manifest --browser firefox` | Inspect a native host manifest |
| `constellation-monitor install --dry-run` | Preview installation writes |
| `constellation-monitor stop` | Save state and stop the shared broker |
| Disconnect browser hub | Disconnect this browser and continue local monitoring |
| Export monitoring diagnostics | Download status counts and delivery errors without chat titles, URLs, transcripts or credentials |

The native broker waits on sockets and browser events. There is no recurring
browser scanning loop. Reconnection uses a small bounded set of one-shot
alarms; repeated failure stays visible and needs an explicit retry. The broker
exits after its final authenticated sensor disconnects and the five-second reconnect grace expires. The next native-messaging call restarts it. Normal browser-window events release connections even when a browser remains in background-app mode; no repeating process watcher is used.

The hub uses an authenticated loopback connection and private local state.
Stored status metadata includes chat titles, normalized URLs, short issue
reasons, browser/profile identity, and incident times. Query strings and
fragments are removed. No chat transcript, cookie, sign-in token, screenshot,
or full browser profile is sent through this monitoring protocol.

## Verification and known limits

The repository includes real native child-process/broker tests, browser adapter
unit tests, and rendered browser fixtures for the monitor and permission/error
detectors. The workflows test the current canonical source, not an older
embedded source archive.

Synthetic sensor tests prove transport and state behavior; they are not proof
of the user's live Chrome/Firefox/Edge/Opera GX installation. The exact verified
commands and unresolved acceptance items are recorded in
[`MONITOR-VERIFICATION.md`](MONITOR-VERIFICATION.md). Real signed-in providers,
OS notification behavior, Firefox signing, and browser-specific native host
setup require target-environment evidence.

Protocol limits are reported explicitly. The current native broker permits
16 browser/profile clients, 128 simultaneous chat sessions and 256 incident
records. Active records are not silently discarded; capacity errors appear in
the connection status. These are native transport limits, not a claim that all
possible agents or providers are covered.

## Source and build continuity

The repository previously used an older root source plus release archives and
patches. This change restores the complete v0.20.1 source into the canonical
root, verified against tree `89b711f46672830e786ba3afcdf0d1973325a896`, before
applying the monitor upgrade. Historical release evidence and incomplete
v0.20.2 parts are retained. The latter are not represented as a recovered build.

New cross-browser coordination and persistence live in Rust. Browser DOM and
WebExtension API adapters remain JavaScript where those APIs require browser
bindings. The existing desktop and project features are preserved; this is not
a claim that the entire historical Electron/JavaScript application has been
converted to Rust.

## Official API references

- [Chrome Tabs](https://developer.chrome.com/docs/extensions/reference/api/tabs)
- [Chrome native messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging)
- [Edge native messaging](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/native-messaging)
- [Firefox native messaging](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Native_messaging)
- [Firefox background configuration](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background)
- [Opera native messaging](https://help.opera.com/en/extensions/message-passing/)
- [Chrome offscreen audio](https://developer.chrome.com/docs/extensions/reference/api/offscreen)


## Account integration build configuration

Production releases read the public Google/GitHub OAuth client IDs from the
build environment. Check the matching artifact receipt for the actual provider
configuration; a monitoring-only build can explicitly report unprovisioned
accounts. Preserve working public client IDs when replacing a configured
installation. The monitor and local browser hub also work without account
integrations. A provisioned build is not proof of a signed-in account round
trip. Never put client secrets or tokens in source, installer scripts or shared
diagnostics.

## Inbox and delivery recovery

Use the shared search and browser filter above the inbox to find a chat or problem in both lists. The inbox can show all open incidents, only incidents that need you, acknowledged incidents, snoozed incidents, or unavailable sources. **Show resolved** includes retained history. Acknowledgement and snooze do not erase an incident; separate failures within one conversation remain separate history entries.

Every matching chat and incident remains rendered. Live updates reuse unchanged rows, preserving keyboard focus. There is no pagination limit, viewport culling or background refresh loop. When a source disconnects, its last known chats stay visible with **Unavailable** status. A failed, incomplete or timed-out status read cannot claim connected coverage. Refresh or a fresh event restores controls after a valid response.

If an automatic alert channel fails, only that failed channel retries after 2, 10 and 30 seconds. A sound or notification already accepted is not replayed by those retries. Mute, snooze, acknowledgement, source availability and shared alert ownership still apply. Exhausted retries remain visible in alert-delivery diagnostics. **Test alert** remains an explicit way to check the browser's channels; physical speaker playback and operating-system suppression still require checking on your own PC.

Sensors now require a successful persistence acknowledgement. A transient failure retries after 250 ms, 1 second and 3 seconds; a later explicit refresh can retry after exhaustion. Provider content, draft text and consent controls are never changed by these observation retries. Loading older conversation messages no longer creates a false new run. Late observations from an earlier document cannot replace the current tab's evidence.

The native hub keeps direct responses and focus actions in order and combines redundant pending snapshots into the newest complete state. This prevents a burst of tab observations from expelling a healthy browser. A hung native request disconnects the stale port and uses the existing bounded reconnect sequence; a failed local import remains retryable.


### Recovery across worker and browser restarts

An observation is acknowledged only after its required state is durable. If a
storage write fails, the same observation can retry instead of being accepted
from an in-memory copy that was never saved. The native hub also persists
advancing ordering watermarks before acknowledging them, so an abrupt restart
cannot let older status evidence clear a newer problem. Exact duplicate retries
remain no-ops. Delayed close/navigation events are scoped to the document and
run that produced them.

A sensor send has a bounded response deadline and retry budget. A document
entering the browser's back/forward cache pauses observation until it resumes;
it must not keep publishing stale state while hidden. Startup reconciliation
uses the response's actual run, document and observation time.

If a worker stops during alert delivery, stable notification IDs allow safe
notification recovery. Audio that had not begun can retry. Audio whose playback
was already claimed has an uncertain outcome and is recorded as **interrupted**,
with a visible delivery error; it is not silently marked successful or replayed.
Use **Test alert** to check audio explicitly. Physical sound and operating-system
notification visibility still require checking on the destination computer.


### Closed documents and durable native recovery

After a native session closes, private closure ordering survives removal from the visible session list, client retirement and a hub restart. Older evidence and equal-time replay of that closed context cannot reopen it. An equal-time different document may still be accepted. Ordinary disconnection only marks unavailable coverage; it does not close the document.

The browser reconciles retained closed documents against its own hub sessions when it reconnects, including intermediate documents closed while offline. A failed native durable write remains a failure and uses the bounded reconnect sequence. A successful handshake alone does not reset the retry budget before replay succeeds.

Private closure records expire only when the existing 24-hour input window makes their rejected observations inadmissible. They share the existing 1 MB durable-state bound without consuming public session or incident slots. Storage overflow or a failed write rejects and rolls back the mutation with an explicit persistence-health error. Protocol version 1 and its published capacity limits remain unchanged.

## Profile scopes and keyboard triage

The browser, **Profile** and **Provider** filters apply to both activity and incidents. Profile values use exact connected-profile identities, so same-browser profiles with the same name or chat URL remain distinct. The profile label is user-configured; it does not verify a provider account. Duplicate labels receive a unique identity suffix. If a selected source disappears, its scope remains selected and empty instead of widening to other profiles.

The scope summary reports shown chats and incidents. **Clear filters** restores the complete view. Press **N** for the next pending available incident and **Shift+N** for the previous one. These keys focus its Open chat control; they do not activate it. Press **Enter** to use the focused action. **/** focuses search and **Escape** clears it. Editing controls and modified shortcuts retain their normal keyboard behavior.

Updates preserve the focused control for the same document and run. A new document or run cannot inherit a stale action's focus. Refresh feedback separates accepted observations, superseded evidence and unavailable sources. All matching rows remain present; no viewport culling or record reduction is used.
