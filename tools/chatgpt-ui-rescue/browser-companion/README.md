# Constellation Task Recovery 1.1.0

This optional standalone Chromium companion watches **existing scheduled task
runs** in your signed-in browser profile. It opens an exact task's Follow-up
control and resumes an interrupted run when the current UI makes that action
unambiguous. It starts **paused**.

Use one recovery controller per browser profile. Before enabling this companion,
turn off the main Constellation extension's **Scheduled Task Recovery** setting.
You can keep the main extension's other monitoring, capture, search and approval
features enabled. This companion has its own local controls and incident journal.

## Install and start

1. Extract the Task Recovery ZIP to a folder you intend to keep.
2. Open your Chromium browser's extensions page, enable Developer mode, and
   choose **Load unpacked**. Select the folder containing `manifest.json`.
3. Open the companion's popup and review the managed task titles and discovery
   setting. Choose **Enable recovery** when this is your profile's sole scheduler
   recovery controller.
4. **Inspect now** starts a finite observation lease. The controller creates its
   own inactive task page and preserves pages you navigate elsewhere.

The optional **Answer an explicit request to continue the same run** setting is
off by default. When enabled, the companion can prepare and send its fixed
continuation message only for an explicit continuation request in the exact
bound run. It preserves existing drafts and rechecks both the current route and
the live setting after the composer hydrates. A cancelled or uncertain send is
recorded and is never blindly retried.

## What 1.1 changes

- New installations stay paused; a legacy state without an explicit enabled
  preference is also paused on upgrade. Existing incidents and uncertain action
  intents remain intact.
- Page changes and browser events drive observation. Alarms are one-shot and
  constrained to a configurable finite observation lease. There is no recurring
  one-minute alarm and no automatic page reload.
- Paused tasks stay paused even when their cards also say they need attention.
- Follow-up, Resume and optional Send actions require exact task/run/conversation
  binding, unchanged controls and a durable intent before dispatch. A matching
  title in another conversation cannot authorize recovery there.
- Wording, button-kind and spinner changes do not clear deduplication. Only new
  current assistant output in the bound running conversation advances the action
  epoch. Older answers before a new user turn cannot prove progress.
- Closed, navigated, expired and unverified runs remain in the activity list.
  They do not become success merely because a tab disappears. Provider UI
  completion remains separate from verification of downstream deliverables.
- One unreadable run cannot starve other independent tasks. Pagination records
  an intent for each distinct list state, has a finite discovery lease, and stops
  repeating unchanged loading controls. Every discovered task remains recorded;
  a lease limit is reported as incomplete coverage, not a reduced inventory.

Login, browser verification, approval prompts, ambiguous controls and missing
information remain recorded for the user. The companion does not change a task's
schedule, create duplicate tasks, or grant connector permissions. Constellation's
separately configured scoped approval controller remains a distinct feature.

## Verification

From the Project Constellation repository root:

```sh
node --test tools/chatgpt-ui-rescue/companion-tests/policy.cjs tools/chatgpt-ui-rescue/companion-tests/controller.cjs
python tools/chatgpt-ui-rescue/companion-tests/dom_regression.py
xvfb-run -a python tools/chatgpt-ui-rescue/companion-tests/native_extension_smoke.py
```

Use the repository's pinned `requirements-dev.txt` and Playwright Chromium
installation. `CHROMIUM_EXECUTABLE` can select an existing full Chromium binary.
The installed-extension fixture runs headed by default in an isolated temporary
profile; `PCX_HEADLESS=1` selects a compatible full Chromium headless runtime.
Evidence is written to `logs/task-recovery-companion/`.

Node tests cover policy, persistence, restart, races, finite leases and failure
isolation. DOM fixtures exercise the production adapter in a real browser; the
installed fixture exercises service worker, content script, popup, Follow-up,
delayed Resume and positive Running evidence. Fixtures contain no owner account
data and do not establish live task or signed-in provider acceptance. Passing
hosted runtime results, not a prepared test file, establish executed coverage.
