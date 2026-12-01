# PCX-029 PC Bridge / MCP Bridge

A secure local-PC bridge for Project Constellation. It exposes a deliberately small set of truthful MCP tools instead of handing an AI an unrestricted shell.

## What works

- MCP `2026-07-28` discovery through `server/discover`.
- Legacy `2025-11-25` initialization for stdio clients.
- Stable tool IDs: `pc.status`, `fs.stat`, `fs.list`, `fs.read_text`, `pc.run_allowed`.
- Filesystem confinement to configured roots using resolved real paths, including symlink-escape protection.
- Configurable directory and file bounds, with explicit truncation metadata.
- Command execution only through administrator/user-defined command IDs; arbitrary command strings are rejected.
- HTTP mode binds to `127.0.0.1` by default and requires a >=32-character bearer token.
- Both transports reject requests above 2 MiB of received bytes and remain available for subsequent valid requests.
- Fixed commands have bounded deadlines and independently capped stdout/stderr; timeout cleanup captures Linux descendants, handles the Windows process tree, and has an explicit process-group fallback on other POSIX systems.
- Structured stderr audit events; stdout remains protocol-only in stdio mode.
- Windows installer can register persistent HTTP mode as a per-user logon Scheduled Task.

## Requirements

- Windows 11 (primary target; stdio tests are cross-platform)
- Node.js 22+

## Quick local stdio install

From PowerShell in this `pc-bridge` directory:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\windows\install-pc-bridge.ps1 -Mode stdio
```

The script installs to `%LOCALAPPDATA%\PCX-029-PC-Bridge` and prints the exact command an MCP host should launch.

## Persistent local HTTP mode

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\windows\install-pc-bridge.ps1 -Mode http -Port 8765
```

This creates the per-user Scheduled Task `PCX-029 PC Bridge`, listens on `http://127.0.0.1:8765/mcp`, and stores a cryptographically random bearer token in the current user's `PCX_BRIDGE_TOKEN` environment variable.

Retrieve it with:

```powershell
[Environment]::GetEnvironmentVariable('PCX_BRIDGE_TOKEN','User')
```

Do **not** port-forward 8765 directly to the public internet. If a remote MCP client must reach the bridge, put an authenticated TLS tunnel/reverse proxy in front of it and keep the bridge itself loopback-bound.

## Configure what the AI can see/do

Edit:

```text
%LOCALAPPDATA%\PCX-029-PC-Bridge\config.json
```

`roots` controls visible filesystem locations. `commands` maps stable IDs to exact executables and fixed arguments. Example:

```json
{
  "roots": ["%USERPROFILE%\\Desktop", "%USERPROFILE%\\Documents"],
  "commands": {
    "hostname": { "file": "hostname.exe", "args": [] },
    "systeminfo": { "file": "systeminfo.exe", "args": [], "timeoutMs": 30000 }
  }
}
```

There is intentionally no `shell` field and no user-supplied command line in `pc.run_allowed`.

An explicit `"commands": {}` disables every command, including the defaults. An
explicit `"roots": []` disables filesystem access. Invalid permission maps or
path lists fail startup; they do not silently restore default access. Tool calls
reject unexpected arguments, so a caller cannot replace a configured executable,
add shell flags, or supply a different argument list.

`maxListEntries` accepts 1–10,000 (default 500), `maxReadBytes` accepts 1–1,048,576
(default 1 MiB), and `commandTimeoutMs` accepts 100–60,000 milliseconds (default
15 seconds). A fixed command may set its own `timeoutMs` within the same range.
`tools/list` reports the configured file and directory limits. A file read is a
UTF-8 prefix capped by source bytes; a partially cut character can appear as a
replacement character. Its `bytesRead` and `truncated` fields describe the actual
read.

Command output retains at most 1 MiB per channel and reports `bytes` and
`truncated` independently for stdout and stderr. Nonzero exit codes and terminating
signals remain visible in the result. Timeouts return `PCX_COMMAND_TIMEOUT` with
`cleanupScope`, `scopeCleanupConfirmed`, and `treeCleanupConfirmed`. Linux
captures descendants before signaling (including children detached into another
session), checks their kernel start times and ancestor identities before each
signal, and confirms that the captured processes have stopped. Procfs identity
checks and signals are separate operations, so they cannot provide a kernel
pidfd's atomic protection against reuse between the final check and the signal.
Capture is capped
at 8,192 processes with bounded scan, signal, and verification deadlines; its
receipt includes `capturedProcessCount` and `processSnapshotComplete`. An earlier
double-fork can have been reparented before a snapshot, so Linux never labels this
evidence as whole-tree containment. Other POSIX systems explicitly report their
process-group fallback. Windows uses the bounded `taskkill /T` helper while the
original parent remains live.

If cleanup cannot be confirmed, the result says so. The extra cleanup wait is
capped at three seconds. Configured commands still run with the current account's
permissions; this command runner is not an OS job or cgroup sandbox.

## Protocol examples

Modern discovery:

```json
{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28"}}}
```

List tools:

```json
{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
```

Read bridge status:

```json
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"pc.status","arguments":{}}}
```

## Verification

```powershell
npm test
```

The suite starts the real stdio and HTTP servers with temporary, task-owned
fixtures. Its 23 tests cover both protocol versions, configured tool bounds,
allowed reads, symlink/junction and sibling-prefix escapes, malformed JSON,
multibyte request limits, empty/prototype command permissions, fixed arguments,
file and output byte limits, nonzero exits, invalid startup configuration,
bearer authentication, aborted requests, and recovery after errors. The timeout
tests launch real ordinary and detached descendants and verify that both
processes stop and their heartbeats cease before testing the next MCP call.
An additional identity regression proves that stale child or ancestor process
IDs are rejected before a signal is sent.

The required compatibility workflow executes this same suite on Linux and
Windows. Windows fixtures use directory junctions and decoded filesystem URLs,
so they do not require Developer Mode or symbolic-link privileges. Passing these
fixtures establishes the tested local capabilities; it does not establish a
remote ChatGPT connector or target-account installation.

## Trust model

The bridge assumes the operating-system account is trusted. MCP transport authorization is an additional boundary, not a replacement for Windows account security. Keep roots narrow. Keep command IDs minimal. Never place secrets in config files or commit bearer tokens. Server identity metadata is diagnostic only and must never be treated as an authorization signal.

## Roadmap after the core bridge is proven on the user's PC

1. Add an authenticated remote connector/tunnel profile selected for the actual ChatGPT client surface in use.
2. Add optional screen-capture and app/window inspection as explicit opt-in capability modules, disabled by default.
3. Add opt-in write/mutation tools with per-capability policy and audit receipts instead of a blanket shell.
4. Add Windows named-pipe/service transport if it improves the chosen client integration.
5. Run official MCP conformance alongside project-owned end-to-end capability fixtures.

The acceptance rule is strict: discovery or a transport handshake never counts as proof that a PC capability works. A capability is green only after the real local operation executes and its result is observed through MCP.
