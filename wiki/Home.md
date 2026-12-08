# Project Constellation Wiki

[Release 0.27.18](Release-0.27.18) keeps new accounts in the pane where the form was opened.

[Release 0.27.17](Release-0.27.17) withholds pending reads when existing access stops.

[Release 0.27.16](Release-0.27.16) provides guarded batch reads.

[Release 0.27.15](Release-0.27.15) can preserve exact line endings before local text edits.

[Release 0.27.14](Release-0.27.14) protects unrelated bytes during local text edits.

[Release 0.27.13](Release-0.27.13) keeps known offline incidents ahead of healthy activity in the taskbar preview.

[Release 0.27.12](Release-0.27.12) reports Home navigation failures in the focused account.

[Release 0.27.11](Release-0.27.11) makes open taskbar issues readable without relying on color.

[Release 0.27.10](Release-0.27.10) bounds how long stale evidence can keep an agent marked Running.

[Release 0.27.9](Release-0.27.9) keeps newly opened tabs in their originating split pane.

See [Release 0.27.8](Release-0.27.8) for accurate load errors and safer conversation restore. [Release 0.27.7](Release-0.27.7) documents nearby tab selection.

See [Release 0.27.3](Release-0.27.3) for named-account tabs, chat restore, and adjustable split panes.

See [Release 0.27.2](Release-0.27.2) for isolated sessions, split panes, and the sidebar fix.

See [Release 0.27.1](Release-0.27.1) for the browser session and owner-stop changes.

Project Constellation is a privacy-first Chrome extension that preserves ChatGPT conversations, turns them into durable local knowledge, and helps recover safely when long chats or browser sessions become fragile.

Version **0.27.0** adds Session History with all 24 released Orca providers,
local SQLite indexing, paginated search, complete session browsing and interactive
terminal resume. A native Windows Activity Center keeps browser work visible
from the taskbar. Durable approval and scheduled-recovery journals retain action
identity across reloads and reconnects. Existing profile controls, conversation
runway reserves and local checkpoints remain available. Read
[what changed](Release-0.27.0), [Session History](Session-History), the
[Windows setup guide](Windows-Setup), [Agent Monitor guide](Agent-Monitor) and
[runway guide](Conversation-Runway).

The compact installer includes native tools and stages browser sensors. Enable
a sensor in every browser/profile you want to monitor. The full desktop shell
also ships separately as an installer and portable ZIP. The release is a
prerelease while Firefox signing, Windows publisher signing and owner account
acceptance remain open. Check the actual [GitHub release and runtime receipts](https://github.com/Herbertofury/Project-Constellation/releases/tag/v0.27.0)
for executed evidence.
## Start here

- [Install Project Constellation](Installation)
- [Configure Google Drive and GitHub](OAuth-and-Provider-Setup)
- [Review AI provider support](AI-Provider-Support)
- [Understand the features](Features)
- [Troubleshoot a problem](Troubleshooting)
- [Recover or restore data](Recovery)
- [Inspect scheduler recovery](Scheduler-Recovery)

## For maintainers

- [Architecture](Architecture)
- [Folder structure](Folder-Structure)
- [ChatGPT integration](ChatGPT-Integration)
- [AI provider support](AI-Provider-Support)
- [Performance behavior](Performance)
- [Development and building](Development-and-Building)
- [Updating](Updating)
- [Security and privacy](Security-and-Privacy)
- [Contributor and agent continuation](Contributor-and-Agent-Continuation)

The canonical source is [Herbertofury/Project-Constellation](https://github.com/Herbertofury/Project-Constellation). ProjectDump is retained only as historical provenance; Project Constellation no longer depends on it.

Before enabling remote sync, read the [privacy policy](Privacy-Policy). Maintainers should use the [production release process](Release-Process) so the public source, packaged artifacts, Wiki and release receipts remain one verified state.

## Session search and durable recovery

See [Release 0.27.0](Release-0.27.0) and [Session History](Session-History) for the new desktop search, interactive resume, native Activity Center and recovery behavior.
