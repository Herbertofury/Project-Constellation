# Project Constellation 0.27.0

## Session search, native activity and durable recovery

Find the conversation where you solved a problem, inspect the original context,
and resume it in an interactive terminal. Keep active browser work visible in a
native Windows Activity Center, with recovery that remembers what it has already
done across reloads and reconnects.

### Session History

- Integrates the released Orca v1.4.284 provider parsers, SQLite FTS5 query engine,
  query planning, ranking, evidence snippets and index lifecycle, pinned to
  `d02f63665294434d86853308bdff93e484b43ca2`. MIT notices and exact build provenance
  ship with the engine. See the [parity record](Session-History).
- Supports all 24 released providers: Claude, CodeBuddy, Qoder, Codex, Hermes,
  Pi, OMP, Prime Agent, Cursor, Antigravity, Rovo, Copilot, OpenCode 1 and 2,
  ZCode, Grok, OpenClaw, Devin, Droid, Cline, Kimi, Muse, JCode and Kiro.
- Searches user and assistant messages, with optional identifier matching;
  supports phrases, punctuation, relevance, newest activity, provider and project
  filters, dates, paginated search, complete session browsing, grouped results
  and saved searches. Broad searches report the upstream candidate boundary.
- Shows the full first prompt, the latest five preview messages, metadata,
  subagents, source availability and index coverage. Copy prompts, IDs, log paths
  and resume commands; open validated source and project locations.
- Resumes eligible local sessions through a real PTY and xterm terminal, with
  keyboard control, resize, Unicode, persistent output and confirmed shutdown.
- Aggregates explicitly configured authenticated MCP hosts while retaining the
  origin of every session. A remote resume executes on its source computer;
  peer commands never run accidentally on the local computer. Host failures and
  stale pagination are visible.
- Adds `project-constellation sessions` and `project-constellation search` CLI
  commands over the same service, including JSON output and peer configuration.
- Requires explicit local indexing consent. The index stays on its host; source
  files remain intact. Filesystem permission changes invalidate cached access.
  Filesystem events drive refreshes without an idle polling loop.

### Native Activity Center

- Adds a taskbar window alongside the existing tray controls, with attention
  summaries, thumbnail/tooltip feedback and a complete attention-first list.
- Preserves browser, profile, chat, URL and run identity when focusing work.
- Uses coalesced immutable snapshots, a bounded action queue, persisted private
  display settings and explicit window/thread/GDI cleanup. The window follows
  the existing hub lifetime and does not keep an idle hub alive by itself.
- Keeps failed, cancelled, incomplete, queued, waiting, running and completed
  states distinct, including browser-to-native transport.

### Recovery and capture

- Approval continuation records durable intent before an exact named GitHub or
  Google Drive conversation-scoped action. It rechecks policy, document and
  route immediately before dispatch and does not retry an uncertain action.
- One-time approval fallback is off unless explicitly enabled. Permission scans
  do not resume paused output, send a message, or click provider Retry.
- Scheduled recovery binds the exact task/run/conversation, deduplicates actions
  by actual assistant-output progress, preserves closed/unverified attention
  records and isolates failures between tasks. Streaming cannot perpetually
  postpone its own wake notification.
- Ships the optional Task Recovery companion as a separate ZIP. It starts
  paused, creates no unsolicited tab, uses finite one-shot leases, and never
  reloads the page automatically. Enable one continuation controller at a time.
- Hidden-file metadata capture uses bounded drains and durable acknowledgements
  before marking an item seen. Failed acknowledgements, backlogs and page-cache
  restores preserve retryability and deduplication. Download-only controls retain
  explicit filenames, including extensionless names, before URLs appear; later
  URL promotion keeps the same artifact identity.

### Durable terminal output and lifecycle

- Real terminal output stays on disk through bursts, slow storage and process exit.
  The reader uses independent byte cursors, so an agent reading output does not
  consume the desktop view. The terminal and the complete-log viewer read bounded
  pages; every retained byte remains accessible.
- A narrowly pinned and verified node-pty output-drain patch fixes the reproduced
  POSIX slow-disk tail-loss case. Real Unicode, raw input, resize, stop and delayed
  write tests preserve exact output.
- Windows terminal completion joins the owned input socket and output worker.
  Native-exit observations prevent late process signaling during drainage;
  cleanup failures remain explicit and input after exit is rejected.
- A process that exits naturally during a Windows stop request still joins its
  durable output and close barriers. Genuine termination, output and metadata
  failures remain errors; a missing PID alone never establishes clean shutdown.
- Disconnecting a relay preserves a borrowed desktop workspace. A standalone
  device agent closes its own index, subprocesses and active work, including
  handlers still initializing when shutdown begins.

### Compatibility and measured efficiency

- Restores the optional PC Bridge adapter with explicit command replacement,
  strict path admission, bounded byte output, authenticated HTTP, real process
  timeout cleanup and Windows PowerShell compatibility tests.
- Source packaging reads immutable Git objects through one streaming batch
  process, verifies each object hash and streams the final ZIP checksum.
  Seven interleaved pairs produced 14 identical complete archives; median time improved
  from **3.011 s to 0.595 s (5.06×)** and median maximum RSS fell from
  **63,172 to 59,856 KiB**. These measurements describe source packaging on the
  recorded machine and corpus, not every application operation.
- Retains every existing release workflow and adds required Linux/Windows PC
  Bridge acceptance. Browser, native Windows, setup/repair/rollback, packaged
  Electron, source identity, artifact hashes and post-publication readback remain
  release gates.

## Install and try

Use the matching Windows Setup asset for the native hub and browser sensors, and
the Desktop installer or portable ZIP for the integrated workspace. In Desktop,
open **Session history** or press **Ctrl+Shift+F**, enable local indexing, inspect
source coverage, and search a phrase from an existing agent session. Choose
**Resume session** to continue in Terminal. Configure additional source roots or
search hosts in that view when needed.

The optional Task Recovery ZIP includes its own installation and activation
guide. Keep it paused when Constellation's built-in scheduled recovery already
controls the same tasks.

## Acceptance boundaries

This is a **prerelease**. Physical audio/notification visibility, enrollment of
the owner's actual browser profiles, signed-in Google/GitHub backup-and-restore,
permanent Firefox signing and Windows publisher signing remain separate target
acceptance. WSL reader support requires an approved running distribution and a
usable guest Node runtime; unavailable sources are reported explicitly.

The upstream release searches conversation text and optional identifiers;
arbitrary tool-output search is outside that released scope. Existing upstream
query/long-message limits remain disclosed in coverage and parity documentation.
An indexed source does not establish that its agent CLI is installed or signed
in; resume uses the actual provider command and local shell policy.

The matching release tag, completed hosted workflow and published receipt
establish executed acceptance. Prepared tests or cross-compilation alone do not.
