# Session History parity and acceptance — 0.27.0

## Reference and scope

Constellation incorporates the released Orca Session History discovery, parsers,
SQLite index, query planner, transcript preview readers, subagent readers and
shell-specific resume builders. The reference is **Orca v1.4.284**, commit
`d02f63665294434d86853308bdff93e484b43ca2`, released on 30 November 2026. It is
MIT licensed, copyright 2026 Lovecast Inc.

- [Exact upstream release](https://github.com/stablyai/orca/releases/tag/v1.4.284)
- [Pinned source](https://github.com/stablyai/orca/tree/d02f63665294434d86853308bdff93e484b43ca2)
- [Official Session History guide](https://orca.dev/docs/agents/session-history)
- [Official CLI reference](https://orca.dev/docs/cli/reference)
- [Rebuild instructions](../tools/session-history/README.md)
- [Source, adapter and output hashes](../desktop/src/session-history/upstream/provenance.json)

The released source is authoritative where live documentation describes a
different version. In particular, this release indexes user and assistant
conversation text and identifiers; **tool output is not searchable**. The `all`
scope adds identifiers, not tool output. Gemini is not a separate provider in the
pinned 24-provider catalog. The supported Antigravity CLI store uses `.gemini`.

This is a Session History integration into Constellation's existing host,
permissions, MCP transport, desktop and terminal. It does not copy Orca's complete
IDE, account manager, native-chat fork UI or terminal daemon. Configured account
and profile directories are supported; importing an Orca account manager's
private credential registry is not implemented or implied.

## Capability matrix

| Capability in the released boundary | Constellation behavior | Acceptance evidence |
| --- | --- | --- |
| Provider discovery and exact native formats | The same 24 parsers and source registry, including JSONL, JSON trees, Markdown/text formats, compressed Codex archives and SQL stores | `session-history-providers.test.mjs`: real synthetic formats for every catalog entry; native `node:sqlite` databases |
| Profiles and additional stores | Default stores, explicit provider roots, additional Codex homes, Claude profiles, OpenCode account data directories and WSL homes | Provider suite and service configuration validation; owner-specific account layouts still need owner acceptance |
| Browse before search opt-in | Explicit metadata browsing works while the search index is disabled; status and search do not start an index without consent | Consent test verifies no index file and no worker on disabled status/search |
| Durable indexing consent | Enabled state is saved before any index worker starts; disabling terminates reads; settings transitions are serialized | Service consent and concurrent-settings tests |
| Full conversation indexing | Released user/assistant transcript consumers, approximately 8,000-character chunks, source identity and incremental cursors | Long first-prompt, appended/replaced files, incomplete JSONL tails and restart tests |
| Index lifecycle and repair | SQLite schema, WAL and rebuild logic from the pinned source; bounded retention; corruption rebuilds derived data | Service restart/clear and query corruption tests verify original transcripts remain intact |
| Automatic refresh | Event-driven filesystem notifications with a 350 ms debounce, plus explicit Refresh; no recurring idle scan timer | Real local file notification test; actual isolated filesystem-helper notification test |
| Query planning and ranking | Released phrase, token, identifier, typo-repair, AND/OR fallback and weighted BM25 planner; conversation/all scopes | Query suite covers phrases, punctuation, case, Unicode, paths, misspellings and tool-text exclusion |
| Query operators | Released `repo:` and `path:` parsing and matching; repository label differs from a complete path | Query operator and literal-path tests |
| Filters and sorting | Agent selection including an explicitly empty selection, project paths, since date, newest/relevance; browse created/updated ordering | Query, service and CLI tests; production UI test assertions |
| Bounded search, complete browse | Search reports its candidate/query/snippet bounds. Browse inventories all discovered sessions and pages lazily | 625 real JSONL sources are all browseable; broad search explicitly reports the candidate boundary |
| Search pagination | Released query/generation/incarnation-bound cursor validation; changed indexes reject stale cursors | Multiple-page, malformed-cursor, changed-query, append and rebuild tests |
| Forked and child sessions | Released prefix deduplication and Claude/OMP child transcript readers | Fork-folding, child identity and preview tests |
| Preview and evidence | Full first user prompt, released last-five-message preview, metadata, tokens, source status and escaped match highlighting | All-provider first prompts, long prompt and preview tests; browser checks target actual engine markers |
| Desktop navigation | Session History view, all/clear agent controls, host and folder filters, grouping/fold persistence, saved searches, URL state, lazy loading, keyboard shortcut | `ui-regression.py` exercises production renderer against the real backend; browser execution is a release gate |
| Copy and open actions | Resume command, prompt, provider session ID and standalone log path; open original file/folder/project through existing host permissions | Exact-ID service action-plan tests; browser assertions for source actions |
| Shared-database source actions | SQL sessions expose the database folder; a nonexistent standalone transcript file is not fabricated | Service source resolver and open-plan tests |
| Resume | Exact source is reparsed and its identity revalidated, then the released provider command is launched in Constellation's managed PTY | Replacement/deletion and command-plan tests; separate real TTY and packaged-runtime gates |
| Complete terminal output | Independent 256 KiB byte windows keep another reader from consuming desktop output. Active replay is bounded; the complete saved log has first/previous/next pages and byte ranges beyond xterm's 10,000-line scrollback | Browser regression interleaves another real reader and pages all 10,025 retained lines with contiguous offsets and a bounded DOM; hosted execution is required |
| Resume across hosts | The owning host validates and executes; a remote command is never launched locally. Execution requires a managed-session receipt, and a plan-only response remains explicitly unconfirmed | Real HTTP MCP federation and tool-boundary tests cover routing, receipt checks and permission revocation during peer status waits |
| Host federation | Explicit authenticated MCP peers, independent consent, source-host attribution, released host-ID round-robin relevance merge, global newest ordering and per-host cursor state | Two real local HTTP MCP servers with separate real SQLite indexes; both relevance/newest pagination, partial-host and stale-page tests |
| Native CLI | `sessions` and `search`, positional or `--query` input, `--index-status`, `--debug`, structured/human output, filtering, pagination, consent/configuration, peers and verified resume command | Actual child-process CLI tests verify spelling aliases, conflicting-flag rejection, exit and absence of a listening server or printed server credential URL |
| Shutdown and revocation | Active workers stop before settings transitions are joined; HTTP peers abort immediately; closed instances refuse queued or new work | Real in-flight indexing and hanging HTTP peer shutdown tests |
| WSL file stores | Explicit approved UNC roots, running-distro admission, killable read-only filesystem child and event-driven notifications | Real helper filesystem test plus mocked Windows bridge/admission tests; physical WSL remains an owner-machine gate |
| WSL SQL stores | Existing guest Node 24+ with `node:sqlite`; materialized pinned reader, `wslpath` translation, guest path policy and hard-deadline framed transport | Actual generated guest reader parses SQLite and denies out-of-scope paths and symlink escape; Windows command sequencing tests |
| WSL resume | A private structured `wsl.exe` argument plan launches the Linux provider command through the managed PTY. The separately copyable PowerShell command must describe exactly the same arguments | Frozen-argument, command-agreement and public-override rejection tests; installed provider CLI/physical WSL terminal acceptance remains required |

### Released provider catalog

Claude, CodeBuddy, Qoder, Codex, Hermes, Pi, OMP, Prime Agent, Cursor,
Antigravity, Rovo Dev, GitHub Copilot, OpenCode, OpenCode 2, ZCode, Grok,
OpenClaw, Devin, Droid, Cline, Kimi, Muse, Jcode and Kiro.

OpenCode's two supported schema generations are separate catalog entries. The
tests use real database files for SQL-backed providers, rather than replacing
their SQL reader with a mock.

## Boundaries that remain visible to the user

The released planner bounds query text, expanded terms, candidate work and
snippets. In the pinned implementation those include 512 query code units,
48 ordinary terms, 64 expanded terms, 600 candidates and 512-character evidence
snippets. Results expose truncation; the UI and CLI ask users to narrow a query
when a boundary is reached. These limits do not silently cap the browse catalog.
The pinned engine does not match a quoted phrase spanning the boundary between
its approximately 8,000-character message chunks; that is an upstream behavior,
not a claim of arbitrary cross-chunk phrase matching.

Folder scopes map directly to the same source-path filters. Constellation uses
explicit paths instead of importing Orca's private `projectKey`/`worktreeId`
registry. Multiple approved paths cover a project with multiple worktrees, but
automatic registry/credential migration is not supplied by this feature.

An unavailable host, disabled peer, failed source root, absent runtime, permission
revocation or stale cursor is not reported as a complete successful search. A
recovered or changed host invalidates the previous aggregate page. Peer consent
can only be changed on that peer. Search does not upload transcripts to a new
cloud service; a configured authenticated client can read the search results it
requests through the existing MCP connection.

Filesystem permissions apply inside imported metadata readers, stream readers
and every read-only SQLite open. Derived cached text loses visibility when the
source permission is revoked. Actions accept opaque catalog IDs, revalidate the
original path/identity, and do not accept paths or commands extracted from
transcript text. Shell permission and the Emergency Lock continue to apply when
executing a resume command. Copying its validated plan does not execute it.

Remote resume and open actions recheck the caller's current permission after
waiting for peer status and connection setup, immediately before dispatch. A
remote resume is confirmed only when the host returns a managed session ID and
recognized lifecycle status. A command-only reply remains unconfirmed; the UI
asks the user to inspect the source host and never retries the command locally.

Remote peers are explicit local configuration. HTTP is limited to loopback;
other endpoints require HTTPS. Redirects, URL user credentials, query strings
and fragments are rejected. Bearer tokens are excluded from peer reads and
general configuration responses, and errors redact the configured token.
The trusted desktop form clears the token after saving. CLI configuration reads
a token from a selected environment variable instead of a command-line value.

## WSL runtime details

Configure only approved `wslHomeDirs` or explicit provider roots, for example
`\\wsl.localhost\Ubuntu\home\your-user`. Constellation first checks the running
distro list; it never installs a distro, installs Node, downloads guest binaries,
or starts a stopped distro to index history. SQL discovery requires an existing
Node.js 24 or newer on the guest's noninteractive PATH, with working
`node:sqlite`, plus `wslpath`. A missing runtime reports a degraded root with an
actionable explanation. Running Constellation inside WSL and configuring it as
a peer is also supported.

The host filesystem helper and guest SQLite helper are copied from the packaged
licensed bundles into content-addressed files in the application's session state
directory. They therefore work without asking a Linux process to open an
Electron `app.asar` virtual path. The host fork sets `ELECTRON_RUN_AS_NODE=1`,
uses a restricted environment, and has its own filesystem policy. The guest
reader receives only approved paths for that distro, uses the upstream framed
protocol and hard deadline, and checks canonical targets before SQLite reads.
Native SQL providers use a worker thread, not an `app.exe` subprocess.

WSL file notifications run inside a killable helper after running-distro
admission. Filesystem/backend notification failures are visible and explicit
Refresh remains available. Physical WSL networking, 9P behavior, installed CLI
availability and actual owner profiles cannot be certified from a Linux
container or an injected Windows command runner.

## Executed checks and remaining release gates

On the development runner, Node 24.22.3 executed **55 session-history tests,
55 passed, zero skipped**, including the 24 provider subtests, real HTTP peers,
actual CLI processes, real SQLite readers, permission checks and real filesystem
events. `node tools/session-history/build.mjs --check` verified all **11 output
files against 369 pinned source inputs**, the adapter hashes and locked build
dependencies. The generated provenance file records the complete set.

The browser test was extended to load the real Session History renderer and
xterm assets, use 47 synthetic real-backend sessions, exercise search/filter/
pagination/prompt/hash/saved-search behavior, and interact with an actual OS PTY.
Additional assertions cover shared-SQLite source-folder controls, an independent
output reader, both terminal input surfaces, and complete output beyond the
interactive terminal's scrollback limit. The renderer keeps no aggregate log
string: xterm writes are awaited in bounded windows, the ordinary output preview
is bounded, and the full saved log is read separately in explicit pages. Original
disk logs remain complete.
Its local launch was blocked because the supplied Chromium launcher had no
Chromium binary. Its presence in the source is **not** an executed browser pass.
The release workflow must supply the hosted result and screenshots before
claiming that gate passed. Screenshot names are
`session-history-search.png`, `session-history-narrow.png`, and
`session-history-resume-terminal.png` under `desktop/test-results/`.

Packaged Electron provider/worker/PTY proof, Windows desktop proof and the hosted
browser result belong in the release receipt. An actual owner-profile session,
owner-account remote connection and physical WSL distro also remain explicit
acceptance work until executed. This document separates implemented parity from
those runtime gates; it is not a blanket assertion that every target machine has
already passed.
