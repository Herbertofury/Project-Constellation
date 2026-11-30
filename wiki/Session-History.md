# Session History

Session History finds your previous coding-agent conversations and resumes the
original session in Constellation's terminal. Version 0.27.0 incorporates the
released Orca v1.4.284 session engine and its 24-provider catalog.

## Start searching

Open **Session History**, or press **Ctrl+Shift+F** (**Cmd+Shift+F** on macOS).
Choose **Enable session indexing** on the computer whose history you want to
search. Constellation keeps the index on that computer and preserves the source
transcripts. Metadata browsing remains available before indexing is enabled.

Search ordinary words, a quoted phrase, a code identifier or a path. The
**Conversations** scope searches user and assistant messages;
**Conversations and identifiers** also includes session metadata and identifiers.
Tool output is outside the released upstream search scope. `repo:` and `path:`
operators narrow repository labels and complete paths respectively.

Use the agent checkboxes, project folders, Since date and host selection to
narrow results. **All agents** selects the entire catalog; **Clear agents**
intentionally returns no agent results. Group by agent, project or day, save a
search, or reuse its `#sessions` URL state. **Load more sessions** retrieves the
next page. A query/index change can invalidate a cursor; rerun the search from
its first page if that is reported.

Open a result to see its full first prompt, recent messages, model, branch,
tokens, source information and supported child sessions. Match highlights are
rendered as text. Copy the prompt, provider session ID, original log path or
verified resume command. SQL providers use a shared database and may have no
standalone log file; their containing folder can still be opened.

**Resume session** rechecks the original source and working directory, then
opens a managed interactive terminal. Normal shell permissions and the
Emergency Lock apply. A missing/replaced transcript is never substituted with
another session. Remote sessions resume on their original computer; open that
computer's terminal to interact with them. If that host returns no managed
session receipt, Constellation reports the launch as unconfirmed; inspect the
source computer's terminal before trying again.

The terminal's **Complete output log** exposes every page of retained output,
with byte ranges, first/previous/next navigation and copying of the current page.
Interactive scrollback and the ordinary output preview are bounded for
responsiveness; the saved log keeps the earlier output. The desktop has its own
read position, so another connected client reading a process cannot consume the
desktop's copy. Opening a saved terminal replays its output in bounded windows.

## Sources and retention

The catalog supports Claude, CodeBuddy, Qoder, Codex, Hermes, Pi, OMP, Prime
Agent, Cursor, Antigravity, Rovo Dev, GitHub Copilot, OpenCode, OpenCode 2, ZCode,
Grok, OpenClaw, Devin, Droid, Cline, Kimi, Muse, Jcode and Kiro.

Default provider folders are discovered within the app's allowed filesystem
roots. **Index settings and source coverage** shows progress and per-source
failures, accepts an optional retention window, and accepts explicit source
configuration. Example keys include `codexSessionsDir`,
`additionalCodexSessionsDirs`, `claudeProfileProjectsDirs`,
`opencodeAccountDataDirs` and `wslHomeDirs`. These settings do not widen the
existing allowed folders. Grant a folder in the app's normal filesystem
settings before configuring it as a source.

Filesystem changes trigger indexing without a recurring idle scan. **Refresh
index** reconciles current files explicitly. **Clear derived index** deletes
only searchable cache data; it preserves original transcripts and the saved
consent setting. Disable indexing to stop its worker.

## Other computers and WSL

Under **Connected search hosts**, add a Constellation MCP endpoint you operate,
its bearer token and, if needed, a relay device ID. Select the new host in the
host filter. Each host keeps its own index and controls its own consent.
Configure HTTPS for nonlocal endpoints; plain HTTP is accepted only on loopback.
Unavailable or disabled hosts remain visible in the results' coverage report.

For Windows/WSL sources, explicitly configure an approved UNC home such as
`\\wsl.localhost\Ubuntu\home\your-user`. The distro must already be running.
Reading guest SQLite histories additionally requires Node.js 24+ with
`node:sqlite` on that distro's noninteractive PATH and the `wslpath` utility.
Constellation supplies the reader but installs no guest software and does not
start stopped distros. Missing prerequisites appear as source issues. You can
also run Constellation inside the distro and add it as a normal search peer.

## CLI

The installed CLI queries the same backend without starting an MCP server:

```sh
project-constellation sessions status --json
project-constellation sessions enable
project-constellation sessions list --agent claude --limit 40
project-constellation search '"database migration"' --agent codex --fresh --json
project-constellation search --query 'retry policy' --debug
project-constellation search --index-status --json
project-constellation search 'retry policy' --path /work/project --since 2026-11-01
project-constellation sessions details SESSION_HISTORY_ID --host PEER_ID
project-constellation sessions resume SESSION_HISTORY_ID
project-constellation sessions configure --history-days 90 --roots-json sources.json
```

`sessions resume` prints a validated command or JSON plan; desktop Resume starts
the interactive terminal. Repeat a paged command with `--cursor` from its
previous response. Use `sessions peer --name NAME --endpoint HTTPS_URL
--token-env ENVIRONMENT_VARIABLE` to configure a peer without putting a token in
the command line. `sessions --help` lists the complete surface. Exit code 2
indicates an unavailable/incomplete result or a rejected cursor, while exit code
1 indicates invalid input or an operation error.

The Orca spellings `--query`, `--index-status` and `--debug` are supported. An
index-status request rejects query filters instead of silently ignoring them.
Folder filters use explicit paths; no private Orca project or account registry
is imported. Phrase matching follows the pinned engine, including its limit on
phrases spanning long-message chunk boundaries.

For exact provenance, test coverage and target-machine acceptance limits, see
[the 0.27.0 parity and acceptance record](https://github.com/Herbertofury/Project-Constellation/blob/main/docs/SESSION-HISTORY-PARITY-0.27.0.md).
