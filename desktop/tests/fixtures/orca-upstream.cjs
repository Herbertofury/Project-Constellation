/* Orca session search, MIT Copyright (c) 2026 Lovecast Inc. Pinned v1.4.284. See LICENSE.orca and provenance.json. */
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// tools/session-history/fixtures-entry.ts
var fixtures_entry_exports = {};
__export(fixtures_entry_exports, {
  appendOpenCodeSqliteTurn: () => appendOpenCodeSqliteTurn,
  writeAntigravityScannerFixture: () => writeAntigravityScannerFixture,
  writeJcodeSessionFixture: () => writeJcodeSessionFixture,
  writeMuseScannerFixture: () => writeMuseScannerFixture,
  writeOmpScannerFixture: () => writeOmpScannerFixture,
  writeOpenCodeSqliteDatabase: () => writeOpenCodeSqliteDatabase,
  writePrimeAgentScannerFixture: () => writePrimeAgentScannerFixture
});
module.exports = __toCommonJS(fixtures_entry_exports);

// build/references/orca/src/main/ai-vault/scanner-fixtures/session-scanner-test-fixtures.ts
var import_promises = require("node:fs/promises");
var import_node_path3 = require("node:path");

// tools/session-history/adapters/path-policy.ts
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_path = __toESM(require("node:path"), 1);
var import_node_worker_threads = require("node:worker_threads");
function canonical(value) {
  let current = import_node_path.default.resolve(value);
  const missing = [];
  for (; ; ) {
    try {
      return import_node_path.default.join(import_node_fs.default.realpathSync.native(current), ...missing.reverse());
    } catch (error) {
      if (!["ENOENT", "ENOTDIR"].includes(error.code)) throw error;
      const parent = import_node_path.default.dirname(current);
      if (parent === current) throw error;
      missing.push(import_node_path.default.basename(current));
      current = parent;
    }
  }
}
function contains(root, value) {
  if (process.platform === "win32") {
    const a = wslPath(root), b = wslPath(value);
    if (a || b) return !!(a && b && a.distro.toLowerCase() === b.distro.toLowerCase() && (b.linuxPath === a.linuxPath || b.linuxPath.startsWith(a.linuxPath.replace(/\/$/, "") + "/")));
    root = root.toLowerCase();
    value = value.toLowerCase();
  }
  const relative = import_node_path.default.relative(root, value);
  return relative === "" || !relative.startsWith(".." + import_node_path.default.sep) && relative !== ".." && !import_node_path.default.isAbsolute(relative);
}
function policyRoots() {
  const roots = (0, import_node_worker_threads.getEnvironmentData)("constellation-session-allowed-roots");
  if (!Array.isArray(roots)) throw new Error("Session filesystem policy was not initialized");
  return roots;
}
function denied() {
  const error = new Error("Session source is outside the configured allowed folders");
  error.code = "EACCES";
  throw error;
}
function wslPath(value) {
  const match = /^\/\/(?:wsl\.localhost|wsl\$)\/([^/]+)(\/.*)?$/i.exec(value.replaceAll("\\", "/"));
  return match ? { distro: match[1], linuxPath: import_node_path.default.posix.normalize(match[2] || "/") } : null;
}
function checkSessionPath(value) {
  const roots = policyRoots();
  if (typeof value !== "string" || !value || value.includes("\0")) throw new Error("Invalid session path");
  if (process.platform === "win32" && wslPath(value) && !(0, import_node_worker_threads.getEnvironmentData)("constellation-session-wsl-admitted")) {
    const error = new Error("WSL transcript reads require running-distro admission");
    error.code = "EACCES";
    throw error;
  }
  if (roots.includes("*")) return;
  const lexical = import_node_path.default.resolve(value), actual = canonical(lexical);
  if (!roots.some((root) => {
    try {
      return contains(import_node_path.default.resolve(root), lexical) && contains(canonical(root), actual);
    } catch {
      return false;
    }
  })) {
    denied();
  }
}

// build/references/orca/src/main/sqlite/sync-database.ts
var import_node_url = require("node:url");
var import_node_fs2 = require("node:fs");
var import_node_path2 = require("node:path");

// build/references/orca/src/main/sqlite/sqlite-integer-reader.ts
var SqliteIntegerReader = class {
  readBigInts = false;
  row(row) {
    if (!this.readBigInts) {
      for (const key in row) {
        if (!Object.hasOwn(row, key)) {
          continue;
        }
        const value = row[key];
        if (typeof value === "bigint") {
          row[key] = this.integer(value);
        }
      }
    }
    return row;
  }
  result(result) {
    return {
      changes: this.integer(result.changes, false),
      lastInsertRowid: this.integer(result.lastInsertRowid, false)
    };
  }
  integer(value, requireSafeNumber = true) {
    if (this.readBigInts) {
      return BigInt(value);
    }
    const number = Number(value);
    if (!Number.isSafeInteger(number)) {
      if (!requireSafeNumber) {
        return BigInt(value);
      }
      throw new RangeError("SQLite integer cannot be represented safely as a JavaScript number");
    }
    return number;
  }
};

// build/references/orca/src/main/diagnostics/main-blocking-call-slot.ts
var SEQUENCE = 0;
var STARTED_AT = 8;
var SOURCE = 16;
var SOURCE_BYTES = 32;
var LABEL = SOURCE + SOURCE_BYTES;
var LABEL_BYTES = 224;
var SLOT_BYTES = LABEL + LABEL_BYTES;
var slot;
var lastSource;
var lastLabel;
var lastTail;
var written = 0;
function writeText(bytes, offset, size, text, tail) {
  const length = Math.min(text.length, size - 1);
  const start = tail ? text.length - length : 0;
  for (let index = 0; index < length; index += 1) {
    const code = text.charCodeAt(start + index);
    bytes[offset + index] = code > 126 || code < 32 ? 63 : code;
  }
  bytes[offset + length] = 0;
}
function mainBlockingCallSlotActive() {
  return slot !== void 0;
}
function publishMainBlockingCall(source, label, startedAt, tail) {
  if (!slot) {
    return;
  }
  const { sequence, view, bytes } = slot;
  Atomics.store(sequence, SEQUENCE, ++written);
  view.setFloat64(STARTED_AT, startedAt, true);
  if (source !== lastSource) {
    writeText(bytes, SOURCE, SOURCE_BYTES, source, false);
    lastSource = source;
  }
  if (label !== lastLabel || tail !== lastTail) {
    writeText(bytes, LABEL, LABEL_BYTES, label, tail);
    lastLabel = label;
    lastTail = tail;
  }
  Atomics.store(sequence, SEQUENCE, ++written);
}
function clearMainBlockingCall() {
  if (!slot) {
    return;
  }
  const { sequence, view } = slot;
  Atomics.store(sequence, SEQUENCE, ++written);
  view.setFloat64(STARTED_AT, 0, true);
  Atomics.store(sequence, SEQUENCE, ++written);
}

// build/references/orca/src/main/diagnostics/main-sync-calls.ts
var TIME_ORIGIN = performance.timeOrigin;
var recording = false;
var MAX_NESTED_CALLS = 8;
var nestedSources = Array.from({ length: MAX_NESTED_CALLS }, () => "");
var nestedLabels = Array.from({ length: MAX_NESTED_CALLS }, () => "");
var nestedStarts = Array.from({ length: MAX_NESTED_CALLS }, () => 0);
var depth = 0;
var longestSource = "";
var longestLabel = "";
var longestStartedAt = 0;
var longestMs = -1;
var longestOverlapMs = 0;
var countFrom = 0;
var UNTRACKED_CALL = -2;
var SYNC_CALL_FD_LABEL = "fd";
function enterSyncCall(source, label) {
  if (!recording && !mainBlockingCallSlotActive()) {
    return UNTRACKED_CALL;
  }
  const now = performance.now();
  if (depth < MAX_NESTED_CALLS) {
    const caller = depth - 1;
    const shown = label === SYNC_CALL_FD_LABEL && caller >= 0 && isPathSource(nestedSources[caller]) ? nestedLabels[caller] : label;
    const startedAt = TIME_ORIGIN + now;
    nestedSources[depth] = source;
    nestedLabels[depth] = shown;
    nestedStarts[depth] = startedAt;
    publishMainBlockingCall(source, shown, startedAt, isPathSource(source));
  }
  depth += 1;
  return now;
}
function exitSyncCall(startedAt, source, label) {
  if (startedAt === UNTRACKED_CALL) {
    return;
  }
  depth -= 1;
  if (depth === 0) {
    clearMainBlockingCall();
  } else if (depth < MAX_NESTED_CALLS) {
    const caller = depth - 1;
    const callerSource = nestedSources[caller];
    publishMainBlockingCall(
      callerSource,
      nestedLabels[caller],
      nestedStarts[caller],
      isPathSource(callerSource)
    );
  }
  if (recording) {
    recordSyncCall(source, label, startedAt, performance.now());
  }
}
function recordSyncCall(source, label, startedAt, endedAt) {
  const overlapMs = endedAt - Math.max(startedAt, countFrom);
  if (overlapMs > 0 && overlapMs > longestOverlapMs) {
    longestSource = source;
    longestLabel = label;
    longestStartedAt = startedAt;
    longestMs = endedAt - startedAt;
    longestOverlapMs = overlapMs;
  }
}
function isPathSource(source) {
  return source === "fsync" || source.startsWith("fs.");
}

// build/references/orca/src/main/sqlite/node-sqlite-statement.ts
var LARGE_BINDING_BYTES = 64 * 1024;
function hasLargeBinding(parameters) {
  let bytes = 0;
  for (let i = 0; i < parameters.length; i += 1) {
    const value = parameters[i];
    bytes += typeof value === "string" ? value.length : ArrayBuffer.isView(value) ? value.byteLength : 0;
    if (bytes > LARGE_BINDING_BYTES) {
      return true;
    }
  }
  return false;
}
var NodeSqliteStatement = class {
  constructor(prepare, database = "", sql = "") {
    this.prepare = prepare;
    this.database = database;
    this.sql = sql;
    this.statement = this.prepareStatement();
  }
  prepare;
  database;
  sql;
  integers = new SqliteIntegerReader();
  statement;
  prepareStatement() {
    const statement = this.prepare();
    statement.setReadBigInts(true);
    return statement;
  }
  execution(parameters) {
    return hasLargeBinding(parameters) ? this.prepareStatement() : this.statement;
  }
  all(...parameters) {
    const call = enterSyncCall(this.database, this.sql);
    let rows;
    try {
      rows = this.execution(parameters).all(...parameters);
    } finally {
      exitSyncCall(call, this.database, this.sql);
    }
    if (!this.integers.readBigInts) {
      for (let i = 0; i < rows.length; i += 1) {
        this.integers.row(rows[i]);
      }
    }
    return rows;
  }
  get(...parameters) {
    const call = enterSyncCall(this.database, this.sql);
    let row;
    try {
      row = this.execution(parameters).get(...parameters);
    } finally {
      exitSyncCall(call, this.database, this.sql);
    }
    return row === void 0 ? void 0 : this.integers.row(row);
  }
  run(...parameters) {
    const call = enterSyncCall(this.database, this.sql);
    try {
      return this.integers.result(this.execution(parameters).run(...parameters));
    } finally {
      exitSyncCall(call, this.database, this.sql);
    }
  }
  *iterate(...parameters) {
    let rows;
    let finished = false;
    try {
      rows = this.execution(parameters).iterate(...parameters);
      parameters.length = 0;
      while (true) {
        const call = enterSyncCall(this.database, this.sql);
        let step;
        try {
          step = rows.next();
        } finally {
          exitSyncCall(call, this.database, this.sql);
        }
        if (step.done) {
          finished = true;
          break;
        }
        yield this.integers.row(step.value);
      }
    } finally {
      if (!finished) {
        rows?.return?.();
      }
      rows = void 0;
      parameters.length = 0;
    }
  }
  setReadBigInts(enabled) {
    this.integers.readBigInts = enabled;
  }
};

// build/references/orca/src/main/sqlite/sync-database.ts
var STATEMENT_CACHE_LIMIT = 256;
var AGGREGATE_STAR = /\(\s*\*\s*\)/g;
var PRAGMA_STATEMENT = /^\s*PRAGMA\b/i;
var SCHEMA_CHANGING_SQL = /\b(?:ALTER|CREATE|DROP|REINDEX|VACUUM|ATTACH|DETACH)\b/i;
function isStatementCacheable(sql) {
  return !PRAGMA_STATEMENT.test(sql) && !sql.replace(AGGREGATE_STAR, "").includes("*");
}
function loadDatabaseSync() {
  if (typeof process.getBuiltinModule !== "function") {
    throw new Error("node:sqlite is unavailable in this Node.js runtime");
  }
  const sqlite = process.getBuiltinModule("node:sqlite");
  if (!hasDatabaseSync(sqlite)) {
    throw new Error("node:sqlite is unavailable in this Node.js runtime");
  }
  return sqlite.DatabaseSync;
}
function hasDatabaseSync(value) {
  return typeof value === "object" && value !== null && "DatabaseSync" in value && typeof value.DatabaseSync === "function";
}
function hasBackup(value) {
  return typeof value === "object" && value !== null && "backup" in value && typeof value.backup === "function";
}
var SyncDatabase = class {
  db;
  statementCache = /* @__PURE__ */ new Map();
  lastPreparedSql;
  lastPreparedStmt;
  /** Names this database in main-thread stall reports. */
  label;
  constructor(path2, options = {}) {
    if (options.readonly && path2 !== ":memory:") checkSessionPath(typeof path2 === "string" ? path2 : path2 instanceof URL ? (0, import_node_url.fileURLToPath)(path2) : Buffer.from(path2).toString());
    this.label = (0, import_node_path2.basename)(String(path2));
    if (options.fileMustExist && path2 !== ":memory:" && !(0, import_node_fs2.existsSync)(path2)) {
      throw new Error(`SQLite database does not exist: ${String(path2)}`);
    }
    const DatabaseSync = loadDatabaseSync();
    this.db = new DatabaseSync(path2, {
      readOnly: options.readonly,
      timeout: options.timeout
    });
  }
  exec(sql) {
    if (SCHEMA_CHANGING_SQL.test(sql)) {
      this.statementCache.clear();
      this.lastPreparedSql = void 0;
      this.lastPreparedStmt = void 0;
    }
    const call = enterSyncCall(this.label, sql);
    try {
      this.db.exec(sql);
    } finally {
      exitSyncCall(call, this.label, sql);
    }
  }
  function(name, callback) {
    this.db.function(name, callback);
  }
  prepare(sql) {
    if (sql === this.lastPreparedSql && this.lastPreparedStmt !== void 0) {
      return this.lastPreparedStmt;
    }
    const cached = this.statementCache.get(sql);
    if (cached) {
      this.statementCache.delete(sql);
      this.statementCache.set(sql, cached);
      this.lastPreparedSql = sql;
      this.lastPreparedStmt = cached;
      return cached;
    }
    const statement = new NodeSqliteStatement(() => this.db.prepare(sql), this.label, sql);
    if (isStatementCacheable(sql)) {
      if (this.statementCache.size >= STATEMENT_CACHE_LIMIT) {
        const oldest = this.statementCache.keys().next().value;
        if (oldest !== void 0) {
          this.statementCache.delete(oldest);
        }
      }
      this.statementCache.set(sql, statement);
      this.lastPreparedSql = sql;
      this.lastPreparedStmt = statement;
    }
    return statement;
  }
  pragma(sql, options) {
    const statement = this.prepare(`PRAGMA ${sql}`);
    if (options?.simple) {
      const row = statement.get();
      if (!row) {
        return void 0;
      }
      return Object.values(row)[0];
    }
    return statement.all();
  }
  get isTransaction() {
    return this.db.isTransaction;
  }
  /** Keep the source open until completion. */
  async backup(path2, options) {
    if (this.db.isTransaction) {
      throw new Error("SQLite backup requires an idle database connection");
    }
    const sqlite = typeof process.getBuiltinModule === "function" ? process.getBuiltinModule("node:sqlite") : void 0;
    if (!hasBackup(sqlite)) {
      throw new Error("Asynchronous SQLite backup is unavailable in this Node.js runtime");
    }
    await sqlite.backup(this.db, path2, options ?? {});
  }
  close() {
    this.statementCache.clear();
    this.lastPreparedSql = void 0;
    this.lastPreparedStmt = void 0;
    this.db.close();
  }
};
var sync_database_default = SyncDatabase;

// build/references/orca/src/main/ai-vault/scanner-fixtures/session-scanner-test-fixtures.ts
function jsonLines(records) {
  return records.map((record) => JSON.stringify(record)).join("\n");
}
async function writeJsonlFile(filePath, records) {
  await (0, import_promises.mkdir)((0, import_node_path3.dirname)(filePath), { recursive: true });
  await (0, import_promises.writeFile)(filePath, `${jsonLines(records)}
`);
}
async function writeAntigravityTranscript(brainDir, sessionId, records) {
  const transcriptPath = (0, import_node_path3.join)(brainDir, sessionId, ".system_generated", "logs", "transcript.jsonl");
  await writeJsonlFile(transcriptPath, records);
  return transcriptPath;
}
async function writeOmpScannerFixture(sessionsDir) {
  const sessionFile = (0, import_node_path3.join)(sessionsDir, "omp-session.jsonl");
  await writeJsonlFile(sessionFile, [
    {
      type: "session",
      version: 3,
      id: "omp-session",
      title: "OMP session title",
      timestamp: "2026-05-01T10:08:30.000Z",
      cwd: "/tmp/omp"
    },
    {
      type: "model_change",
      model: "gpt-5.4-mini",
      timestamp: "2026-05-01T10:08:30.500Z"
    },
    {
      type: "message",
      timestamp: "2026-05-01T10:08:31.000Z",
      message: { role: "user", content: [{ type: "text", text: "OMP title" }] }
    },
    {
      type: "message",
      timestamp: "2026-05-01T10:08:32.000Z",
      message: {
        role: "assistant",
        content: [{ type: "text", text: "OMP answer" }],
        model: "gpt-5.4-mini",
        // Distinct total proves the explicit field wins over input + output.
        usage: { input: 10, output: 5, totalTokens: 160 }
      }
    }
  ]);
  return sessionFile;
}
async function writePrimeAgentScannerFixture(sessionsDir) {
  const sessionFile = (0, import_node_path3.join)(sessionsDir, "prime-agent-session.jsonl");
  await writeJsonlFile(sessionFile, [
    {
      type: "session",
      version: 3,
      id: "prime-agent-session",
      timestamp: "2026-05-01T10:08:40.000Z",
      cwd: "/tmp/prime-agent"
    },
    {
      type: "model_change",
      provider: "prime-intellect",
      modelId: "inference/big-model",
      timestamp: "2026-05-01T10:08:40.500Z"
    },
    {
      type: "message",
      timestamp: "2026-05-01T10:08:41.000Z",
      message: { role: "user", content: [{ type: "text", text: "Prime Agent title" }] }
    }
  ]);
  return sessionFile;
}
function writeAntigravityScannerFixture(brainDir, sessionId) {
  return writeAntigravityTranscript(brainDir, sessionId, [
    {
      source: "USER_EXPLICIT",
      type: "USER_INPUT",
      created_at: "2026-05-01T10:02:30.000Z",
      content: "<USER_REQUEST>Antigravity title</USER_REQUEST>"
    },
    {
      source: "MODEL",
      type: "PLANNER_RESPONSE",
      created_at: "2026-05-01T10:02:31.000Z",
      content: "Done"
    }
  ]);
}
async function writeMuseScannerFixture(sessionsDir) {
  const sessionFile = (0, import_node_path3.join)(sessionsDir, "2026", "05", "01", "muse-session", "session.jsonl");
  const bare = (payloadType, payload, recordedAt) => ({
    record_type: "event",
    payload_type: payloadType,
    recorded_at: recordedAt,
    payload
  });
  await writeJsonlFile(sessionFile, [
    bare(
      "runtime.session.metadata",
      { kind: "metadata", record: { workspace_root: "/tmp/muse", provider_id: "meta" } },
      178e13
    ),
    bare(
      "runtime.user_intent.accepted",
      { intent_id: "intent-1", refill_blocks: [{ kind: "text", text: "Muse vault title" }] },
      1780000001e6
    ),
    // The run-start prompt repeats the user message and must not count as another turn.
    bare(
      "runtime.session",
      { kind: "run", run_id: "run-1", event: { kind: "started", prompt: "Muse vault title" } },
      1780000001000007
    ),
    {
      retained_frame: true,
      frame_schema_version: 1,
      outer_log_ordinal: 3,
      transaction_id: "txn-1",
      children: [
        {
          child_index: 0,
          record_json: JSON.stringify(
            bare(
              "runtime.session",
              {
                kind: "run",
                run_id: "run-1",
                event: { kind: "assistant_message_committed", text: "Muse answer" }
              },
              1780000002e6
            )
          )
        }
      ]
    },
    bare(
      "runtime.session",
      {
        kind: "run",
        run_id: "run-1",
        event: {
          kind: "model_completed",
          model: "muse-spark-test",
          usage: { input_tokens: 10, output_tokens: 5 }
        }
      },
      1780000003e6
    ),
    {
      retained_marker: "omitted_live_only",
      schema_version: 1,
      stream: { kind: "session", id: "muse-session" }
    }
  ]);
  return sessionFile;
}
async function writeJcodeSessionFixture(roots) {
  await (0, import_promises.mkdir)(roots.jcodeSessionsDir, { recursive: true });
  await (0, import_promises.writeFile)(
    (0, import_node_path3.join)(roots.jcodeSessionsDir, "session_jcode-session.json"),
    JSON.stringify({
      id: "session_jcode-session",
      short_name: "jcode-session",
      model: "jcode-model",
      working_dir: "/tmp/jcode",
      created_at: "2026-05-01T10:12:00.000Z",
      updated_at: "2026-05-01T10:12:01.000Z",
      messages: [
        {
          id: "m1",
          role: "user",
          display_role: "system",
          content: [{ type: "text", text: "<system-reminder>injected</system-reminder>" }]
        },
        { id: "m2", role: "user", content: [{ type: "text", text: "Jcode title" }] }
      ]
    })
  );
}

// build/references/orca/src/main/ai-vault/scanners/opencode/sqlite/session-scanner-opencode-sqlite-fixture.ts
var import_node_fs3 = require("node:fs");
var import_node_path4 = require("node:path");
var OPENCODE_SCHEMA = `
  CREATE TABLE session (
    id TEXT PRIMARY KEY, project_id TEXT NOT NULL, parent_id TEXT, slug TEXT NOT NULL,
    directory TEXT NOT NULL, title TEXT NOT NULL, version TEXT NOT NULL, share_url TEXT,
    summary_additions INTEGER, summary_deletions INTEGER, summary_files INTEGER,
    summary_diffs TEXT, revert TEXT, permission TEXT,
    time_created INTEGER NOT NULL, time_updated INTEGER NOT NULL, time_compacting INTEGER,
    time_archived INTEGER, workspace_id TEXT, path TEXT, agent TEXT, model TEXT,
    cost REAL DEFAULT 0 NOT NULL, tokens_input INTEGER DEFAULT 0 NOT NULL,
    tokens_output INTEGER DEFAULT 0 NOT NULL, tokens_reasoning INTEGER DEFAULT 0 NOT NULL,
    tokens_cache_read INTEGER DEFAULT 0 NOT NULL, tokens_cache_write INTEGER DEFAULT 0 NOT NULL,
    metadata TEXT
  );
  CREATE TABLE message (
    id TEXT PRIMARY KEY, session_id TEXT NOT NULL, time_created INTEGER NOT NULL,
    time_updated INTEGER NOT NULL, data TEXT NOT NULL
  );
  CREATE TABLE project (
    id TEXT PRIMARY KEY, worktree TEXT NOT NULL, vcs TEXT, name TEXT, icon_url TEXT,
    icon_color TEXT, time_created INTEGER NOT NULL, time_updated INTEGER NOT NULL,
    time_initialized INTEGER, sandboxes TEXT NOT NULL, commands TEXT, icon_url_override TEXT
  );
  CREATE TABLE part (
    id TEXT PRIMARY KEY, message_id TEXT NOT NULL, session_id TEXT NOT NULL,
    time_created INTEGER NOT NULL, time_updated INTEGER NOT NULL, data TEXT NOT NULL
  );
`;
var OPENCODE_FIXTURE_EPOCH_MS = 174e10;
function writeOpenCodeSqliteDatabase(dbPath, sessions) {
  (0, import_node_fs3.mkdirSync)((0, import_node_path4.dirname)(dbPath), { recursive: true });
  const db = new sync_database_default(dbPath);
  try {
    if (!tableAlreadyThere(db)) {
      db.exec(OPENCODE_SCHEMA);
      db.prepare(
        `INSERT INTO project (id, worktree, name, time_created, time_updated, sandboxes)
         VALUES ('proj-1', '/tmp/opencode', 'proj', ?, ?, '[]')`
      ).run(OPENCODE_FIXTURE_EPOCH_MS, OPENCODE_FIXTURE_EPOCH_MS);
    }
    for (const session of sessions) {
      writeSession(db, session);
    }
  } finally {
    db.close();
  }
}
function tableAlreadyThere(db) {
  return db.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='session'`).get() !== void 0;
}
function writeSession(db, session) {
  const created = OPENCODE_FIXTURE_EPOCH_MS;
  const updated = created + Math.max(1, session.turns.length) * 6e4;
  db.prepare(
    `INSERT INTO session (id, project_id, parent_id, slug, directory, title, version,
       time_created, time_updated, agent, model, cost, tokens_input, tokens_output,
       tokens_reasoning, tokens_cache_read, tokens_cache_write)
     VALUES (?, 'proj-1', NULL, 'slug-1', ?, ?, '1.0.0', ?, ?, 'build', '{"id":"glm"}',
       0, 1, 1, 0, 0, 0)
     ON CONFLICT(id) DO UPDATE SET time_updated = excluded.time_updated`
  ).run(
    session.id,
    session.directory ?? "/tmp/opencode",
    session.title ?? "OpenCode title",
    created,
    updated
  );
  appendTurns(db, session, created);
}
function appendTurns(db, session, startMs) {
  const insertMessage = db.prepare(
    `INSERT INTO message (id, session_id, time_created, time_updated, data) VALUES (?, ?, ?, ?, ?)`
  );
  const insertPart = db.prepare(
    `INSERT INTO part (id, message_id, session_id, time_created, time_updated, data)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  session.turns.forEach((turn, turnIndex) => {
    const at = startMs + (turnIndex + 1) * 6e4;
    const messageId = `${session.id}-msg-${turnIndex}-${at}`;
    insertMessage.run(
      messageId,
      session.id,
      at,
      at,
      JSON.stringify({ role: turn.role, time: { created: at } })
    );
    turn.parts.forEach((part, partIndex) => {
      insertPart.run(
        `${messageId}-part-${partIndex}`,
        messageId,
        session.id,
        at + partIndex,
        at + partIndex,
        JSON.stringify(partData(part, `${messageId}-call-${partIndex}`, at))
      );
    });
  });
}
function partData(part, callId, atMs) {
  if (typeof part === "string") {
    return { type: "text", text: part };
  }
  if (part.type !== "tool") {
    return { type: part.type, text: part.text };
  }
  const failed = typeof part.error === "string";
  return {
    type: "tool",
    tool: part.tool,
    callID: callId,
    state: {
      status: failed ? "error" : "completed",
      input: part.input ?? {},
      ...failed ? { error: part.error } : { output: part.output ?? "" },
      title: part.tool,
      time: { start: atMs, end: atMs + 1 }
    }
  };
}
function appendOpenCodeSqliteTurn(dbPath, sessionId, turn) {
  const db = new sync_database_default(dbPath);
  try {
    const updated = currentUpdatedMs(db, sessionId);
    appendTurns(db, { id: sessionId, turns: [turn] }, updated);
    db.prepare("UPDATE session SET time_updated = ? WHERE id = ?").run(updated + 6e4, sessionId);
  } finally {
    db.close();
  }
}
function currentUpdatedMs(db, sessionId) {
  const row = db.prepare("SELECT time_updated FROM session WHERE id = ?").get(sessionId);
  if (row === void 0) {
    throw new Error(`OpenCode fixture has no session ${sessionId} to append to`);
  }
  const updated = Object.values(row)[0];
  if (typeof updated !== "number") {
    throw new Error(`OpenCode fixture session ${sessionId} has no numeric time_updated`);
  }
  return updated;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  appendOpenCodeSqliteTurn,
  writeAntigravityScannerFixture,
  writeJcodeSessionFixture,
  writeMuseScannerFixture,
  writeOmpScannerFixture,
  writeOpenCodeSqliteDatabase,
  writePrimeAgentScannerFixture
});
