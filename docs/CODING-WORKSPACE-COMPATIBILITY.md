# Coding workspace compatibility

Reference: [Coding Tools MCP contract](https://github.com/xyTom/coding-tools-mcp/blob/9f37c8313344d7a3e4486dacbd36bb0c3a59b48d/SPEC.md)
(Apache-2.0 upstream; no upstream code copied). Track the Constellation bridge
and its acceptance separately under [PCX-029](https://github.com/Herbertofury/Project-Constellation/issues/19).
This is a capability comparison, not a drop-in or complete parity claim.

| Upstream capability | Constellation status |
| --- | --- |
| File reads, listing, and text search | Local equivalents exist. Prefer explicit folder selection, bounded reads, and exact text when a subsequent edit depends on it. |
| Structured writes and multi-file patches | SHA-256 guarded text edits exist. Transactional multi-file patches and rollback compatibility are not verified. |
| Process output, input and stop | Managed local process equivalents exist. Do not treat a selected filesystem root as an OS shell sandbox, or enable a remote/public shell by default. |
| Git status, diff, log, show and blame | Dedicated equivalent tools have not been qualified; do not call arbitrary shell an equivalent safe catalog. |
| Image return | Existing attachment-bearing calls are separate from upstream workspace image compatibility. |
| Health, transport and authentication | Loopback MCP is tested separately from the browser bridge and hosted relay. Authentication, live provider delivery, and capability scope must be qualified on the actual route. |

In Connections, **Add coding folder** opens the native picker and adds only the
selected folder if the owner confirms it. Canceling makes no change.
**All accessible files** is a separate filesystem setting: it does not elevate
the Windows process, activate shell or desktop access, or register a chat
connector. MCP clients cannot edit host permission settings through the tool
catalog or by invoking the setting operation by name.

Local qualification uses a disposable folder and an authenticated loopback
session. It reads and checksums a CRLF file, applies a guarded edit, rejects
an old checksum, and refuses a neighboring file outside the scope. It does
not install anything, connect a signed-in ChatGPT chat, test a public endpoint,
or qualify standard versus Pro chat support. Installation and live acceptance
remain separate work.
