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
    } catch (error2) {
      if (!["ENOENT", "ENOTDIR"].includes(error2.code)) throw error2;
      const parent = import_node_path.default.dirname(current);
      if (parent === current) throw error2;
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
  const error2 = new Error("Session source is outside the configured allowed folders");
  error2.code = "EACCES";
  throw error2;
}
function wslPath(value) {
  const match = /^\/\/(?:wsl\.localhost|wsl\$)\/([^/]+)(\/.*)?$/i.exec(value.replaceAll("\\", "/"));
  return match ? { distro: match[1], linuxPath: import_node_path.default.posix.normalize(match[2] || "/") } : null;
}
function checkSessionPath(value) {
  const roots = policyRoots();
  if (typeof value !== "string" || !value || value.includes("\0")) throw new Error("Invalid session path");
  if (process.platform === "win32" && wslPath(value) && !(0, import_node_worker_threads.getEnvironmentData)("constellation-session-wsl-admitted")) {
    const error2 = new Error("WSL transcript reads require running-distro admission");
    error2.code = "EACCES";
    throw error2;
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
function initializeReaderPolicy(wslAdmitted = false) {
  const roots = JSON.parse(process.argv[2] || "null");
  if (!Array.isArray(roots) || roots.length > 64 || roots.some((root) => typeof root !== "string" || !root || root.length > 4096 || root.includes("\0") || root !== "*" && !import_node_path.default.isAbsolute(root))) throw new Error("Invalid session reader filesystem policy");
  (0, import_node_worker_threads.setEnvironmentData)("constellation-session-allowed-roots", roots);
  if (wslAdmitted) (0, import_node_worker_threads.setEnvironmentData)("constellation-session-wsl-admitted", true);
}

// build/references/orca/src/main/ai-vault/scanners/opencode/reader-transport/session-scanner-opencode-sqlite-process-entry.ts
var import_node_worker_threads4 = require("node:worker_threads");

// build/references/orca/src/main/worker-threads/worker-thread-spawn.ts
var import_node_worker_threads3 = require("node:worker_threads");

// build/references/orca/src/main/worker-threads/worker-send-ledger.ts
var import_node_worker_threads2 = require("node:worker_threads");

// build/references/orca/src/main/worker-threads/worker-large-send-log.ts
var LOG_MAX_BYTES = 256 * 1024;

// build/references/orca/src/main/worker-threads/worker-message-shape.ts
var LARGE_BYTES = 16 * 2 ** 20;
var TRUNCATED_LARGE_BYTES = 4 * 2 ** 20;
var MAP_SIZE = Object.getOwnPropertyDescriptor(Map.prototype, "size")?.get;
var SET_SIZE = Object.getOwnPropertyDescriptor(Set.prototype, "size")?.get;
var ARRAY_BUFFER_BYTES = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, "byteLength")?.get;
var TYPED_ARRAY_BYTES = Object.getOwnPropertyDescriptor(
  Object.getPrototypeOf(Uint8Array.prototype),
  "byteLength"
)?.get;
var DATA_VIEW_BYTES = Object.getOwnPropertyDescriptor(DataView.prototype, "byteLength")?.get;
var mapEntries = Map.prototype.entries;
var setValues = Set.prototype.values;

// build/references/orca/src/main/worker-threads/worker-send-ledger.ts
var LEDGER_KEY = "orca.worker-send-ledger.v1";
var SLOTS = 48;
var SLOT_BYTES = 192;
var TEXT_BYTES = 40;
var OWNER = 0;
var ROLE = 64;
var LAST_KIND = ROLE + TEXT_BYTES;
var MAX_KIND = LAST_KIND + TEXT_BYTES;
var PRODUCED_BYTES = MAX_KIND + TEXT_BYTES;
var UNDER_BUN = process.versions.bun !== void 0;
function sharedLedger() {
  const ledger = (0, import_node_worker_threads2.getEnvironmentData)(LEDGER_KEY);
  return ledger instanceof SharedArrayBuffer ? ledger : void 0;
}
function ownerIndex(slot2) {
  return (slot2 * SLOT_BYTES + OWNER) / 4;
}
function ensureWorkerSendLedger() {
  if (import_node_worker_threads2.isMainThread && !sharedLedger()) {
    (0, import_node_worker_threads2.setEnvironmentData)(LEDGER_KEY, new SharedArrayBuffer(SLOTS * SLOT_BYTES));
  }
}
function releaseWorkerSendLedgerSlot(owner) {
  const ledger = sharedLedger();
  if (!ledger) {
    return;
  }
  const owners = new Int32Array(ledger);
  for (let slot2 = 0; slot2 < SLOTS; slot2 += 1) {
    if (Atomics.load(owners, ownerIndex(slot2)) === owner) {
      new Uint8Array(ledger, slot2 * SLOT_BYTES + 4, SLOT_BYTES - 4).fill(0);
      Atomics.compareExchange(owners, ownerIndex(slot2), owner, 0);
      return;
    }
  }
}

// build/references/orca/src/main/worker-threads/worker-thread-spawn.ts
var WORKER_CODE_RANGE_MB = 64;
var WORKER_MAX_YOUNG_GENERATION_MB = 8;
var MAIN_WORKER_HEAP_LIMIT_MB = 512;
var UNCAPPED_MAIN_ROLES = /* @__PURE__ */ new Set([
  "orca-bots-db",
  "orca-journal-sql-writer",
  "orca-profile-state-backup",
  "orca-profile-state-writer"
]);
function defaultHeapLimit(role) {
  return process.type === "browser" && !UNCAPPED_MAIN_ROLES.has(role) ? { maxOldGenerationSizeMb: MAIN_WORKER_HEAP_LIMIT_MB } : {};
}
var observer;
var spawned = /* @__PURE__ */ new Map();
function releaseExitedWorkers() {
  for (const [worker, threadId2] of spawned) {
    if (worker.threadId === -1) {
      spawned.delete(worker);
      releaseWorkerSendLedgerSlot(threadId2);
    }
  }
}
function spawnWorkerThread(filename, options) {
  releaseExitedWorkers();
  ensureWorkerSendLedger();
  try {
    observer?.beforeSpawn();
  } catch {
  }
  const worker = new import_node_worker_threads3.Worker(filename, {
    ...options,
    resourceLimits: {
      codeRangeSizeMb: WORKER_CODE_RANGE_MB,
      maxYoungGenerationSizeMb: WORKER_MAX_YOUNG_GENERATION_MB,
      ...defaultHeapLimit(options.name),
      ...options.resourceLimits
    }
  });
  spawned.set(worker, worker.threadId);
  try {
    observer?.spawned(worker, options.name);
  } catch {
  }
  worker.once("exit", releaseExitedWorkers);
  return worker;
}

// build/references/orca/src/main/opencode-usage/schema-helpers.ts
function tableExists(db, tableName) {
  const row = db.prepare("SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = ?").get(tableName);
  return row?.found === 1;
}
function columnExists(db, tableName, columnName) {
  const rows = db.prepare(`PRAGMA table_info(${tableName})`).all();
  return rows.some((row) => row.name === columnName);
}

// build/references/orca/src/shared/text/trimmed-string.ts
function extractString(value) {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

// build/references/orca/src/main/ai-vault/parsing/session-record-fields.ts
function asRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

// build/references/orca/src/main/ai-vault/parsing/session-json-object.ts
function parseJsonObject(line) {
  if (!line.trim()) {
    return null;
  }
  try {
    const parsed = JSON.parse(line);
    return asRecord(parsed);
  } catch {
    return null;
  }
}
var LITERAL_LETTERS = new Set(
  [..."truefalsn"].map((letter) => letter.charCodeAt(0))
);

// build/references/orca/src/main/native-chat/transcript-history/opencode/transcript-opencode2-sqlite.ts
var import_node_crypto = require("node:crypto");

// build/references/orca/src/shared/agent-session/lifecycle/provider-handles/opencode-transcript-page-limit.ts
var OPENCODE_TRANSCRIPT_MAX_WINDOW = 2400;
function openCodeTranscriptPageLimit(limit) {
  return Number.isFinite(limit) ? Math.min(OPENCODE_TRANSCRIPT_MAX_WINDOW, Math.max(1, Math.floor(limit))) : 300;
}

// build/references/orca/src/main/native-chat/transcript-history/opencode/transcript-opencode-part-blocks.ts
var import_node_url = require("node:url");

// build/references/orca/src/shared/agent-session/view/agent-session-host-status-rows.ts
var AGENT_SESSION_HOST_STATUS_COPY = {
  /** A repair skipped rows it could not read. */
  "history-repaired": "Part of this chat's history couldn't be loaded.",
  /** In place of an item too large for any history page. */
  "history-item-too-large": "This part of the chat was too large to show.",
  /** Before turns the agent's own history has that were made outside this chat. */
  "continued-outside": "Continued outside this chat.",
  /** The same, when replies above were dropped from the agent's history elsewhere. */
  "continued-outside-rewound": "Continued outside this chat. Earlier replies above are no longer in this conversation's history."
};
function agentSessionHostStatusBody(presentation) {
  return { kind: "status", text: AGENT_SESSION_HOST_STATUS_COPY[presentation], presentation };
}

// build/references/orca/src/main/native-chat/transcript-history/opencode/transcript-opencode-part-blocks.ts
var OPENCODE_TRANSCRIPT_MAX_ROW_BYTES = 2 * 1024 * 1024;
function opencodeMessages(message, partRows, additionalBlocks = []) {
  const { blocks, reasoning, notices } = opencodeMessageContent(partRows);
  blocks.push(...additionalBlocks);
  const messages = [];
  if (reasoning.length > 0) {
    messages.push({
      ...message,
      id: blocks.length > 0 || notices.length > 0 ? `${message.id}:reasoning` : message.id,
      role: "reasoning",
      blocks: reasoning,
      source: "transcript"
    });
  }
  if (blocks.length > 0) {
    messages.push({ ...message, blocks, source: "transcript" });
  }
  if (notices.length > 0) {
    messages.push({
      ...message,
      id: messages.length > 0 ? `${message.id}:omission` : message.id,
      role: "system",
      blocks: notices,
      source: "transcript"
    });
  }
  return messages;
}
function opencodeMessageContent(partRows) {
  const blocks = [];
  const reasoning = [];
  const notices = [];
  for (const partRow of partRows) {
    if (partRow.data === null) {
      const { text, presentation } = agentSessionHostStatusBody("history-item-too-large");
      notices.push({ type: "text", text, presentation });
      continue;
    }
    const part = parseJsonObject(partRow.data);
    if (!part) {
      continue;
    }
    switch (part.type) {
      case "text": {
        if (part.synthetic === true) {
          break;
        }
        const text = extractString(part.text);
        if (text) {
          blocks.push({ type: "text", text });
        }
        break;
      }
      case "reasoning": {
        const text = extractString(part.text);
        if (text) {
          reasoning.push({ type: "text", text });
        }
        break;
      }
      case "tool": {
        blocks.push(...opencodeToolBlocks(part));
        break;
      }
      case "patch": {
        const files = Array.isArray(part.files) ? part.files.filter((file) => typeof file === "string") : [];
        blocks.push({
          type: "tool-call",
          name: "patch",
          state: "completed",
          input: { hash: extractString(part.hash), files }
        });
        break;
      }
      case "file": {
        const block = opencodeFileBlock(part);
        if (block) {
          blocks.push(block);
        }
        break;
      }
      default:
        break;
    }
  }
  return { blocks, reasoning, notices };
}
function opencodeFileBlock(part) {
  const mime = extractString(part.mime);
  if (!mime?.startsWith("image/")) {
    return null;
  }
  const url = extractString(part.url);
  if (!url) {
    return null;
  }
  const alt = extractString(part.filename);
  const withAlt = alt ? { alt } : {};
  if (url.startsWith("data:") || /^https?:\/\//.test(url)) {
    return { type: "image-ref", url, ...withAlt };
  }
  if (url.startsWith("file://")) {
    try {
      return { type: "image-ref", path: (0, import_node_url.fileURLToPath)(url), ...withAlt };
    } catch {
      return { type: "image-ref", url, ...withAlt };
    }
  }
  return { type: "image-ref", path: url, ...withAlt };
}
function opencodeToolBlocks(part) {
  const name = extractString(part.tool) ?? "tool";
  const state = asRecord(part.state);
  const callId = extractString(part.callID) ?? extractString(part.id);
  const status = state?.status;
  const lifecycle = status === "completed" ? "completed" : status === "error" ? "failed" : "running";
  const blocks = [
    {
      type: "tool-call",
      name,
      ...callId ? { callId } : {},
      state: lifecycle,
      input: state ? state.input : void 0
    }
  ];
  if (!state) {
    return blocks;
  }
  const output = state.output;
  const error2 = state.error;
  if (typeof output !== "string" && error2 == null) {
    return blocks;
  }
  blocks.push({
    type: "tool-result",
    ...callId ? { callId } : {},
    output: typeof output === "string" ? output : typeof error2 === "string" ? error2 : error2 != null ? JSON.stringify(error2) : "",
    ...error2 != null ? { isError: true } : {}
  });
  return blocks;
}

// build/references/orca/src/main/native-chat/transcript-history/opencode/opencode2-session-parts.ts
var PART_COLUMNS = ["message_id", "session_id", "ordinal", "data", "time_updated"];
var MESSAGE_IDS_PER_QUERY = 500;
var sessionPartsByDb = /* @__PURE__ */ new WeakMap();
function hasSessionParts(db) {
  let known = sessionPartsByDb.get(db);
  if (known === void 0) {
    known = tableExists(db, "session_part") && PART_COLUMNS.every((column) => columnExists(db, "session_part", column));
    sessionPartsByDb.set(db, known);
  }
  return known;
}
function withOpenCode2SessionParts(db, sessionId, rows, maxDataBytes) {
  const records = /* @__PURE__ */ new Map();
  for (const row of rows) {
    if (row?.type !== "assistant" || typeof row.id !== "string" || typeof row.data !== "string") {
      continue;
    }
    const record = parseJsonObject(row.data);
    if (Array.isArray(record?.content) && record.content.length === 0) {
      records.set(row.id, record);
    }
  }
  if (records.size === 0 || !hasSessionParts(db)) {
    return [...rows];
  }
  const partData = maxDataBytes === void 0 ? "data" : `CASE WHEN length(CAST(data AS BLOB)) <= ${maxDataBytes} THEN data ELSE NULL END AS data`;
  const parts = /* @__PURE__ */ new Map();
  const sizes = /* @__PURE__ */ new Map();
  const ids = [...records.keys()];
  for (let offset = 0; offset < ids.length; offset += MESSAGE_IDS_PER_QUERY) {
    const batch = ids.slice(offset, offset + MESSAGE_IDS_PER_QUERY);
    const statement = db.prepare(`SELECT message_id, ${partData} FROM session_part
      WHERE session_id = ? AND message_id IN (${batch.map(() => "?").join(",")})
      ORDER BY message_id, ordinal`);
    for (const value of statement.iterate(sessionId, ...batch)) {
      const row = asRecord(value);
      const messageId = row?.message_id;
      const data = row?.data;
      if (typeof messageId !== "string" || parts.get(messageId) === null) {
        continue;
      }
      const size = (sizes.get(messageId) ?? 0) + (typeof data === "string" ? Buffer.byteLength(data) : 0);
      sizes.set(messageId, size);
      if (typeof data !== "string" || maxDataBytes !== void 0 && size > maxDataBytes) {
        parts.set(messageId, null);
        continue;
      }
      const part = parseJsonObject(data);
      if (part) {
        const list = parts.get(messageId) ?? [];
        list.push(part);
        parts.set(messageId, list);
      }
    }
  }
  return rows.map((row) => {
    const id = row?.id;
    const record = typeof id === "string" ? records.get(id) : void 0;
    const content = typeof id === "string" ? parts.get(id) : void 0;
    if (!record || content === void 0) {
      return row;
    }
    return { ...row, data: content === null ? null : JSON.stringify({ ...record, content }) };
  });
}
function readOpenCode2SessionPartSignal(db, sessionId) {
  if (!hasSessionParts(db)) {
    return { count: 0, updated: 0 };
  }
  const row = asRecord(
    db.prepare(
      "SELECT COUNT(*) AS count, COALESCE(MAX(time_updated), 0) AS updated FROM session_part WHERE session_id = ?"
    ).get(sessionId)
  );
  if (typeof row?.count !== "number" || typeof row.updated !== "number") {
    throw new Error("OpenCode transcript signal is invalid");
  }
  return { count: row.count, updated: row.updated };
}

// build/references/orca/src/main/native-chat/transcript-history/opencode/transcript-opencode2-sqlite.ts
var MAX_PAGE_BYTES = 16 * 1024 * 1024;
var MAX_SCAN_ROWS = 1e4;
function hasOpenCode2Session(db, sessionId) {
  return tableExists(db, "session_v2") && tableExists(db, "session_message") && ["id", "session_id", "type", "seq", "data", "time_created", "time_updated"].every(
    (column) => columnExists(db, "session_message", column)
  ) && db.prepare("SELECT 1 FROM session_v2 WHERE id = ?").get(sessionId) != null;
}
function readOpenCode2TranscriptSignal(db, sessionId) {
  if (!hasOpenCode2Session(db, sessionId)) {
    return null;
  }
  const row = asRecord(
    db.prepare(`SELECT COUNT(*) AS count, COALESCE(MAX(seq), 0) AS latest,
    COALESCE(MAX(time_updated), 0) AS updated FROM session_message WHERE session_id = ?`).get(sessionId)
  );
  if (typeof row?.count !== "number" || typeof row.latest !== "number" || typeof row.updated !== "number") {
    throw new Error("OpenCode transcript signal is invalid");
  }
  const parts = readOpenCode2SessionPartSignal(db, sessionId);
  const source = columnExists(db, "session_v2", "directory") ? asRecord(db.prepare("SELECT directory FROM session_v2 WHERE id = ?").get(sessionId)) : null;
  return {
    cwd: extractString(source?.directory),
    messageCount: row.count,
    partCount: parts.count,
    maxMessageRowId: row.latest,
    maxPartTimeUpdated: Math.max(row.updated, parts.updated)
  };
}
function messageItems(value, record) {
  const row = asRecord(value);
  if (typeof row?.id !== "string" || typeof row.cursor !== "number" || typeof row.time_created !== "number" || typeof row.time_updated !== "number") {
    throw new Error("OpenCode transcript message is invalid");
  }
  if (row.type !== "user" && row.type !== "assistant" && row.type !== "idle") {
    return [];
  }
  const messageCursor = row.cursor;
  const updatedAt = row.time_updated;
  if (row.data === null || typeof row.data === "string" && Buffer.byteLength(row.data) > OPENCODE_TRANSCRIPT_MAX_ROW_BYTES) {
    return opencodeMessages(
      {
        id: `opencode:${row.id}`,
        role: "system",
        timestamp: row.time_created
      },
      [{ message_id: row.id, time_updated: row.time_updated, data: null }]
    ).map((message) => ({
      rowid: messageCursor,
      fingerprint: `${updatedAt}:omitted`,
      message: { ...message, transcriptOffset: messageCursor }
    }));
  }
  if (typeof row.data !== "string") {
    throw new Error("OpenCode transcript message is invalid");
  }
  const messageId = row.id;
  if (!record) {
    throw new Error("OpenCode transcript message contains invalid JSON");
  }
  const content = Array.isArray(record.content) ? record.content : typeof record.text === "string" ? [{ type: "text", text: record.text }] : [];
  if (row.type === "user" && Array.isArray(record.files)) {
    for (const file of record.files) {
      const attachment = asRecord(file);
      if (!attachment) {
        continue;
      }
      const url = typeof attachment.uri === "string" ? attachment.uri : typeof attachment.data === "string" && typeof attachment.mime === "string" ? `data:${attachment.mime};base64,${attachment.data}` : null;
      if (url) {
        content.push({ type: "file", url, mime: attachment.mime, filename: attachment.name });
      }
    }
  }
  const parts = content.flatMap((value2) => {
    const item = asRecord(value2);
    if (!item) {
      return [];
    }
    if (item.type !== "tool") {
      return [{ message_id: messageId, time_updated: updatedAt, data: JSON.stringify(item) }];
    }
    const state = asRecord(item.state);
    const output = Array.isArray(state?.content) ? state.content.flatMap((value3) => {
      const part = asRecord(value3);
      return typeof part?.text === "string" ? [part.text] : [];
    }).join("\n") : void 0;
    return [
      {
        message_id: messageId,
        time_updated: updatedAt,
        data: JSON.stringify({ ...item, tool: item.name, state: { ...state, output } })
      }
    ];
  });
  const blocks = [];
  const error2 = asRecord(record.error);
  if (typeof error2?.message === "string") {
    blocks.push({ type: "text", text: error2.message });
  }
  if (row.type === "idle" && record.outcome === "interrupted") {
    blocks.push({ type: "text", text: "Conversation interrupted" });
  }
  const messages = opencodeMessages(
    {
      id: `opencode:${row.id}`,
      role: row.type === "idle" ? "system" : row.type,
      timestamp: row.time_created
    },
    parts,
    blocks
  );
  const fingerprint2 = `${updatedAt}:${(0, import_node_crypto.createHash)("sha256").update(row.data).digest("hex")}`;
  return messages.toReversed().map((message) => ({
    rowid: messageCursor,
    fingerprint: fingerprint2,
    message: { ...message, transcriptOffset: messageCursor }
  }));
}
function readOpenCode2TranscriptPage(db, args) {
  if (!hasOpenCode2Session(db, args.sessionId)) {
    return null;
  }
  const limit = openCodeTranscriptPageLimit(args.limit);
  const statement = db.prepare(`SELECT seq AS cursor, id, type, time_created, time_updated,
    CASE WHEN length(CAST(data AS BLOB)) <= ${OPENCODE_TRANSCRIPT_MAX_ROW_BYTES} THEN data ELSE NULL END AS data
    FROM session_message WHERE session_id = ? AND seq < ? ORDER BY seq DESC LIMIT ?`);
  const items = [];
  const forkTip = [];
  let cursor = args.beforeMessageRowId ?? Number.MAX_SAFE_INTEGER;
  let scannedRows = 0;
  let bytes = 0;
  let pageBytes = 0;
  let hasMore = false;
  while (items.length < limit) {
    const rows = withOpenCode2SessionParts(
      db,
      args.sessionId,
      statement.all(args.sessionId, cursor, Math.min(limit + 1, 8)).map(asRecord),
      OPENCODE_TRANSCRIPT_MAX_ROW_BYTES
    );
    hasMore = rows.length === Math.min(limit + 1, 8);
    if (rows.length === 0) {
      break;
    }
    for (const value of rows) {
      const row = asRecord(value);
      if (typeof row?.cursor !== "number") {
        throw new Error("OpenCode transcript cursor is invalid");
      }
      bytes += Object.values(row).reduce(
        (size, value2) => size + (typeof value2 === "string" ? Buffer.byteLength(value2) : 0),
        0
      );
      if (++scannedRows > MAX_SCAN_ROWS || bytes > MAX_PAGE_BYTES) {
        throw new Error("OpenCode transcript page exceeds its read limit");
      }
      const record = typeof row.data === "string" ? parseJsonObject(row.data) : null;
      forkTip.push({
        id: `opencode:${String(row.id)}`,
        role: row.type === "idle" ? "terminal" : String(row.type),
        terminal: row.type === "idle" && ["succeeded", "interrupted", "failed"].includes(String(record?.outcome))
      });
      const mapped = messageItems(value, record);
      cursor = row.cursor;
      for (const item of mapped) {
        pageBytes += Buffer.byteLength(JSON.stringify(item));
        if (pageBytes > MAX_PAGE_BYTES) {
          throw new Error("OpenCode transcript page exceeds its read limit");
        }
        items.push(item);
      }
      if (items.length >= limit) {
        hasMore = db.prepare("SELECT 1 FROM session_message WHERE session_id = ? AND seq < ? LIMIT 1").get(args.sessionId, cursor) != null;
        break;
      }
    }
    if (!hasMore) {
      break;
    }
  }
  return {
    items: items.toReversed(),
    hasMore,
    beforeMessageRowId: scannedRows ? cursor : null,
    forkTip: forkTip.toReversed()
  };
}

// build/references/orca/src/main/native-chat/transcript-history/opencode/transcript-opencode2-fork-coverage.ts
function readOpenCode2ForkCoverage(db, sessionId, sourceSessionId) {
  db.exec("BEGIN");
  try {
    return readForkCoverageSnapshot(db, sessionId, sourceSessionId);
  } finally {
    db.exec("ROLLBACK");
  }
}
function readForkCoverageSnapshot(db, sessionId, sourceSessionId) {
  const invalid = () => new Error("OpenCode copied conversation provenance is invalid");
  if (!hasOpenCode2Session(db, sessionId)) {
    if (tableExists(db, "session") && db.prepare("SELECT 1 FROM session WHERE id = ?").get(sessionId)) {
      return [
        ...new Set(
          db.prepare(
            "SELECT id FROM message WHERE session_id = ? AND json_extract(data, '$.role') = 'user' ORDER BY id"
          ).all(sessionId).map((value) => {
            const row = asRecord(value);
            if (typeof row?.id !== "string") {
              throw invalid();
            }
            return row.id;
          })
        )
      ];
    }
    throw invalid();
  }
  const child = asRecord(
    db.prepare("SELECT fork_session_id, fork_boundary FROM session_v2 WHERE id = ?").get(sessionId)
  );
  const boundary = typeof child?.fork_boundary === "string" ? parseJsonObject(child.fork_boundary) : null;
  if (child?.fork_session_id !== sourceSessionId || boundary?.type !== "before" && boundary?.type !== "through" || typeof boundary.messageID !== "string") {
    throw invalid();
  }
  const cut = asRecord(
    db.prepare("SELECT seq FROM session_message WHERE session_id = ? AND id = ?").get(sourceSessionId, boundary.messageID)
  );
  if (typeof cut?.seq !== "number") {
    throw invalid();
  }
  const source = new Map(
    db.prepare("SELECT seq, type FROM session_message WHERE session_id = ? AND seq <= ?").all(sourceSessionId, boundary.type === "before" ? cut.seq - 1 : cut.seq).map((value) => {
      const row = asRecord(value);
      return [row?.seq, row?.type];
    })
  );
  const copied = db.prepare("SELECT id, seq, type FROM session_message WHERE session_id = ? ORDER BY seq").all(sessionId).map(asRecord);
  let prefix;
  const ids = [];
  for (const row of copied) {
    if (typeof row?.id !== "string" || typeof row.seq !== "number") {
      throw invalid();
    }
    const suffix = /^(msg_.+)_([0-9]+)$/.exec(row.id);
    if (!suffix) {
      continue;
    }
    if (suffix[2] !== String(row.seq) || prefix !== void 0 && prefix !== suffix[1] || !source.has(row.seq) || source.get(row.seq) !== row.type) {
      throw invalid();
    }
    prefix = suffix[1];
    source.delete(row.seq);
    if (row.type === "user") {
      ids.push(row.id);
    }
  }
  if ([...source.values()].includes("user")) {
    throw invalid();
  }
  return [...new Set(ids)];
}

// build/references/orca/src/main/ai-vault/scanners/opencode/sqlite/session-scanner-opencode-sqlite-open.ts
var import_node_path3 = require("node:path");

// build/references/orca/src/shared/ai-vault/contracts/ai-vault-types.ts
var AI_VAULT_AGENT_LABELS = {
  claude: "Claude",
  codebuddy: "CodeBuddy",
  qoder: "Qoder",
  codex: "Codex",
  hermes: "Hermes",
  pi: "Pi",
  omp: "OMP",
  "prime-agent": "Prime Agent",
  cursor: "Cursor",
  antigravity: "Antigravity",
  rovo: "Rovo Dev",
  copilot: "GitHub Copilot",
  opencode: "OpenCode",
  opencode2: "OpenCode 2",
  zcode: "ZCode",
  grok: "Grok",
  openclaw: "OpenClaw",
  devin: "Devin",
  droid: "Droid",
  cline: "Cline",
  kimi: "Kimi",
  muse: "Muse",
  jcode: "Jcode",
  kiro: "Kiro"
};
function aiVaultAgentLabel(agent) {
  return AI_VAULT_AGENT_LABELS[agent];
}

// build/references/orca/src/shared/file-access/wsl-paths.ts
var SLASH_CHAR_CODE = "/".charCodeAt(0);
var BACKSLASH_CHAR_CODE = "\\".charCodeAt(0);
function isPathSeparatorCharCode(charCode) {
  return charCode === SLASH_CHAR_CODE || charCode === BACKSLASH_CHAR_CODE;
}
function parseWslUncPath(path2) {
  if (!isPathSeparatorCharCode(path2.charCodeAt(0)) || !isPathSeparatorCharCode(path2.charCodeAt(1))) {
    return null;
  }
  const normalized = path2.includes("\\") ? path2.replace(/\\/g, "/") : path2;
  const match = normalized.match(/^\/\/(wsl\.localhost|wsl\$)\/([^/]+)(\/.*)?$/i);
  if (!match) {
    return null;
  }
  return {
    distro: match[2],
    linuxPath: match[3] || "/"
  };
}
function isWslUncPath(path2) {
  return parseWslUncPath(path2) !== null;
}
function toWindowsWslPath(linuxPath, distro) {
  return toWindowsWslDrivePath(linuxPath) ?? toWindowsWslUncPath(linuxPath, distro);
}
function toWindowsWslUncPath(linuxPath, distro) {
  return `\\\\wsl.localhost\\${distro}${linuxPath === "/" ? "\\" : linuxPath.replace(/\//g, "\\")}`;
}
function toWindowsWslDrivePath(linuxPath) {
  const match = linuxPath.match(/^\/mnt\/([a-z])(\/.*)?$/);
  if (!match) {
    return null;
  }
  const tail = (match[2] ?? "").replace(/\//g, "\\");
  return `${match[1].toUpperCase()}:${tail || "\\"}`;
}

// build/references/orca/src/shared/ai-vault/scanning/ai-vault-scan-issue-copy.ts
var AI_VAULT_SCAN_ISSUE_COPY = {
  issuesOmitted: "Additional scan issues were omitted.",
  sessionMetadataUnreadable: "Session metadata could not be read this scan.",
  transcriptTooLarge: "A {{label}} conversation is too large to load in Session History. Try resuming it in {{label}} directly.",
  openCodeScannerUnavailable: "OpenCode history was skipped because its background scanner could not start; the app remains responsive.",
  openCodeScanIncomplete: "OpenCode history scan did not complete: {{detail}}",
  openCodeWslReaderPreparing: "Preparing the WSL SQLite reader. Refresh Vault after setup finishes.",
  openCodeWslReaderNotPrepared: "The WSL SQLite reader is not prepared. Refresh Vault to retry.",
  openCodeDatabaseBusy: "{{label}} is writing to {{name}} right now, so its history was skipped. It is read again on the next refresh.",
  openCodeDatabaseUnreadable: "{{label}} history in {{name}} could not be read: {{detail}}",
  openCodeWslDatabaseUnsupported: "{{label}} sessions inside WSL can't be searched from Windows yet.",
  openCodeWriteAheadLogUnreadable: "{{label}} history in {{name}} could not be read. Its write-ahead log cannot be opened read-only on this filesystem. Exit {{label}} cleanly to flush the log.",
  wslTranscriptFsSlow: "WSL transcript files are temporarily unavailable because filesystem access is taking too long. Try again shortly or restart Orca if the issue continues.",
  wslTranscriptFsCapacity: "WSL transcript discovery is temporarily unavailable because too many filesystem requests are already waiting. Try again shortly or restart Orca if the issue continues.",
  wslTranscriptFsProcessFailed: "WSL transcript files are temporarily unavailable because the filesystem helper process failed ({{detail}}). Try again shortly or restart Orca if the issue continues.",
  wslDistroNotRunning: "WSL transcript files are unavailable because WSL distro '{{distro}}' is not running. Open a terminal in it to start it.",
  wslDistroUnverifiable: "WSL transcript files are unavailable because WSL didn't answer whether '{{distro}}' is running. Try again shortly.",
  wslSessionsFromLastScan: "WSL could not be checked; its sessions are from the last scan.",
  scopePathsTruncated: "Only the first {{limit}} project paths were scanned.",
  invalidResultsSkipped: "Skipped {{count}} invalid Agent Session History result entries.",
  scanTimedOutOnSshHost: "Session scan timed out after {{seconds}}s on this SSH host. Refresh to try again.",
  scanTimedOut: "Session scan timed out after {{seconds}}s \u2014 the machine may be busy. Refresh to try again.",
  scannerPaused: "Session scanning paused after repeated failures. Refresh to try again.",
  scannerBusy: "Too many session scans in flight. Wait a moment, then refresh.",
  scannerMissing: "The session scanner is missing from this Orca install. Reinstalling Orca restores it.",
  scannerStopped: "The session scanner stopped unexpectedly. Refresh to try again."
};
var AI_VAULT_SCAN_ISSUE_COPY_ONE = {
  invalidResultsSkipped: "Skipped {{count}} invalid Agent Session History result entry."
};
function englishTemplate(code, count) {
  return code === "invalidResultsSkipped" && count === 1 ? AI_VAULT_SCAN_ISSUE_COPY_ONE.invalidResultsSkipped : AI_VAULT_SCAN_ISSUE_COPY[code];
}
function aiVaultScanIssueText(code, values = {}) {
  const message = englishTemplate(code, values.params?.count).replace(
    /\{\{(\w+)\}\}/g,
    (slot2, name) => name === "detail" ? values.detail ?? "" : String(values.params?.[name] ?? slot2)
  );
  return {
    message,
    messageCode: code,
    ...values.params ? { messageParams: values.params } : {},
    ...values.detail !== void 0 ? { messageDetail: values.detail } : {}
  };
}

// build/references/orca/src/main/sqlite/sync-database.ts
var import_node_url2 = require("node:url");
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
    const number3 = Number(value);
    if (!Number.isSafeInteger(number3)) {
      if (!requireSafeNumber) {
        return BigInt(value);
      }
      throw new RangeError("SQLite integer cannot be represented safely as a JavaScript number");
    }
    return number3;
  }
};

// build/references/orca/src/main/diagnostics/main-blocking-call-slot.ts
var SEQUENCE = 0;
var STARTED_AT = 8;
var SOURCE = 16;
var SOURCE_BYTES = 32;
var LABEL = SOURCE + SOURCE_BYTES;
var LABEL_BYTES = 224;
var SLOT_BYTES2 = LABEL + LABEL_BYTES;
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
    if (options.readonly && path2 !== ":memory:") checkSessionPath(typeof path2 === "string" ? path2 : path2 instanceof URL ? (0, import_node_url2.fileURLToPath)(path2) : Buffer.from(path2).toString());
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
    const cached2 = this.statementCache.get(sql);
    if (cached2) {
      this.statementCache.delete(sql);
      this.statementCache.set(sql, cached2);
      this.lastPreparedSql = sql;
      this.lastPreparedStmt = cached2;
      return cached2;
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

// build/references/orca/src/main/sqlite/sqlite-read-failure.ts
var SQLITE_BUSY = 5;
var SQLITE_LOCKED = 6;
var SQLITE_CANTOPEN = 14;
var CONTENTION_MESSAGE = /SQLITE_(?:BUSY|LOCKED)|database (?:is )?(?:busy|locked)/i;
function primaryErrcode(error2) {
  if (!error2 || typeof error2 !== "object") {
    return null;
  }
  const errcode = "errcode" in error2 ? error2.errcode : void 0;
  return typeof errcode === "number" && Number.isFinite(errcode) ? errcode & 255 : null;
}
function errorText(error2) {
  return error2 instanceof Error ? error2.message : String(error2);
}
function isTransientSqliteContention(error2) {
  const errcode = primaryErrcode(error2);
  if (errcode === SQLITE_BUSY || errcode === SQLITE_LOCKED) {
    return true;
  }
  return CONTENTION_MESSAGE.test(errorText(error2));
}
function classifySqliteReadFailure(args) {
  if (isTransientSqliteContention(args.error)) {
    return "contended";
  }
  if (primaryErrcode(args.error) === SQLITE_CANTOPEN && args.databaseFileExists) {
    return "wal-index-unavailable";
  }
  return "unreadable";
}

// build/references/orca/src/shared/errors/error-message.ts
function errorMessage(error2) {
  return error2 instanceof Error ? error2.message : String(error2);
}

// build/references/orca/src/main/ai-vault/scanners/opencode/sqlite/session-scanner-opencode-sqlite-open.ts
var OPENCODE_SQLITE_BUSY_TIMEOUT_MS = 1500;
function openCodeBusyTimeoutMs(dbPath) {
  return isWslUncPath(dbPath) ? 0 : OPENCODE_SQLITE_BUSY_TIMEOUT_MS;
}
function openOpenCodeDatabaseReadonly(dbPath) {
  checkSessionPath(dbPath);
  const db = new sync_database_default(dbPath, {
    readonly: true,
    fileMustExist: true,
    timeout: openCodeBusyTimeoutMs(dbPath)
  });
  try {
    db.pragma("query_only = ON");
    return db;
  } catch (error2) {
    try {
      db.close();
    } catch {
    }
    throw error2;
  }
}
function readOpenCodeDatabase(args) {
  const db = openOpenCodeDatabaseReadonly(args.dbPath);
  try {
    return args.read(db);
  } finally {
    db.close();
  }
}
function openCodeDatabaseScanIssue(dbPath, error2, agent = "opencode") {
  const name = (0, import_node_path3.basename)(dbPath);
  const label = aiVaultAgentLabel(agent);
  const kind = classifySqliteReadFailure({ error: error2, databaseFileExists: true });
  const overWslShare = isWslUncPath(dbPath);
  const text = kind === "contended" && !overWslShare ? aiVaultScanIssueText("openCodeDatabaseBusy", {
    params: { label, name }
  }) : kind === "unreadable" ? aiVaultScanIssueText("openCodeDatabaseUnreadable", {
    params: { label, name },
    detail: errorMessage(error2)
  }) : unreadableShareText(dbPath, name, label);
  return { agent, kind: "scope", path: dbPath, ...text };
}
function unreadableShareText(dbPath, name, label) {
  return isWslUncPath(dbPath) ? aiVaultScanIssueText("openCodeWslDatabaseUnsupported", {
    params: { label }
  }) : aiVaultScanIssueText("openCodeWriteAheadLogUnreadable", {
    params: { label, name }
  });
}

// build/references/orca/src/main/ai-vault/scanners/zcode/session-scanner-zcode-visibility.ts
function zcodeVisibleMessageFilter(agent, column = "m.data") {
  return agent === "zcode" ? `AND COALESCE(json_extract(${column}, '$.semantics.transcriptVisibility'), 'visible') != 'hidden'` : "";
}

// build/references/orca/src/main/ai-vault/scanners/zcode/session-scanner-zcode-order.ts
function zcodeTranscriptOrder(db, agent, table, alias, direction) {
  const sequenced = agent === "zcode" && columnExists(db, table, "sequence");
  const sequence = sequenced ? `${alias}.sequence IS NULL ${direction}, ${alias}.sequence ${direction}, ` : "";
  const tieBreaker = table === "message" ? sequenced ? "rowid" : "id" : sequenced ? "id" : "rowid";
  return `${sequence}${alias}.time_created ${direction}, ${alias}.${tieBreaker} ${direction}`;
}

// build/references/orca/src/main/native-chat/transcript-history/opencode/transcript-opencode-row-budget.ts
function rowsOf(statement, ...params) {
  return rowsWithinBudget(statement, { bytes: 0 }, ...params);
}
function rowsWithinBudget(statement, budget, ...params) {
  const rows = [];
  for (const row of statement.iterate(...params)) {
    budget.bytes += Object.values(row).reduce(
      (size, value) => size + (typeof value === "string" ? Buffer.byteLength(value) : 0),
      0
    );
    if (rows.length >= 1e4 || budget.bytes > 16 * 1024 * 1024) {
      throw new Error("OpenCode transcript query exceeds its read limit");
    }
    rows.push(row);
  }
  return rows;
}

// build/references/orca/src/main/native-chat/transcript-history/opencode/transcript-opencode-sqlite-query.ts
var PART_ID_BATCH = 100;
function sessionExists(db, sessionId) {
  return tableExists(db, "session") && db.prepare("SELECT 1 FROM session WHERE id = ?").get(sessionId) != null;
}
function readOpenCodeTranscriptSignal(dbPath, sessionId, agent) {
  const db = openOpenCodeDatabaseReadonly(dbPath);
  try {
    const v2 = readOpenCode2TranscriptSignal(db, sessionId);
    if (v2) {
      return v2;
    }
    if (!sessionExists(db, sessionId)) {
      return null;
    }
    const visibility = zcodeVisibleMessageFilter(agent ?? "opencode", "data");
    const [messageRow] = rowsOf(
      db.prepare(
        `SELECT COUNT(*) AS message_count, COALESCE(MAX(rowid), 0) AS max_message_rowid,
         COALESCE(MAX(time_updated), 0) AS max_message_time_updated
         FROM message WHERE session_id = ? ${visibility}`
      ),
      sessionId
    );
    const [partRow] = rowsOf(
      db.prepare(
        `SELECT COUNT(*) AS part_count, COALESCE(MAX(time_updated), 0) AS max_part_time_updated
         FROM part WHERE session_id = ? ${agent === "zcode" ? `AND message_id IN (
           SELECT id FROM message WHERE session_id = ? ${visibility}
         )` : ""}`
      ),
      sessionId,
      ...agent === "zcode" ? [sessionId] : []
    );
    return {
      cwd: columnExists(db, "session", "directory") ? extractString(
        asRecord(db.prepare("SELECT directory FROM session WHERE id = ?").get(sessionId))?.directory
      ) : null,
      messageCount: messageRow?.message_count ?? 0,
      partCount: partRow?.part_count ?? 0,
      maxMessageRowId: messageRow?.max_message_rowid ?? 0,
      maxPartTimeUpdated: Math.max(
        partRow?.max_part_time_updated ?? 0,
        agent === "zcode" ? messageRow?.max_message_time_updated ?? 0 : 0
      )
    };
  } finally {
    db.close();
  }
}
function readOpenCodeTranscriptPage(args) {
  const db = openOpenCodeDatabaseReadonly(args.dbPath);
  try {
    const v2 = readOpenCode2TranscriptPage(db, args);
    if (v2) {
      return v2;
    }
    if (!sessionExists(db, args.sessionId)) {
      return null;
    }
    const limit = openCodeTranscriptPageLimit(args.limit);
    const ranked = args.agent === "zcode";
    const orderColumn = ranked ? "ordered.transcript_order" : "m.rowid";
    if (ranked && args.beforeMessageRowId !== void 0 && !db.prepare("SELECT 1 FROM message WHERE session_id = ? AND rowid = ?").get(args.sessionId, args.beforeMessageRowId)) {
      throw new Error("Transcript pagination cursor was removed; reload the conversation");
    }
    const ordered = ranked ? `WITH ordered AS (
      SELECT m.rowid AS storage_rowid, ROW_NUMBER() OVER (
        ORDER BY ${zcodeTranscriptOrder(db, "zcode", "message", "m", "ASC")}
      ) AS transcript_order FROM message m WHERE session_id = ?
    )` : "";
    const select = db.prepare(
      `${ordered} SELECT m.rowid AS message_rowid, ${orderColumn} AS transcript_order, m.id, m.time_created, m.time_updated, CASE WHEN length(CAST(m.data AS BLOB)) <= ${OPENCODE_TRANSCRIPT_MAX_ROW_BYTES} THEN m.data ELSE NULL END AS data
         FROM message m ${ranked ? "JOIN ordered ON ordered.storage_rowid = m.rowid" : ""}
         WHERE m.session_id = ? AND ${orderColumn} < ${ranked ? "COALESCE((SELECT transcript_order FROM ordered WHERE storage_rowid = ?), 9007199254740991)" : "?"} ${zcodeVisibleMessageFilter(args.agent ?? "opencode")}
         ORDER BY ${orderColumn} DESC
         LIMIT ?`
    );
    const collected = [];
    const forkTip = [];
    let scannedRows = 0;
    let pageBytes = 0;
    const rawBudget = { bytes: 0 };
    let cursor = args.beforeMessageRowId;
    let hasMore = false;
    for (; ; ) {
      const rows = rowsWithinBudget(
        select,
        rawBudget,
        ...ranked ? [args.sessionId] : [],
        args.sessionId,
        cursor ?? Number.MAX_SAFE_INTEGER,
        limit + 1
      );
      scannedRows += rows.length;
      if (scannedRows > 1e4) {
        throw new Error("OpenCode transcript page exceeds its scan limit");
      }
      if (rows.length === 0) {
        break;
      }
      hasMore = rows.length > limit;
      const selected = hasMore ? rows.slice(0, limit) : rows;
      cursor = selected.at(-1).message_rowid;
      const mapped = mapMessageRows(db, args.sessionId, selected, rawBudget, forkTip, args.agent);
      pageBytes += Buffer.byteLength(JSON.stringify(mapped));
      if (pageBytes > 16 * 1024 * 1024) {
        throw new Error("OpenCode transcript page exceeds its byte limit");
      }
      collected.push(...mapped);
      if (!hasMore || collected.length >= limit) {
        break;
      }
    }
    let retained = Math.min(limit, collected.length);
    while (retained < collected.length && collected[retained].rowid === collected[retained - 1].rowid) {
      retained++;
    }
    const overshot = retained < collected.length;
    const trimmed = overshot ? collected.slice(0, retained) : collected;
    const items = trimmed.toReversed();
    return {
      items,
      forkTip: forkTip.toReversed(),
      hasMore: hasMore || overshot,
      beforeMessageRowId: overshot ? items[0].rowid : cursor ?? null
    };
  } finally {
    db.close();
  }
}
function mapMessageRows(db, sessionId, rows, rawBudget, forkTip, agent) {
  if (rows.length === 0) {
    return [];
  }
  const partsByMessage = /* @__PURE__ */ new Map();
  const ids = rows.map((row) => row.id);
  for (let start = 0; start < ids.length; start += PART_ID_BATCH) {
    const batch = ids.slice(start, start + PART_ID_BATCH);
    const placeholders = batch.map(() => "?").join(", ");
    const partRows = rowsWithinBudget(
      db.prepare(
        `SELECT message_id, time_updated, CASE WHEN length(CAST(data AS BLOB)) <= ${OPENCODE_TRANSCRIPT_MAX_ROW_BYTES} THEN data ELSE NULL END AS data FROM part p
         WHERE session_id = ? AND message_id IN (${placeholders})
         ORDER BY ${agent === "zcode" ? zcodeTranscriptOrder(db, agent, "part", "p", "ASC") : "rowid"} LIMIT 10001`
      ),
      rawBudget,
      sessionId,
      ...batch
    );
    if (partRows.length > 1e4) {
      throw new Error("OpenCode transcript parts exceed their read limit");
    }
    for (const partRow of partRows) {
      const list = partsByMessage.get(partRow.message_id);
      if (list) {
        list.push(partRow);
      } else {
        partsByMessage.set(partRow.message_id, [partRow]);
      }
    }
  }
  const items = [];
  for (const row of rows) {
    const partList = partsByMessage.get(row.id) ?? [];
    const record = row.data === null ? null : parseJsonObject(row.data);
    forkTip.push({
      id: row.id,
      role: String(record?.role),
      terminal: record?.role === "assistant" && typeof asRecord(record.time)?.completed === "number" && record.finish !== "tool-calls"
    });
    const role = extractString(record?.role);
    const messages = opencodeMessages(
      {
        id: row.id,
        role: role === "user" ? "user" : role === "assistant" ? "assistant" : "system",
        timestamp: Number.isFinite(row.time_created) ? row.time_created : null
      },
      row.data === null ? [{ message_id: row.id, time_updated: row.time_updated, data: null }] : partList
    );
    const updated = partList.reduce(
      (max, row2) => row2.time_updated > max ? row2.time_updated : max,
      0
    );
    for (const message of messages.toReversed()) {
      items.push({
        rowid: row.message_rowid,
        fingerprint: `${row.time_updated}:${partList.length}:${updated}`,
        message: {
          ...message,
          transcriptOffset: row.message_rowid,
          ...agent === "zcode" ? { transcriptOrder: row.transcript_order } : {}
        }
      });
    }
  }
  return items;
}

// build/references/orca/src/main/ai-vault/scanners/opencode/sqlite/opencode-transcript-capture-limits.ts
var OPENCODE_CAPTURE_RECORD_LIMIT = 2e4;
var OPENCODE_CAPTURE_TEXT_LIMIT = 64 * 1024 * 1024;
function captureWithTextBudget(label, parse2) {
  const messages = [];
  let captured = 0;
  const result = parse2({
    active: true,
    push: (message) => {
      captured += message.text.length;
      if (captured > OPENCODE_CAPTURE_TEXT_LIMIT) {
        throw new Error(`${label} transcript exceeds capture limits; no partial read was published`);
      }
      messages.push(message);
    }
  });
  return { result, messages };
}

// build/references/orca/src/shared/shell/launch/shell-argument-quoting.ts
function quoteCmdDoubleQuoted(value) {
  return `"${value.replace(/"/g, '""')}"`;
}

// build/references/orca/src/shared/agent-session/lifecycle/provider-handles/antigravity-session-origin.ts
var ANTIGRAVITY_HISTORY_ROOTS = [
  "antigravity-cli",
  "antigravity-ide",
  "antigravity"
];
var ANTIGRAVITY_ACP_HOME = "antigravity-acp";
function antigravitySessionOrigin(filePath) {
  const segments = filePath.split(/[\\/]+/).filter(Boolean);
  const brainIndex = segments.lastIndexOf("brain");
  if (brainIndex >= 1 && segments[brainIndex - 1] === ANTIGRAVITY_ACP_HOME) {
    return ANTIGRAVITY_ACP_HOME;
  }
  if (brainIndex < 2 || segments[brainIndex - 2] !== ".gemini") {
    return null;
  }
  return ANTIGRAVITY_HISTORY_ROOTS.find((origin) => origin === segments[brainIndex - 1]) ?? null;
}
function isAntigravityReferenceSession(session) {
  const origin = session.filePath ? antigravitySessionOrigin(session.filePath) : null;
  return session.agent === "antigravity" && origin !== null && origin !== "antigravity-cli" && !session.structuredSession;
}
function antigravityTranscriptReferencePrompt(filePath) {
  return `Review the chat transcript at ${JSON.stringify(filePath)}. Confirm your understanding of the previous conversation and continue from where it left off. This starts a new CLI conversation using the original transcript as a reference.`;
}

// build/references/orca/src/shared/ai-vault/resume/ai-vault-resume-path.ts
function normalizeAiVaultResumeFilePath(filePath, platform) {
  if (!filePath || platform !== "linux") {
    return filePath;
  }
  return parseWslUncPath(filePath)?.linuxPath ?? filePath;
}

// build/references/orca/src/shared/agent-launch/startup/omp-profile.ts
function normalizedOmpProfile(value) {
  const profile = value?.trim();
  if (!profile || profile === "default") {
    return void 0;
  }
  return /^[a-z0-9][a-z0-9._-]{0,63}$/.test(profile) && !profile.endsWith(".") && !/^(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(?:\..*)?$/i.test(profile) ? profile : null;
}
var OMP_PROFILE_SESSIONS_DIR = /[\\/]profiles[\\/]([^\\/]+)[\\/]agent[\\/]sessions[\\/]|[\\/]omp[\\/]profiles[\\/]([^\\/]+)[\\/]sessions[\\/]/;
function ompTranscriptProfileArgs(transcriptPath) {
  const match = transcriptPath?.match(OMP_PROFILE_SESSIONS_DIR);
  const profile = normalizedOmpProfile(match?.[1] ?? match?.[2]);
  return profile ? ["--profile", profile] : [];
}

// build/references/orca/src/shared/agent-launch/startup/hermes-profile.ts
var HERMES_PROFILE_NAME = /^[a-z0-9][a-z0-9_-]{0,63}$/;
var HERMES_STATE_DB = /(?:[\\/]profiles[\\/]([^\\/]+))?[\\/]state\.db(?:#[^\\/]+)?$/i;
function hermesStateDbProfileArgs(stateDbPath) {
  const match = stateDbPath?.match(HERMES_STATE_DB);
  if (!match) {
    return [];
  }
  const profile = match[1] ?? "default";
  return profile === "default" || HERMES_PROFILE_NAME.test(profile) ? ["-p", profile] : [];
}

// build/references/orca/src/shared/cli/orca-cli-command-name.ts
function getOrcaCliCommandNameForPlatform(platform) {
  if (platform === "linux") {
    return "orca-ide";
  }
  if (platform === "win32") {
    return "orca.cmd";
  }
  return "orca";
}

// build/references/orca/src/shared/agent-launch/catalog/tui-agent-config.ts
function resolveTuiAgentConfig(source) {
  return {
    ...source,
    launchCmd: source.launchCmd ?? source.detectCmd,
    expectedProcess: source.expectedProcess ?? source.detectCmd
  };
}
var TUI_AGENT_CONFIG_SOURCE = {
  claude: {
    detectCmd: "claude",
    promptInjectionMode: "argv",
    // Why: a trailing `--disallowedTools Agent` or `--debug` default arg would take the prompt as its value (#48072).
    argvPromptSeparator: "--",
    pasteNeedsTypedRequest: true,
    // Native --prefill avoids paste-after-ready races (https://github.com/stablyai/orca/pull/926).
    draftPromptFlag: "--prefill",
    preflightTrust: "claude",
    // Why: CLAUDE_CODE_DISABLE_TERMINAL_TITLE drops the `✳` title tui-idle waits on (#22655).
    draftPasteReadySignal: "claude-composer-prompt",
    workerStartReadsComposerMarker: true,
    // Why: Claude decodes CSI-u Ctrl+Enter on local ConPTY; CR made a remapped ctrl+enter act as Enter (#29711).
    ctrlEnterEncoding: "csi-u"
  },
  "claude-agent-teams": {
    // This launch mode uses Orca’s CLI wrapper rather than a separate agent binary.
    detectCmd: "orca",
    detectCmdAliases: ["orca-dev", "orca-ide"],
    // Orca’s always-present shim alone must not report installed Agent Teams without Claude.
    detectRequiredCommands: ["claude"],
    // Windows/WSL use Claude’s in-process fallback, not this native-pane/tmux wrapper.
    detectUnsupportedRuntimes: ["win32", "wsl"],
    launchCmd: "orca claude-teams",
    launchCmdByPlatform: {
      linux: `${getOrcaCliCommandNameForPlatform("linux")} claude-teams`,
      win32: `${getOrcaCliCommandNameForPlatform("win32")} claude-teams`
    },
    expectedProcess: "claude",
    promptInjectionMode: "stdin-after-start",
    pasteNeedsTypedRequest: true,
    preflightTrust: "claude",
    draftPasteReadySignal: "claude-composer-prompt",
    workerStartReadsComposerMarker: true,
    // Why: runs the same Claude binary, so Ctrl+Enter must match `claude`.
    ctrlEnterEncoding: "csi-u"
  },
  codebuddy: {
    detectCmd: "codebuddy",
    detectCmdAliases: ["cbc"],
    promptInjectionMode: "argv"
  },
  openclaude: {
    detectCmd: "openclaude",
    promptInjectionMode: "argv",
    draftPromptFlag: "--prefill"
  },
  codex: {
    detectCmd: "codex",
    promptInjectionMode: "argv",
    windowsInputRecordPasteNewline: "alt-enter",
    preflightTrust: "codex",
    draftPasteReadySignal: "codex-composer-prompt",
    draftPasteReadyTimeoutMs: 2e4,
    submitRetryDelayMs: 1200
  },
  autohand: { detectCmd: "autohand", promptInjectionMode: "stdin-after-start" },
  ante: {
    detectCmd: "ante",
    // Why: `ante --prompt` is headless (runs once and exits), so launch the bare TUI and inject after startup.
    promptInjectionMode: "stdin-after-start"
  },
  trae: {
    // Use TRAE CN’s unique traecli alias; unrelated bytedance/trae-agent also installs trae-cli.
    detectCmd: "traecli",
    promptInjectionMode: "argv",
    // Cobra’s -- stops subcommands and flags from consuming prompt text such as help/config/-….
    argvPromptSeparator: "--"
  },
  opencode: {
    detectCmd: "opencode",
    promptInjectionMode: "flag-prompt",
    // Why: opencode enables bracketed paste before its composer mounts; wait for the post-\x1b[?2004h show-cursor so paste lands.
    draftPasteReadySignal: "render-cursor-after-bracketed-paste",
    // OpenCode 2 renders input before loading its agent list; only the later agent/model row proves submit readiness.
    submitPasteReadySignal: "opencode-agent-row",
    // Two Windows ConPTY hosts enabled paste at ~4.8s and composer readiness at ~10s; the 8s default pasted blind. Signals arrived reliably (#22479).
    draftPasteReadyTimeoutMs: 2e4,
    // Why: OpenCode inserts a paste asynchronously and drops an Enter that beats it, leaving `[Pasted ~N lines]` held (#45760).
    // One retry: the paste lands well within the first recheck; a refusal after that is OpenCode's own (no model).
    submitRetryBudgetMs: 1e3,
    // Why: OpenCode decodes CSI-u Ctrl+Enter without local ConPTY kitty negotiation (#25372).
    ctrlEnterEncoding: "csi-u",
    composerReadyCaptures: [
      "opencode-1-18-32-timed-boot-slow",
      "opencode-1-18-32-timed-boot-hidden-pane",
      "opencode-1-18-32-timed-first-launch",
      "opencode-cmd-2-0-21-timed-warm-server"
    ]
  },
  opencode2: {
    detectCmd: "opencode2",
    // The private server inherits this pane's hook endpoint and identity.
    launchCmd: "opencode2 --standalone",
    promptInjectionMode: "flag-prompt",
    draftPasteReadySignal: "render-cursor-after-bracketed-paste",
    submitPasteReadySignal: "opencode-agent-row",
    draftPasteReadyTimeoutMs: 2e4,
    submitRetryBudgetMs: 1e3,
    composerReadyCaptures: [
      "opencode-2-0-18-timed-boot-hidden-pane",
      "opencode-2-0-21-timed-cold-standalone",
      "opencode-2-0-21-timed-cold-standalone-hidden-pane",
      "opencode-2-0-21-timed-natural-load-enter-dropped",
      "opencode-2-0-14-timed-cold-standalone"
    ]
  },
  "mimo-code": {
    detectCmd: "mimo",
    promptInjectionMode: "flag-prompt",
    // Mirror OpenCode’s cursor gate by parity; MiMo startup has not been separately validated.
    draftPasteReadySignal: "render-cursor-after-bracketed-paste"
  },
  pi: {
    detectCmd: "pi",
    promptInjectionMode: "argv",
    // Pi has no prefill flag; the managed extension seeds env to avoid its long startup paste race.
    draftPromptEnvVar: "ORCA_PI_PREFILL",
    // Why: Pi decodes CSI-u; Esc+CR submits after tool subprocesses reset live KKP state (#9703).
    windowsShiftEnterEncoding: "csi-u"
  },
  omp: {
    detectCmd: "omp",
    promptInjectionMode: "argv",
    draftPromptEnvVar: "ORCA_OMP_PREFILL",
    // OMP embeds Pi’s CSI-u reader; preserve newline encoding after live Kitty state resets.
    windowsShiftEnterEncoding: "csi-u"
  },
  "prime-agent": {
    detectCmd: "prime-agent",
    promptInjectionMode: "argv",
    // -- forces all later arguments to be messages instead of Prime Agent subcommands/flags.
    argvPromptSeparator: "--",
    // Prime Agent embeds Pi’s CSI-u reader.
    windowsShiftEnterEncoding: "csi-u"
  },
  qoder: {
    detectCmd: "qodercli",
    // The documented `qoder` dispatcher still launches the legacy CLI binary.
    detectCmdAliases: ["qoder"],
    promptInjectionMode: "flag-prompt-interactive",
    preflightTrust: "qoder"
  },
  "qoder-cn": {
    detectCmd: "qoderclicn",
    detectCmdAliases: ["qodercn"],
    promptInjectionMode: "flag-prompt-interactive",
    preflightTrust: "qoder-cn"
  },
  antigravity: {
    detectCmd: "agy",
    promptInjectionMode: "flag-prompt-interactive",
    // Antigravity trust is exact-path, so every child workspace can show a menu that consumes paste; pre-write trust (agent-trust-presets.ts).
    preflightTrust: "antigravity",
    // The shell's own 2004h armed the quiet window, so a slow agy start got the paste in cooked mode (#18088).
    draftPasteReadySignal: "antigravity-composer-prompt",
    draftPasteReadyTimeoutMs: 2e4,
    // agy 1.2.x expands collapsed multiline pastes over seconds; byte ingest finishing does not prove submit readiness.
    submitLineSettleMsPerLine: 45
  },
  aider: {
    detectCmd: "aider",
    promptInjectionMode: "stdin-after-start"
  },
  goose: {
    detectCmd: "goose",
    promptInjectionMode: "stdin-after-start"
  },
  amp: {
    detectCmd: "amp",
    promptInjectionMode: "stdin-after-start"
  },
  kilo: {
    detectCmd: "kilo",
    promptInjectionMode: "stdin-after-start"
  },
  kiro: {
    // The installer ships kiro-cli; preserve kiro as the stored preference ID.
    detectCmd: "kiro-cli",
    // Kiro trust flags belong to chat, not the top-level command.
    launchCmd: "kiro-cli chat --tui",
    promptInjectionMode: "stdin-after-start"
  },
  crush: {
    detectCmd: "crush",
    promptInjectionMode: "stdin-after-start"
  },
  aug: {
    // The package installs auggie; preserve aug as the stored preference ID.
    detectCmd: "auggie",
    promptInjectionMode: "stdin-after-start"
  },
  cline: {
    detectCmd: "cline",
    promptInjectionMode: "stdin-after-start"
  },
  freebuff: {
    detectCmd: "freebuff",
    promptInjectionMode: "stdin-after-start"
  },
  codebuff: {
    detectCmd: "codebuff",
    promptInjectionMode: "stdin-after-start"
  },
  "command-code": {
    // Avoid cmd alias detection colliding with Windows cmd.exe.
    detectCmd: "command-code",
    // Why: `--trust` skips the first-run trust prompt so it doesn't consume the task text.
    launchCmd: "command-code --trust",
    promptInjectionMode: "argv"
  },
  continue: {
    // Use the actual cn binary; continue resolves to a shell keyword.
    detectCmd: "cn",
    promptInjectionMode: "stdin-after-start"
  },
  cursor: {
    detectCmd: "cursor-agent",
    promptInjectionMode: "argv",
    // Why: first-launch trust menu swallows the bracketed paste; pre-write the .workspace-trusted marker so it skips (agent-trust-presets.ts).
    preflightTrust: "cursor"
  },
  droid: {
    detectCmd: "droid",
    promptInjectionMode: "argv",
    // Why: Droid decodes CSI-u on Windows; the legacy Esc+CR fallback reads as Enter and submits instead of newline.
    windowsShiftEnterEncoding: "csi-u",
    ctrlEnterEncoding: "csi-u"
  },
  kimi: {
    preflightTrust: "kimi",
    // The kimi launcher runs as kimi-code; recognize the alias for reuse and dispatch --inject.
    detectCmd: "kimi",
    detectCmdAliases: ["kimi-code"],
    promptInjectionMode: "stdin-after-start"
  },
  "mistral-vibe": {
    // Installers expose vibe; keep mistral-vibe for wrapped installs.
    detectCmd: "vibe",
    detectCmdAliases: ["mistral-vibe"],
    promptInjectionMode: "stdin-after-start"
  },
  // Qwen 0.24.7 drops Enter for 500ms after paste on Windows/Node <20; delayed retry is harmless if the first submit landed.
  // prettier-ignore
  "qwen-code": { detectCmd: "qwen", promptInjectionMode: "stdin-after-start", preflightTrust: "qwen-code", submitRetryDelayMs: 1200 },
  rovo: {
    // Rovo is an acli subcommand; passing an instruction there would run one-shot.
    detectCmd: "acli",
    launchCmd: "acli rovodev run",
    promptInjectionMode: "stdin-after-start"
  },
  hermes: {
    detectCmd: "hermes",
    // Bare hermes opens the classic REPL; --tui selects the hosted full-screen interface.
    launchCmd: "hermes --tui",
    // Why: Hermes delivers the prompt via its startup-query contract, submitting only after the composer is ready.
    promptInjectionMode: "hermes-query"
  },
  openclaw: {
    detectCmd: "openclaw",
    promptInjectionMode: "stdin-after-start"
  },
  copilot: {
    detectCmd: "copilot",
    // Why: `--prompt` exits on completion (kills the hosted session); `-i/--interactive` keeps it interactive.
    promptInjectionMode: "flag-interactive",
    // Why: first-launch trust menu swallows the bracketed paste; pre-write trust so it skips (see agent-trust-presets.ts).
    preflightTrust: "copilot",
    draftPasteReadySignal: "copilot-composer-prompt"
  },
  grok: {
    detectCmd: "grok",
    // Why: argv (grok takes a positional prompt) so multi-line/special-char text isn't mangled as raw PTY keystrokes.
    promptInjectionMode: "argv",
    // Why: separator so prompts like `help`/`--version` aren't parsed as Grok CLI syntax.
    argvPromptSeparator: "--",
    // Grok’s shimmering logo never satisfies render quiet; its composer glyph arrives around 0.6s instead of the 8s timeout.
    draftPasteReadySignal: "grok-composer-prompt",
    ctrlEnterEncoding: "csi-u"
  },
  muse: {
    detectCmd: "muse",
    launchCmd: "muse --trust-workspace",
    // Muse 1.3 treats subcommand-shaped prompts as commands even after `--`.
    promptInjectionMode: "stdin-after-start",
    // Why: Windows Muse reads console input records (crossterm), so an Enter landing mid-paste stays in its draft (#43126).
    windowsInputRecordPasteNewline: "alt-enter"
  },
  dsh: {
    detectCmd: "dsh-tui",
    detectCmdAliases: ["dst"],
    detectRequiredCommands: ["dsh"],
    // A first bare launch opens the session browser instead of the composer.
    launchCmd: "dsh-tui .",
    expectedProcess: "dsh",
    promptInjectionMode: "stdin-after-start",
    // The whale intro keeps repainting behind the ready composer.
    draftPasteReadySignal: "dsh-composer-prompt",
    // Why: dsh-tui 0.17's launchpad refuses Enter, keeping the draft, until its session opens (1-24 s).
    submitRetryDelayMs: 1e3,
    submitRetryBudgetMs: 3e4
  },
  zcode: {
    detectCmd: "zcode",
    // ZCode sets process.title to zcode-cli; matching only its zcode launch name would reject dispatch as no_agent_detected.
    expectedProcess: "zcode-cli",
    // ZCode treats positional text as subcommands and -p is headless; inject into the running TUI.
    promptInjectionMode: "stdin-after-start",
    // Its banner animates indefinitely; wait for the input box corner instead of render quiet.
    draftPasteReadySignal: "zcode-composer-prompt",
    composerReadyCaptures: ["zcode-composer-ready", "zcode-app-cli-composer-ready"]
  },
  // Why: stdin-after-start's follow-up wrote before Devin's input loop existed (#26302); `devin -- <prompt>` submits reliably.
  // prettier-ignore
  devin: { detectCmd: "devin", promptInjectionMode: "argv", argvPromptSeparator: "--" },
  // prettier-ignore
  jcode: { detectCmd: "jcode", launchCmd: "jcode", expectedProcess: "jcode", promptInjectionMode: "stdin-after-start" }
};
var TUI_AGENT_CONFIG = Object.fromEntries(
  Object.entries(TUI_AGENT_CONFIG_SOURCE).map(([agent, source]) => [
    agent,
    resolveTuiAgentConfig(source)
  ])
);

// build/references/orca/src/shared/agent-launch/startup/claude-chat-entrypoint.ts
var CLAUDE_ENTRYPOINT_ENV = "CLAUDE_CODE_ENTRYPOINT";

// build/references/orca/src/shared/agent-launch/startup/parent-agent-session-env.ts
var PARENT_AGENT_SESSION_STAMP_ENV_KEYS = [
  "CLAUDECODE",
  "CLAUDE_CODE_CHILD_SESSION",
  "CLAUDE_CODE_SESSION_ID",
  "CLAUDE_CODE_BRIDGE_SESSION_ID",
  "CLAUDE_CODE_HOST_SESSION_ID",
  "CLAUDE_CODE_SESSION_ATTENDED",
  "CLAUDE_CODE_MESSAGING_SOCKET",
  "CLAUDE_CODE_MESSAGING_TOKEN",
  "CLAUDE_CODE_EXECPATH",
  CLAUDE_ENTRYPOINT_ENV,
  "CLAUDE_CODE_DESKTOP_APP_VERSION",
  "CLAUDE_EFFORT",
  "CLAUDE_PID",
  "CLAUDE_AGENT_SDK_VERSION",
  "CODEX_THREAD_ID",
  "CODEX_SESSION_ID",
  "CODEX_TOOL_CALL_ID",
  "CODEX_VERSION",
  "CODEX_CI",
  "CODEX_PERMISSION_PROFILE",
  "CODEX_APPLY_PATCH_PRESERVE_LINE_ENDINGS",
  "CODEX_PLUGIN_METRICS_OUTPUT",
  // Registered Core needs Codex Desktop's package identity, which no Orca-launched process has (#39272).
  "CODEX_WINDOWS_REGISTERED_CORE"
];
var stampKeys = new Set(PARENT_AGENT_SESSION_STAMP_ENV_KEYS);

// build/references/orca/src/shared/shell/launch/powershell-native-argument.ts
function quotePowerShellLiteral(value) {
  if (/[\r\n]/.test(value)) {
    return quotePowerShellMultilineLiteral(value);
  }
  return `'${value.replace(/['\u2018\u2019\u201A\u201B]/g, "$&$&")}'`;
}
function quotePowerShellMultilineLiteral(value) {
  const escaped = value.replace(
    /[`$"\u201C\u201D\u201E\r\n]/g,
    (char) => char === "\r" ? "`r" : char === "\n" ? "`n" : `\`${char}`
  );
  return `"${escaped}"`;
}

// build/references/orca/src/shared/agent-launch/startup/tui-agent-startup-shell.ts
function isPosixStartupShell(shell) {
  return shell === "posix";
}
function isWindowsStartupShell(shell) {
  return shell === "powershell" || shell === "cmd";
}
function quotePortableUnixArg(value) {
  if (!value) {
    return "''";
  }
  const parts = [];
  let literal2 = "";
  const flushLiteral = () => {
    if (literal2) {
      parts.push(`'${literal2}'`);
      literal2 = "";
    }
  };
  for (const char of value) {
    if (char === "'") {
      flushLiteral();
      parts.push(`"'"`);
    } else if (char === "\\") {
      flushLiteral();
      parts.push(`"\\\\"`);
    } else {
      literal2 += char;
    }
  }
  flushLiteral();
  return parts.join("");
}
function quoteStartupArg(value, shell) {
  if (shell === "powershell") {
    return quotePowerShellLiteral(value);
  }
  if (shell === "cmd") {
    return `"${value.replace(/([\^&|<>()%!"])/g, "^$1")}"`;
  }
  return quotePortableUnixArg(value);
}
var ENV_VAR_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
function clearEnvCommand(name, shell) {
  const names = typeof name === "string" ? [name] : [...name];
  for (const each of names) {
    if (!ENV_VAR_NAME.test(each)) {
      throw new Error(
        `clearEnvCommand: ${JSON.stringify(each)} is not an environment variable name`
      );
    }
  }
  if (shell === "powershell") {
    return names.map((each) => `Remove-Item Env:${each} -ErrorAction SilentlyContinue`).join("; ");
  }
  if (shell === "cmd") {
    return names.map((each) => `set "${each}="`).join(" & ");
  }
  const joined = names.join(" ");
  return `command test -n "$fish_pid" && set --erase -g ${joined}; command test -z "$fish_pid" && unset ${joined}; true`;
}
function withoutEnvCommand(names, command, shell) {
  if (names.length === 0) {
    return command;
  }
  if (isWindowsStartupShell(shell)) {
    return `${clearEnvCommand(names, shell)}${commandSeparator(shell)}${command}`;
  }
  for (const name of names) {
    if (!ENV_VAR_NAME.test(name)) {
      throw new Error(
        `withoutEnvCommand: ${JSON.stringify(name)} is not an environment variable name`
      );
    }
  }
  return `env ${names.map((name) => `-u ${name}`).join(" ")} ${command}`;
}
function commandSeparator(shell) {
  return shell === "cmd" ? " & " : "; ";
}

// build/references/orca/src/shared/ai-vault/resume/ai-vault-resume-command.ts
function buildAiVaultResumeCommand(args) {
  const { agent, sessionId, cwd, platform, commandOverride, codexHome, resumeFilePath, shell } = args;
  const baseCommand = commandOverride?.trim() || defaultAiVaultResumeCommandBase(agent);
  const resumeTarget = (agent === "omp" || agent === "prime-agent") && resumeFilePath?.trim() ? resumeFilePath.trim() : sessionId;
  const sessionArg = shell === "cmd" ? quoteCmdDoubleQuoted(resumeTarget) : shell ? quoteStartupArg(resumeTarget, shell) : quoteShellArg(resumeTarget, platform);
  const profileArgs = agent === "omp" ? ompTranscriptProfileArgs(resumeTarget) : agent === "hermes" ? hermesStateDbProfileArgs(resumeFilePath) : [];
  const referencePath = normalizeAiVaultResumeFilePath(resumeFilePath ?? void 0, platform);
  const resumeCommand = isAntigravityReferenceSession({ agent, filePath: referencePath }) && referencePath ? `${baseCommand} --prompt-interactive ${quoteResumeArg(antigravityTranscriptReferencePrompt(referencePath), platform, shell)}` : buildAgentResumeInvocation(agent, [baseCommand, ...profileArgs].join(" "), sessionArg);
  return buildAiVaultResumeShellCommand({
    resumeCommand,
    cwd,
    platform,
    codexHome,
    shell,
    clearEnvNames: args.clearEnvNames
  });
}
function buildAiVaultResumeShellCommand(args) {
  const { cwd, platform, codexHome, shell, clearEnvNames } = args;
  if (shell === "powershell" || platform === "win32" && shell && shell !== "cmd") {
    return buildResumeShellCommandForShell({
      resumeCommand: args.resumeCommand,
      cwd,
      codexHome: codexHome?.trim() || null,
      shell,
      clearEnvNames
    });
  }
  const resolvedCodexHome = codexHome?.trim() || null;
  const clearNames = resolvedCodexHome ? clearEnvNames?.filter((name) => name !== "CODEX_HOME") : clearEnvNames;
  const dialect = shell ?? (platform === "win32" ? "cmd" : "posix");
  const clearsOnAgent = clearNames?.length && isPosixStartupShell(dialect);
  const resumeCommand = `${codexHomeEnvPrefix(resolvedCodexHome, platform, shell)}${clearsOnAgent ? withoutEnvCommand(clearNames, args.resumeCommand, dialect) : args.resumeCommand}`;
  const clearPrefix = clearNames?.length && !clearsOnAgent ? `${clearEnvCommand(clearNames, dialect)}${commandSeparator(dialect)}` : "";
  if (platform === "win32" && shell === "cmd") {
    return `${clearPrefix}${cwd ? `cd /d ${quoteCmdDoubleQuoted(cwd)} && ${resumeCommand}` : resumeCommand}`;
  }
  if (!cwd) {
    return `${clearPrefix}${resumeCommand}`;
  }
  if (platform === "win32") {
    const inner = `${clearPrefix}cd /d ${quoteCmdDoubleQuoted(cwd)} && ${resumeCommand}`;
    return `cmd /d /s /c ${quoteCmdDoubleQuoted(inner)}`;
  }
  return `cd ${quoteResumeArg(cwd, platform, shell)} && ${resumeCommand}`;
}
function buildResumeShellCommandForShell(args) {
  const { cwd, codexHome, shell, clearEnvNames } = args;
  if (isPosixStartupShell(shell)) {
    const envPrefix = codexHome ? `CODEX_HOME=${quoteStartupArg(codexHome, shell)} ` : "";
    const clearNames = codexHome ? clearEnvNames?.filter((name) => name !== "CODEX_HOME") : clearEnvNames;
    const command = `${envPrefix}${clearNames?.length ? withoutEnvCommand(clearNames, args.resumeCommand, shell) : args.resumeCommand}`;
    return cwd ? `cd ${quoteStartupArg(cwd, shell)} && ${command}` : command;
  }
  const separator = commandSeparator(shell);
  const segments = [];
  if (clearEnvNames?.length) {
    segments.push(clearEnvCommand(clearEnvNames, shell));
  }
  if (cwd) {
    segments.push(`Set-Location -LiteralPath ${quoteStartupArg(cwd, shell)}`);
  }
  if (codexHome) {
    segments.push(`$env:CODEX_HOME=${quoteStartupArg(codexHome, shell)}`);
  }
  segments.push(args.resumeCommand);
  return segments.join(separator);
}
function defaultAiVaultResumeCommandBase(agent) {
  if (agent === "cursor") {
    return "cursor-agent";
  }
  if (agent === "hermes") {
    return "hermes";
  }
  if (agent === "rovo" || agent === "opencode2" || agent === "kiro") {
    return TUI_AGENT_CONFIG[agent].launchCmd;
  }
  return TUI_AGENT_CONFIG[agent].detectCmd;
}
function buildAgentResumeInvocation(agent, baseCommand, sessionArg) {
  switch (agent) {
    case "codex":
      return `${baseCommand} resume ${sessionArg}`;
    case "rovo":
      return `${baseCommand} --restore ${sessionArg}`;
    case "opencode2":
    case "opencode":
    case "pi":
    // Kimi --session/-S is workspace-scoped; retain the cwd prefix or resume fails.
    // falls through
    case "kimi":
      return `${baseCommand} --session ${sessionArg}`;
    case "copilot":
      return `${baseCommand} --resume=${sessionArg}`;
    // Muse resume is workspace-scoped; retain the cwd prefix.
    case "muse":
      return `${baseCommand} resume ${sessionArg}`;
    case "cline":
      return `${baseCommand} --id ${sessionArg}`;
    case "qoder":
    case "codebuddy":
    case "claude":
    case "zcode":
    case "cursor":
    case "grok":
    case "hermes":
    case "devin":
    case "openclaw":
    case "droid":
    case "jcode":
    // OMP/Prime use the same --resume form with absolute transcript paths.
    // falls through
    case "omp":
    case "prime-agent":
      return `${baseCommand} --resume ${sessionArg}`;
    case "antigravity":
      return `${baseCommand} --conversation ${sessionArg}`;
    case "kiro":
      return `${baseCommand} --resume-id ${sessionArg}`;
  }
}
function codexHomeEnvPrefix(codexHome, platform, shell) {
  if (!codexHome) {
    return "";
  }
  if (platform === "win32") {
    return `set ${quoteCmdDoubleQuoted(`CODEX_HOME=${codexHome}`)} && `;
  }
  return `CODEX_HOME=${quoteResumeArg(codexHome, platform, shell)} `;
}
function quoteResumeArg(value, platform, shell) {
  return shell ? quoteStartupArg(value, shell) : quoteShellArg(value, platform);
}
function quoteShellArg(value, platform) {
  return platform === "win32" ? quoteCmdDoubleQuoted(value) : quoteStartupArg(value, "posix");
}

// build/references/orca/src/shared/execution-host/execution-host.ts
var LOCAL_EXECUTION_HOST_ID = "local";
var LOCAL_PARSED_EXECUTION_HOST = Object.freeze({
  kind: "local",
  id: LOCAL_EXECUTION_HOST_ID
});

// build/references/orca/src/main/ai-vault/parsing/session-record-time.ts
function timestampMs(value) {
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : Number.NaN;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return Number.NaN;
  }
  return value > 1e12 ? value : value * 1e3;
}

// build/references/orca/src/main/ai-vault/transcripts/session-transcript-consumers.ts
var NO_TRANSCRIPT_MESSAGES = {
  active: false,
  push: () => void 0
};

// build/references/orca/src/main/ai-vault/parsing/session-scanner-accumulator.ts
function createAccumulator(args) {
  return {
    agent: args.agent,
    messages: args.messages ?? NO_TRANSCRIPT_MESSAGES,
    sessionId: args.sessionId,
    title: null,
    fallbackTitle: null,
    cwd: null,
    branch: null,
    model: null,
    filePath: args.file.path,
    createdAt: null,
    updatedAt: null,
    modifiedAt: args.file.modifiedAt,
    messageCount: 0,
    totalTokens: 0,
    previewMessages: [],
    previewMessagesTruncated: false,
    firstUserPrompt: null,
    lastUserPrompt: null,
    queuedMessageCount: 0,
    subagentTranscriptCount: 0,
    earliestTimestampMs: 0,
    latestTimestampMs: 0
  };
}
function finalizeSession(accumulator, platform, options = {}) {
  const sessionId = accumulator.sessionId.trim();
  if (!sessionId) {
    return null;
  }
  const title = accumulator.title || accumulator.fallbackTitle || generatedSessionTitle(accumulator.agent, sessionId);
  const executionHostId = options.executionHostId ?? LOCAL_EXECUTION_HOST_ID;
  return {
    id: `${executionHostId}:${accumulator.agent}:${sessionId}:${accumulator.filePath}`,
    executionHostId,
    ...options.executionHostPlatform ? { executionHostPlatform: options.executionHostPlatform } : {},
    agent: accumulator.agent,
    sessionId,
    title,
    ...options.titleKind ? { titleKind: options.titleKind } : {},
    cwd: accumulator.cwd,
    branch: accumulator.branch,
    model: accumulator.model,
    filePath: accumulator.filePath,
    codexHome: accumulator.agent === "codex" ? options.codexHome ?? null : null,
    createdAt: accumulator.createdAt,
    updatedAt: accumulator.updatedAt,
    modifiedAt: accumulator.modifiedAt,
    messageCount: accumulator.messageCount,
    totalTokens: accumulator.totalTokens,
    previewMessages: accumulator.previewMessages,
    ...accumulator.previewMessagesTruncated ? { previewMessagesTruncated: true } : {},
    ...accumulator.antigravityOpeningPrompt ? { antigravityOpeningPrompt: accumulator.antigravityOpeningPrompt } : {},
    ...accumulator.firstUserPrompt ? { firstUserPrompt: accumulator.firstUserPrompt } : {},
    ...accumulator.lastUserPrompt ? { lastUserPrompt: accumulator.lastUserPrompt } : {},
    queuedMessageCount: accumulator.queuedMessageCount,
    subagentTranscriptCount: accumulator.subagentTranscriptCount,
    resumeCommand: buildAiVaultResumeCommand({
      agent: accumulator.agent,
      sessionId,
      resumeFilePath: accumulator.filePath,
      cwd: accumulator.cwd,
      platform,
      codexHome: options.codexHome
    }),
    subagent: null
  };
}
function generatedSessionTitle(agent, sessionId) {
  return `${aiVaultAgentLabel(agent)} ${sessionId.slice(0, 8)}`;
}
function updateTimeline(accumulator, timestamp) {
  const parsed = timestampMs(timestamp);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  const iso = new Date(parsed).toISOString();
  if (!accumulator.createdAt || parsed < accumulator.earliestTimestampMs) {
    accumulator.createdAt = iso;
    accumulator.earliestTimestampMs = Math.trunc(parsed);
  }
  if (!accumulator.updatedAt || parsed >= Math.trunc(accumulator.latestTimestampMs)) {
    accumulator.updatedAt = iso;
    accumulator.latestTimestampMs = parsed;
  }
  return iso;
}
function timestampIso(value) {
  const parsed = timestampMs(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

// build/references/orca/src/shared/agent-session/journal/harness-injected-user-turns.ts
var LEADING_TAG_NAME = /^<([a-z][a-z0-9-]*)(?:[\s>]|$)/;
var KNOWN_HARNESS_TAG_NAMES = /* @__PURE__ */ new Set([
  "agent-message",
  "bash-input",
  "bash-stderr",
  "bash-stdout",
  "command-args",
  "command-message",
  "command-name",
  "cross-session-message",
  "fork-boilerplate",
  "local-command-caveat",
  "local-command-stderr",
  "local-command-stdout",
  "mcp-polling-update",
  "mcp-resource-update",
  "system-reminder",
  "task-notification",
  "teammate-message",
  "user-memory-input",
  "user-prompt-submit-hook"
]);
var COMPACT_CONTINUATION_PREFIX = "this session is being continued from a previous conversation";
var HARNESS_INJECTED_TURN_PREFIXES = [
  "<channel source=",
  "[request interrupted",
  "a message arrived from ",
  "another claude session sent a message",
  "no response requested.",
  "caveat: the messages below were generated by the user while running local commands",
  COMPACT_CONTINUATION_PREFIX
];
var HARNESS_CLASSIFY_HEAD_LIMIT = 256;
var HARNESS_CLASSIFY_LEADING_WS_LIMIT = 64;
function isKnownHarnessInjectedUserTurnText(text) {
  const normalized = normalizedHarnessTurnHead(text);
  if (!normalized) {
    return false;
  }
  const tagName = LEADING_TAG_NAME.exec(normalized)?.[1];
  if (tagName && KNOWN_HARNESS_TAG_NAMES.has(tagName)) {
    return true;
  }
  return HARNESS_INJECTED_TURN_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}
function normalizedHarnessTurnHead(text) {
  let start = 0;
  const wsScanEnd = Math.min(text.length, HARNESS_CLASSIFY_LEADING_WS_LIMIT);
  while (start < wsScanEnd && isAsciiWhitespace(text.charCodeAt(start))) {
    start += 1;
  }
  if (start >= text.length) {
    return "";
  }
  const headEnd = Math.min(text.length, start + HARNESS_CLASSIFY_HEAD_LIMIT);
  return text.slice(start, headEnd).toLowerCase();
}
function isAsciiWhitespace(code) {
  return code === 32 || code === 9 || code === 10 || code === 13 || code === 12;
}

// build/references/orca/src/main/ai-vault/prompts/session-scanner-first-user-prompt-capture.ts
var import_node_async_hooks = require("node:async_hooks");
var firstUserPromptCaptureStorage = new import_node_async_hooks.AsyncLocalStorage();
function getFirstUserPromptCaptureMode() {
  return firstUserPromptCaptureStorage.getStore() ?? "none";
}
function withFullFirstUserPromptCapture(fn) {
  return firstUserPromptCaptureStorage.run("full", fn);
}

// build/references/orca/src/main/ai-vault/scanners/grok/session-scanner-grok-user-text.ts
function stripGrokUserQueryEnvelope(text) {
  const opener = "<user_query>";
  const closer = "</user_query>";
  const lower = text.toLowerCase();
  const offsetsMatch = lower.length === text.length;
  const start = offsetsMatch ? lower.indexOf(opener) : text.search(/<user_query>/i);
  if (start === -1) {
    return text;
  }
  const bodyStart = start + opener.length;
  const end = offsetsMatch ? lower.indexOf(closer, bodyStart) : searchFrom(text, /<\/user_query>/gi, bodyStart);
  if (end === -1) {
    return text.slice(bodyStart).trim();
  }
  return text.slice(bodyStart, end).trim();
}
function searchFrom(text, pattern, fromIndex) {
  pattern.lastIndex = fromIndex;
  return pattern.exec(text)?.index ?? -1;
}

// build/references/orca/src/shared/text/surrogate-safe-text-slice.ts
function sliceAtCodeUnitLimit(value, limit) {
  if (value.length <= limit) {
    return value;
  }
  const end = limit > 0 && isHighSurrogate(value.charCodeAt(limit - 1)) ? limit - 1 : limit;
  return value.slice(0, end);
}
function isHighSurrogate(code) {
  return code >= 55296 && code <= 56319;
}

// build/references/orca/src/main/ai-vault/prompts/session-scanner-first-user-prompt.ts
var FULL_FIRST_USER_PROMPT_SAFETY_LIMIT = 256 * 1024;
var TEXT_LIKE_BLOCK_TYPES = /* @__PURE__ */ new Set(["text", "input_text", "output_text"]);
function shouldCaptureFullFirstUserPrompt() {
  return getFirstUserPromptCaptureMode() === "full";
}
function extractFullFirstUserPromptText(value) {
  if (typeof value === "string") {
    return finalizeFullFirstUserPrompt(value);
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const blockText = firstUserPromptContentItemText(value);
    return blockText != null ? finalizeFullFirstUserPrompt(blockText) : null;
  }
  if (!Array.isArray(value)) {
    return null;
  }
  const parts = [];
  for (const item of value) {
    const text = firstUserPromptContentItemText(item);
    if (text != null) {
      parts.push(text);
    }
  }
  if (parts.length === 0) {
    return null;
  }
  return finalizeFullFirstUserPrompt(parts.join("\n"));
}
function normalizeFullFirstUserPromptText(value) {
  return finalizeFullFirstUserPrompt(value);
}
function finalizeFullFirstUserPrompt(value) {
  const unwrapped = stripGrokUserQueryEnvelope(value.replace(/^\uFEFF/, ""));
  const trimmed = unwrapped.trim();
  if (!trimmed) {
    return null;
  }
  if (isSuppressedFullFirstUserPrompt(trimmed)) {
    return null;
  }
  if (isKnownHarnessInjectedUserTurnText(trimmed)) {
    return null;
  }
  const bounded2 = sliceAtCodeUnitLimit(trimmed, FULL_FIRST_USER_PROMPT_SAFETY_LIMIT);
  const lower = bounded2.toLowerCase();
  if (lower.startsWith("<user_info>") && !lower.includes("<user_query>")) {
    return null;
  }
  return bounded2;
}
function isSuppressedFullFirstUserPrompt(value) {
  const head = value.slice(0, 64).toLowerCase();
  return head.startsWith("# agents.md instructions") || head.startsWith("<instructions>");
}
function firstUserPromptContentItemText(item) {
  if (typeof item === "string") {
    return item;
  }
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    return null;
  }
  const record = item;
  const type = typeof record.type === "string" ? record.type : null;
  if (type != null && !TEXT_LIKE_BLOCK_TYPES.has(type)) {
    return null;
  }
  if (typeof record.text === "string" && record.text.length > 0) {
    return record.text;
  }
  if (typeof record.content === "string" && record.content.length > 0) {
    return record.content;
  }
  return null;
}

// tools/session-history/node_modules/zod/v4/core/util.js
var util_exports = {};
__export(util_exports, {
  BIGINT_FORMAT_RANGES: () => BIGINT_FORMAT_RANGES,
  CONSTANT_CATCH: () => CONSTANT_CATCH,
  Class: () => Class,
  NUMBER_FORMAT_RANGES: () => NUMBER_FORMAT_RANGES,
  aborted: () => aborted,
  allowsEval: () => allowsEval,
  assert: () => assert,
  assertEqual: () => assertEqual,
  assertIs: () => assertIs,
  assertNever: () => assertNever,
  assertNotEqual: () => assertNotEqual,
  assignProp: () => assignProp,
  attachSchema: () => attachSchema,
  base64ToUint8Array: () => base64ToUint8Array,
  base64urlToUint8Array: () => base64urlToUint8Array,
  cached: () => cached,
  captureStackTrace: () => captureStackTrace,
  cleanEnum: () => cleanEnum,
  cleanRegex: () => cleanRegex,
  clone: () => clone,
  cloneDef: () => cloneDef,
  codePointLength: () => codePointLength,
  constantCatch: () => constantCatch,
  createTransparentProxy: () => createTransparentProxy,
  defineLazy: () => defineLazy,
  defineLazyInternal: () => defineLazyInternal,
  derived: () => derived,
  esc: () => esc,
  escapeRegex: () => escapeRegex,
  explicitlyAborted: () => explicitlyAborted,
  extend: () => extend,
  finalizeIssue: () => finalizeIssue,
  floatSafeRemainder: () => floatSafeRemainder,
  getElementAtPath: () => getElementAtPath,
  getEnumValues: () => getEnumValues,
  getLengthableOrigin: () => getLengthableOrigin,
  getParsedType: () => getParsedType,
  getSizableOrigin: () => getSizableOrigin,
  hexToUint8Array: () => hexToUint8Array,
  hide: () => hide,
  installLazyProp: () => installLazyProp,
  isObject: () => isObject,
  isPlainObject: () => isPlainObject,
  issue: () => issue,
  joinValues: () => joinValues,
  jsonStringifyReplacer: () => jsonStringifyReplacer,
  members: () => members,
  merge: () => merge,
  mergeDefs: () => mergeDefs,
  normalizeParams: () => normalizeParams,
  nullish: () => nullish,
  numKeys: () => numKeys,
  objectClone: () => objectClone,
  omit: () => omit,
  optionalKeys: () => optionalKeys,
  own: () => own,
  parsedType: () => parsedType,
  partial: () => partial,
  pick: () => pick,
  prefixIssues: () => prefixIssues,
  primitiveTypes: () => primitiveTypes,
  promiseAllObject: () => promiseAllObject,
  propertyKeyTypes: () => propertyKeyTypes,
  randomString: () => randomString,
  rawShape: () => rawShape,
  required: () => required,
  safeExtend: () => safeExtend,
  shallowClone: () => shallowClone,
  sizeCaps: () => sizeCaps,
  slugify: () => slugify,
  stringifyPrimitive: () => stringifyPrimitive,
  toZod: () => toZod,
  uint8ArrayToBase64: () => uint8ArrayToBase64,
  uint8ArrayToBase64url: () => uint8ArrayToBase64url,
  uint8ArrayToHex: () => uint8ArrayToHex,
  unwrapMessage: () => unwrapMessage
});
function assertEqual(val) {
  return val;
}
function assertNotEqual(val) {
  return val;
}
function toZod() {
  return (schema) => schema;
}
function assertIs(_arg) {
}
function assertNever(_x) {
  throw new Error("Unexpected value in exhaustive check");
}
function assert(_) {
}
function getEnumValues(entries) {
  const numericValues = Object.values(entries).filter((v) => typeof v === "number");
  const values = Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
  return values;
}
function joinValues(array2, separator = "|") {
  return array2.map((val) => stringifyPrimitive(val)).join(separator);
}
function jsonStringifyReplacer(_, value) {
  if (typeof value === "bigint")
    return value.toString();
  return value;
}
var Cached = class {
  constructor(getter) {
    this._getter = getter;
    this._value = void 0;
  }
  get value() {
    const getter = this._getter;
    if (getter !== void 0) {
      this._value = getter();
      this._getter = void 0;
    }
    return this._value;
  }
};
function cached(getter) {
  return new Cached(getter);
}
function nullish(input) {
  return input === null || input === void 0;
}
function cleanRegex(source) {
  const start = source.startsWith("^") ? 1 : 0;
  const end = source.endsWith("$") ? source.length - 1 : source.length;
  return source.slice(start, end);
}
function floatSafeRemainder(val, step) {
  const ratio = val / step;
  const roundedRatio = Math.round(ratio);
  const tolerance = 4 * Number.EPSILON * Math.max(Math.abs(ratio), 1);
  if (Math.abs(ratio - roundedRatio) < tolerance)
    return 0;
  return ratio - roundedRatio;
}
var EVALUATING = /* @__PURE__ */ Symbol("evaluating");
function defineLazy(object2, key, getter) {
  let value = void 0;
  Object.defineProperty(object2, key, {
    get() {
      if (value === EVALUATING) {
        return void 0;
      }
      if (value === void 0) {
        value = EVALUATING;
        value = getter();
      }
      return value;
    },
    set(v) {
      Object.defineProperty(object2, key, {
        value: v
        // configurable: true,
      });
    },
    configurable: true
  });
}
function objectClone(obj) {
  return Object.create(Object.getPrototypeOf(obj), Object.getOwnPropertyDescriptors(obj));
}
function assignProp(target, prop, value) {
  Object.defineProperty(target, prop, {
    value,
    writable: true,
    enumerable: true,
    configurable: true
  });
}
function rawShape(def) {
  const desc = Object.getOwnPropertyDescriptor(def, "shape");
  return desc?.get ? desc.get.raw : desc?.value;
}
function sourceShape(schema) {
  return rawShape(schema._zod.def) ?? schema._zod.def.shape;
}
function deferProp(target, key, getter) {
  Object.defineProperty(target, key, {
    get() {
      const value = getter();
      assignProp(this, key, value);
      return value;
    },
    enumerable: true,
    configurable: true
  });
}
function putProp(target, key, value) {
  if (key in target)
    assignProp(target, key, value);
  else
    target[key] = value;
}
function mirrorShape(target, source, keys, wrap) {
  const raw = sourceShape(source);
  for (const key of keys) {
    const desc = Object.getOwnPropertyDescriptor(raw, key);
    if (!desc.enumerable)
      continue;
    if (desc.get) {
      deferProp(target, key, () => {
        const value = source._zod.def.shape[key];
        return wrap ? wrap(value, key) : value;
      });
    } else
      putProp(target, key, wrap ? wrap(desc.value, key) : desc.value);
  }
}
function mirrorProps(target, source) {
  for (const key of Reflect.ownKeys(source)) {
    const desc = Object.getOwnPropertyDescriptor(source, key);
    if (!desc.enumerable)
      continue;
    if (desc.get)
      deferProp(target, key, () => source[key]);
    else
      putProp(target, key, desc.value);
  }
}
function mergeDefs(...defs) {
  const mergedDescriptors = {};
  for (const def of defs) {
    const descriptors = Object.getOwnPropertyDescriptors(def);
    Object.assign(mergedDescriptors, descriptors);
  }
  return Object.defineProperties({}, mergedDescriptors);
}
function cloneDef(schema) {
  return mergeDefs(schema._zod.def);
}
function getElementAtPath(obj, path2) {
  if (!path2)
    return obj;
  return path2.reduce((acc, key) => acc?.[key], obj);
}
function promiseAllObject(promisesObj) {
  const keys = Object.keys(promisesObj);
  const promises = keys.map((key) => promisesObj[key]);
  return Promise.all(promises).then((results) => {
    const resolvedObj = {};
    for (let i = 0; i < keys.length; i++) {
      resolvedObj[keys[i]] = results[i];
    }
    return resolvedObj;
  });
}
function randomString(length = 10) {
  const chars = "abcdefghijklmnopqrstuvwxyz";
  let str = "";
  for (let i = 0; i < length; i++) {
    str += chars[Math.floor(Math.random() * chars.length)];
  }
  return str;
}
function esc(str) {
  return JSON.stringify(str);
}
function slugify(input) {
  return input.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");
}
var captureStackTrace = "captureStackTrace" in Error ? Error.captureStackTrace : (..._args) => {
};
function isObject(data) {
  return typeof data === "object" && data !== null && !Array.isArray(data);
}
var allowsEval = /* @__PURE__ */ cached(() => {
  if (globalConfig.jitless) {
    return false;
  }
  if (typeof navigator !== "undefined" && navigator?.userAgent?.includes("Cloudflare")) {
    return false;
  }
  try {
    const F = Function;
    new F("");
    return true;
  } catch (_) {
    return false;
  }
});
function isPlainObject(o) {
  if (isObject(o) === false)
    return false;
  const ctor = o.constructor;
  if (ctor === void 0)
    return true;
  if (typeof ctor !== "function")
    return true;
  const prot = ctor.prototype;
  if (isObject(prot) === false)
    return false;
  if (Object.prototype.hasOwnProperty.call(prot, "isPrototypeOf") === false) {
    return false;
  }
  return true;
}
function shallowClone(o) {
  if (isPlainObject(o))
    return { ...o };
  if (Array.isArray(o))
    return [...o];
  if (o instanceof Map)
    return new Map(o);
  if (o instanceof Set)
    return new Set(o);
  return o;
}
function numKeys(data) {
  let keyCount = 0;
  for (const key in data) {
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      keyCount++;
    }
  }
  return keyCount;
}
var getParsedType = (data) => {
  const t = typeof data;
  switch (t) {
    case "undefined":
      return "undefined";
    case "string":
      return "string";
    case "number":
      return Number.isNaN(data) ? "nan" : "number";
    case "boolean":
      return "boolean";
    case "function":
      return "function";
    case "bigint":
      return "bigint";
    case "symbol":
      return "symbol";
    case "object":
      if (Array.isArray(data)) {
        return "array";
      }
      if (data === null) {
        return "null";
      }
      if (data.then && typeof data.then === "function" && data.catch && typeof data.catch === "function") {
        return "promise";
      }
      if (typeof Map !== "undefined" && data instanceof Map) {
        return "map";
      }
      if (typeof Set !== "undefined" && data instanceof Set) {
        return "set";
      }
      if (typeof Date !== "undefined" && data instanceof Date) {
        return "date";
      }
      if (typeof File !== "undefined" && data instanceof File) {
        return "file";
      }
      return "object";
    default:
      throw new Error(`Unknown data type: ${t}`);
  }
};
var propertyKeyTypes = /* @__PURE__ */ new Set(["string", "number", "symbol"]);
var primitiveTypes = /* @__PURE__ */ new Set([
  "string",
  "number",
  "bigint",
  "boolean",
  "symbol",
  "undefined"
]);
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function clone(inst, def, params) {
  const cl = new inst._zod.constr(def ?? inst._zod.def);
  if (!def || params?.parent)
    cl._zod.parent = inst;
  return cl;
}
function normalizeParams(_params) {
  const params = _params;
  if (!params)
    return {};
  if (typeof params === "string")
    return { error: () => params };
  if (params?.message !== void 0) {
    if (params?.error !== void 0)
      throw new Error("Cannot specify both `message` and `error` params");
    params.error = params.message;
  }
  delete params.message;
  if (typeof params.error === "string")
    return { ...params, error: () => params.error };
  return params;
}
function createTransparentProxy(getter) {
  let target;
  return new Proxy({}, {
    get(_, prop, receiver) {
      target ?? (target = getter());
      return Reflect.get(target, prop, receiver);
    },
    set(_, prop, value, receiver) {
      target ?? (target = getter());
      return Reflect.set(target, prop, value, receiver);
    },
    has(_, prop) {
      target ?? (target = getter());
      return Reflect.has(target, prop);
    },
    deleteProperty(_, prop) {
      target ?? (target = getter());
      return Reflect.deleteProperty(target, prop);
    },
    ownKeys(_) {
      target ?? (target = getter());
      return Reflect.ownKeys(target);
    },
    getOwnPropertyDescriptor(_, prop) {
      target ?? (target = getter());
      return Reflect.getOwnPropertyDescriptor(target, prop);
    },
    defineProperty(_, prop, descriptor) {
      target ?? (target = getter());
      return Reflect.defineProperty(target, prop, descriptor);
    }
  });
}
function stringifyPrimitive(value) {
  if (typeof value === "bigint")
    return value.toString() + "n";
  if (typeof value === "string")
    return `"${value}"`;
  return `${value}`;
}
function optionalKeys(shape) {
  return Object.keys(shape).filter((k) => {
    return shape[k]._zod.optin !== void 0 && shape[k]._zod.optout === "optional";
  });
}
var NUMBER_FORMAT_RANGES = /* @__PURE__ */ (() => ({
  safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
  int32: [-2147483648, 2147483647],
  uint32: [0, 4294967295],
  float32: [-34028234663852886e22, 34028234663852886e22],
  float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
}))();
var BIGINT_FORMAT_RANGES = {
  int64: [/* @__PURE__ */ BigInt("-9223372036854775808"), /* @__PURE__ */ BigInt("9223372036854775807")],
  uint64: [/* @__PURE__ */ BigInt(0), /* @__PURE__ */ BigInt("18446744073709551615")]
};
function pick(schema, mask) {
  const currDef = schema._zod.def;
  const checks = currDef.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    throw new Error(".pick() cannot be used on object schemas containing refinements");
  }
  const newShape = {};
  mirrorShape(newShape, schema, maskedKeys(schema, mask));
  return clone(schema, mergeDefs(currDef, { shape: newShape, checks: [] }));
}
function maskedKeys(schema, mask) {
  const raw = sourceShape(schema);
  const keys = [];
  for (const key of Reflect.ownKeys(mask)) {
    if (!Object.getOwnPropertyDescriptor(raw, key)?.enumerable) {
      throw new Error(`Unrecognized key: "${String(key)}"`);
    }
    if (mask[key])
      keys.push(key);
  }
  return keys;
}
function omit(schema, mask) {
  const currDef = schema._zod.def;
  const checks = currDef.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    throw new Error(".omit() cannot be used on object schemas containing refinements");
  }
  const omitted = new Set(maskedKeys(schema, mask));
  const newShape = {};
  mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)).filter((key) => !omitted.has(key)));
  return clone(schema, mergeDefs(currDef, { shape: newShape, checks: [] }));
}
function extend(schema, shape) {
  if (!isPlainObject(shape)) {
    throw new Error("Invalid input to extend: expected a plain object");
  }
  const checks = schema._zod.def.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    const existingShape = sourceShape(schema);
    for (const key of Reflect.ownKeys(shape)) {
      if (Object.getOwnPropertyDescriptor(existingShape, key) !== void 0) {
        throw new Error("Cannot overwrite keys on object schemas containing refinements. Use `.safeExtend()` instead.");
      }
    }
  }
  return clone(schema, mergeDefs(schema._zod.def, { shape: extended(schema, shape) }));
}
function extended(schema, shape) {
  const newShape = {};
  mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)));
  mirrorProps(newShape, shape);
  return newShape;
}
function safeExtend(schema, shape) {
  if (!isPlainObject(shape)) {
    throw new Error("Invalid input to safeExtend: expected a plain object");
  }
  return clone(schema, mergeDefs(schema._zod.def, { shape: extended(schema, shape) }));
}
function merge(a, b) {
  if (!b?._zod?.def) {
    throw new Error("Invalid input to merge: expected an object schema. To merge a plain shape, use `.extend()`.");
  }
  if (a._zod.def.checks?.length) {
    throw new Error(".merge() cannot be used on object schemas containing refinements. Use .safeExtend() instead.");
  }
  const newShape = {};
  mirrorShape(newShape, a, Reflect.ownKeys(sourceShape(a)));
  mirrorShape(newShape, b, Reflect.ownKeys(sourceShape(b)));
  const def = mergeDefs(a._zod.def, {
    shape: newShape,
    get catchall() {
      return b._zod.def.catchall;
    },
    checks: b._zod.def.checks ?? []
  });
  return clone(a, def);
}
function partial(Class2, schema, mask, name = "partial") {
  const currDef = schema._zod.def;
  const checks = currDef.checks;
  const hasChecks = checks && checks.length > 0;
  if (hasChecks) {
    throw new Error(`.${name}() cannot be used on object schemas containing refinements`);
  }
  const selected = mask ? new Set(maskedKeys(schema, mask)) : void 0;
  const newShape = {};
  mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)), Class2 && ((value, key) => selected && !selected.has(key) ? value : new Class2({ type: "optional", innerType: value })));
  return clone(schema, mergeDefs(schema._zod.def, { shape: newShape, checks: [] }));
}
function required(Class2, schema, mask) {
  const selected = mask ? new Set(maskedKeys(schema, mask)) : void 0;
  const newShape = {};
  mirrorShape(newShape, schema, Reflect.ownKeys(sourceShape(schema)), (value, key) => (
    // overwrite with non-optional
    selected && !selected.has(key) ? value : new Class2({ type: "nonoptional", innerType: value })
  ));
  return clone(schema, mergeDefs(schema._zod.def, { shape: newShape }));
}
function aborted(x, startIndex = 0) {
  if (x.aborted === true)
    return true;
  for (let i = startIndex; i < x.issues.length; i++) {
    if (x.issues[i]?.continue !== true) {
      return true;
    }
  }
  return false;
}
function explicitlyAborted(x, startIndex = 0) {
  if (x.aborted === true)
    return true;
  for (let i = startIndex; i < x.issues.length; i++) {
    if (x.issues[i]?.continue === false) {
      return true;
    }
  }
  return false;
}
function prefixIssues(path2, issues) {
  return issues.map((iss) => {
    var _a3;
    (_a3 = iss).path ?? (_a3.path = []);
    iss.path.unshift(path2);
    return iss;
  });
}
function unwrapMessage(message) {
  return typeof message === "string" ? message : message?.message;
}
function sizeCaps(defChecks) {
  const caps = [];
  for (const ch of defChecks ?? []) {
    const d = ch._zod.def;
    if (!/_(length|size)$|_equals$/.test(d.check))
      break;
    const max = d.maximum ?? d.length ?? d.size;
    if (max >= 0)
      caps.push([max, ch]);
  }
  return caps;
}
function attachSchema(issues, start, inst) {
  var _a3;
  for (let i = start; i < issues.length; i++) {
    (_a3 = issues[i]).schema ?? (_a3.schema = inst);
  }
}
function finalizeIssue(iss, ctx, config2) {
  var _a3;
  const traits = iss.inst?._zod?.traits;
  if (traits?.has("$ZodType")) {
    if (traits.has("$ZodCheck"))
      (_a3 = iss).schema ?? (_a3.schema = iss.inst);
    else
      iss.schema = iss.inst;
  }
  const schemaError = iss.schema !== iss.inst ? iss.schema?._zod.def?.error : void 0;
  const message = iss.message ? iss.message : unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(schemaError?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config2.customError?.(iss)) ?? unwrapMessage(config2.localeError?.(iss)) ?? "Invalid input";
  const full = {};
  for (const k of Object.keys(iss)) {
    if (k === "inst" || k === "schema" || k === "continue" || k === "input" || k === "__proto__")
      continue;
    full[k] = iss[k];
  }
  full.path ?? (full.path = []);
  full.message = message;
  if (ctx?.reportInput) {
    full.input = iss.input;
  }
  return full;
}
function getSizableOrigin(input) {
  if (input instanceof Set)
    return "set";
  if (input instanceof Map)
    return "map";
  if (input instanceof File)
    return "file";
  return "unknown";
}
var highSurrogate = /[\uD800-\uDBFF]/;
function codePointLength(str) {
  const units = str.length;
  if (!highSurrogate.test(str))
    return units;
  let count = units;
  for (let i = 0; i < units - 1; i++) {
    if ((str.charCodeAt(i) & 64512) === 55296 && (str.charCodeAt(i + 1) & 64512) === 56320) {
      count--;
      i++;
    }
  }
  return count;
}
function getLengthableOrigin(input) {
  if (Array.isArray(input))
    return "array";
  if (typeof input === "string")
    return "string";
  return "unknown";
}
function parsedType(data) {
  const t = typeof data;
  switch (t) {
    case "number": {
      return Number.isNaN(data) ? "nan" : "number";
    }
    case "object": {
      if (data === null) {
        return "null";
      }
      if (Array.isArray(data)) {
        return "array";
      }
      const obj = data;
      if (obj && Object.getPrototypeOf(obj) !== Object.prototype && "constructor" in obj && obj.constructor) {
        return obj.constructor.name;
      }
    }
  }
  return t;
}
function issue(...args) {
  const [iss, input, inst] = args;
  if (typeof iss === "string") {
    return {
      message: iss,
      code: "custom",
      input,
      inst
    };
  }
  return { ...iss };
}
function cleanEnum(obj) {
  return Object.entries(obj).filter(([k, _]) => {
    return Number.isNaN(Number.parseInt(k, 10));
  }).map((el) => el[1]);
}
function base64ToUint8Array(base642) {
  const binaryString = atob(base642);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}
function uint8ArrayToBase64(bytes) {
  let binaryString = "";
  for (let i = 0; i < bytes.length; i++) {
    binaryString += String.fromCharCode(bytes[i]);
  }
  return btoa(binaryString);
}
function base64urlToUint8Array(base64url2) {
  const base642 = base64url2.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - base642.length % 4) % 4);
  return base64ToUint8Array(base642 + padding);
}
function uint8ArrayToBase64url(bytes) {
  return uint8ArrayToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
function hexToUint8Array(hex) {
  const cleanHex = hex.replace(/^0x/, "");
  if (cleanHex.length % 2 !== 0) {
    throw new Error("Invalid hex string length");
  }
  const bytes = new Uint8Array(cleanHex.length / 2);
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes[i / 2] = Number.parseInt(cleanHex.slice(i, i + 2), 16);
  }
  return bytes;
}
function uint8ArrayToHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}
var Class = class {
  constructor(..._args) {
  }
};
function members(proto, table) {
  for (const key in table) {
    const desc = Object.getOwnPropertyDescriptor(table, key);
    if (desc.get)
      Object.defineProperty(proto, key, { ...desc, enumerable: false });
    else
      defineBound(proto, key, desc.value);
  }
}
function own(inst, key, value, enumerable = true) {
  Object.defineProperty(inst, key, { configurable: true, writable: true, enumerable, value });
  return value;
}
function hide(inst, key, value) {
  return own(inst, key, value, false);
}
// @__NO_SIDE_EFFECTS__
function derived(computes, table) {
  for (const key in computes) {
    const compute = computes[key];
    Object.defineProperty(table, key, {
      configurable: true,
      enumerable: true,
      get() {
        return own(this, key, compute(this));
      },
      set(value) {
        own(this, key, value);
      }
    });
  }
  return table;
}
function defineBound(proto, key, fn) {
  Object.defineProperty(proto, key, {
    configurable: true,
    get() {
      return this == null ? fn : own(this, key, fn.bind(this));
    },
    set(value) {
      own(this, key, value);
    }
  });
}
function claim(inst, sentinel) {
  const proto = Object.getPrototypeOf(inst);
  return sentinel in proto ? void 0 : proto;
}
var installing;
var broke = false;
var breaker = {
  configurable: true,
  get() {
    broke = true;
    return void 0;
  }
};
function defineLazyInternal(inst, key, compute) {
  const proto = Object.getPrototypeOf(inst._zod);
  if (key in proto && installing !== inst._zod) {
    installing = void 0;
    return;
  }
  installing = inst._zod;
  Object.defineProperty(proto, key, {
    configurable: true,
    get() {
      Object.defineProperty(this, key, breaker);
      const outer = broke;
      broke = false;
      try {
        const value = compute(this);
        if (broke)
          delete this[key];
        else
          Object.defineProperty(this, key, { configurable: true, writable: true, value });
        broke = broke || outer;
        return value;
      } catch (err) {
        delete this[key];
        broke = broke || outer;
        throw err;
      }
    },
    set(value) {
      Object.defineProperty(this, key, { configurable: true, writable: true, value });
    }
  });
}
function installLazyProp(inst, key, make, enumerable) {
  const proto = claim(inst, key);
  if (!proto)
    return;
  Object.defineProperty(proto, key, {
    configurable: true,
    get() {
      const desc = { configurable: true, writable: true, enumerable, value: void 0 };
      Object.defineProperty(this, key, desc);
      desc.value = make(this);
      Object.defineProperty(this, key, desc);
      return desc.value;
    },
    set(value) {
      Object.defineProperty(this, key, { configurable: true, writable: true, enumerable, value });
    }
  });
}
var CONSTANT_CATCH = "~constantCatch";
function constantCatch(value) {
  const fn = () => value;
  fn[CONSTANT_CATCH] = true;
  return fn;
}

// tools/session-history/node_modules/zod/v4/core/core.js
var _a;
var _zodDesc = { value: void 0, enumerable: false };
var _E = "captureStackTrace" in Error ? Error : null;
function newError(Definition) {
  const E = _E;
  if (E) {
    const saved = E.stackTraceLimit;
    if (typeof saved === "number") {
      try {
        E.stackTraceLimit = 0;
      } catch {
        _E = null;
        return new Definition();
      }
      try {
        return new Definition();
      } finally {
        E.stackTraceLimit = saved;
      }
    }
  }
  return new Definition();
}
// @__NO_SIDE_EFFECTS__
function $constructor(name, initializer3, proto, params) {
  const zodProto = {};
  function Internals(def) {
    this.def = def;
    this.constr = _;
    this.traits = /* @__PURE__ */ new Set();
  }
  Internals.prototype = zodProto;
  const protoMembers = proto;
  const initialized = protoMembers && /* @__PURE__ */ new WeakSet();
  function init(inst, def) {
    if (!inst._zod) {
      _zodDesc.value = new Internals(def);
      try {
        Object.defineProperty(inst, "_zod", _zodDesc);
      } finally {
        _zodDesc.value = void 0;
      }
    } else if (inst._zod.traits.has(name)) {
      return;
    }
    inst._zod.traits.add(name);
    initializer3(inst, def);
    if (initialized) {
      const own2 = Object.getPrototypeOf(inst);
      const ctorProto = inst._zod.constr.prototype;
      let up = own2;
      while (up && up !== ctorProto)
        up = Object.getPrototypeOf(up);
      const target = up ?? own2;
      if (!initialized.has(target)) {
        initialized.add(target);
        members(target, protoMembers);
      }
    }
    const proto2 = _.prototype;
    for (const k in proto2) {
      if (!Object.prototype.hasOwnProperty.call(proto2, k))
        continue;
      if (!(k in inst)) {
        inst[k] = proto2[k].bind(inst);
      }
    }
  }
  const Parent = params?.Parent ?? Object;
  class Definition extends Parent {
  }
  Object.defineProperty(Definition, "name", { value: name });
  function _(def) {
    const inst = params?.Parent ? newError(Definition) : this;
    init(inst, def);
    const deferred = inst._zod.deferred;
    if (deferred) {
      for (const fn of deferred) {
        fn();
      }
      inst._zod.deferred = void 0;
    }
    const pp = globalThis.__zod_globalConfig?.postProcessor;
    if (pp)
      pp(inst);
    return inst;
  }
  Object.defineProperty(_, "init", { value: init });
  Object.defineProperty(_, Symbol.hasInstance, {
    value: (inst) => {
      if (params?.Parent && inst instanceof params.Parent)
        return true;
      return inst?._zod?.traits?.has(name);
    }
  });
  Object.defineProperty(_, "name", { value: name });
  return _;
}
var $ZodAsyncError = class extends Error {
  constructor() {
    super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
  }
};
var $ZodEncodeError = class extends Error {
  constructor(name) {
    super(`Encountered unidirectional transform during encode: ${name}`);
    this.name = "ZodEncodeError";
  }
};
(_a = globalThis).__zod_globalConfig ?? (_a.__zod_globalConfig = {});
var globalConfig = globalThis.__zod_globalConfig;
function config(newConfig) {
  if (newConfig)
    Object.assign(globalConfig, newConfig);
  return globalConfig;
}

// tools/session-history/node_modules/zod/v4/core/errors.js
function _getMessage() {
  const internals = this._zod;
  internals.message ?? (internals.message = JSON.stringify(internals.def, jsonStringifyReplacer, 2));
  return internals.message;
}
function _setMessage(value) {
  this._zod.message = value;
}
var _messageDesc = {
  get: _getMessage,
  set: _setMessage,
  enumerable: true,
  configurable: true
};
var _issuesDesc = { value: void 0, enumerable: false };
var _installedToString = /* @__PURE__ */ new WeakSet([Object.prototype, Error.prototype]);
var initializer = (inst, def) => {
  inst.name = "$ZodError";
  _issuesDesc.value = def;
  Object.defineProperty(inst, "issues", _issuesDesc);
  _issuesDesc.value = void 0;
  Object.defineProperty(inst, "message", _messageDesc);
  const proto = Object.getPrototypeOf(inst);
  if (!_installedToString.has(proto)) {
    _installedToString.add(proto);
    Object.defineProperty(proto, "toString", {
      configurable: true,
      enumerable: false,
      get() {
        const value = () => this.message;
        Object.defineProperty(this, "toString", { value, configurable: true, writable: true });
        return value;
      },
      set(value) {
        Object.defineProperty(this, "toString", { value, configurable: true, writable: true });
      }
    });
  }
};
var $ZodError = $constructor("$ZodError", initializer);
var $ZodRealError = $constructor("$ZodError", initializer, void 0, {
  Parent: Error
});
function node(obj, key, make) {
  if (!Object.prototype.hasOwnProperty.call(obj, key)) {
    if (key === "__proto__") {
      Object.defineProperty(obj, key, { value: make(), writable: true, enumerable: true, configurable: true });
    } else {
      obj[key] = make();
    }
  }
  return obj[key];
}
function flattenError(error2, mapper = (issue2) => issue2.message) {
  const fieldErrors = {};
  const formErrors = [];
  for (const sub of error2.issues) {
    if (sub.path.length > 0) {
      node(fieldErrors, sub.path[0], () => []).push(mapper(sub));
    } else {
      formErrors.push(mapper(sub));
    }
  }
  return { formErrors, fieldErrors };
}
function formatError(error2, mapper = (issue2) => issue2.message) {
  const fieldErrors = { _errors: [] };
  const processError = (error3, path2 = []) => {
    for (const issue2 of error3.issues) {
      if (issue2.code === "invalid_union" && issue2.errors.length) {
        issue2.errors.map((issues) => processError({ issues }, [...path2, ...issue2.path]));
      } else if (issue2.code === "invalid_key") {
        processError({ issues: issue2.issues }, [...path2, ...issue2.path]);
      } else if (issue2.code === "invalid_element") {
        processError({ issues: issue2.issues }, [...path2, ...issue2.path]);
      } else {
        const fullpath = [...path2, ...issue2.path];
        if (fullpath.length === 0) {
          fieldErrors._errors.push(mapper(issue2));
        } else {
          let curr = fieldErrors;
          let i = 0;
          while (i < fullpath.length) {
            const el = fullpath[i];
            const terminal = i === fullpath.length - 1;
            if (el === "_errors") {
              if (terminal)
                curr._errors.push(mapper(issue2));
              i++;
              continue;
            }
            if (!Object.prototype.hasOwnProperty.call(curr, el)) {
              Object.defineProperty(curr, el, {
                value: { _errors: [] },
                enumerable: true,
                writable: true,
                configurable: true
              });
            }
            const node2 = curr[el];
            if (terminal) {
              node2._errors.push(mapper(issue2));
            }
            curr = node2;
            i++;
          }
        }
      }
    }
  };
  processError(error2);
  return fieldErrors;
}

// tools/session-history/node_modules/zod/v4/core/parse.js
function finalizeParams(callee, params) {
  return { callee: params?.callee ?? callee, Err: params?.Err };
}
var _parse = (_Err) => {
  const fn = (schema, value, _ctx, _params) => {
    const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
    const result = schema._zod.run({ value, issues: [] }, ctx);
    if (result instanceof Promise) {
      throw new $ZodAsyncError();
    }
    if (result.issues.length) {
      const e = new (_params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
      captureStackTrace(e, _params?.callee ?? fn);
      throw e;
    }
    return result.value;
  };
  return fn;
};
var _parseAsync = (_Err) => {
  const fn = async (schema, value, _ctx, params) => {
    const ctx = _ctx ? { ..._ctx, async: true } : { async: true };
    let result = schema._zod.run({ value, issues: [] }, ctx);
    if (result instanceof Promise)
      result = await result;
    if (result.issues.length) {
      const e = new (params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
      captureStackTrace(e, params?.callee ?? fn);
      throw e;
    }
    return result.value;
  };
  return fn;
};
var _safeParse = (_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
  const result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise) {
    throw new $ZodAsyncError();
  }
  return result.issues.length ? failure(_Err, result.issues, ctx) : { success: true, data: result.value };
};
function failure(Err, issues, ctx) {
  let error2;
  return {
    success: false,
    get error() {
      if (!error2) {
        error2 = new Err(issues.map((iss) => finalizeIssue(iss, ctx, config())));
        issues = void 0;
        ctx = void 0;
      }
      return error2;
    },
    set error(e) {
      error2 = e;
      issues = void 0;
      ctx = void 0;
    }
  };
}
var _safeParseAsync = (_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: true } : { async: true };
  let result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  return result.issues.length ? failure(_Err, result.issues, ctx) : { success: true, data: result.value };
};
var COMPILE_INVALID = /* @__PURE__ */ Symbol.for("zod.compile.invalid");
var COMPILE_FALLBACK = /* @__PURE__ */ Symbol.for("zod.compile.fallback");
var validate = ((schema, value, _ctx) => {
  const validator = schema._zod.bag.validator;
  if (validator !== void 0) {
    if (validator(value) !== COMPILE_INVALID)
      return true;
    if (validator.definite === true && _ctx === void 0)
      return false;
  }
  return validateFallback(schema, value, _ctx);
});
function validateFallback(schema, value, _ctx) {
  const ctx = _ctx ? { ..._ctx, async: false, abortEarly: true } : { async: false, abortEarly: true };
  const fallbackRun = schema._zod.bag.fallbackRun;
  let result;
  if (fallbackRun) {
    ctx[COMPILE_FALLBACK] = true;
    result = fallbackRun({ value, issues: [] }, ctx);
  } else {
    result = schema._zod.run({ value, issues: [] }, ctx);
  }
  if (result instanceof Promise) {
    throw new $ZodAsyncError();
  }
  return result.issues.length === 0;
}
var validateAsync = async (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: true, abortEarly: true } : { async: true, abortEarly: true };
  let result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  return result.issues.length === 0;
};
var _encode = (_Err) => {
  const parse2 = _parse(_Err);
  const fn = (schema, value, _ctx, _params) => {
    const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
    return parse2(schema, value, ctx, finalizeParams(fn, _params));
  };
  return fn;
};
var _decode = (_Err) => {
  const parse2 = _parse(_Err);
  const fn = (schema, value, _ctx, _params) => {
    return parse2(schema, value, _ctx, finalizeParams(fn, _params));
  };
  return fn;
};
var _encodeAsync = (_Err) => {
  const parseAsync2 = _parseAsync(_Err);
  const fn = async (schema, value, _ctx, _params) => {
    const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
    return await parseAsync2(schema, value, ctx, finalizeParams(fn, _params));
  };
  return fn;
};
var _decodeAsync = (_Err) => {
  const parseAsync2 = _parseAsync(_Err);
  const fn = async (schema, value, _ctx, _params) => {
    return await parseAsync2(schema, value, _ctx, finalizeParams(fn, _params));
  };
  return fn;
};
var _safeEncode = (_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _safeParse(_Err)(schema, value, ctx);
};
var _safeDecode = (_Err) => (schema, value, _ctx) => {
  return _safeParse(_Err)(schema, value, _ctx);
};
var _safeEncodeAsync = (_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, direction: "backward" } : { direction: "backward" };
  return _safeParseAsync(_Err)(schema, value, ctx);
};
var _safeDecodeAsync = (_Err) => async (schema, value, _ctx) => {
  return _safeParseAsync(_Err)(schema, value, _ctx);
};

// tools/session-history/node_modules/zod/v4/core/regexes.js
var cuid = /^[cC][0-9a-z]{6,}$/;
var cuid2 = /^[0-9a-z]+$/;
var ulid = /^[0-7][0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{25}$/;
var xid = /^[0-9a-vA-V]{20}$/;
var ksuid = /^[A-Za-z0-9]{27}$/;
var nanoid = /^[a-zA-Z0-9_-]{21}$/;
function nanoidOfLength(length) {
  return new RegExp(`^[a-zA-Z0-9_-]{${length}}$`);
}
var duration = /^P(?:(\d+W)|(?!.*W)(?=\d|T\d)(\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d+)?S)?)?)$/;
var guid = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
var uuid = (version2) => {
  if (!version2)
    return /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;
  return new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${version2}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`);
};
var email = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
var _emoji = `^(?=[\\s\\S]*[\\p{Extended_Pictographic}\\p{Regional_Indicator}\\u20E3])[\\p{Extended_Pictographic}\\p{Emoji_Component}]+$`;
function emoji() {
  return new RegExp(_emoji, "u");
}
var ipv4 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
var ipv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/;
var cidrv4 = /^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/([0-9]|[1-2][0-9]|3[0-2])$/;
var cidrv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
var base64 = /^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/;
var base64url = /^(?:[A-Za-z0-9_-]{4})*(?:[A-Za-z0-9_-]{2,3})?$/;
var httpProtocol = /^https?$/;
var e164 = /^\+[1-9]\d{6,14}$/;
var dateSource = `(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))`;
function anchor(source) {
  return new RegExp(`^${source}$`);
}
var date = /* @__PURE__ */ anchor(dateSource);
function timeSource(args) {
  const hhmm = `(?:[01]\\d|2[0-3]):[0-5]\\d`;
  const regex = typeof args.precision === "number" ? args.precision === -1 ? `${hhmm}` : args.precision === 0 ? `${hhmm}:[0-5]\\d` : `${hhmm}:[0-5]\\d\\.\\d{${args.precision}}` : args.seconds ? `${hhmm}:[0-5]\\d(?:\\.\\d+)?` : `${hhmm}(?::[0-5]\\d(?:\\.\\d+)?)?`;
  return regex;
}
function time(args) {
  return new RegExp(`^${timeSource(args)}$`);
}
function datetime(args) {
  const opts = ["Z"];
  if (args.offset)
    opts.push(`([+-](?:[01]\\d|2[0-3]):[0-5]\\d)`);
  const qualified = `${timeSource({ precision: args.precision, seconds: true })}(?:${opts.join("|")})`;
  const timeRegex = args.local ? `${qualified}|${timeSource({ precision: args.precision })}` : qualified;
  return new RegExp(`^${dateSource}T(?:${timeRegex})$`);
}
var anyString = /^[\s\S]{0,}$/;
var number = /^-?\d+(?:\.\d+)?$/;
var lowercase = /^[^A-Z]*$/;
var uppercase = /^[^a-z]*$/;

// tools/session-history/node_modules/zod/v4/core/checks.js
var $ZodCheck = /* @__PURE__ */ $constructor("$ZodCheck", (inst, def) => {
  var _a3;
  inst._zod ?? (inst._zod = {});
  inst._zod.def = def;
  (_a3 = inst._zod).onattach ?? (_a3.onattach = []);
});
var _whenHasLength = (payload) => {
  const val = payload.value;
  return !nullish(val) && val.length !== void 0;
};
var numericOriginMap = {
  number: "number",
  bigint: "bigint",
  object: "date"
};
var $ZodCheckLessThan = /* @__PURE__ */ $constructor("$ZodCheckLessThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value <= def.value : payload.value < def.value) {
      return;
    }
    payload.issues.push({
      origin: numericOriginMap[typeof payload.value] ?? origin,
      code: "too_big",
      maximum: typeof def.value === "object" ? def.value.getTime() : def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckGreaterThan = /* @__PURE__ */ $constructor("$ZodCheckGreaterThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value >= def.value : payload.value > def.value) {
      return;
    }
    payload.issues.push({
      origin: numericOriginMap[typeof payload.value] ?? origin,
      code: "too_small",
      minimum: typeof def.value === "object" ? def.value.getTime() : def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckMultipleOf = /* @__PURE__ */ $constructor("$ZodCheckMultipleOf", (inst, def) => {
  $ZodCheck.init(inst, def);
  inst._zod.check = (payload) => {
    if (typeof payload.value !== typeof def.value)
      throw new Error("Cannot mix number and bigint in multiple_of check.");
    const isMultiple = typeof payload.value === "bigint" ? (
      // `value % 0n` throws, and nothing is a multiple of zero — the number branch already fails this way via NaN
      def.value !== BigInt(0) && payload.value % def.value === BigInt(0)
    ) : floatSafeRemainder(payload.value, def.value) === 0;
    if (isMultiple)
      return;
    payload.issues.push({
      origin: typeof payload.value,
      code: "not_multiple_of",
      divisor: def.value,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckNumberFormat = /* @__PURE__ */ $constructor("$ZodCheckNumberFormat", (inst, def) => {
  $ZodCheck.init(inst, def);
  def.format = def.format || "float64";
  const isInt = def.format?.includes("int");
  const origin = isInt ? "int" : "number";
  const [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
  inst._zod.check = (payload) => {
    const input = payload.value;
    if (isInt) {
      if (!Number.isInteger(input)) {
        payload.issues.push({
          expected: origin,
          format: def.format,
          code: "invalid_type",
          continue: false,
          input,
          inst
        });
        return;
      }
      if (!Number.isSafeInteger(input)) {
        if (input > 0) {
          payload.issues.push({
            input,
            code: "too_big",
            maximum: Number.MAX_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            inclusive: true,
            continue: !def.abort
          });
        } else {
          payload.issues.push({
            input,
            code: "too_small",
            minimum: Number.MIN_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            inclusive: true,
            continue: !def.abort
          });
        }
        return;
      }
    }
    if (input < minimum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_small",
        minimum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
    if (input > maximum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_big",
        maximum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodCheckMaxLength = /* @__PURE__ */ $constructor("$ZodCheckMaxLength", (inst, def) => {
  var _a3;
  $ZodCheck.init(inst, def);
  (_a3 = inst._zod.def).when ?? (_a3.when = _whenHasLength);
  inst._zod.check = (payload) => {
    const input = payload.value;
    const units = input.length;
    const length = typeof input === "string" && units > def.maximum ? codePointLength(input) : units;
    if (length <= def.maximum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_big",
      maximum: def.maximum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckMinLength = /* @__PURE__ */ $constructor("$ZodCheckMinLength", (inst, def) => {
  var _a3;
  $ZodCheck.init(inst, def);
  (_a3 = inst._zod.def).when ?? (_a3.when = _whenHasLength);
  inst._zod.check = (payload) => {
    const input = payload.value;
    const units = input.length;
    const length = typeof input === "string" && units >= def.minimum && units < def.minimum * 2 ? codePointLength(input) : units;
    if (length >= def.minimum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_small",
      minimum: def.minimum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckLengthEquals = /* @__PURE__ */ $constructor("$ZodCheckLengthEquals", (inst, def) => {
  var _a3;
  $ZodCheck.init(inst, def);
  (_a3 = inst._zod.def).when ?? (_a3.when = _whenHasLength);
  inst._zod.check = (payload) => {
    const input = payload.value;
    const units = input.length;
    const length = typeof input === "string" && units >= def.length && units <= def.length * 2 ? codePointLength(input) : units;
    if (length === def.length)
      return;
    const origin = getLengthableOrigin(input);
    const tooBig = length > def.length;
    payload.issues.push({
      origin,
      ...tooBig ? { code: "too_big", maximum: def.length } : { code: "too_small", minimum: def.length },
      inclusive: true,
      exact: true,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckStringFormat = /* @__PURE__ */ $constructor("$ZodCheckStringFormat", (inst, def) => {
  var _a3, _b;
  $ZodCheck.init(inst, def);
  if (def.pattern)
    (_a3 = inst._zod).check ?? (_a3.check = (payload) => {
      def.pattern.lastIndex = 0;
      if (def.pattern.test(payload.value))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: def.format,
        input: payload.value,
        ...def.pattern ? { pattern: def.pattern.toString() } : {},
        inst,
        continue: !def.abort
      });
    });
  else
    (_b = inst._zod).check ?? (_b.check = () => {
    });
});
var $ZodCheckRegex = /* @__PURE__ */ $constructor("$ZodCheckRegex", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    def.pattern.lastIndex = 0;
    if (def.pattern.test(payload.value))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "regex",
      input: payload.value,
      pattern: def.pattern.toString(),
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckLowerCase = /* @__PURE__ */ $constructor("$ZodCheckLowerCase", (inst, def) => {
  def.pattern ?? (def.pattern = lowercase);
  $ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckUpperCase = /* @__PURE__ */ $constructor("$ZodCheckUpperCase", (inst, def) => {
  def.pattern ?? (def.pattern = uppercase);
  $ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckIncludes = /* @__PURE__ */ $constructor("$ZodCheckIncludes", (inst, def) => {
  $ZodCheck.init(inst, def);
  const escapedRegex = escapeRegex(def.includes);
  const pattern = new RegExp(typeof def.position === "number" ? `^.{${def.position},}${escapedRegex}` : escapedRegex);
  def.pattern = pattern;
  inst._zod.check = (payload) => {
    if (payload.value.includes(def.includes, def.position))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "includes",
      includes: def.includes,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckStartsWith = /* @__PURE__ */ $constructor("$ZodCheckStartsWith", (inst, def) => {
  $ZodCheck.init(inst, def);
  const pattern = new RegExp(`^${escapeRegex(def.prefix)}.*`);
  def.pattern ?? (def.pattern = pattern);
  inst._zod.check = (payload) => {
    if (payload.value.startsWith(def.prefix))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "starts_with",
      prefix: def.prefix,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckEndsWith = /* @__PURE__ */ $constructor("$ZodCheckEndsWith", (inst, def) => {
  $ZodCheck.init(inst, def);
  const pattern = new RegExp(`.*${escapeRegex(def.suffix)}$`);
  def.pattern ?? (def.pattern = pattern);
  inst._zod.check = (payload) => {
    if (payload.value.endsWith(def.suffix))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "ends_with",
      suffix: def.suffix,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckOverwrite = /* @__PURE__ */ $constructor("$ZodCheckOverwrite", (inst, def) => {
  $ZodCheck.init(inst, def);
  inst._zod.check = (payload) => {
    payload.value = def.tx(payload.value);
  };
});

// tools/session-history/node_modules/zod/v4/core/doc.js
var Doc = class {
  constructor(args = [], closed = {}) {
    this.content = [];
    this.indent = 0;
    this.args = args;
    this.closed = closed;
  }
  // the compiler catches a child's throw and keeps writing into this doc, so the indent has to unwind with it
  indented(fn) {
    this.indent += 1;
    try {
      fn(this);
    } finally {
      this.indent -= 1;
    }
  }
  write(arg) {
    if (typeof arg === "function") {
      arg(this, { execution: "sync" });
      arg(this, { execution: "async" });
      return;
    }
    const content = arg;
    const lines = content.split("\n").filter((x) => x);
    const minIndent = Math.min(...lines.map((x) => x.length - x.trimStart().length));
    const dedented = lines.map((x) => x.slice(minIndent)).map((x) => " ".repeat(this.indent * 2) + x);
    for (const line of dedented) {
      this.content.push(line);
    }
  }
  compile() {
    const F = Function;
    const content = this?.content ?? [``];
    const factory = new F(...Object.keys(this.closed), `return function (${this.args.join(", ")}) {
${content.join("\n")}
};`);
    return factory(...Object.values(this.closed));
  }
};

// tools/session-history/node_modules/zod/v4/core/versions.js
var version = {
  major: 4,
  minor: 6,
  patch: 7
};

// tools/session-history/node_modules/zod/v4/core/schemas.js
var $ZodType = /* @__PURE__ */ $constructor("$ZodType", (inst, def) => {
  var _a3;
  inst ?? (inst = {});
  inst._zod.def = def;
  inst._zod.bag = inst._zod.bag || {};
  inst._zod.version = version;
  const defChecks = inst._zod.def.checks;
  const checks = inst._zod.traits.has("$ZodCheck") ? [inst, ...defChecks ?? []] : defChecks?.length ? [...defChecks] : [];
  for (const ch of checks) {
    for (const fn of ch._zod.onattach) {
      fn(inst);
    }
  }
  if (checks.length === 0) {
    (_a3 = inst._zod).deferred ?? (_a3.deferred = []);
    inst._zod.deferred?.push(() => {
      inst._zod.run = inst._zod.parse;
    });
  } else {
    const runChecks = (payload, checks2, ctx) => {
      if (payload.memo)
        return payload;
      let isAborted = aborted(payload);
      let asyncResult;
      for (const ch of checks2) {
        if (ch._zod.def.when) {
          if (explicitlyAborted(payload))
            continue;
          const shouldRun = ch._zod.def.when(payload);
          if (!shouldRun)
            continue;
        } else if (isAborted) {
          continue;
        }
        const currLen = payload.issues.length;
        const _ = ch._zod.check(payload);
        if (_ instanceof Promise && ctx?.async === false) {
          throw new $ZodAsyncError();
        }
        if (asyncResult || _ instanceof Promise) {
          asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
            await _;
            const nextLen = payload.issues.length;
            if (nextLen === currLen)
              return;
            attachSchema(payload.issues, currLen, inst);
            if (!isAborted)
              isAborted = aborted(payload, currLen);
          });
        } else {
          const nextLen = payload.issues.length;
          if (nextLen === currLen)
            continue;
          attachSchema(payload.issues, currLen, inst);
          if (!isAborted)
            isAborted = aborted(payload, currLen);
        }
      }
      if (asyncResult) {
        return asyncResult.then(() => {
          return payload;
        });
      }
      return payload;
    };
    const handleCanaryResult = (canary, payload, ctx) => {
      if (aborted(canary)) {
        canary.aborted = true;
        return canary;
      }
      const checkResult = runChecks(payload, checks, ctx);
      if (checkResult instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError();
        return checkResult.then((checkResult2) => inst._zod.parse(checkResult2, ctx));
      }
      return inst._zod.parse(checkResult, ctx);
    };
    inst._zod.run = (payload, ctx) => {
      if (ctx.skipChecks) {
        return inst._zod.parse(payload, ctx);
      }
      if (ctx.direction === "backward") {
        const canary = inst._zod.parse({ value: payload.value, issues: [] }, { ...ctx, skipChecks: true });
        if (canary instanceof Promise) {
          return canary.then((canary2) => {
            return handleCanaryResult(canary2, payload, ctx);
          });
        }
        return handleCanaryResult(canary, payload, ctx);
      }
      const result = inst._zod.parse(payload, ctx);
      if (result instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError();
        return result.then((result2) => runChecks(result2, checks, ctx));
      }
      return runChecks(result, checks, ctx);
    };
  }
}, {
  // Wrappers extend this by installing a richer factory over it; reading it eagerly would defeat the laziness.
  get "~standard"() {
    return hide(this, "~standard", standardProps(this));
  },
  set "~standard"(value) {
    own(this, "~standard", value);
  }
});
var toStandardResult = (r, ctx) => r.issues.length ? { issues: r.issues.map((iss) => finalizeIssue(iss, ctx, config())) } : { value: r.value };
async function validateAsync2(inst, value) {
  const ctx = { async: true };
  return toStandardResult(await inst._zod.run({ value, issues: [] }, ctx), ctx);
}
function standardProps(inst) {
  return {
    validate: (value) => {
      const ctx = { async: false };
      try {
        const r = inst._zod.run({ value, issues: [] }, ctx);
        if (!(r instanceof Promise))
          return toStandardResult(r, ctx);
      } catch (_) {
      }
      return validateAsync2(inst, value);
    },
    vendor: "zod",
    version: 1
  };
}
var $ZodString = /* @__PURE__ */ $constructor("$ZodString", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = def.pattern ?? anyString;
  inst._zod.parse = (payload, _) => {
    if (def.coerce)
      try {
        payload.value = String(payload.value);
      } catch (_2) {
      }
    if (typeof payload.value === "string")
      return payload;
    payload.issues.push({
      expected: "string",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
var $ZodStringFormat = /* @__PURE__ */ $constructor("$ZodStringFormat", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  $ZodString.init(inst, def);
});
var $ZodGUID = /* @__PURE__ */ $constructor("$ZodGUID", (inst, def) => {
  def.pattern ?? (def.pattern = guid);
  $ZodStringFormat.init(inst, def);
});
var $ZodUUID = /* @__PURE__ */ $constructor("$ZodUUID", (inst, def) => {
  if (def.version) {
    const versionMap = {
      v1: 1,
      v2: 2,
      v3: 3,
      v4: 4,
      v5: 5,
      v6: 6,
      v7: 7,
      v8: 8
    };
    const v = versionMap[def.version];
    if (v === void 0)
      throw new Error(`Invalid UUID version: "${def.version}"`);
    def.pattern ?? (def.pattern = uuid(v));
  } else
    def.pattern ?? (def.pattern = uuid());
  $ZodStringFormat.init(inst, def);
});
var $ZodEmail = /* @__PURE__ */ $constructor("$ZodEmail", (inst, def) => {
  def.pattern ?? (def.pattern = email);
  $ZodStringFormat.init(inst, def);
});
var URL_BAD_FORMAT = 1;
var URL_UNPARSEABLE = 2;
function canParseURL(input) {
  try {
    if (typeof URL !== "undefined" && typeof URL.canParse === "function")
      return URL.canParse(input);
    new URL(input);
    return true;
  } catch {
    return false;
  }
}
function validateURL(trimmed, def) {
  if (!("normalize" in def) && !("hostname" in def) && !("protocol" in def)) {
    return canParseURL(trimmed) || URL_UNPARSEABLE;
  }
  return parseURLObject(trimmed, def);
}
function parseURLObject(trimmed, def) {
  if (!def.normalize && def.protocol?.source === httpProtocol.source && !/^https?:\/\//i.test(trimmed)) {
    return URL_BAD_FORMAT;
  }
  try {
    if (typeof URL !== "undefined") {
      const URLStatic = URL;
      if (typeof URLStatic.parse === "function")
        return URLStatic.parse(trimmed) ?? URL_UNPARSEABLE;
    }
    return new URL(trimmed);
  } catch {
    return URL_UNPARSEABLE;
  }
}
var asciiTabOrNewline = /[\t\n\r]/g;
function stripTabAndNewline(value) {
  return value.replace(asciiTabOrNewline, "");
}
function urlHostnameOk(url, hostname) {
  hostname.lastIndex = 0;
  return hostname.test(url.hostname);
}
function urlProtocolOk(url, protocol) {
  protocol.lastIndex = 0;
  return protocol.test(url.protocol.endsWith(":") ? url.protocol.slice(0, -1) : url.protocol);
}
var $ZodURL = /* @__PURE__ */ $constructor("$ZodURL", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    try {
      const trimmed = payload.value.trim();
      const url = validateURL(trimmed, def);
      if (url === URL_BAD_FORMAT) {
        payload.issues.push({
          code: "invalid_format",
          format: "url",
          note: "Invalid URL format",
          input: payload.value,
          inst,
          continue: !def.abort
        });
        return;
      }
      if (url === URL_UNPARSEABLE) {
        payload.issues.push({
          code: "invalid_format",
          format: "url",
          input: payload.value,
          inst,
          continue: !def.abort
        });
        return;
      }
      if (url === true) {
        payload.value = stripTabAndNewline(trimmed);
        return;
      }
      if (def.hostname && !urlHostnameOk(url, def.hostname)) {
        payload.issues.push({
          code: "invalid_format",
          format: "url",
          note: "Invalid hostname",
          pattern: def.hostname.source,
          input: payload.value,
          inst,
          continue: !def.abort
        });
      }
      if (def.protocol && !urlProtocolOk(url, def.protocol)) {
        payload.issues.push({
          code: "invalid_format",
          format: "url",
          note: "Invalid protocol",
          pattern: def.protocol.source,
          input: payload.value,
          inst,
          continue: !def.abort
        });
      }
      payload.value = def.normalize ? url.href : stripTabAndNewline(trimmed);
      return;
    } catch (_) {
      payload.issues.push({
        code: "invalid_format",
        format: "url",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodEmoji = /* @__PURE__ */ $constructor("$ZodEmoji", (inst, def) => {
  def.pattern ?? (def.pattern = emoji());
  $ZodStringFormat.init(inst, def);
});
var $ZodNanoID = /* @__PURE__ */ $constructor("$ZodNanoID", (inst, def) => {
  if (def.length !== void 0 && (!Number.isInteger(def.length) || def.length < 1))
    throw new Error(`Invalid nanoid length: ${def.length}`);
  def.pattern ?? (def.pattern = def.length === void 0 ? nanoid : nanoidOfLength(def.length));
  $ZodStringFormat.init(inst, def);
});
var $ZodCUID = /* @__PURE__ */ $constructor("$ZodCUID", (inst, def) => {
  def.pattern ?? (def.pattern = cuid);
  $ZodStringFormat.init(inst, def);
});
var $ZodCUID2 = /* @__PURE__ */ $constructor("$ZodCUID2", (inst, def) => {
  def.pattern ?? (def.pattern = cuid2);
  $ZodStringFormat.init(inst, def);
});
var $ZodULID = /* @__PURE__ */ $constructor("$ZodULID", (inst, def) => {
  def.pattern ?? (def.pattern = ulid);
  $ZodStringFormat.init(inst, def);
});
var $ZodXID = /* @__PURE__ */ $constructor("$ZodXID", (inst, def) => {
  def.pattern ?? (def.pattern = xid);
  $ZodStringFormat.init(inst, def);
});
var $ZodKSUID = /* @__PURE__ */ $constructor("$ZodKSUID", (inst, def) => {
  def.pattern ?? (def.pattern = ksuid);
  $ZodStringFormat.init(inst, def);
});
var $ZodISODateTime = /* @__PURE__ */ $constructor("$ZodISODateTime", (inst, def) => {
  def.pattern ?? (def.pattern = datetime(def));
  $ZodStringFormat.init(inst, def);
});
var $ZodISODate = /* @__PURE__ */ $constructor("$ZodISODate", (inst, def) => {
  def.pattern ?? (def.pattern = date);
  $ZodStringFormat.init(inst, def);
});
var $ZodISOTime = /* @__PURE__ */ $constructor("$ZodISOTime", (inst, def) => {
  def.pattern ?? (def.pattern = time(def));
  $ZodStringFormat.init(inst, def);
});
var $ZodISODuration = /* @__PURE__ */ $constructor("$ZodISODuration", (inst, def) => {
  def.pattern ?? (def.pattern = duration);
  $ZodStringFormat.init(inst, def);
});
var $ZodIPv4 = /* @__PURE__ */ $constructor("$ZodIPv4", (inst, def) => {
  def.pattern ?? (def.pattern = ipv4);
  $ZodStringFormat.init(inst, def);
});
var ipv6Alphabet = /^[0-9a-fA-F:.]+$/;
function isValidIPv6(value) {
  if (!ipv6Alphabet.test(value))
    return false;
  return canParseURL(`http://[${value}]`);
}
var $ZodIPv6 = /* @__PURE__ */ $constructor("$ZodIPv6", (inst, def) => {
  def.pattern ?? (def.pattern = ipv6);
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    if (!isValidIPv6(payload.value)) {
      payload.issues.push({
        code: "invalid_format",
        format: "ipv6",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodCIDRv4 = /* @__PURE__ */ $constructor("$ZodCIDRv4", (inst, def) => {
  def.pattern ?? (def.pattern = cidrv4);
  $ZodStringFormat.init(inst, def);
});
function isValidCIDRv6(value) {
  const parts = value.split("/");
  if (parts.length !== 2)
    return false;
  const [address, prefix] = parts;
  if (!prefix)
    return false;
  const prefixNum = Number(prefix);
  if (`${prefixNum}` !== prefix)
    return false;
  if (prefixNum < 0 || prefixNum > 128)
    return false;
  return isValidIPv6(address);
}
var $ZodCIDRv6 = /* @__PURE__ */ $constructor("$ZodCIDRv6", (inst, def) => {
  def.pattern ?? (def.pattern = cidrv6);
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    if (!isValidCIDRv6(payload.value)) {
      payload.issues.push({
        code: "invalid_format",
        format: "cidrv6",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
function isValidBase64(data) {
  if (data === "")
    return true;
  if (/\s/.test(data))
    return false;
  if (data.length % 4 !== 0)
    return false;
  try {
    atob(data);
    return true;
  } catch {
    return false;
  }
}
var base64Charset = /^[0-9a-zA-Z+/]*={0,2}$/;
var $ZodBase64 = /* @__PURE__ */ $constructor("$ZodBase64", (inst, def) => {
  def.pattern ?? (def.pattern = base64Charset);
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    if (isValidBase64(payload.value))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "base64",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var base64urlCharset = /^[A-Za-z0-9_-]*$/;
function isValidBase64URL(data) {
  if (!base64urlCharset.test(data))
    return false;
  const base642 = data.replace(/[-_]/g, (c) => c === "-" ? "+" : "/");
  const padded = base642.padEnd(Math.ceil(base642.length / 4) * 4, "=");
  return isValidBase64(padded);
}
var $ZodBase64URL = /* @__PURE__ */ $constructor("$ZodBase64URL", (inst, def) => {
  def.pattern ?? (def.pattern = base64urlCharset);
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    if (isValidBase64URL(payload.value))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "base64url",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodE164 = /* @__PURE__ */ $constructor("$ZodE164", (inst, def) => {
  def.pattern ?? (def.pattern = e164);
  $ZodStringFormat.init(inst, def);
});
function isValidJWT(token, algorithm = null) {
  try {
    const tokensParts = token.split(".");
    if (tokensParts.length !== 3)
      return false;
    const [header] = tokensParts;
    if (!header)
      return false;
    const parsedHeader = JSON.parse(atob(header));
    if ("typ" in parsedHeader && parsedHeader?.typ !== "JWT")
      return false;
    if (!parsedHeader.alg)
      return false;
    if (algorithm && (!("alg" in parsedHeader) || parsedHeader.alg !== algorithm))
      return false;
    return true;
  } catch {
    return false;
  }
}
var $ZodJWT = /* @__PURE__ */ $constructor("$ZodJWT", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    if (isValidJWT(payload.value, def.alg))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "jwt",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodNumber = /* @__PURE__ */ $constructor("$ZodNumber", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = number;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Number(payload.value);
      } catch (_) {
      }
    const input = payload.value;
    if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) {
      return payload;
    }
    const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? String(input) : void 0 : void 0;
    payload.issues.push({
      expected: "number",
      code: "invalid_type",
      input,
      inst,
      ...received ? { received } : {}
    });
    return payload;
  };
});
var $ZodNumberFormat = /* @__PURE__ */ $constructor("$ZodNumberFormat", (inst, def) => {
  $ZodCheckNumberFormat.init(inst, def);
  $ZodNumber.init(inst, def);
});
var $ZodUnknown = /* @__PURE__ */ $constructor("$ZodUnknown", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload) => payload;
});
var $ZodNever = /* @__PURE__ */ $constructor("$ZodNever", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _ctx) => {
    payload.issues.push({
      expected: "never",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
function capSize(inst, size) {
  const caps = sizeCaps(inst._zod.def.checks);
  if (!caps.length)
    return;
  const cap = Math.min(...caps.map((c) => c[0]));
  const parse2 = inst._zod.parse;
  inst._zod.parse = (payload, ctx) => {
    const n = size(payload.value);
    if (n > cap && !ctx?.skipChecks && ctx?.direction !== "backward") {
      for (const [max, ch] of sizeCaps(inst._zod.def.checks)) {
        if (n > max && ch._zod.def.when(payload)) {
          const start = payload.issues.length;
          ch._zod.check(payload);
          payload.issues[start].continue = false;
          attachSchema(payload.issues, start, inst);
          return payload;
        }
      }
    }
    return parse2(payload, ctx);
  };
}
var arraySize = (input) => Array.isArray(input) ? input.length : -1;
function handleArrayResult(result, final, index) {
  if (result.issues.length) {
    final.issues.push(...prefixIssues(index, result.issues));
  }
  final.value[index] = result.value;
}
var $ZodArray = /* @__PURE__ */ $constructor("$ZodArray", (inst, def) => {
  $ZodType.init(inst, def);
  const memo2 = globalConfig.memoizer;
  memo2?.attach(inst);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!Array.isArray(input)) {
      payload.issues.push({
        expected: "array",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = memo2 ? memo2.alloc(inst, payload, Array(input.length), ctx) : Array(input.length);
    const proms = [];
    const abortEarly = ctx?.abortEarly;
    for (let i = 0; i < input.length; i++) {
      const item = input[i];
      const result = def.element._zod.run({
        value: item,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        proms.push(result.then((result2) => handleArrayResult(result2, payload, i)));
      } else {
        handleArrayResult(result, payload, i);
        if (abortEarly && result.issues.length !== 0 && aborted(result))
          break;
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => payload);
    }
    return payload;
  };
  capSize(inst, arraySize);
});
function handlePropertyResult(result, final, key, input, optin, optout) {
  const isPresent = key in input;
  const isOptionalOut = optout === "optional";
  if (!isPresent && isOptionalOut && optin === "optional") {
    return;
  }
  if (result.issues.length) {
    if (optin !== void 0 && isOptionalOut && !isPresent) {
      return;
    }
    final.issues.push(...prefixIssues(key, result.issues));
  }
  if (!isPresent && optin === void 0) {
    if (!result.issues.length) {
      final.issues.push({
        code: "invalid_type",
        expected: "nonoptional",
        input: void 0,
        path: [key]
      });
    }
    return;
  }
  if (result.value === void 0) {
    if (isPresent || optin === "defaulted" && !isOptionalOut) {
      final.value[key] = void 0;
    }
  } else {
    final.value[key] = result.value;
  }
}
var NO_SYMBOL_KEYS = [];
function normalizeDef(def) {
  const keys = Object.keys(def.shape);
  const ownSymbols = Object.getOwnPropertySymbols(def.shape);
  const symbolKeys = ownSymbols.length ? ownSymbols : NO_SYMBOL_KEYS;
  const allKeys = symbolKeys.length ? [...keys, ...symbolKeys] : keys;
  for (const k of allKeys) {
    if (!def.shape?.[k]?._zod?.traits?.has("$ZodType")) {
      throw new Error(`Invalid element at key "${String(k)}": expected a Zod schema`);
    }
  }
  const okeys = optionalKeys(def.shape);
  return {
    ...def,
    allKeys,
    symbolKeys,
    // string-only: handleCatchall matches it against `for...in`, which never yields a symbol
    keySet: new Set(keys),
    numKeys: keys.length,
    optionalKeys: new Set(okeys)
  };
}
function handleCatchall(proms, input, payload, ctx, def, inst, abortEarly) {
  const unrecognized = [];
  const keySet = def.keySet;
  const _catchall = def.catchall._zod;
  const t = _catchall.def.type;
  const optin = _catchall.optin;
  const optout = _catchall.optout;
  let seen = 0;
  for (const key in input) {
    if (abortEarly && payload.issues.length !== seen) {
      if (aborted(payload, seen))
        break;
      seen = payload.issues.length;
    }
    if (keySet.has(key))
      continue;
    if (key === "__proto__") {
      if (t === "never")
        unrecognized.push(key);
      continue;
    }
    if (t === "never") {
      unrecognized.push(key);
      continue;
    }
    const r = _catchall.run({ value: input[key], issues: [] }, ctx);
    if (r instanceof Promise) {
      proms.push(r.then((r2) => handlePropertyResult(r2, payload, key, input, optin, optout)));
    } else {
      handlePropertyResult(r, payload, key, input, optin, optout);
    }
  }
  if (unrecognized.length) {
    payload.issues.push({
      code: "unrecognized_keys",
      keys: unrecognized,
      input,
      inst,
      // Describes the shape of the input, not the validity of the parsed value, so it never aborts. The parse still fails; the schema's own checks just get to run first, and an enclosing intersection can reconcile the key against a sibling operand.
      continue: true
    });
  }
  if (!proms.length)
    return payload;
  return Promise.all(proms).then(() => {
    return payload;
  });
}
var $ZodObject = /* @__PURE__ */ $constructor("$ZodObject", (inst, def) => {
  $ZodType.init(inst, def);
  const desc = Object.getOwnPropertyDescriptor(def, "shape");
  const sh = desc?.get ? desc.get.raw : def.shape ?? {};
  if (sh) {
    const get = () => {
      const newSh = { ...sh };
      Object.defineProperty(def, "shape", { value: newSh });
      get.raw = newSh;
      return newSh;
    };
    get.raw = sh;
    Object.defineProperty(def, "shape", { get });
  }
  const _normalized = cached(() => normalizeDef(def));
  defineLazyInternal(inst, "propValues", (zod) => {
    const shape = zod.def.shape;
    const propValues = {};
    for (const key in shape) {
      const field = shape[key]._zod;
      if (field.values) {
        if (!Object.prototype.hasOwnProperty.call(propValues, key)) {
          assignProp(propValues, key, /* @__PURE__ */ new Set());
        }
        for (const v of field.values)
          propValues[key].add(v);
        if (field.optin !== void 0)
          propValues[key].add(void 0);
      }
    }
    return propValues;
  });
  const isObject2 = isObject;
  const catchall = def.catchall;
  let value;
  const memo2 = globalConfig.memoizer;
  memo2?.attach(inst);
  inst._zod.parse = (payload, ctx) => {
    value ?? (value = _normalized.value);
    const input = payload.value;
    if (!isObject2(input)) {
      payload.issues.push({
        expected: "object",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = memo2 ? memo2.alloc(inst, payload, {}, ctx) : {};
    const proms = [];
    const shape = value.shape;
    const abortEarly = ctx?.abortEarly;
    let seen = payload.issues.length;
    for (const key of value.allKeys) {
      if (abortEarly && payload.issues.length !== seen) {
        if (aborted(payload, seen))
          break;
        seen = payload.issues.length;
      }
      if (key === "__proto__")
        continue;
      const el = shape[key];
      const optin = el._zod.optin;
      const optout = el._zod.optout;
      const r = el._zod.run({ value: input[key], issues: [] }, ctx);
      if (r instanceof Promise) {
        proms.push(r.then((r2) => handlePropertyResult(r2, payload, key, input, optin, optout)));
      } else {
        handlePropertyResult(r, payload, key, input, optin, optout);
      }
    }
    if (!catchall) {
      return proms.length ? Promise.all(proms).then(() => payload) : payload;
    }
    return handleCatchall(proms, input, payload, ctx, _normalized.value, inst, abortEarly === true);
  };
});
var $ZodObjectJIT = /* @__PURE__ */ $constructor("$ZodObjectJIT", (inst, def) => {
  $ZodObject.init(inst, def);
  const superParse = inst._zod.parse;
  const _normalized = cached(() => normalizeDef(def));
  const memo2 = globalConfig.memoizer;
  const generateFastpass = (shape) => {
    const normalized = _normalized.value;
    const syms = normalized.symbolKeys;
    const doc = new Doc(["payload", "ctx"], { shape, inst, memo: memo2, syms });
    const parseStr = (k) => `shape[${k}]._zod.run({ value: input[${k}], issues: [] }, ctx)`;
    const prefixStr = (id, k) => `
          let ${id}_ab = false;
          for (let i = 0; i < ${id}.issues.length; i++) {
            const iss = ${id}.issues[i];
            iss.path = iss.path ? [${k}, ...iss.path] : [${k}];
            payload.issues.push(iss);
            if (iss.continue !== true) ${id}_ab = true;
          }
          if (${id}_ab && ctx && ctx.abortEarly) {
            payload.value = newResult;
            return payload;
          }`;
    doc.write(`const input = payload.value;`);
    const ids = /* @__PURE__ */ Object.create(null);
    let counter = 0;
    for (const key of normalized.allKeys) {
      ids[key] = `key_${counter++}`;
    }
    doc.write(memo2 ? `const newResult = memo.alloc(inst, payload, {}, ctx);` : `const newResult = {};`);
    for (const key of normalized.allKeys) {
      if (key === "__proto__")
        continue;
      const id = ids[key];
      const k = typeof key === "symbol" ? `syms[${syms.indexOf(key)}]` : esc(key);
      const isPresent = `${k} in input`;
      const schema = shape[key];
      const optin = schema?._zod?.optin;
      const isOptionalIn = optin !== void 0;
      const isOptionalOut = schema?._zod?.optout === "optional";
      doc.write(`const ${id} = ${parseStr(k)};`);
      if (isOptionalIn && isOptionalOut) {
        const assign = optin === "optional" ? `${id}_present` : `${id}.value !== undefined || ${id}_present`;
        doc.write(`
        const ${id}_present = ${isPresent};
        if (!${id}.issues.length || ${id}_present) {
          if (${id}.issues.length) {${prefixStr(id, k)}
          }

          if (${assign}) {
            newResult[${k}] = ${id}.value;
          }
        }

      `);
      } else if (!isOptionalIn) {
        doc.write(`
        const ${id}_present = ${isPresent};
        if (${id}.issues.length) {${prefixStr(id, k)}
        }
        if (!${id}_present && !${id}.issues.length) {
          payload.issues.push({
            code: "invalid_type",
            expected: "nonoptional",
            input: undefined,
            path: [${k}]
          });
          if (ctx && ctx.abortEarly) {
            payload.value = newResult;
            return payload;
          }
        }

        if (${id}_present) {
          newResult[${k}] = ${id}.value;
        }

      `);
      } else {
        doc.write(`
        if (${id}.issues.length) {${prefixStr(id, k)}
        }
      `);
        if (optin === "defaulted") {
          doc.write(`newResult[${k}] = ${id}.value;`);
        } else {
          doc.write(`
        if (${id}.value !== undefined || ${isPresent}) {
          newResult[${k}] = ${id}.value;
        }
      `);
        }
      }
    }
    doc.write(`payload.value = newResult;`);
    doc.write(`return payload;`);
    return doc.compile();
  };
  let fastpass;
  const isObject2 = isObject;
  const jit = !globalConfig.jitless;
  const allowsEval2 = allowsEval;
  const fastEnabled = jit && allowsEval2.value;
  const catchall = def.catchall;
  let value;
  inst._zod.parse = (payload, ctx) => {
    value ?? (value = _normalized.value);
    const input = payload.value;
    if (!isObject2(input)) {
      payload.issues.push({
        expected: "object",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    if (jit && fastEnabled && ctx?.async === false && ctx.jitless !== true) {
      if (!fastpass)
        fastpass = generateFastpass(def.shape);
      payload = fastpass(payload, ctx);
      if (!catchall)
        return payload;
      return handleCatchall([], input, payload, ctx, value, inst, ctx?.abortEarly === true);
    }
    return superParse(payload, ctx);
  };
});
function handleUnionResults(results, final, inst, ctx) {
  for (const result of results) {
    if (result.issues.length === 0) {
      final.value = result.value;
      return final;
    }
  }
  const nonaborted = results.filter((r) => !aborted(r));
  if (nonaborted.length === 1) {
    final.value = nonaborted[0].value;
    return nonaborted[0];
  }
  final.issues.push({
    code: "invalid_union",
    input: final.value,
    inst,
    errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  });
  return final;
}
var $ZodUnion = /* @__PURE__ */ $constructor("$ZodUnion", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazyInternal(inst, "optin", (zod) => zod.def.options.some((o) => o._zod.optin === "defaulted") ? "defaulted" : zod.def.options.some((o) => o._zod.optin !== void 0) ? "optional" : void 0);
  defineLazyInternal(inst, "optout", (zod) => zod.def.options.some((o) => o._zod.optout === "optional") ? "optional" : void 0);
  defineLazyInternal(inst, "values", (zod) => {
    if (zod.def.options.every((o) => o._zod.values)) {
      return new Set(zod.def.options.flatMap((option) => Array.from(option._zod.values)));
    }
    return void 0;
  });
  defineLazyInternal(inst, "pattern", (zod) => {
    if (zod.def.options.every((o) => o._zod.pattern)) {
      const patterns = zod.def.options.map((o) => o._zod.pattern);
      return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
    }
    return void 0;
  });
  const first = def.options.length === 1 ? def.options[0]._zod.run : null;
  inst._zod.parse = (payload, ctx) => {
    if (first) {
      return first(payload, ctx);
    }
    let async = false;
    const results = [];
    for (const option of def.options) {
      const result = option._zod.run({
        value: payload.value,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        results.push(result);
        async = true;
      } else {
        if (result.issues.length === 0)
          return result;
        results.push(result);
      }
    }
    if (!async)
      return handleUnionResults(results, payload, inst, ctx);
    return Promise.all(results).then((results2) => {
      return handleUnionResults(results2, payload, inst, ctx);
    });
  };
});
function discriminatorMap(def) {
  const map = /* @__PURE__ */ new Map();
  for (const option of def.options) {
    const values = option._zod.propValues?.[def.discriminator];
    if (!values || values.size === 0)
      throw new Error(`Invalid discriminated union option at index "${def.options.indexOf(option)}"`);
    for (const value of values) {
      if (map.has(value)) {
        if (value !== void 0)
          throw new Error(`Duplicate discriminator value "${String(value)}"`);
        map.set(value, null);
      } else {
        map.set(value, option);
      }
    }
  }
  return map;
}
var $ZodDiscriminatedUnion = /* @__PURE__ */ $constructor("$ZodDiscriminatedUnion", (inst, def) => {
  def.inclusive = false;
  $ZodUnion.init(inst, def);
  const _super = inst._zod.parse;
  defineLazyInternal(inst, "propValues", (zod) => {
    const propValues = {};
    let undefinedCount = 0;
    for (const option of zod.def.options) {
      const pv = option._zod.propValues;
      if (!pv || Object.keys(pv).length === 0)
        throw new Error(`Invalid discriminated union option at index "${zod.def.options.indexOf(option)}"`);
      if (pv[zod.def.discriminator]?.has(void 0))
        undefinedCount++;
      for (const [k, v] of Object.entries(pv)) {
        if (!Object.prototype.hasOwnProperty.call(propValues, k)) {
          assignProp(propValues, k, /* @__PURE__ */ new Set());
        }
        for (const val of v) {
          propValues[k].add(val);
        }
      }
    }
    if (!zod.def.unionFallback && undefinedCount > 1)
      propValues[zod.def.discriminator]?.delete(void 0);
    return propValues;
  });
  def.options.forEach((option, i) => {
    const propShape = rawShape(option._zod.def);
    if (propShape && !Object.prototype.hasOwnProperty.call(propShape, def.discriminator)) {
      throw new Error(`Invalid discriminated union option at index "${i}"`);
    }
  });
  const disc = cached(() => discriminatorMap(def));
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!isObject(input)) {
      payload.issues.push({
        code: "invalid_type",
        expected: "object",
        input,
        inst
      });
      return payload;
    }
    const value = input?.[def.discriminator];
    const opt = disc.value.get(value);
    if (opt && (value !== void 0 || ctx.direction !== "backward")) {
      return opt._zod.run(payload, ctx);
    }
    if (def.unionFallback || ctx.direction === "backward") {
      return _super(payload, ctx);
    }
    payload.issues.push({
      code: "invalid_union",
      errors: [],
      note: "No matching discriminator",
      discriminator: def.discriminator,
      options: Array.from(disc.value.keys()).filter((value2) => disc.value.get(value2) !== null),
      input,
      path: [def.discriminator],
      inst
    });
    return payload;
  };
});
var $ZodIntersection = /* @__PURE__ */ $constructor("$ZodIntersection", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    const left = def.left._zod.run({ value: input, issues: [] }, ctx);
    const right = def.right._zod.run({ value: input, issues: [] }, ctx);
    const async = left instanceof Promise || right instanceof Promise;
    if (async) {
      return Promise.all([left, right]).then(([left2, right2]) => {
        return handleIntersectionResults(payload, left2, right2);
      });
    }
    return handleIntersectionResults(payload, left, right);
  };
});
function mergeValues(a, b) {
  if (a === b) {
    return { valid: true, data: a };
  }
  if (a instanceof Date && b instanceof Date && +a === +b) {
    return { valid: true, data: a };
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const bKeys = Object.keys(b);
    const sharedKeys = Object.keys(a).filter((key) => bKeys.indexOf(key) !== -1);
    const newObj = { ...a, ...b };
    if (Object.prototype.hasOwnProperty.call(newObj, "__proto__"))
      delete newObj.__proto__;
    for (const key of sharedKeys) {
      if (key === "__proto__")
        continue;
      const sharedValue = mergeValues(a[key], b[key]);
      if (!sharedValue.valid) {
        return {
          valid: false,
          mergeErrorPath: [key, ...sharedValue.mergeErrorPath]
        };
      }
      newObj[key] = sharedValue.data;
    }
    return { valid: true, data: newObj };
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      return { valid: false, mergeErrorPath: [] };
    }
    const newArray = [];
    for (let index = 0; index < a.length; index++) {
      const itemA = a[index];
      const itemB = b[index];
      const sharedValue = mergeValues(itemA, itemB);
      if (!sharedValue.valid) {
        return {
          valid: false,
          mergeErrorPath: [index, ...sharedValue.mergeErrorPath]
        };
      }
      newArray.push(sharedValue.data);
    }
    return { valid: true, data: newArray };
  }
  return { valid: false, mergeErrorPath: [] };
}
function handleIntersectionResults(result, left, right) {
  const unrecKeys = /* @__PURE__ */ new Map();
  let unrecIssue;
  const keyIssues = /* @__PURE__ */ new Map();
  const collect = (iss, side) => {
    let keys;
    if (iss.code === "unrecognized_keys" && !iss.path?.length) {
      unrecIssue ?? (unrecIssue = iss);
      keys = iss.keys;
    } else if (iss.code === "invalid_key" && iss.origin === "record" && iss.path?.length === 1) {
      const k = String(iss.path[0]);
      if (!keyIssues.has(k))
        keyIssues.set(k, iss);
      keys = [k];
    } else {
      return false;
    }
    for (const k of keys) {
      if (!unrecKeys.has(k))
        unrecKeys.set(k, {});
      unrecKeys.get(k)[side] = true;
    }
    return true;
  };
  for (const iss of left.issues) {
    if (!collect(iss, "l"))
      result.issues.push(iss);
  }
  for (const iss of right.issues) {
    if (!collect(iss, "r"))
      result.issues.push(iss);
  }
  const bothKeys = [...unrecKeys].filter(([, f]) => f.l && f.r).map(([k]) => k);
  if (bothKeys.length) {
    const aggregated = unrecIssue ? bothKeys.filter((k) => unrecIssue.keys.includes(k)) : [];
    if (aggregated.length)
      result.issues.push({ ...unrecIssue, keys: aggregated });
    for (const k of bothKeys) {
      if (!aggregated.includes(k) && keyIssues.has(k))
        result.issues.push(keyIssues.get(k));
    }
  }
  const merged = mergeValues(left.value, right.value);
  if (!merged.valid) {
    if (aborted(result))
      return result;
    throw new Error(`Unmergable intersection. Error path: ${JSON.stringify(merged.mergeErrorPath)}`);
  }
  result.value = merged.data;
  return result;
}
var $ZodEnum = /* @__PURE__ */ $constructor("$ZodEnum", (inst, def) => {
  $ZodType.init(inst, def);
  const values = getEnumValues(def.entries);
  const valuesSet = new Set(values);
  inst._zod.values = valuesSet;
  defineLazyInternal(inst, "pattern", (zod) => {
    const patternValues = getEnumValues(zod.def.entries).filter((k) => propertyKeyTypes.has(typeof k));
    return new RegExp(patternValues.length ? `^(${patternValues.map((o) => escapeRegex(o.toString())).join("|")})$` : "^[^\\s\\S]$");
  });
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (valuesSet.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values,
      input,
      inst
    });
    return payload;
  };
});
var $ZodLiteral = /* @__PURE__ */ $constructor("$ZodLiteral", (inst, def) => {
  $ZodType.init(inst, def);
  const values = new Set(def.values);
  inst._zod.values = values;
  defineLazyInternal(inst, "pattern", (zod) => {
    const vals = zod.def.values;
    return new RegExp(vals.length ? `^(${vals.map((o) => typeof o === "string" ? escapeRegex(o) : o ? escapeRegex(o.toString()) : String(o)).join("|")})$` : "^[^\\s\\S]$");
  });
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (values.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values: def.values,
      input,
      inst
    });
    return payload;
  };
});
var $ZodTransform = /* @__PURE__ */ $constructor("$ZodTransform", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  globalConfig.memoizer?.guard(inst);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      throw new $ZodEncodeError(inst.constructor.name);
    }
    const _out = def.transform(payload.value, payload);
    if (ctx.async) {
      const output = _out instanceof Promise ? _out : Promise.resolve(_out);
      return output.then((output2) => {
        payload.value = output2;
        return payload;
      });
    }
    if (_out instanceof Promise) {
      throw new $ZodAsyncError();
    }
    payload.value = _out;
    return payload;
  };
});
function handleOptionalResult(payload, result) {
  payload.value = result.issues.length ? void 0 : result.value;
  return payload;
}
var $ZodOptional = /* @__PURE__ */ $constructor("$ZodOptional", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional");
  inst._zod.optout = "optional";
  defineLazyInternal(inst, "values", (zod) => {
    const values = zod.def.innerType._zod.values;
    return values ? /* @__PURE__ */ new Set([...values, void 0]) : void 0;
  });
  defineLazyInternal(inst, "pattern", (zod) => {
    const pattern = zod.def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)})?$`) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === void 0) {
      if (def.innerType._zod.optin !== "defaulted")
        return payload;
      const result = def.innerType._zod.run({ value: payload.value, issues: [] }, ctx);
      if (result instanceof Promise)
        return result.then((result2) => handleOptionalResult(payload, result2));
      return handleOptionalResult(payload, result);
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodExactOptional = /* @__PURE__ */ $constructor("$ZodExactOptional", (inst, def) => {
  $ZodOptional.init(inst, def);
  defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
  defineLazyInternal(inst, "pattern", (zod) => zod.def.innerType._zod.pattern);
  inst._zod.parse = (payload, ctx) => {
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodNullable = /* @__PURE__ */ $constructor("$ZodNullable", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin);
  defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
  defineLazyInternal(inst, "pattern", (zod) => {
    const pattern = zod.def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : void 0;
  });
  defineLazyInternal(inst, "values", (zod) => {
    return zod.def.innerType._zod.values ? /* @__PURE__ */ new Set([...zod.def.innerType._zod.values, null]) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === null)
      return payload;
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodDefault = /* @__PURE__ */ $constructor("$ZodDefault", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "defaulted";
  defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    if (payload.value === void 0) {
      payload.value = def.defaultValue;
      return payload;
    }
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result2) => handleDefaultResult(result2, def));
    }
    return handleDefaultResult(result, def);
  };
});
function handleDefaultResult(payload, def) {
  if (payload.value === void 0) {
    payload.value = def.defaultValue;
  }
  return payload;
}
var $ZodPrefault = /* @__PURE__ */ $constructor("$ZodPrefault", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "defaulted";
  defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    if (payload.value === void 0) {
      payload.value = def.defaultValue;
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodNonOptional = /* @__PURE__ */ $constructor("$ZodNonOptional", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazyInternal(inst, "values", (zod) => {
    const v = zod.def.innerType._zod.values;
    return v ? new Set([...v].filter((x) => x !== void 0)) : void 0;
  });
  inst._zod.parse = (payload, ctx) => {
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result2) => handleNonOptionalResult(result2, inst));
    }
    return handleNonOptionalResult(result, inst);
  };
});
function handleNonOptionalResult(payload, inst) {
  if (!payload.issues.length && payload.value === void 0) {
    payload.issues.push({
      code: "invalid_type",
      expected: "nonoptional",
      input: payload.value,
      inst
    });
  }
  return payload;
}
function handleCatchResult(payload, result, def, ctx) {
  if (!result.issues.length) {
    payload.value = result.value;
    if (result.memo)
      payload.memo = true;
    return payload;
  }
  payload.value = def.catchValue({
    ...result,
    value: payload.value,
    error: {
      issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config()))
    },
    input: payload.value
  });
  return payload;
}
var $ZodCatch = /* @__PURE__ */ $constructor("$ZodCatch", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazyInternal(inst, "optin", (zod) => zod.def.innerType._zod.optin === "defaulted" ? "defaulted" : "optional");
  defineLazyInternal(inst, "optout", (zod) => zod.def.innerType._zod.optout);
  defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    const result = def.innerType._zod.run({ value: payload.value, issues: [] }, ctx);
    if (result instanceof Promise) {
      return result.then((result2) => handleCatchResult(payload, result2, def, ctx));
    }
    return handleCatchResult(payload, result, def, ctx);
  };
});
var $ZodPipe = /* @__PURE__ */ $constructor("$ZodPipe", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazyInternal(inst, "values", (zod) => zod.def.in._zod.values);
  defineLazyInternal(inst, "optin", (zod) => zod.def.in._zod.optin);
  defineLazyInternal(inst, "optout", (zod) => zod.def.out._zod.optout);
  defineLazyInternal(inst, "propValues", (zod) => zod.def.in._zod.propValues);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      const right = def.out._zod.run(payload, ctx);
      if (right instanceof Promise) {
        return right.then((right2) => handlePipeResult(right2, def.in, ctx));
      }
      return handlePipeResult(right, def.in, ctx);
    }
    const left = def.in._zod.run(payload, ctx);
    if (left instanceof Promise) {
      return left.then((left2) => handlePipeResult(left2, def.out, ctx));
    }
    return handlePipeResult(left, def.out, ctx);
  };
});
function handlePipeResult(left, next, ctx) {
  if (left.issues.some((iss) => iss.code !== "unrecognized_keys")) {
    left.aborted = true;
    return left;
  }
  return next._zod.run({ value: left.value, issues: left.issues }, ctx);
}
var $ZodReadonly = /* @__PURE__ */ $constructor("$ZodReadonly", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazyInternal(inst, "propValues", (zod) => zod.def.innerType._zod.propValues);
  defineLazyInternal(inst, "values", (zod) => zod.def.innerType._zod.values);
  defineLazyInternal(inst, "optin", (zod) => zod.def.innerType?._zod?.optin);
  defineLazyInternal(inst, "optout", (zod) => zod.def.innerType?._zod?.optout);
  inst._zod.parse = (payload, ctx) => {
    if (ctx.direction === "backward") {
      return def.innerType._zod.run(payload, ctx);
    }
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then(handleReadonlyResult);
    }
    return handleReadonlyResult(result);
  };
});
function handleReadonlyResult(payload) {
  if (!payload.memo)
    payload.value = Object.freeze(payload.value);
  return payload;
}
var $ZodCustom = /* @__PURE__ */ $constructor("$ZodCustom", (inst, def) => {
  $ZodCheck.init(inst, def);
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _) => {
    return payload;
  };
  inst._zod.check = (payload) => {
    const input = payload.value;
    const r = def.fn(input);
    if (r instanceof Promise) {
      return r.then((r2) => handleRefineResult(r2, payload, input, inst));
    }
    handleRefineResult(r, payload, input, inst);
    return;
  };
});
function handleRefineResult(result, payload, input, inst) {
  if (!result) {
    const _iss = {
      code: "custom",
      input,
      inst,
      // incorporates params.error into issue reporting
      path: [...inst._zod.def.path ?? []],
      // incorporates params.error into issue reporting
      continue: !inst._zod.def.abort
      // params: inst._zod.def.params,
    };
    if (inst._zod.def.params)
      _iss.params = inst._zod.def.params;
    payload.issues.push(issue(_iss));
  }
}

// tools/session-history/node_modules/zod/v4/core/memoizer.js
var $ZodCyclicError = class extends Error {
  constructor() {
    super(`Cannot parse a reference cycle that closes through a transform`);
    this.name = "ZodCyclicError";
  }
};
var STATE = "~memo";
var NO_ISSUES = [];
function isRef(value) {
  return value !== null && typeof value === "object";
}
function cloneIssues(issues) {
  return issues.map((iss) => iss.path ? { ...iss, path: iss.path.slice() } : { ...iss });
}
var recursive = /* @__PURE__ */ new WeakMap();
var NONE = 0;
var ASSUMED = 1;
var PROVEN = 2;
function isRecursive(inst, stack, resolve) {
  const cached2 = recursive.get(inst);
  if (cached2 !== void 0)
    return cached2 ? PROVEN : NONE;
  if (stack.has(inst))
    return PROVEN;
  stack.add(inst);
  let result = NONE;
  const check = (child) => {
    if (result !== PROVEN && child?._zod) {
      const answer = isRecursive(child, stack, resolve);
      if (answer > result)
        result = answer;
    }
  };
  const shape = (sh, spread) => {
    let answer = NONE;
    for (const key of Reflect.ownKeys(sh)) {
      const desc = Object.getOwnPropertyDescriptor(sh, key);
      if (spread && !desc.enumerable)
        continue;
      const child = desc.get ? ASSUMED : desc.value?._zod ? isRecursive(desc.value, stack, resolve) : NONE;
      if (child > answer)
        answer = child;
    }
    return answer;
  };
  const merge2 = (answer) => {
    if (answer > result)
      result = answer;
  };
  const def = inst._zod.def;
  const kind = def.type;
  switch (kind) {
    case "object": {
      const raw = rawShape(def);
      merge2(raw ? shape(raw, true) : ASSUMED);
      check(def.catchall);
      break;
    }
    case "array":
      check(def.element);
      break;
    case "tuple":
      for (const el of def.items)
        check(el);
      check(def.rest);
      break;
    case "record":
    case "map":
      check(def.keyType);
      check(def.valueType);
      break;
    case "set":
      check(def.valueType);
      break;
    case "union":
      for (const el of def.options)
        check(el);
      break;
    case "intersection":
      check(def.left);
      check(def.right);
      break;
    case "optional":
    case "nullable":
    case "default":
    case "prefault":
    case "catch":
    case "readonly":
    case "nonoptional":
    case "promise":
    case "success":
      check(def.innerType);
      break;
    case "pipe":
      check(def.in);
      check(def.out);
      break;
    case "function":
      check(def.input);
      check(def.output);
      break;
    // `$ZodLazy` caches its inner on the def, so a resolved edge is followed exactly
    case "lazy": {
      const inner = def._cachedInner ?? (resolve ? inst._zod.innerType : void 0);
      merge2(inner ? isRecursive(inner, stack, false) : ASSUMED);
      break;
    }
    // a leaf by choice: `parts` are regex fragments, not data positions
    case "template_literal":
    // leaves
    case "string":
    case "number":
    case "int":
    case "boolean":
    case "bigint":
    case "symbol":
    case "undefined":
    case "null":
    case "void":
    case "never":
    case "any":
    case "unknown":
    case "date":
    case "nan":
    case "enum":
    case "literal":
    case "file":
    case "transform":
    case "custom":
      break;
    default: {
      kind;
      for (const key in def) {
        const desc = Object.getOwnPropertyDescriptor(def, key);
        if (!desc || desc.get)
          continue;
        const value = desc.value;
        if (!value || typeof value !== "object")
          continue;
        if (value._zod)
          check(value);
        else if (Array.isArray(value))
          for (const el of value)
            check(el);
      }
    }
  }
  stack.delete(inst);
  return settle(inst, result);
}
function settle(inst, answer) {
  if (answer !== ASSUMED)
    recursive.set(inst, answer === PROVEN);
  return answer;
}
function bucketFor(state, inst) {
  let bucket = state.buckets.get(inst);
  if (!bucket) {
    bucket = /* @__PURE__ */ new WeakMap();
    state.buckets.set(inst, bucket);
  }
  return bucket;
}
var handoff;
var open = [];
var memo = {
  alloc(_inst, payload, empty) {
    const bucket = handoff;
    if (!bucket)
      return empty;
    handoff = void 0;
    const entry = { value: empty, issues: null };
    bucket.set(payload.value, entry);
    open.push(entry);
    return empty;
  },
  guard(inst) {
    var _a3;
    (_a3 = inst._zod).deferred ?? (_a3.deferred = []);
    inst._zod.deferred.push(() => {
      const base = inst._zod.parse;
      const wrapped = (payload, ctx) => {
        if (ctx.direction !== "backward" && isBackEdge(ctx, payload.value))
          throw new $ZodCyclicError();
        return base(payload, ctx);
      };
      inst._zod.parse = wrapped;
      if (inst._zod.run === base)
        inst._zod.run = wrapped;
    });
  },
  attach(inst) {
    var _a3;
    let isRecursiveInst;
    let rechecked = false;
    let lastCtx;
    let lastBucket;
    (_a3 = inst._zod).deferred ?? (_a3.deferred = []);
    inst._zod.deferred.push(() => {
      const base = inst._zod.parse;
      const wrapped = (payload, ctx) => {
        if (isRecursiveInst === void 0) {
          const walked = isRecursive(inst, /* @__PURE__ */ new Set(), false);
          if (walked === NONE) {
            inst._zod.parse = base;
            if (inst._zod.run === wrapped)
              inst._zod.run = base;
            return base(payload, ctx);
          }
          if (walked === PROVEN || rechecked)
            isRecursiveInst = true;
          else
            rechecked = true;
        }
        const input = payload.value;
        if (!isRef(input))
          return base(payload, ctx);
        let state = ctx[STATE];
        if (!state) {
          state = { buckets: /* @__PURE__ */ new WeakMap(), backEdges: void 0 };
          ctx[STATE] = state;
        }
        let bucket;
        if (lastCtx === ctx) {
          bucket = lastBucket;
        } else {
          bucket = bucketFor(state, inst);
          lastCtx = ctx;
          lastBucket = bucket;
        }
        const hit = bucket.get(input);
        if (hit) {
          payload.value = hit.value;
          if (hit.issues) {
            if (hit.issues.length)
              payload.issues.push(...cloneIssues(hit.issues));
          } else {
            payload.memo = true;
            state.backEdges ?? (state.backEdges = /* @__PURE__ */ new WeakSet());
            state.backEdges.add(hit.value);
          }
          return payload;
        }
        handoff = bucket;
        const depth2 = open.length;
        const result = base(payload, ctx);
        handoff = void 0;
        const entry = open.length > depth2 ? open.pop() : void 0;
        if (result instanceof Promise) {
          return result.then((r) => {
            if (entry)
              entry.issues = r.issues.length ? cloneIssues(r.issues) : NO_ISSUES;
            return r;
          });
        }
        if (entry)
          entry.issues = result.issues.length ? cloneIssues(result.issues) : NO_ISSUES;
        return result;
      };
      inst._zod.parse = wrapped;
      if (inst._zod.run === base)
        inst._zod.run = wrapped;
    });
  }
};
function memoizer() {
  return memo;
}
function isBackEdge(ctx, value) {
  const backEdges = ctx[STATE]?.backEdges;
  return backEdges !== void 0 && isRef(value) && backEdges.has(value);
}

// tools/session-history/node_modules/zod/v4/locales/en.js
var error = () => {
  const Sizable = {
    string: { unit: "characters", verb: "to have" },
    file: { unit: "bytes", verb: "to have" },
    array: { unit: "items", verb: "to have" },
    set: { unit: "items", verb: "to have" },
    map: { unit: "entries", verb: "to have" }
  };
  function getSizing(origin) {
    return Sizable[origin] ?? null;
  }
  const FormatDictionary = {
    regex: "input",
    email: "email address",
    url: "URL",
    emoji: "emoji",
    uuid: "UUID",
    uuidv4: "UUIDv4",
    uuidv6: "UUIDv6",
    nanoid: "nanoid",
    guid: "GUID",
    cuid: "cuid",
    cuid2: "cuid2",
    ulid: "ULID",
    xid: "XID",
    ksuid: "KSUID",
    datetime: "ISO datetime",
    date: "ISO date",
    time: "ISO time",
    duration: "ISO duration",
    ipv4: "IPv4 address",
    ipv6: "IPv6 address",
    mac: "MAC address",
    cidrv4: "IPv4 range",
    cidrv6: "IPv6 range",
    base64: "base64-encoded string",
    base64url: "base64url-encoded string",
    json_string: "JSON string",
    e164: "E.164 number",
    currency_code: "currency code",
    credit_card: "credit card number",
    iban: "IBAN",
    jwt: "JWT",
    template_literal: "input"
  };
  const TypeDictionary = {
    // Compatibility: "nan" -> "NaN" for display
    nan: "NaN"
    // All other type names omitted - they fall back to raw values via ?? operator
  };
  function getTypeName(type, input) {
    if (type === "number" && typeof input === "number" && !Number.isFinite(input)) {
      return String(input);
    }
    return TypeDictionary[type] ?? type;
  }
  return (issue2) => {
    switch (issue2.code) {
      case "invalid_type": {
        const expected = getTypeName(issue2.expected);
        const receivedType = parsedType(issue2.input);
        const received = getTypeName(receivedType, issue2.input);
        return `Invalid input: expected ${expected}, received ${received}`;
      }
      case "invalid_value":
        if (issue2.values.length === 1)
          return `Invalid input: expected ${stringifyPrimitive(issue2.values[0])}`;
        return `Invalid option: expected one of ${joinValues(issue2.values, "|")}`;
      case "too_big": {
        const adj = issue2.exact ? "exactly " : issue2.inclusive ? "<=" : "<";
        const sizing = getSizing(issue2.origin);
        if (sizing)
          return `Too big: expected ${issue2.origin ?? "value"} to have ${adj}${issue2.maximum.toString()} ${sizing.unit ?? "elements"}`;
        return `Too big: expected ${issue2.origin ?? "value"} to be ${adj}${issue2.maximum.toString()}`;
      }
      case "too_small": {
        const adj = issue2.exact ? "exactly " : issue2.inclusive ? ">=" : ">";
        const sizing = getSizing(issue2.origin);
        if (sizing) {
          return `Too small: expected ${issue2.origin} to have ${adj}${issue2.minimum.toString()} ${sizing.unit}`;
        }
        return `Too small: expected ${issue2.origin} to be ${adj}${issue2.minimum.toString()}`;
      }
      case "invalid_format": {
        const _issue = issue2;
        if (_issue.format === "starts_with") {
          return `Invalid string: must start with "${_issue.prefix}"`;
        }
        if (_issue.format === "ends_with")
          return `Invalid string: must end with "${_issue.suffix}"`;
        if (_issue.format === "includes")
          return `Invalid string: must include "${_issue.includes}"`;
        if (_issue.format === "regex")
          return `Invalid string: must match pattern ${_issue.pattern}`;
        return `Invalid ${FormatDictionary[_issue.format] ?? issue2.format}`;
      }
      case "not_multiple_of":
        return `Invalid number: must be a multiple of ${issue2.divisor}`;
      case "unrecognized_keys":
        return `Unrecognized key${issue2.keys.length > 1 ? "s" : ""}: ${joinValues(issue2.keys, ", ")}`;
      case "invalid_key":
        return `Invalid key in ${issue2.origin}`;
      case "invalid_union":
        if (issue2.options && Array.isArray(issue2.options) && issue2.options.length > 0) {
          const opts = issue2.options.map((o) => `'${o}'`).join(" | ");
          return `Invalid discriminator value. Expected ${opts}`;
        }
        if (issue2.inclusive === false) {
          return "Invalid input: more than one option matched";
        }
        return "Invalid input";
      case "invalid_element":
        return `Invalid value in ${issue2.origin}`;
      default:
        return `Invalid input`;
    }
  };
};
function en_default() {
  return {
    localeError: error()
  };
}

// tools/session-history/node_modules/zod/v4/core/registries.js
var _a2;
var $ZodRegistry = class {
  constructor() {
    this._map = /* @__PURE__ */ new WeakMap();
    this._idmap = /* @__PURE__ */ new Map();
  }
  add(schema, ..._meta) {
    const meta2 = _meta[0];
    this._map.set(schema, meta2);
    if (meta2 && typeof meta2 === "object" && "id" in meta2) {
      this._idmap.set(meta2.id, schema);
    }
    return this;
  }
  clear() {
    this._map = /* @__PURE__ */ new WeakMap();
    this._idmap = /* @__PURE__ */ new Map();
    return this;
  }
  remove(schema) {
    const meta2 = this._map.get(schema);
    if (meta2 && typeof meta2 === "object" && "id" in meta2) {
      this._idmap.delete(meta2.id);
    }
    this._map.delete(schema);
    return this;
  }
  get(schema) {
    const p = schema._zod.parent;
    if (p) {
      const pm = { ...this.get(p) ?? {} };
      delete pm.id;
      const f = { ...pm, ...this._map.get(schema) };
      return Object.keys(f).length ? f : void 0;
    }
    return this._map.get(schema);
  }
  has(schema) {
    return this._map.has(schema);
  }
};
function registry() {
  return new $ZodRegistry();
}
(_a2 = globalThis).__zod_globalRegistry ?? (_a2.__zod_globalRegistry = registry());
var globalRegistry = globalThis.__zod_globalRegistry;

// tools/session-history/node_modules/zod/v4/core/api.js
function snapshotChecks(def) {
  if (def.checks)
    def.checks = [...def.checks];
  return def;
}
// @__NO_SIDE_EFFECTS__
function _string(Class2, params) {
  return new Class2(snapshotChecks({ type: "string", ...normalizeParams(params) }));
}
// @__NO_SIDE_EFFECTS__
function _email(Class2, params) {
  return new Class2({
    type: "string",
    format: "email",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _guid(Class2, params) {
  return new Class2({
    type: "string",
    format: "guid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _uuid(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _uuidv4(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v4",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _uuidv6(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v6",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _uuidv7(Class2, params) {
  return new Class2({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v7",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _url(Class2, params) {
  return new Class2({
    type: "string",
    format: "url",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _emoji2(Class2, params) {
  return new Class2({
    type: "string",
    format: "emoji",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _nanoid(Class2, params) {
  return new Class2({
    type: "string",
    format: "nanoid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _cuid(Class2, params) {
  return new Class2({
    type: "string",
    format: "cuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _cuid2(Class2, params) {
  return new Class2({
    type: "string",
    format: "cuid2",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _ulid(Class2, params) {
  return new Class2({
    type: "string",
    format: "ulid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _xid(Class2, params) {
  return new Class2({
    type: "string",
    format: "xid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _ksuid(Class2, params) {
  return new Class2({
    type: "string",
    format: "ksuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _ipv4(Class2, params) {
  return new Class2({
    type: "string",
    format: "ipv4",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _ipv6(Class2, params) {
  return new Class2({
    type: "string",
    format: "ipv6",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _cidrv4(Class2, params) {
  return new Class2({
    type: "string",
    format: "cidrv4",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _cidrv6(Class2, params) {
  return new Class2({
    type: "string",
    format: "cidrv6",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _base64(Class2, params) {
  return new Class2({
    type: "string",
    format: "base64",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _base64url(Class2, params) {
  return new Class2({
    type: "string",
    format: "base64url",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _e164(Class2, params) {
  return new Class2({
    type: "string",
    format: "e164",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _jwt(Class2, params) {
  return new Class2({
    type: "string",
    format: "jwt",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _isoDateTime(Class2, params) {
  return new Class2({
    type: "string",
    format: "datetime",
    check: "string_format",
    offset: false,
    local: false,
    precision: null,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _isoDate(Class2, params) {
  return new Class2({
    type: "string",
    format: "date",
    check: "string_format",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _isoTime(Class2, params) {
  return new Class2({
    type: "string",
    format: "time",
    check: "string_format",
    precision: null,
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _isoDuration(Class2, params) {
  return new Class2({
    type: "string",
    format: "duration",
    check: "string_format",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _number(Class2, params) {
  return new Class2(snapshotChecks({ type: "number", checks: [], ...normalizeParams(params) }));
}
// @__NO_SIDE_EFFECTS__
function _int(Class2, params) {
  return new Class2({
    type: "number",
    check: "number_format",
    abort: false,
    format: "safeint",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _unknown(Class2) {
  return new Class2({
    type: "unknown"
  });
}
// @__NO_SIDE_EFFECTS__
function _never(Class2, params) {
  return new Class2({
    type: "never",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _lt(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: false
  });
}
// @__NO_SIDE_EFFECTS__
function _lte(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
// @__NO_SIDE_EFFECTS__
function _gt(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: false
  });
}
// @__NO_SIDE_EFFECTS__
function _gte(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
// @__NO_SIDE_EFFECTS__
function _multipleOf(value, params) {
  return new $ZodCheckMultipleOf({
    check: "multiple_of",
    ...normalizeParams(params),
    value
  });
}
// @__NO_SIDE_EFFECTS__
function _maxLength(maximum, params) {
  const ch = new $ZodCheckMaxLength({
    check: "max_length",
    ...normalizeParams(params),
    maximum
  });
  return ch;
}
// @__NO_SIDE_EFFECTS__
function _minLength(minimum, params) {
  return new $ZodCheckMinLength({
    check: "min_length",
    ...normalizeParams(params),
    minimum
  });
}
// @__NO_SIDE_EFFECTS__
function _length(length, params) {
  return new $ZodCheckLengthEquals({
    check: "length_equals",
    ...normalizeParams(params),
    length
  });
}
// @__NO_SIDE_EFFECTS__
function _regex(pattern, params) {
  return new $ZodCheckRegex({
    check: "string_format",
    format: "regex",
    ...normalizeParams(params),
    pattern
  });
}
// @__NO_SIDE_EFFECTS__
function _lowercase(params) {
  return new $ZodCheckLowerCase({
    check: "string_format",
    format: "lowercase",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _uppercase(params) {
  return new $ZodCheckUpperCase({
    check: "string_format",
    format: "uppercase",
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _includes(includes, params) {
  return new $ZodCheckIncludes({
    check: "string_format",
    format: "includes",
    ...normalizeParams(params),
    includes
  });
}
// @__NO_SIDE_EFFECTS__
function _startsWith(prefix, params) {
  return new $ZodCheckStartsWith({
    check: "string_format",
    format: "starts_with",
    ...normalizeParams(params),
    prefix
  });
}
// @__NO_SIDE_EFFECTS__
function _endsWith(suffix, params) {
  return new $ZodCheckEndsWith({
    check: "string_format",
    format: "ends_with",
    ...normalizeParams(params),
    suffix
  });
}
// @__NO_SIDE_EFFECTS__
function _overwrite(tx) {
  return new $ZodCheckOverwrite({
    check: "overwrite",
    tx
  });
}
// @__NO_SIDE_EFFECTS__
function _normalize(form) {
  return /* @__PURE__ */ _overwrite((input) => input.normalize(form));
}
// @__NO_SIDE_EFFECTS__
function _trim() {
  return /* @__PURE__ */ _overwrite((input) => input.trim());
}
// @__NO_SIDE_EFFECTS__
function _toLowerCase() {
  return /* @__PURE__ */ _overwrite((input) => input.toLowerCase());
}
// @__NO_SIDE_EFFECTS__
function _toUpperCase() {
  return /* @__PURE__ */ _overwrite((input) => input.toUpperCase());
}
// @__NO_SIDE_EFFECTS__
function _slugify() {
  return /* @__PURE__ */ _overwrite((input) => slugify(input));
}
// @__NO_SIDE_EFFECTS__
function _array(Class2, element, params) {
  return new Class2({
    type: "array",
    element,
    // get element() {
    //   return element;
    // },
    ...normalizeParams(params)
  });
}
// @__NO_SIDE_EFFECTS__
function _refine(Class2, fn, _params) {
  const schema = new Class2({
    type: "custom",
    check: "custom",
    fn,
    ...normalizeParams(_params)
  });
  return schema;
}
// @__NO_SIDE_EFFECTS__
function _superRefine(fn, params) {
  const ch = /* @__PURE__ */ _check((payload) => {
    payload.addIssue = (issue2) => {
      if (typeof issue2 === "string") {
        payload.issues.push(issue(issue2, payload.value, ch._zod.def));
      } else {
        const _issue = issue2;
        if (_issue.fatal)
          _issue.continue = false;
        _issue.code ?? (_issue.code = "custom");
        if (!("input" in _issue))
          _issue.input = payload.value;
        _issue.inst ?? (_issue.inst = ch);
        _issue.continue ?? (_issue.continue = !ch._zod.def.abort);
        payload.issues.push(issue(_issue));
      }
    };
    return fn(payload.value, payload);
  }, params);
  return ch;
}
// @__NO_SIDE_EFFECTS__
function _check(fn, params) {
  const ch = new $ZodCheck({
    check: "custom",
    ...normalizeParams(params)
  });
  ch._zod.check = fn;
  return ch;
}

// tools/session-history/node_modules/zod/v4/core/to-json-schema.js
function assignProps(target, ...sources) {
  for (const source of sources) {
    for (const key of Reflect.ownKeys(source)) {
      if (Object.prototype.propertyIsEnumerable.call(source, key)) {
        assignProp(target, key, source[key]);
      }
    }
  }
  return target;
}
function initializeContext(params) {
  let target = params?.target ?? "draft-2020-12";
  if (target === "draft-4")
    target = "draft-04";
  if (target === "draft-7")
    target = "draft-07";
  return {
    processors: params.processors ?? {},
    metadataRegistry: params?.metadata ?? globalRegistry,
    target,
    unrepresentable: params?.unrepresentable ?? "throw",
    override: params?.override ?? (() => {
    }),
    io: params?.io ?? "output",
    counter: 0,
    seen: /* @__PURE__ */ new Map(),
    sharedDefsExtractedFor: void 0,
    sharedEmitDoneFor: void 0,
    cycles: params?.cycles ?? "ref",
    reused: params?.reused ?? "inline",
    intersections: [],
    deferred: [],
    external: params?.external ?? void 0
  };
}
function handleUnrepresentable(schema, ctx, json, params, message) {
  const result = typeof ctx.unrepresentable === "function" ? ctx.unrepresentable({ zodSchema: schema, path: params.path, message }) : ctx.unrepresentable;
  if (result === "any")
    return false;
  if (result === void 0 || result === "throw")
    throw new Error(message);
  Object.assign(json, result);
  return true;
}
function processSchema(schema, ctx, _params = { path: [], schemaPath: [] }) {
  var _a3;
  const def = schema._zod.def;
  const seen = ctx.seen.get(schema);
  if (seen) {
    seen.count++;
    const isCycle = _params.schemaPath.includes(schema);
    if (isCycle) {
      seen.cycle = _params.path;
    }
    return seen.schema;
  }
  const result = { schema: {}, count: 1, cycle: void 0, path: _params.path };
  ctx.seen.set(schema, result);
  ctx.sharedDefsExtractedFor = void 0;
  ctx.sharedEmitDoneFor = void 0;
  const overrideSchema = schema._zod.toJSONSchema?.();
  if (overrideSchema) {
    result.schema = overrideSchema;
  } else {
    const params = {
      ..._params,
      schemaPath: [..._params.schemaPath, schema],
      path: _params.path
    };
    if (schema._zod.processJSONSchema) {
      schema._zod.processJSONSchema(ctx, result.schema, params);
    } else {
      const _json = result.schema;
      const processor = ctx.processors[def.type];
      if (!processor) {
        throw new Error(`[toJSONSchema]: Non-representable type encountered: ${def.type}`);
      }
      processor(schema, ctx, _json, params);
    }
    const parent = schema._zod.parent;
    if (parent) {
      if (!result.ref)
        result.ref = parent;
      processSchema(parent, ctx, params);
      ctx.seen.get(parent).isParent = true;
    }
  }
  const meta2 = ctx.metadataRegistry.get(schema);
  if (meta2)
    assignProps(result.schema, meta2);
  if (ctx.io === "input" && isTransforming(schema)) {
    delete result.schema.examples;
    delete result.schema.default;
  }
  if (ctx.io === "input" && "_prefault" in result.schema)
    (_a3 = result.schema).default ?? (_a3.default = result.schema._prefault);
  delete result.schema._prefault;
  const _result = ctx.seen.get(schema);
  return _result.schema;
}
function encodeJSONPointerSegment(segment) {
  return segment.replace(/~/g, "~0").replace(/\//g, "~1");
}
function extractDefs(ctx, schema) {
  const root = ctx.seen.get(schema);
  if (!root)
    throw new Error("Unprocessed schema. This is a bug in Zod.");
  if (ctx.external && ctx.sharedDefsExtractedFor === ctx.external)
    return;
  const idToSchema = /* @__PURE__ */ new Map();
  for (const entry of ctx.seen.entries()) {
    const id = ctx.metadataRegistry.get(entry[0])?.id;
    if (id) {
      const existing = idToSchema.get(id);
      if (existing && existing !== entry[0]) {
        throw new Error(`Duplicate schema id "${id}" detected during JSON Schema conversion. Two different schemas cannot share the same id when converted together.`);
      }
      idToSchema.set(id, entry[0]);
    }
  }
  const makeURI = (entry) => {
    const defsSegment = ctx.target === "draft-2020-12" ? "$defs" : "definitions";
    if (ctx.external) {
      const externalId = ctx.external.registry.get(entry[0])?.id;
      const uriGenerator = ctx.external.uri ?? ((id2) => id2);
      if (externalId) {
        return { ref: uriGenerator(externalId) };
      }
      const id = entry[1].defId ?? entry[1].schema.id ?? `schema${ctx.counter++}`;
      entry[1].defId = id;
      return { defId: id, ref: `${uriGenerator("__shared")}#/${defsSegment}/${encodeJSONPointerSegment(id)}` };
    }
    const uriPrefix = `#`;
    const defUriPrefix = `${uriPrefix}/${defsSegment}/`;
    if (entry[1] === root && !entry[1].schema.id) {
      return { ref: uriPrefix };
    }
    const defId = entry[1].schema.id ?? `__schema${ctx.counter++}`;
    return { defId, ref: defUriPrefix + encodeJSONPointerSegment(defId) };
  };
  const extractToDef = (entry) => {
    if (entry[1].schema.$ref) {
      return;
    }
    const seen = entry[1];
    const { ref, defId } = makeURI(entry);
    seen.def = { ...seen.schema };
    if (defId)
      seen.defId = defId;
    const schema2 = seen.schema;
    for (const key in schema2) {
      delete schema2[key];
    }
    schema2.$ref = ref;
  };
  if (ctx.cycles === "throw") {
    for (const entry of ctx.seen.entries()) {
      const seen = entry[1];
      if (seen.cycle) {
        throw new Error(`Cycle detected: #/${seen.cycle?.join("/")}/<root>

Set the \`cycles\` parameter to \`"ref"\` to resolve cyclical schemas with defs.`);
      }
    }
  }
  for (const entry of ctx.seen.entries()) {
    const seen = entry[1];
    if (schema === entry[0]) {
      extractToDef(entry);
      continue;
    }
    if (ctx.external) {
      const ext = ctx.external.registry.get(entry[0])?.id;
      if (schema !== entry[0] && ext) {
        extractToDef(entry);
        continue;
      }
    }
    const id = ctx.metadataRegistry.get(entry[0])?.id;
    if (id) {
      extractToDef(entry);
      continue;
    }
    if (seen.cycle) {
      extractToDef(entry);
      continue;
    }
    if (seen.count > 1) {
      if (ctx.reused === "ref") {
        extractToDef(entry);
      }
    }
  }
  if (ctx.external)
    ctx.sharedDefsExtractedFor = ctx.external;
}
function compactTypeUnion(schema) {
  const options = schema.anyOf;
  if (!Array.isArray(options) || options.length === 0 || schema.type !== void 0)
    return;
  const types = [];
  for (const option of options) {
    if (!option || typeof option !== "object")
      return;
    compactTypeUnion(option);
    const keys = Object.keys(option);
    if (keys.length !== 1 || keys[0] !== "type")
      return;
    const type = option.type;
    for (const member of Array.isArray(type) ? type : [type]) {
      if (typeof member !== "string")
        return;
      if (!types.includes(member))
        types.push(member);
    }
  }
  delete schema.anyOf;
  schema.type = types.length === 1 ? types[0] : types;
}
var FOLDABLE_KEYS = /* @__PURE__ */ new Set(["type", "properties", "required", "additionalProperties"]);
var UNION_KEYS = ["oneOf", "anyOf"];
function undeclaredConstraint(member) {
  const extra = member.additionalProperties;
  if (extra === void 0 || extra === false || typeof extra !== "object" || extra === null)
    return null;
  return Object.keys(extra).length ? extra : null;
}
function foldObjects(members2) {
  const objects = [];
  for (const member of members2) {
    if (typeof member !== "object" || member.type !== "object")
      return null;
    for (const key in member) {
      if (!FOLDABLE_KEYS.has(key))
        return null;
    }
    objects.push(member);
  }
  const properties = {};
  const required2 = /* @__PURE__ */ new Set();
  for (const object2 of objects) {
    for (const key in object2.properties) {
      if (Object.prototype.hasOwnProperty.call(properties, key))
        continue;
      const parts = [];
      for (const other of objects) {
        const part = other.properties?.[key] ?? undeclaredConstraint(other);
        if (part === null || part === void 0)
          continue;
        if (!parts.some((seen) => JSON.stringify(seen) === JSON.stringify(part)))
          parts.push(part);
      }
      const merged = parts.length === 1 ? parts[0] : foldObjects(parts) ?? { allOf: parts };
      assignProp(properties, key, merged);
    }
    for (const key of object2.required ?? [])
      required2.add(key);
  }
  const folded = { type: "object", properties };
  if (required2.size)
    folded.required = [...required2];
  if (objects.every((object2) => object2.additionalProperties === false)) {
    folded.additionalProperties = false;
  } else {
    const constraints = [];
    for (const object2 of objects) {
      const constraint = undeclaredConstraint(object2);
      if (constraint && !constraints.some((seen) => JSON.stringify(seen) === JSON.stringify(constraint)))
        constraints.push(constraint);
    }
    if (constraints.length === 1)
      folded.additionalProperties = constraints[0];
    else if (constraints.length > 1)
      folded.additionalProperties = { allOf: constraints };
  }
  return folded;
}
function foldIntersection(json) {
  const allOf = json.allOf;
  if (!Array.isArray(allOf) || allOf.length < 2)
    return;
  for (const key of FOLDABLE_KEYS)
    if (key in json)
      return;
  const unions = allOf.filter((m) => UNION_KEYS.some((k) => Array.isArray(m[k])));
  let folded = null;
  if (!unions.length) {
    folded = foldObjects(allOf);
  } else {
    const union2 = unions[0];
    const keyword = UNION_KEYS.find((k) => Array.isArray(union2[k]));
    if (Object.keys(union2).length !== 1)
      return;
    const rest = allOf.filter((m) => m !== union2);
    const branches = union2[keyword].map((branch) => foldObjects([...rest, branch]));
    if (branches.some((b) => !b))
      return;
    folded = { [keyword]: branches };
  }
  if (!folded)
    return;
  delete json.allOf;
  assignProps(json, folded);
}
function finalize(ctx, schema) {
  const root = ctx.seen.get(schema);
  if (!root)
    throw new Error("Unprocessed schema. This is a bug in Zod.");
  const flattenRef = (zodSchema) => {
    const seen = ctx.seen.get(zodSchema);
    if (seen.ref === null)
      return;
    const schema2 = seen.def ?? seen.schema;
    const _cached = { ...schema2 };
    const ref = seen.ref;
    seen.ref = null;
    if (ref) {
      flattenRef(ref);
      const refSeen = ctx.seen.get(ref);
      const refSchema = refSeen.schema;
      if (refSchema.$ref && (ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0")) {
        schema2.allOf = schema2.allOf ?? [];
        schema2.allOf.push(refSchema);
      } else {
        assignProps(schema2, refSchema);
      }
      assignProps(schema2, _cached);
      const isParentRef = zodSchema._zod.parent === ref;
      if (isParentRef) {
        for (const key in schema2) {
          if (key === "$ref" || key === "allOf")
            continue;
          if (!(key in _cached)) {
            delete schema2[key];
          }
        }
      }
      if (refSchema.$ref && refSeen.def) {
        for (const key in schema2) {
          if (key === "$ref" || key === "allOf")
            continue;
          if (key in refSeen.def && JSON.stringify(schema2[key]) === JSON.stringify(refSeen.def[key])) {
            delete schema2[key];
          }
        }
      }
    }
    const parent = zodSchema._zod.parent;
    if (parent && parent !== ref) {
      flattenRef(parent);
      const parentSeen = ctx.seen.get(parent);
      if (parentSeen?.schema.$ref) {
        schema2.$ref = parentSeen.schema.$ref;
        if (parentSeen.def) {
          for (const key in schema2) {
            if (key === "$ref" || key === "allOf")
              continue;
            if (key in parentSeen.def && JSON.stringify(schema2[key]) === JSON.stringify(parentSeen.def[key])) {
              delete schema2[key];
            }
          }
        }
      }
    }
    ctx.override({
      zodSchema,
      jsonSchema: schema2,
      path: seen.path ?? []
    });
  };
  if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external) {
    for (const entry of [...ctx.seen.entries()].reverse()) {
      flattenRef(entry[0]);
    }
    if (ctx.target !== "openapi-3.0") {
      for (const entry of ctx.seen.entries()) {
        compactTypeUnion(entry[1].def ?? entry[1].schema);
      }
    }
    for (const rewrite of ctx.deferred)
      rewrite();
    if (ctx.intersections.length) {
      const carriers = /* @__PURE__ */ new Map();
      for (const seen of ctx.seen.values()) {
        for (const json of [seen.schema, seen.def]) {
          const allOf = json?.allOf;
          if (!Array.isArray(allOf))
            continue;
          const existing = carriers.get(allOf);
          if (existing)
            existing.push(json);
          else
            carriers.set(allOf, [json]);
        }
      }
      for (const allOf of ctx.intersections) {
        for (const json of carriers.get(allOf) ?? [])
          foldIntersection(json);
      }
    }
  }
  const result = {};
  if (ctx.target === "draft-2020-12") {
    result.$schema = "https://json-schema.org/draft/2020-12/schema";
  } else if (ctx.target === "draft-07") {
    result.$schema = "http://json-schema.org/draft-07/schema#";
  } else if (ctx.target === "draft-04") {
    result.$schema = "http://json-schema.org/draft-04/schema#";
  } else if (ctx.target === "openapi-3.0") {
  } else {
  }
  if (ctx.external?.uri) {
    const id = ctx.external.registry.get(schema)?.id;
    if (!id)
      throw new Error("Schema is missing an `id` property");
    result.$id = ctx.external.uri(id);
  }
  assignProps(result, root.defId ? root.schema : root.def ?? root.schema);
  const rootMetaId = ctx.metadataRegistry.get(schema)?.id;
  if (rootMetaId !== void 0 && result.id === rootMetaId)
    delete result.id;
  const defs = ctx.external?.defs ?? {};
  if (!ctx.external || ctx.sharedEmitDoneFor !== ctx.external) {
    for (const entry of ctx.seen.entries()) {
      const seen = entry[1];
      if (seen.def && seen.defId) {
        if (seen.def.id === seen.defId)
          delete seen.def.id;
        assignProp(defs, seen.defId, seen.def);
      }
    }
  }
  if (ctx.external)
    ctx.sharedEmitDoneFor = ctx.external;
  if (ctx.external) {
  } else {
    if (Object.keys(defs).length > 0) {
      if (ctx.target === "draft-2020-12") {
        result.$defs = defs;
      } else {
        result.definitions = defs;
      }
    }
  }
  try {
    const finalized = JSON.parse(JSON.stringify(result));
    Object.defineProperty(finalized, "~standard", {
      value: {
        ...schema["~standard"],
        jsonSchema: {
          input: createStandardJSONSchemaMethod(schema, "input", ctx.processors),
          output: createStandardJSONSchemaMethod(schema, "output", ctx.processors)
        }
      },
      enumerable: false,
      writable: false
    });
    return finalized;
  } catch (_err) {
    throw new Error("Error converting schema to JSON.");
  }
}
function isTransforming(_schema, _ctx) {
  const ctx = _ctx ?? { seen: /* @__PURE__ */ new Set() };
  if (ctx.seen.has(_schema))
    return false;
  ctx.seen.add(_schema);
  const def = _schema._zod.def;
  if (def.type === "transform")
    return true;
  if (def.type === "array")
    return isTransforming(def.element, ctx);
  if (def.type === "set")
    return isTransforming(def.valueType, ctx);
  if (def.type === "lazy")
    return isTransforming(def.getter(), ctx);
  if (def.type === "promise" || def.type === "optional" || def.type === "nonoptional" || def.type === "nullable" || def.type === "readonly" || def.type === "default" || def.type === "prefault" || def.type === "catch") {
    return isTransforming(def.innerType, ctx);
  }
  if (def.type === "intersection") {
    return isTransforming(def.left, ctx) || isTransforming(def.right, ctx);
  }
  if (def.type === "record" || def.type === "map") {
    return isTransforming(def.keyType, ctx) || isTransforming(def.valueType, ctx);
  }
  if (def.type === "pipe") {
    if (_schema._zod.traits.has("$ZodCodec"))
      return true;
    return isTransforming(def.in, ctx) || isTransforming(def.out, ctx);
  }
  if (def.type === "object") {
    for (const key in def.shape) {
      if (isTransforming(def.shape[key], ctx))
        return true;
    }
    return false;
  }
  if (def.type === "union") {
    for (const option of def.options) {
      if (isTransforming(option, ctx))
        return true;
    }
    return false;
  }
  if (def.type === "tuple") {
    for (const item of def.items) {
      if (isTransforming(item, ctx))
        return true;
    }
    if (def.rest && isTransforming(def.rest, ctx))
      return true;
    return false;
  }
  return false;
}
var createToJSONSchemaMethod = (schema, processors = {}) => (params) => {
  const ctx = initializeContext({ ...params, processors });
  processSchema(schema, ctx);
  extractDefs(ctx, schema);
  return finalize(ctx, schema);
};
var createStandardJSONSchemaMethod = (schema, io, processors = {}) => (params) => {
  const { libraryOptions, target } = params ?? {};
  const ctx = initializeContext({ ...libraryOptions ?? {}, target, io, processors });
  processSchema(schema, ctx);
  extractDefs(ctx, schema);
  return finalize(ctx, schema);
};

// tools/session-history/node_modules/zod/v4/core/json-schema-processors.js
var narrowMin = (agg, key, value) => {
  if (agg[key] === void 0 || value > agg[key])
    agg[key] = value;
};
var narrowMax = (agg, key, value) => {
  if (agg[key] === void 0 || value < agg[key])
    agg[key] = value;
};
var narrowBoth = (agg, value) => {
  narrowMin(agg, "minimum", value);
  narrowMax(agg, "maximum", value);
};
var addDivisor = (agg, value) => {
  agg.multipleOf ?? (agg.multipleOf = []);
  if (!agg.multipleOf.includes(value))
    agg.multipleOf.push(value);
};
var addPattern = (agg, pattern) => {
  agg.patterns ?? (agg.patterns = /* @__PURE__ */ new Set());
  agg.patterns.add(pattern);
};
var intersectMime = (agg, mime) => {
  agg.mime = agg.mime ? agg.mime.filter((m) => mime.includes(m)) : [...mime];
};
var setFormat = (agg, format) => {
  agg.format = format;
  if (format.includes("int"))
    agg.isInt = true;
};
var minContributor = (agg, def) => narrowMin(agg, "minimum", def.minimum);
var maxContributor = (agg, def) => narrowMax(agg, "maximum", def.maximum);
var formatContributor = (ranges) => (agg, def) => {
  setFormat(agg, def.format);
  const [minimum, maximum] = ranges[def.format];
  narrowMin(agg, "minimum", minimum);
  narrowMax(agg, "maximum", maximum);
};
var contributors = {
  greater_than: (agg, def) => narrowMin(agg, def.inclusive ? "minimum" : "exclusiveMinimum", def.value),
  less_than: (agg, def) => narrowMax(agg, def.inclusive ? "maximum" : "exclusiveMaximum", def.value),
  multiple_of: (agg, def) => addDivisor(agg, def.value),
  number_format: formatContributor(NUMBER_FORMAT_RANGES),
  bigint_format: formatContributor(BIGINT_FORMAT_RANGES),
  min_length: minContributor,
  max_length: maxContributor,
  length_equals: (agg, def) => narrowBoth(agg, def.length),
  min_size: minContributor,
  max_size: maxContributor,
  size_equals: (agg, def) => narrowBoth(agg, def.size),
  string_format: (agg, def) => {
    setFormat(agg, def.format);
    if (def.pattern)
      addPattern(agg, def.pattern);
    if (def.format === "base64" || def.format === "base64url")
      agg.contentEncoding = def.format;
    if (def.local || def.precision === -1)
      agg.laxFormat = true;
  },
  mime_type: (agg, def) => intersectMime(agg, def.mime)
};
function aggregateChecks(schema) {
  const agg = {};
  const def = schema._zod.def;
  const list = schema._zod.traits.has("$ZodCheck") ? [schema, ...def.checks ?? []] : def.checks ?? [];
  for (const ch of list)
    contributors[ch._zod.def.check]?.(agg, ch._zod.def);
  const bag = schema._zod.bag;
  if (bag.minimum !== void 0)
    narrowMin(agg, "minimum", bag.minimum);
  if (bag.exclusiveMinimum !== void 0)
    narrowMin(agg, "exclusiveMinimum", bag.exclusiveMinimum);
  if (bag.maximum !== void 0)
    narrowMax(agg, "maximum", bag.maximum);
  if (bag.exclusiveMaximum !== void 0)
    narrowMax(agg, "exclusiveMaximum", bag.exclusiveMaximum);
  if (bag.multipleOf !== void 0)
    addDivisor(agg, bag.multipleOf);
  if (bag.format !== void 0) {
    agg.format ?? (agg.format = bag.format);
    if (bag.format.includes("int"))
      agg.isInt = true;
  }
  if (bag.mime)
    intersectMime(agg, bag.mime);
  for (const pattern of bag.patterns ?? [])
    addPattern(agg, pattern);
  return agg;
}
var formatMap = {
  guid: "uuid",
  url: "uri",
  datetime: "date-time",
  json_string: "json-string",
  regex: ""
  // do not set
};
var exactPatterns = /* @__PURE__ */ new Map([
  [base64Charset, base64],
  [base64urlCharset, base64url]
]);
var exactPattern = (p) => exactPatterns.get(p) ?? p;
var stringProcessor = (schema, ctx, _json, _params) => {
  const json = _json;
  json.type = "string";
  const { minimum, maximum, format, patterns, contentEncoding, laxFormat } = aggregateChecks(schema);
  if (typeof minimum === "number")
    json.minLength = minimum;
  if (typeof maximum === "number")
    json.maxLength = maximum;
  if (format) {
    json.format = formatMap[format] ?? format;
    if (json.format === "")
      delete json.format;
    if (format === "time" || laxFormat) {
      delete json.format;
    }
  }
  if (contentEncoding)
    json.contentEncoding = contentEncoding;
  if (patterns && patterns.size > 0) {
    const patternList = [...patterns].map(exactPattern);
    if (patternList.length === 1)
      json.pattern = patternList[0].source;
    else if (patternList.length > 1) {
      json.allOf = [
        ...patternList.map((regex) => ({
          ...ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0" ? { type: "string" } : {},
          pattern: regex.source
        }))
      ];
    }
  }
};
var numberProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const { minimum, maximum, multipleOf, exclusiveMaximum, exclusiveMinimum, isInt } = aggregateChecks(schema);
  json.type = isInt ? "integer" : "number";
  const exMin = typeof exclusiveMinimum === "number" && exclusiveMinimum >= (minimum ?? Number.NEGATIVE_INFINITY);
  const exMax = typeof exclusiveMaximum === "number" && exclusiveMaximum <= (maximum ?? Number.POSITIVE_INFINITY);
  const legacy = ctx.target === "draft-04" || ctx.target === "openapi-3.0";
  if (exMin) {
    if (legacy) {
      json.minimum = exclusiveMinimum;
      json.exclusiveMinimum = true;
    } else {
      json.exclusiveMinimum = exclusiveMinimum;
    }
  } else if (typeof minimum === "number") {
    json.minimum = minimum;
  }
  if (exMax) {
    if (legacy) {
      json.maximum = exclusiveMaximum;
      json.exclusiveMaximum = true;
    } else {
      json.exclusiveMaximum = exclusiveMaximum;
    }
  } else if (typeof maximum === "number") {
    json.maximum = maximum;
  }
  if (multipleOf) {
    const divisors = /* @__PURE__ */ new Set();
    for (const divisor of multipleOf) {
      if (Number.isFinite(divisor) && divisor !== 0)
        divisors.add(Math.abs(divisor));
      else
        handleUnrepresentable(schema, ctx, json, params, `A multipleOf divisor of ${divisor} cannot be represented in JSON Schema`);
    }
    const [first, ...rest] = divisors;
    if (first !== void 0)
      json.multipleOf = first;
    if (rest.length)
      json.allOf = [...json.allOf ?? [], ...rest.map((m) => ({ multipleOf: m }))];
  }
};
var neverProcessor = (_schema, _ctx, json, _params) => {
  json.not = {};
};
var unknownProcessor = (_schema, _ctx, _json, _params) => {
};
var enumProcessor = (schema, _ctx, json, _params) => {
  const def = schema._zod.def;
  const values = getEnumValues(def.entries);
  if (values.length === 0) {
    json.not = {};
    return;
  }
  if (values.every((v) => typeof v === "number"))
    json.type = "number";
  if (values.every((v) => typeof v === "string"))
    json.type = "string";
  json.enum = values;
};
var literalProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  if (def.values.length === 0) {
    json.not = {};
    return;
  }
  const vals = [];
  for (const val of def.values) {
    if (val === void 0) {
      if (handleUnrepresentable(schema, ctx, json, params, "Literal `undefined` cannot be represented in JSON Schema"))
        return;
    } else if (typeof val === "bigint") {
      if (handleUnrepresentable(schema, ctx, json, params, "BigInt literals cannot be represented in JSON Schema"))
        return;
      vals.push(Number(val));
    } else {
      vals.push(val);
    }
  }
  if (vals.length === 0) {
  } else if (vals.length === 1) {
    const val = vals[0];
    json.type = val === null ? "null" : typeof val;
    if (ctx.target === "draft-04" || ctx.target === "openapi-3.0") {
      json.enum = [val];
    } else {
      json.const = val;
    }
  } else {
    if (vals.every((v) => typeof v === "number"))
      json.type = "number";
    if (vals.every((v) => typeof v === "string"))
      json.type = "string";
    if (vals.every((v) => typeof v === "boolean"))
      json.type = "boolean";
    if (vals.every((v) => v === null))
      json.type = "null";
    json.enum = vals;
  }
};
var customProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Custom types cannot be represented in JSON Schema");
};
var transformProcessor = (schema, ctx, json, params) => {
  handleUnrepresentable(schema, ctx, json, params, "Transforms cannot be represented in JSON Schema");
};
var arrayProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  const { minimum, maximum } = aggregateChecks(schema);
  if (typeof minimum === "number")
    json.minItems = minimum;
  if (typeof maximum === "number")
    json.maxItems = maximum;
  json.type = "array";
  json.items = processSchema(def.element, ctx, {
    ...params,
    path: [...params.path, "items"]
  });
};
function inputOptin(schema) {
  const def = schema._zod.def;
  if (def.type === "pipe" && def.in._zod.traits.has("$ZodTransform")) {
    return inputOptin(def.out);
  }
  if (def.type === "catch") {
    return inputOptin(def.innerType);
  }
  return schema._zod.optin;
}
var objectProcessor = (schema, ctx, _json, params) => {
  const json = _json;
  const def = schema._zod.def;
  const shape = def.shape;
  const symbolKeys = Object.getOwnPropertySymbols(shape);
  if (symbolKeys.length && handleUnrepresentable(schema, ctx, json, params, "Symbol keys cannot be represented in JSON Schema")) {
    return;
  }
  json.type = "object";
  json.properties = {};
  for (const key in shape) {
    assignProp(json.properties, key, processSchema(shape[key], ctx, {
      ...params,
      path: [...params.path, "properties", key]
    }));
  }
  const requiredKeys = [];
  for (const key of Object.keys(shape)) {
    const field = def.shape[key];
    if (ctx.io === "input" ? inputOptin(field) === void 0 : field._zod.optout === void 0) {
      requiredKeys.push(key);
    }
  }
  if (requiredKeys.length > 0) {
    json.required = requiredKeys;
  }
  if (def.catchall?._zod.def.type === "never") {
    json.additionalProperties = false;
  } else if (!def.catchall) {
    if (ctx.io === "output")
      json.additionalProperties = false;
  } else if (def.catchall) {
    json.additionalProperties = processSchema(def.catchall, ctx, {
      ...params,
      path: [...params.path, "additionalProperties"]
    });
  }
};
var unionProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  const isExclusive = def.inclusive === false;
  const options = def.options.map((x, i) => processSchema(x, ctx, {
    ...params,
    path: [...params.path, isExclusive ? "oneOf" : "anyOf", i]
  }));
  if (isExclusive) {
    json.oneOf = options;
  } else {
    json.anyOf = options;
  }
};
var intersectionProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  const a = processSchema(def.left, ctx, {
    ...params,
    path: [...params.path, "allOf", 0]
  });
  const b = processSchema(def.right, ctx, {
    ...params,
    path: [...params.path, "allOf", 1]
  });
  const isSimpleIntersection = (val) => "allOf" in val && Object.keys(val).length === 1;
  const allOf = [
    ...isSimpleIntersection(a) ? a.allOf : [a],
    ...isSimpleIntersection(b) ? b.allOf : [b]
  ];
  json.allOf = allOf;
  ctx.intersections.push(allOf);
};
var nullableProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  const inner = processSchema(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  if (ctx.target === "openapi-3.0") {
    seen.ref = def.innerType;
    json.nullable = true;
  } else {
    json.anyOf = [inner, { type: "null" }];
  }
};
var nonoptionalProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
};
var UNREPRESENTABLE_DEFAULT = /* @__PURE__ */ Symbol();
function serializeDefaultValue(value, schema, ctx, json, params) {
  let unrepresentable = false;
  const serialized = JSON.stringify(value, (_, val) => {
    if (typeof val !== "bigint")
      return val;
    unrepresentable = true;
    return null;
  });
  if (!unrepresentable)
    return JSON.parse(serialized);
  handleUnrepresentable(schema, ctx, json, params, "BigInt defaults cannot be represented in JSON Schema");
  return UNREPRESENTABLE_DEFAULT;
}
var defaultProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  const value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
  if (value !== UNREPRESENTABLE_DEFAULT)
    json.default = value;
};
var prefaultProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  if (ctx.io !== "input")
    return;
  const value = serializeDefaultValue(def.defaultValue, schema, ctx, json, params);
  if (value !== UNREPRESENTABLE_DEFAULT)
    json._prefault = value;
};
var catchProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  let catchValue;
  try {
    catchValue = def.catchValue(void 0);
  } catch {
    handleUnrepresentable(schema, ctx, json, params, "Dynamic catch values are not supported in JSON Schema");
    return;
  }
  json.default = catchValue;
};
var pipeProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  const inIsTransform = def.in._zod.traits.has("$ZodTransform");
  const innerType = ctx.io === "input" ? inIsTransform ? def.out : def.in : def.out;
  processSchema(innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = innerType;
};
var readonlyProcessor = (schema, ctx, json, params) => {
  const def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
  json.readOnly = true;
};
var optionalProcessor = (schema, ctx, _json, params) => {
  const def = schema._zod.def;
  processSchema(def.innerType, ctx, params);
  const seen = ctx.seen.get(schema);
  seen.ref = def.innerType;
};

// tools/session-history/node_modules/zod/v4/classic/errors.js
var _installedErrorProtos = /* @__PURE__ */ new WeakSet([Object.prototype, Error.prototype]);
function _lazyMethod(proto, key, make) {
  Object.defineProperty(proto, key, {
    configurable: true,
    enumerable: false,
    get() {
      const value = make(this);
      Object.defineProperty(this, key, { value, configurable: true, writable: true });
      return value;
    },
    set(value) {
      Object.defineProperty(this, key, { value, configurable: true, writable: true });
    }
  });
}
var initializer2 = (inst, issues) => {
  $ZodError.init(inst, issues);
  inst.name = "ZodError";
  const proto = Object.getPrototypeOf(inst);
  if (_installedErrorProtos.has(proto))
    return;
  _installedErrorProtos.add(proto);
  _lazyMethod(proto, "format", (self) => (mapper) => formatError(self, mapper));
  _lazyMethod(proto, "flatten", (self) => (mapper) => flattenError(self, mapper));
  _lazyMethod(proto, "addIssue", (self) => (issue2) => {
    self.issues.push(issue2);
    self.message = JSON.stringify(self.issues, jsonStringifyReplacer, 2);
  });
  _lazyMethod(proto, "addIssues", (self) => (issues2) => {
    self.issues.push(...issues2);
    self.message = JSON.stringify(self.issues, jsonStringifyReplacer, 2);
  });
  Object.defineProperty(proto, "isEmpty", {
    configurable: true,
    enumerable: false,
    get() {
      return this.issues.length === 0;
    }
  });
};
var ZodRealError = /* @__PURE__ */ $constructor("ZodError", initializer2, void 0, {
  Parent: Error
});

// tools/session-history/node_modules/zod/v4/classic/parse.js
var parse = /* @__PURE__ */ _parse(ZodRealError);
var parseAsync = /* @__PURE__ */ _parseAsync(ZodRealError);
var safeParse = /* @__PURE__ */ _safeParse(ZodRealError);
var safeParseAsync = /* @__PURE__ */ _safeParseAsync(ZodRealError);
var encode = /* @__PURE__ */ _encode(ZodRealError);
var decode = /* @__PURE__ */ _decode(ZodRealError);
var encodeAsync = /* @__PURE__ */ _encodeAsync(ZodRealError);
var decodeAsync = /* @__PURE__ */ _decodeAsync(ZodRealError);
var safeEncode = /* @__PURE__ */ _safeEncode(ZodRealError);
var safeDecode = /* @__PURE__ */ _safeDecode(ZodRealError);
var safeEncodeAsync = /* @__PURE__ */ _safeEncodeAsync(ZodRealError);
var safeDecodeAsync = /* @__PURE__ */ _safeDecodeAsync(ZodRealError);

// tools/session-history/node_modules/zod/v4/classic/schemas.js
function _ensureDefaultLocale() {
  if (!globalConfig.localeError)
    config(en_default());
}
function _ensureDefaultMemoizer() {
  if (!globalConfig.memoizer)
    config({ memoizer: memoizer() });
}
var ZodType = /* @__PURE__ */ $constructor("ZodType", (inst, def) => {
  _ensureDefaultLocale();
  $ZodType.init(inst, def);
  inst.def = def;
  inst.type = def.type;
  return inst;
}, {
  check(...chks) {
    const def = this.def;
    return this.clone(util_exports.mergeDefs(def, {
      checks: [
        ...def.checks ?? [],
        ...chks.map((ch) => typeof ch === "function" ? { _zod: { check: ch, def: { check: "custom" }, onattach: [] } } : ch)
      ]
    }), { parent: true });
  },
  with(...chks) {
    return this.check(...chks);
  },
  clone(def, params) {
    return clone(this, def, params);
  },
  brand() {
    return this;
  },
  register(reg, meta2) {
    reg.add(this, meta2);
    return this;
  },
  refine(check, params) {
    return this.check(refine(check, params));
  },
  superRefine(refinement, params) {
    return this.check(superRefine(refinement, params));
  },
  overwrite(fn) {
    return this.check(_overwrite(fn));
  },
  optional() {
    return optional(this);
  },
  exactOptional() {
    return exactOptional(this);
  },
  nullable() {
    return nullable(this);
  },
  nullish() {
    return optional(nullable(this));
  },
  nonoptional(params) {
    return nonoptional(this, params);
  },
  array() {
    return array(this);
  },
  or(arg) {
    return union([this, arg]);
  },
  and(arg) {
    return intersection(this, arg);
  },
  transform(tx) {
    return pipe(this, transform(tx));
  },
  default(d) {
    return _default(this, d);
  },
  prefault(d) {
    return prefault(this, d);
  },
  catch(params) {
    return _catch(this, params);
  },
  pipe(target) {
    return pipe(this, target);
  },
  readonly() {
    return readonly(this);
  },
  describe(description) {
    const cl = this.clone();
    globalRegistry.add(cl, { description });
    return cl;
  },
  meta(...args) {
    if (args.length === 0)
      return globalRegistry.get(this);
    const cl = this.clone();
    globalRegistry.add(cl, args[0]);
    return cl;
  },
  isOptional() {
    return this.safeParse(void 0).success;
  },
  isNullable() {
    return this.safeParse(null).success;
  },
  apply(fn, ...args) {
    return args.length === 0 ? fn(this) : fn(this, ...args);
  },
  // Overrides core's `~standard` to add `jsonSchema`. Must stay a prototype entry: redefining it per instance demotes instances to dictionary mode.
  get "~standard"() {
    return util_exports.hide(this, "~standard", {
      ...standardProps(this),
      jsonSchema: {
        input: createStandardJSONSchemaMethod(this, "input"),
        output: createStandardJSONSchemaMethod(this, "output")
      }
    });
  },
  set "~standard"(value) {
    util_exports.own(this, "~standard", value);
  },
  parse: function _parse2(data, params) {
    return parse(this, data, params, { callee: _parse2 });
  },
  parseAsync: async function _parseAsync2(data, params) {
    return await parseAsync(this, data, params, { callee: _parseAsync2 });
  },
  safeParse(data, params) {
    return safeParse(this, data, params);
  },
  async safeParseAsync(data, params) {
    return safeParseAsync(this, data, params);
  },
  // `spa` is an alias: same function object as `safeParseAsync`, as before.
  get spa() {
    return this?.safeParseAsync;
  },
  set spa(value) {
    util_exports.own(this, "spa", value);
  },
  validate(data, params) {
    return validate(this, data, params);
  },
  validateAsync(data, params) {
    return validateAsync(this, data, params);
  },
  encode: function _encode2(data, params) {
    return encode(this, data, params, { callee: _encode2 });
  },
  decode: function _decode2(data, params) {
    return decode(this, data, params, { callee: _decode2 });
  },
  encodeAsync: async function _encodeAsync2(data, params) {
    return await encodeAsync(this, data, params, { callee: _encodeAsync2 });
  },
  decodeAsync: async function _decodeAsync2(data, params) {
    return await decodeAsync(this, data, params, { callee: _decodeAsync2 });
  },
  safeEncode(data, params) {
    return safeEncode(this, data, params);
  },
  safeDecode(data, params) {
    return safeDecode(this, data, params);
  },
  async safeEncodeAsync(data, params) {
    return safeEncodeAsync(this, data, params);
  },
  async safeDecodeAsync(data, params) {
    return safeDecodeAsync(this, data, params);
  },
  toJSONSchema(params) {
    return createToJSONSchemaMethod(this, {})(params);
  },
  // Reads through to the registry on every access, so it must not cache.
  get description() {
    return globalRegistry.get(this)?.description;
  },
  // No setter: `schema._def = x` throws, as it did when `_def` was a non-writable own property.
  get _def() {
    return this._zod.def;
  }
});
var _ZodString = /* @__PURE__ */ $constructor(
  "_ZodString",
  (inst, def) => {
    $ZodString.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => stringProcessor(inst, ctx, json, params);
  },
  /* @__PURE__ */ util_exports.derived({
    format: (inst) => aggregateChecks(inst).format ?? null,
    minLength: (inst) => aggregateChecks(inst).minimum ?? null,
    maxLength: (inst) => aggregateChecks(inst).maximum ?? null
  }, {
    regex(...args) {
      return this.check(_regex(...args));
    },
    includes(...args) {
      return this.check(_includes(...args));
    },
    startsWith(...args) {
      return this.check(_startsWith(...args));
    },
    endsWith(...args) {
      return this.check(_endsWith(...args));
    },
    min(...args) {
      return this.check(_minLength(...args));
    },
    max(...args) {
      return this.check(_maxLength(...args));
    },
    length(...args) {
      return this.check(_length(...args));
    },
    nonempty(...args) {
      return this.check(_minLength(1, ...args));
    },
    lowercase(params) {
      return this.check(_lowercase(params));
    },
    uppercase(params) {
      return this.check(_uppercase(params));
    },
    trim() {
      return this.check(_trim());
    },
    normalize(...args) {
      return this.check(_normalize(...args));
    },
    toLowerCase() {
      return this.check(_toLowerCase());
    },
    toUpperCase() {
      return this.check(_toUpperCase());
    },
    slugify() {
      return this.check(_slugify());
    }
  })
);
var ZodString = /* @__PURE__ */ $constructor("ZodString", (inst, def) => {
  $ZodString.init(inst, def);
  _ZodString.init(inst, def);
}, {
  email(params) {
    return this.check(_email(ZodEmail, params));
  },
  url(params) {
    return this.check(_url(ZodURL, params));
  },
  jwt(params) {
    return this.check(_jwt(ZodJWT, params));
  },
  emoji(params) {
    return this.check(_emoji2(ZodEmoji, params));
  },
  guid(params) {
    return this.check(_guid(ZodGUID, params));
  },
  uuid(params) {
    return this.check(_uuid(ZodUUID, params));
  },
  uuidv4(params) {
    return this.check(_uuidv4(ZodUUID, params));
  },
  uuidv6(params) {
    return this.check(_uuidv6(ZodUUID, params));
  },
  uuidv7(params) {
    return this.check(_uuidv7(ZodUUID, params));
  },
  nanoid(params) {
    return this.check(_nanoid(ZodNanoID, params));
  },
  cuid(params) {
    return this.check(_cuid(ZodCUID, params));
  },
  cuid2(params) {
    return this.check(_cuid2(ZodCUID2, params));
  },
  ulid(params) {
    return this.check(_ulid(ZodULID, params));
  },
  base64(params) {
    return this.check(_base64(ZodBase64, params));
  },
  base64url(params) {
    return this.check(_base64url(ZodBase64URL, params));
  },
  xid(params) {
    return this.check(_xid(ZodXID, params));
  },
  ksuid(params) {
    return this.check(_ksuid(ZodKSUID, params));
  },
  ipv4(params) {
    return this.check(_ipv4(ZodIPv4, params));
  },
  ipv6(params) {
    return this.check(_ipv6(ZodIPv6, params));
  },
  cidrv4(params) {
    return this.check(_cidrv4(ZodCIDRv4, params));
  },
  cidrv6(params) {
    return this.check(_cidrv6(ZodCIDRv6, params));
  },
  e164(params) {
    return this.check(_e164(ZodE164, params));
  },
  datetime(params) {
    return this.check(_isoDateTime(ZodISODateTime, params));
  },
  date(params) {
    return this.check(_isoDate(ZodISODate, params));
  },
  time(params) {
    return this.check(_isoTime(ZodISOTime, params));
  },
  duration(params) {
    return this.check(_isoDuration(ZodISODuration, params));
  }
});
function string2(params) {
  return _string(ZodString, params);
}
var ZodStringFormat = /* @__PURE__ */ $constructor("ZodStringFormat", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  _ZodString.init(inst, def);
});
var ZodISODateTime = /* @__PURE__ */ $constructor("ZodISODateTime", (inst, def) => {
  $ZodISODateTime.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodISODate = /* @__PURE__ */ $constructor("ZodISODate", (inst, def) => {
  $ZodISODate.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodISOTime = /* @__PURE__ */ $constructor("ZodISOTime", (inst, def) => {
  $ZodISOTime.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodISODuration = /* @__PURE__ */ $constructor("ZodISODuration", (inst, def) => {
  $ZodISODuration.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodEmail = /* @__PURE__ */ $constructor("ZodEmail", (inst, def) => {
  $ZodEmail.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodGUID = /* @__PURE__ */ $constructor("ZodGUID", (inst, def) => {
  $ZodGUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodUUID = /* @__PURE__ */ $constructor("ZodUUID", (inst, def) => {
  $ZodUUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodURL = /* @__PURE__ */ $constructor("ZodURL", (inst, def) => {
  $ZodURL.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodEmoji = /* @__PURE__ */ $constructor("ZodEmoji", (inst, def) => {
  $ZodEmoji.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodNanoID = /* @__PURE__ */ $constructor("ZodNanoID", (inst, def) => {
  $ZodNanoID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCUID = /* @__PURE__ */ $constructor("ZodCUID", (inst, def) => {
  $ZodCUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCUID2 = /* @__PURE__ */ $constructor("ZodCUID2", (inst, def) => {
  $ZodCUID2.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodULID = /* @__PURE__ */ $constructor("ZodULID", (inst, def) => {
  $ZodULID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodXID = /* @__PURE__ */ $constructor("ZodXID", (inst, def) => {
  $ZodXID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodKSUID = /* @__PURE__ */ $constructor("ZodKSUID", (inst, def) => {
  $ZodKSUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodIPv4 = /* @__PURE__ */ $constructor("ZodIPv4", (inst, def) => {
  $ZodIPv4.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodIPv6 = /* @__PURE__ */ $constructor("ZodIPv6", (inst, def) => {
  $ZodIPv6.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCIDRv4 = /* @__PURE__ */ $constructor("ZodCIDRv4", (inst, def) => {
  $ZodCIDRv4.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCIDRv6 = /* @__PURE__ */ $constructor("ZodCIDRv6", (inst, def) => {
  $ZodCIDRv6.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodBase64 = /* @__PURE__ */ $constructor("ZodBase64", (inst, def) => {
  $ZodBase64.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodBase64URL = /* @__PURE__ */ $constructor("ZodBase64URL", (inst, def) => {
  $ZodBase64URL.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodE164 = /* @__PURE__ */ $constructor("ZodE164", (inst, def) => {
  $ZodE164.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodJWT = /* @__PURE__ */ $constructor("ZodJWT", (inst, def) => {
  $ZodJWT.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodNumber = /* @__PURE__ */ $constructor(
  "ZodNumber",
  (inst, def) => {
    $ZodNumber.init(inst, def);
    ZodType.init(inst, def);
    inst._zod.processJSONSchema = (ctx, json, params) => numberProcessor(inst, ctx, json, params);
    inst.isFinite = true;
  },
  /* @__PURE__ */ util_exports.derived({
    minValue: (inst) => {
      const { minimum, exclusiveMinimum } = aggregateChecks(inst);
      return Math.max(minimum ?? Number.NEGATIVE_INFINITY, exclusiveMinimum ?? Number.NEGATIVE_INFINITY);
    },
    maxValue: (inst) => {
      const { maximum, exclusiveMaximum } = aggregateChecks(inst);
      return Math.min(maximum ?? Number.POSITIVE_INFINITY, exclusiveMaximum ?? Number.POSITIVE_INFINITY);
    },
    isInt: (inst) => {
      const { isInt, multipleOf } = aggregateChecks(inst);
      return !!isInt || !!multipleOf?.some(Number.isSafeInteger);
    },
    format: (inst) => aggregateChecks(inst).format ?? null
  }, {
    gt(value, params) {
      return this.check(_gt(value, params));
    },
    gte(value, params) {
      return this.check(_gte(value, params));
    },
    min(value, params) {
      return this.check(_gte(value, params));
    },
    lt(value, params) {
      return this.check(_lt(value, params));
    },
    lte(value, params) {
      return this.check(_lte(value, params));
    },
    max(value, params) {
      return this.check(_lte(value, params));
    },
    int(params) {
      return this.check(int(params));
    },
    safe(params) {
      return this.check(int(params));
    },
    positive(params) {
      return this.check(_gt(0, params));
    },
    nonnegative(params) {
      return this.check(_gte(0, params));
    },
    negative(params) {
      return this.check(_lt(0, params));
    },
    nonpositive(params) {
      return this.check(_lte(0, params));
    },
    multipleOf(value, params) {
      return this.check(_multipleOf(value, params));
    },
    step(value, params) {
      return this.check(_multipleOf(value, params));
    },
    finite() {
      return this;
    }
  })
);
function number2(params) {
  return _number(ZodNumber, params);
}
var ZodNumberFormat = /* @__PURE__ */ $constructor("ZodNumberFormat", (inst, def) => {
  $ZodNumberFormat.init(inst, def);
  ZodNumber.init(inst, def);
});
function int(params) {
  return _int(ZodNumberFormat, params);
}
var ZodUnknown = /* @__PURE__ */ $constructor("ZodUnknown", (inst, def) => {
  $ZodUnknown.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => unknownProcessor(inst, ctx, json, params);
});
function unknown() {
  return _unknown(ZodUnknown);
}
var ZodNever = /* @__PURE__ */ $constructor("ZodNever", (inst, def) => {
  $ZodNever.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => neverProcessor(inst, ctx, json, params);
});
function never(params) {
  return _never(ZodNever, params);
}
var ZodArray = /* @__PURE__ */ $constructor("ZodArray", (inst, def) => {
  _ensureDefaultMemoizer();
  $ZodArray.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => arrayProcessor(inst, ctx, json, params);
  inst.element = def.element;
}, {
  min(n, params) {
    return this.check(_minLength(n, params));
  },
  nonempty(params) {
    return this.check(_minLength(1, params));
  },
  max(n, params) {
    return this.check(_maxLength(n, params));
  },
  length(n, params) {
    return this.check(_length(n, params));
  },
  unwrap() {
    return this.element;
  }
});
function array(element, params) {
  return _array(ZodArray, element, params);
}
var ZodObject = /* @__PURE__ */ $constructor("ZodObject", (inst, def) => {
  _ensureDefaultMemoizer();
  $ZodObjectJIT.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => objectProcessor(inst, ctx, json, params);
  util_exports.installLazyProp(inst, "shape", (self) => self._zod.def.shape, false);
}, {
  keyof() {
    return _enum(Object.keys(this._zod.def.shape));
  },
  catchall(catchall) {
    return this.clone(util_exports.mergeDefs(this._zod.def, { catchall }));
  },
  passthrough() {
    return this.clone(util_exports.mergeDefs(this._zod.def, { catchall: unknown() }));
  },
  loose() {
    return this.clone(util_exports.mergeDefs(this._zod.def, { catchall: unknown() }));
  },
  strict() {
    return this.clone(util_exports.mergeDefs(this._zod.def, { catchall: never() }));
  },
  strip() {
    return this.clone(util_exports.mergeDefs(this._zod.def, { catchall: void 0 }));
  },
  extend(incoming) {
    return util_exports.extend(this, incoming);
  },
  safeExtend(incoming) {
    return util_exports.safeExtend(this, incoming);
  },
  merge(other) {
    return util_exports.merge(this, other);
  },
  pick(mask) {
    return util_exports.pick(this, mask);
  },
  omit(mask) {
    return util_exports.omit(this, mask);
  },
  partial(...args) {
    return util_exports.partial(ZodOptional, this, args[0]);
  },
  exactPartial(...args) {
    return util_exports.partial(ZodExactOptional, this, args[0], "exactPartial");
  },
  required(...args) {
    return util_exports.required(ZodNonOptional, this, args[0]);
  }
});
function object(shape, params) {
  const def = {
    type: "object",
    shape: shape ?? {},
    ...util_exports.normalizeParams(params)
  };
  return new ZodObject(def);
}
var ZodUnion = /* @__PURE__ */ $constructor("ZodUnion", (inst, def) => {
  $ZodUnion.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => unionProcessor(inst, ctx, json, params);
  inst.options = def.options;
});
function union(options, params) {
  return new ZodUnion({
    type: "union",
    options,
    ...util_exports.normalizeParams(params)
  });
}
var ZodDiscriminatedUnion = /* @__PURE__ */ $constructor("ZodDiscriminatedUnion", (inst, def) => {
  ZodUnion.init(inst, def);
  $ZodDiscriminatedUnion.init(inst, def);
});
function discriminatedUnion(discriminator, options, params) {
  return new ZodDiscriminatedUnion({
    type: "union",
    options,
    discriminator,
    ...util_exports.normalizeParams(params)
  });
}
var ZodIntersection = /* @__PURE__ */ $constructor("ZodIntersection", (inst, def) => {
  $ZodIntersection.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => intersectionProcessor(inst, ctx, json, params);
});
function intersection(left, right) {
  return new ZodIntersection({
    type: "intersection",
    left,
    right
  });
}
var ZodEnum = /* @__PURE__ */ $constructor("ZodEnum", (inst, def) => {
  $ZodEnum.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => enumProcessor(inst, ctx, json, params);
  inst.enum = def.entries;
  inst.options = [...inst._zod.values];
  const keys = new Set(Object.keys(def.entries));
  inst.extract = (values, params) => {
    const newEntries = {};
    for (const value of values) {
      if (keys.has(value)) {
        newEntries[value] = def.entries[value];
      } else
        throw new Error(`Key ${value} not found in enum`);
    }
    return new ZodEnum({
      ...def,
      checks: [],
      ...util_exports.normalizeParams(params),
      entries: newEntries
    });
  };
  inst.exclude = (values, params) => {
    const newEntries = { ...def.entries };
    for (const value of values) {
      if (keys.has(value)) {
        delete newEntries[value];
      } else
        throw new Error(`Key ${value} not found in enum`);
    }
    return new ZodEnum({
      ...def,
      checks: [],
      ...util_exports.normalizeParams(params),
      entries: newEntries
    });
  };
});
function _enum(values, params) {
  const entries = Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values;
  return new ZodEnum({
    type: "enum",
    entries,
    ...util_exports.normalizeParams(params)
  });
}
var ZodLiteral = /* @__PURE__ */ $constructor("ZodLiteral", (inst, def) => {
  $ZodLiteral.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => literalProcessor(inst, ctx, json, params);
  inst.values = new Set(def.values);
  Object.defineProperty(inst, "value", {
    get() {
      if (def.values.length > 1) {
        throw new Error("This schema contains multiple valid literal values. Use `.values` instead.");
      }
      return def.values[0];
    }
  });
});
function literal(value, params) {
  return new ZodLiteral({
    type: "literal",
    values: Array.isArray(value) ? value : [value],
    ...util_exports.normalizeParams(params)
  });
}
var ZodTransform = /* @__PURE__ */ $constructor("ZodTransform", (inst, def) => {
  _ensureDefaultMemoizer();
  $ZodTransform.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => transformProcessor(inst, ctx, json, params);
  inst._zod.parse = (payload, _ctx) => {
    if (_ctx.direction === "backward") {
      throw new $ZodEncodeError(inst.constructor.name);
    }
    payload.addIssue = (issue2) => {
      if (typeof issue2 === "string") {
        payload.issues.push(util_exports.issue(issue2, payload.value, def));
      } else {
        const _issue = issue2;
        if (_issue.fatal)
          _issue.continue = false;
        _issue.code ?? (_issue.code = "custom");
        if (!("input" in _issue))
          _issue.input = payload.value;
        _issue.inst ?? (_issue.inst = inst);
        payload.issues.push(util_exports.issue(_issue));
      }
    };
    const output = def.transform(payload.value, payload);
    if (output instanceof Promise) {
      return output.then((output2) => {
        payload.value = output2;
        return payload;
      });
    }
    payload.value = output;
    return payload;
  };
});
function transform(fn) {
  return new ZodTransform({
    type: "transform",
    transform: fn
  });
}
var ZodOptional = /* @__PURE__ */ $constructor("ZodOptional", (inst, def) => {
  $ZodOptional.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function optional(innerType) {
  return new ZodOptional({
    type: "optional",
    innerType
  });
}
var ZodExactOptional = /* @__PURE__ */ $constructor("ZodExactOptional", (inst, def) => {
  $ZodExactOptional.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function exactOptional(innerType) {
  return new ZodExactOptional({
    type: "optional",
    innerType
  });
}
var ZodNullable = /* @__PURE__ */ $constructor("ZodNullable", (inst, def) => {
  $ZodNullable.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => nullableProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function nullable(innerType) {
  return new ZodNullable({
    type: "nullable",
    innerType
  });
}
var ZodDefault = /* @__PURE__ */ $constructor("ZodDefault", (inst, def) => {
  $ZodDefault.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => defaultProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
  inst.removeDefault = inst.unwrap;
});
function _default(innerType, defaultValue) {
  return new ZodDefault({
    type: "default",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : util_exports.shallowClone(defaultValue);
    }
  });
}
var ZodPrefault = /* @__PURE__ */ $constructor("ZodPrefault", (inst, def) => {
  $ZodPrefault.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => prefaultProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function prefault(innerType, defaultValue) {
  return new ZodPrefault({
    type: "prefault",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : util_exports.shallowClone(defaultValue);
    }
  });
}
var ZodNonOptional = /* @__PURE__ */ $constructor("ZodNonOptional", (inst, def) => {
  $ZodNonOptional.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => nonoptionalProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function nonoptional(innerType, params) {
  return new ZodNonOptional({
    type: "nonoptional",
    innerType,
    ...util_exports.normalizeParams(params)
  });
}
var ZodCatch = /* @__PURE__ */ $constructor("ZodCatch", (inst, def) => {
  $ZodCatch.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => catchProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
  inst.removeCatch = inst.unwrap;
});
function _catch(innerType, catchValue) {
  return new ZodCatch({
    type: "catch",
    innerType,
    catchValue: typeof catchValue === "function" ? catchValue : util_exports.constantCatch(catchValue)
  });
}
var ZodPipe = /* @__PURE__ */ $constructor("ZodPipe", (inst, def) => {
  $ZodPipe.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => pipeProcessor(inst, ctx, json, params);
  inst.in = def.in;
  inst.out = def.out;
});
function pipe(in_, out) {
  return new ZodPipe({
    type: "pipe",
    in: in_,
    out
    // ...util.normalizeParams(params),
  });
}
var ZodReadonly = /* @__PURE__ */ $constructor("ZodReadonly", (inst, def) => {
  $ZodReadonly.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => readonlyProcessor(inst, ctx, json, params);
  inst.unwrap = () => inst._zod.def.innerType;
});
function readonly(innerType) {
  return new ZodReadonly({
    type: "readonly",
    innerType
  });
}
var ZodCustom = /* @__PURE__ */ $constructor("ZodCustom", (inst, def) => {
  $ZodCustom.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.processJSONSchema = (ctx, json, params) => customProcessor(inst, ctx, json, params);
});
function refine(fn, _params = {}) {
  return _refine(ZodCustom, fn, _params);
}
function superRefine(fn, params) {
  return _superRefine(fn, params);
}

// build/references/orca/src/shared/schema/lazy-zod-schema.ts
var lazyResolvers = /* @__PURE__ */ new WeakMap();
function lazyZodSchema(factory) {
  let materialized;
  let maskedInternals;
  const resolve = () => {
    if (materialized === void 0) {
      materialized = factory();
      const meta2 = globalRegistry.get(materialized);
      if (meta2 !== void 0) {
        globalRegistry.add(proxy, meta2);
      }
    }
    return materialized;
  };
  const internals = (schema) => {
    if (maskedInternals === void 0) {
      maskedInternals = new Proxy(schema._zod, {
        get(target, prop) {
          if (prop === "processJSONSchema") {
            return void 0;
          }
          return target[prop];
        },
        has(target, prop) {
          return prop === "processJSONSchema" ? false : Reflect.has(target, prop);
        }
      });
    }
    return maskedInternals;
  };
  const proxy = new Proxy(
    {},
    {
      get(_target, prop) {
        const schema = resolve();
        if (prop === "_zod") {
          return internals(schema);
        }
        const value = schema[prop];
        return typeof value === "function" ? value.bind(schema) : value;
      },
      has(_target, prop) {
        return Reflect.has(resolve(), prop);
      },
      ownKeys() {
        return Reflect.ownKeys(resolve());
      },
      getOwnPropertyDescriptor(_target, prop) {
        const descriptor = Reflect.getOwnPropertyDescriptor(resolve(), prop);
        return descriptor ? { ...descriptor, configurable: true } : void 0;
      },
      getPrototypeOf() {
        return Reflect.getPrototypeOf(resolve());
      }
    }
  );
  lazyResolvers.set(proxy, resolve);
  return proxy;
}

// build/references/orca/src/shared/connector-webhook-contract.ts
var WEBHOOK_HOOK_ID_PATTERN = /^wh_[A-Za-z0-9]{16}$/;
var WEBHOOK_CALL_ID_PATTERN = /^call_[A-Za-z0-9]{20}$/;
var ACTOR_ID_PREFIX = "webhook:";
function hookIdAfter(prefix, id) {
  const hookId = id.startsWith(prefix) ? id.slice(prefix.length) : "";
  return WEBHOOK_HOOK_ID_PATTERN.test(hookId) ? hookId : null;
}
function hookIdOfActor(actorId) {
  return hookIdAfter(ACTOR_ID_PREFIX, actorId);
}
var WebhookCallFields = lazyZodSchema(
  () => object({
    callId: string2().regex(WEBHOOK_CALL_ID_PATTERN),
    /** The hook's lifecycle generation at admission; this machine refuses one below its own. */
    epoch: number2().int().nonnegative(),
    // Always 1; sent for older Orca, unread here.
    hostGen: number2().int().nonnegative().optional(),
    sample: literal(true).optional()
  })
);
var WEBHOOK_NOTICE_CONDITIONS = ["refusal_burst", "cap_reached"];
var WebhookNotice = lazyZodSchema(
  () => object({
    kind: literal("webhook_notice"),
    hookId: string2().regex(WEBHOOK_HOOK_ID_PATTERN),
    botId: string2().min(1),
    condition: _enum(WEBHOOK_NOTICE_CONDITIONS),
    count: number2().int().nonnegative(),
    at: number2().int().nonnegative()
  })
);
var RunId = lazyZodSchema(() => string2().min(1).max(200));
var WebhookCallStartAnswer = lazyZodSchema(
  () => discriminatedUnion("started", [
    object({ started: literal(true), runId: RunId.optional() }),
    object({ started: literal(false), retryAt: number2() })
  ])
);
var WebhookCallStartConflict = lazyZodSchema(
  () => object({
    error: literal("started_for_another_run"),
    runId: RunId
  })
);
var WebhookCallStartSettled = lazyZodSchema(
  () => object({ error: literal("settled") })
);
var absent = lazyZodSchema(() => never().optional());
var WebhookTriggerEvent = lazyZodSchema(
  () => object({
    key: string2().regex(WEBHOOK_CALL_ID_PATTERN),
    actorId: string2().refine((id) => hookIdOfActor(id) !== null),
    subject: string2().min(1).optional(),
    occurredAt: number2().int().nonnegative(),
    webhook: WebhookCallFields,
    fromOwner: absent,
    onOwnerMessage: absent,
    pr: absent,
    actor: absent,
    place: absent,
    url: absent,
    text: absent
  }).refine(({ key, webhook }) => key === webhook.callId)
);

// build/references/orca/src/shared/native-chat/visuals/native-chat-visual-directive.ts
var NATIVE_CHAT_VISUAL_DIRECTIVE_MARKER = "::orca-visual{";
var NATIVE_CHAT_WEBHOOK_DIRECTIVE_MARKER = "::orca-webhook{";
var DIRECTIVE_MARKERS = [
  NATIVE_CHAT_VISUAL_DIRECTIVE_MARKER,
  NATIVE_CHAT_WEBHOOK_DIRECTIVE_MARKER
];
var NATIVE_CHAT_VISUAL_DIRECTIVE_MAX_LINE_LENGTH = 512;
var NATIVE_CHAT_VISUAL_FILE_MAX_LENGTH = 128;
var NATIVE_CHAT_VISUAL_TITLE_MAX_LENGTH = 120;
var NATIVE_CHAT_VISUAL_MAX_BYTES = 512 * 1024;
var FILE_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*\.html$/;
var WINDOWS_DEVICE_BASE_NAME = /^(?:con|prn|aux|nul|com[0-9\u00B9\u00B2\u00B3]|lpt[0-9\u00B9\u00B2\u00B3]|conin\$|conout\$)$/i;
var ATTRIBUTE_PATTERN = /^([a-z]+)="([^"]*)"/;
var LINE_SPACE = /^[ \t]*/;
function isNativeChatVisualFileName(name) {
  if (name.length === 0 || name.length > NATIVE_CHAT_VISUAL_FILE_MAX_LENGTH || !FILE_NAME_PATTERN.test(name) || name.includes("..")) {
    return false;
  }
  const baseName = name.slice(0, name.indexOf("."));
  return !WINDOWS_DEVICE_BASE_NAME.test(baseName);
}
function isPlainAttributeValue(value) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 32 || code === 127 || code === 92) {
      return false;
    }
  }
  return true;
}
function stripLineEnding(line) {
  if (line.endsWith("\r\n")) {
    return line.slice(0, -2);
  }
  return line.endsWith("\n") || line.endsWith("\r") ? line.slice(0, -1) : line;
}
function leadingSpaceCount(line) {
  let count = 0;
  while (line[count] === " ") {
    count += 1;
  }
  return count;
}
function parseAttributes(body) {
  const attributes = /* @__PURE__ */ new Map();
  let rest = body.replace(LINE_SPACE, "");
  while (rest.length > 0) {
    const match = ATTRIBUTE_PATTERN.exec(rest);
    if (!match) {
      return null;
    }
    const [whole, key, value] = match;
    if (attributes.has(key) || !isPlainAttributeValue(value)) {
      return null;
    }
    attributes.set(key, value);
    rest = rest.slice(whole.length);
    const separator = LINE_SPACE.exec(rest)?.[0] ?? "";
    if (rest.length > 0 && separator.length === 0) {
      return null;
    }
    rest = rest.slice(separator.length);
  }
  return attributes;
}
function directiveAttributes(rawLine, marker) {
  const line = stripLineEnding(rawLine);
  if (line.length > NATIVE_CHAT_VISUAL_DIRECTIVE_MAX_LINE_LENGTH || /[\r\n]/.test(line)) {
    return null;
  }
  const indent = leadingSpaceCount(line);
  if (indent > 3 || !line.startsWith(marker, indent)) {
    return null;
  }
  const trimmedEnd = line.replace(/[ \t]+$/, "");
  if (!trimmedEnd.endsWith("}")) {
    return null;
  }
  return parseAttributes(trimmedEnd.slice(indent + marker.length, -1));
}
function parseNativeChatVisualDirectiveLine(rawLine) {
  const attributes = directiveAttributes(rawLine, NATIVE_CHAT_VISUAL_DIRECTIVE_MARKER);
  const file = attributes?.get("file");
  if (!attributes || file === void 0 || !isNativeChatVisualFileName(file)) {
    return null;
  }
  const title = attributes.get("title")?.trim() ?? "";
  if (title.length > NATIVE_CHAT_VISUAL_TITLE_MAX_LENGTH) {
    return null;
  }
  return { file, title: title.length > 0 ? title : null };
}
function parseNativeChatWebhookDirectiveLine(rawLine) {
  const hookId = directiveAttributes(rawLine, NATIVE_CHAT_WEBHOOK_DIRECTIVE_MARKER)?.get("hook");
  return hookId !== void 0 && WEBHOOK_HOOK_ID_PATTERN.test(hookId) ? { hookId } : null;
}
function isDirectiveLine(line) {
  return parseNativeChatVisualDirectiveLine(line) !== null || parseNativeChatWebhookDirectiveLine(line) !== null;
}
var FENCE_OPEN = /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})/;
var FENCE_CLOSE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
function fenceStep(fence, bare) {
  if (fence) {
    const closer = FENCE_CLOSE.exec(bare)?.[1];
    const closes = closer !== void 0 && closer[0] === fence[0] && closer.length >= fence.length;
    return { fence: closes ? null : fence, code: true };
  }
  const opener = FENCE_OPEN.exec(bare)?.[1];
  return opener ? { fence: opener, code: true } : { fence: null, code: false };
}
function withoutNativeChatVisualDirectiveLines(text) {
  if (!DIRECTIVE_MARKERS.some((marker) => text.includes(marker))) {
    return text;
  }
  let fence = null;
  let skipBlank = false;
  const kept = [];
  for (const line of text.split("\n")) {
    const bare = line.replace(/\r$/, "");
    const blank = bare.trim().length === 0;
    if (skipBlank && blank) {
      skipBlank = false;
      continue;
    }
    skipBlank = false;
    const step = fenceStep(fence, bare);
    fence = step.fence;
    if (step.code) {
      kept.push(line);
      continue;
    }
    if (isDirectiveLine(line)) {
      const previous = kept.at(-1);
      skipBlank = previous === void 0 || previous.replace(/\r$/, "").trim().length === 0;
      continue;
    }
    kept.push(line);
  }
  return kept.join("\n").replace(/^(?:[ \t]*\r?\n)+/, "").replace(/(?:\r?\n[ \t]*)+$/, "").replace(/\r$/, "");
}

// build/references/orca/src/main/ai-vault/parsing/session-scanner-text-normalization.ts
var SESSION_TITLE_TEXT_LIMIT = 96;
var SESSION_PREVIEW_TEXT_LIMIT = 220;
var ELLIPSIS = "...";
var HIDDEN_BLOCK_CLOSE_SCAN_LIMIT = 256 * 1024;
var HIDDEN_BLOCK_OPEN_TAG_SCAN_LIMIT = 512;
var FIELD_BLANK_SCAN_LIMIT = 1024;
var AGENTS_INSTRUCTIONS_PREFIX = "# AGENTS.md instructions";
var XML_INSTRUCTIONS_PREFIX = "<INSTRUCTIONS>";
var HIDDEN_TEXT_BLOCKS = [
  { name: "system-reminder", closeTag: "</system-reminder>" },
  { name: "codex_internal_context", closeTag: "</codex_internal_context>" },
  { name: "goal_context", closeTag: "</goal_context>" },
  { name: "current_datetime", closeTag: "</current_datetime>" }
];
function normalizeTitleText(value) {
  return finalizeNormalizedText(normalizeStringText(value, SESSION_TITLE_TEXT_LIMIT));
}
function extractPreviewContentText(value, role) {
  return normalizeContentText(value, SESSION_PREVIEW_TEXT_LIMIT, role === "assistant");
}
function normalizePreviewText(value, role) {
  return finalizeNormalizedText(
    normalizeStringText(previewSource(value, role === "assistant"), SESSION_PREVIEW_TEXT_LIMIT)
  );
}
function previewSource(text, dropVisualLines) {
  return dropVisualLines ? withoutNativeChatVisualDirectiveLines(text) : text;
}
function normalizeContentText(value, limit, dropVisualLines = false) {
  if (typeof value === "string") {
    return finalizeNormalizedText(normalizeStringText(previewSource(value, dropVisualLines), limit));
  }
  if (!Array.isArray(value)) {
    return null;
  }
  const builder = createTextBuilder(limit);
  for (const item of value) {
    const text = contentItemText(item);
    if (text === null) {
      continue;
    }
    appendInterPartSpace(builder);
    appendNormalizedString(builder, previewSource(text, dropVisualLines));
    if (builder.truncated) {
      break;
    }
  }
  return finalizeNormalizedText(builder);
}
function normalizeStringText(value, limit) {
  const builder = createTextBuilder(limit);
  appendNormalizedString(builder, value);
  return builder;
}
function createTextBuilder(limit) {
  return { limit, text: "", pendingSpace: false, truncated: false };
}
function contentItemText(item) {
  if (typeof item === "string") {
    return item;
  }
  const record = objectRecord(item);
  if (!record) {
    return null;
  }
  return nonBlankString(record.text) ?? nonBlankString(record.content);
}
function nonBlankString(value) {
  if (typeof value !== "string") {
    return null;
  }
  return hasNonWhitespace(value, FIELD_BLANK_SCAN_LIMIT) ? value : null;
}
function hasNonWhitespace(value, maxScanLength) {
  const scanLimit = Math.min(value.length, maxScanLength);
  for (let index = 0; index < scanLimit; index += 1) {
    if (!isWhitespaceCode(value.charCodeAt(index))) {
      return true;
    }
  }
  return value.length > scanLimit;
}
function appendInterPartSpace(builder) {
  if (builder.text.length > 0) {
    builder.pendingSpace = true;
  }
}
function appendNormalizedString(builder, value, maxScanLength) {
  const scanEnd = maxScanLength == null ? value.length : Math.min(value.length, maxScanLength);
  let index = 0;
  while (index < scanEnd && !builder.truncated) {
    const hiddenBlockEnd = hiddenTextBlockEnd(value, index);
    if (hiddenBlockEnd !== null) {
      if (builder.text.length > 0) {
        builder.pendingSpace = true;
      }
      index = Math.min(hiddenBlockEnd, scanEnd);
      continue;
    }
    const code = value.charCodeAt(index);
    if (isWhitespaceCode(code)) {
      if (builder.text.length > 0) {
        builder.pendingSpace = true;
      }
      index += 1;
      continue;
    }
    if (builder.pendingSpace) {
      appendVisibleText(builder, " ");
      builder.pendingSpace = false;
      if (builder.truncated) {
        break;
      }
    }
    const charLength = codePointLength2(value, index);
    if (index + charLength > scanEnd) {
      break;
    }
    appendVisibleText(builder, value.slice(index, index + charLength));
    index += charLength;
  }
  if (!builder.truncated && scanEnd < value.length && builder.text.length > 0) {
    builder.truncated = true;
  }
}
function appendVisibleText(builder, value) {
  builder.text += value;
  builder.truncated = builder.text.length > builder.limit;
}
function hiddenTextBlockEnd(value, index) {
  if (value.charCodeAt(index) !== 60) {
    return null;
  }
  for (const block of HIDDEN_TEXT_BLOCKS) {
    const nameStart = index + 1;
    if (!startsWithIgnoreCase(value, block.name, nameStart)) {
      continue;
    }
    const afterName = nameStart + block.name.length;
    if (!isTagBoundary(value.charCodeAt(afterName))) {
      continue;
    }
    const openEnd = tagEndIndex(value, afterName);
    if (openEnd === null) {
      return value.length;
    }
    const closeStart = indexOfIgnoreCase(
      value,
      block.closeTag,
      openEnd + 1,
      openEnd + 1 + HIDDEN_BLOCK_CLOSE_SCAN_LIMIT
    );
    return closeStart === -1 ? value.length : closeStart + block.closeTag.length;
  }
  return null;
}
function tagEndIndex(value, fromIndex) {
  const scanEnd = Math.min(value.length, fromIndex + HIDDEN_BLOCK_OPEN_TAG_SCAN_LIMIT);
  for (let index = fromIndex; index < scanEnd; index += 1) {
    if (value.charCodeAt(index) === 62) {
      return index;
    }
  }
  return null;
}
function indexOfIgnoreCase(value, search, fromIndex, endIndex) {
  const lastStart = Math.min(value.length, endIndex, value.length - search.length + 1);
  for (let index = fromIndex; index < lastStart; index += 1) {
    if (startsWithIgnoreCase(value, search, index)) {
      return index;
    }
  }
  return -1;
}
function finalizeNormalizedText(builder) {
  if (!builder.text) {
    return null;
  }
  if (isSuppressedContextPrefix(builder.text)) {
    return null;
  }
  return builder.truncated ? truncateWithEllipsis(builder.text, builder.limit) : builder.text;
}
function isSuppressedContextPrefix(value) {
  return startsWithIgnoreCase(value, AGENTS_INSTRUCTIONS_PREFIX, 0) && isWordBoundary(value.charCodeAt(AGENTS_INSTRUCTIONS_PREFIX.length)) || startsWithIgnoreCase(value, XML_INSTRUCTIONS_PREFIX, 0);
}
function truncateWithEllipsis(value, limit) {
  return `${sliceAtCodeUnitLimit(value, Math.max(0, limit - ELLIPSIS.length))}${ELLIPSIS}`;
}
function objectRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function startsWithIgnoreCase(value, search, fromIndex) {
  if (fromIndex + search.length > value.length) {
    return false;
  }
  for (let index = 0; index < search.length; index += 1) {
    if (toLowerAscii(value.charCodeAt(fromIndex + index)) !== toLowerAscii(search.charCodeAt(index))) {
      return false;
    }
  }
  return true;
}
function toLowerAscii(code) {
  return code >= 65 && code <= 90 ? code + 32 : code;
}
function isTagBoundary(code) {
  return Number.isNaN(code) || code === 62 || isWhitespaceCode(code);
}
function isWordBoundary(code) {
  return Number.isNaN(code) || !isWordCode(code);
}
function isWordCode(code) {
  return code >= 48 && code <= 57 || code >= 65 && code <= 90 || code >= 97 && code <= 122 || code === 95;
}
function isWhitespaceCode(code) {
  return code === 32 || code >= 9 && code <= 13 || code === 160 || code === 5760 || code >= 8192 && code <= 8202 || code === 8232 || code === 8233 || code === 8239 || code === 8287 || code === 12288 || code === 65279;
}
function codePointLength2(value, index) {
  const code = value.charCodeAt(index);
  return isHighSurrogate2(code) && isLowSurrogate(value.charCodeAt(index + 1)) ? 2 : 1;
}
function isHighSurrogate2(code) {
  return code >= 55296 && code <= 56319;
}
function isLowSurrogate(code) {
  return code >= 56320 && code <= 57343;
}

// build/references/orca/src/shared/agent-hook-listener/providers/claude/transcripts/claude-tool-content.ts
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function hasText(value) {
  return typeof value === "string" && value.length > 0;
}
function isClaudeToolUseContent(value) {
  return isRecord(value) && (value.type === "tool_use" || hasText(value.id) && hasText(value.name) && "input" in value);
}
function isClaudeToolResultContent(value) {
  return isRecord(value) && (value.type === "tool_result" || hasText(value.tool_use_id));
}
function* claudeToolResultTextParts(content) {
  const parts = Array.isArray(content) ? content : [content];
  for (const part of parts) {
    if (typeof part === "string") {
      yield part;
    } else if (part !== void 0 && part !== null) {
      const text = isRecord(part) ? part.text ?? part.content : void 0;
      yield typeof text === "string" ? text : JSON.stringify(part);
    }
  }
}

// build/references/orca/src/main/ai-vault/transcripts/session-decoded-message.ts
var TEXT_BLOCK_TYPES = /* @__PURE__ */ new Set(["text", "input_text", "output_text"]);
var TOOL_INPUT_KEYS = ["command", "cmd", "file_path", "path", "pattern", "query", "description"];
function decodeToolCall(name, input) {
  const toolName = typeof name === "string" && name.trim() ? name.trim() : null;
  const inputRecord = asRecord(input);
  let argument = null;
  if (inputRecord) {
    for (const key of TOOL_INPUT_KEYS) {
      const value = inputRecord[key];
      if (typeof value === "string" && value.trim()) {
        argument = value;
        break;
      }
    }
  } else if (typeof input === "string" && input.trim()) {
    argument = input;
  }
  return { kind: "tool_call", name: toolName, argument };
}
function* toolResultParts(content) {
  if (typeof content === "string") {
    if (content) {
      yield content;
    }
    return;
  }
  if (!Array.isArray(content)) {
    return;
  }
  for (const item of content) {
    const text = typeof item === "string" ? item : asRecord(item)?.text;
    if (typeof text === "string" && text) {
      yield text;
    }
  }
}
function decodeSessionMessage(role, content, timestamp, options = {}) {
  const blocks = [];
  const values = Array.isArray(content) ? content : content != null ? [content] : [];
  for (const value of values) {
    if (typeof value === "string") {
      blocks.push({ kind: "text", text: value });
      continue;
    }
    const item = asRecord(value);
    if (!item) {
      continue;
    }
    const type = typeof item.type === "string" ? item.type.toLowerCase() : null;
    if (type === "tool_use" || isClaudeToolUseContent(item)) {
      if (options.includeTools !== false) {
        blocks.push(decodeToolCall(item.name, item.input));
      }
      continue;
    }
    if (type === "tool_result" || isClaudeToolResultContent(item)) {
      if (options.includeTools !== false) {
        const content2 = item.content;
        blocks.push({
          kind: "tool_result",
          textParts: {
            [Symbol.iterator]: () => type === "tool_result" ? toolResultParts(content2) : claudeToolResultTextParts(content2)
          }
        });
      }
      continue;
    }
    const reasoning = type === "thinking" || type === "reasoning";
    if (type !== null && !TEXT_BLOCK_TYPES.has(type) && !reasoning) {
      continue;
    }
    const text = typeof item.text === "string" ? item.text : type === "thinking" && item.redacted !== true && typeof item.thinking === "string" ? item.thinking : item.content;
    if (typeof text === "string" && text) {
      blocks.push({ kind: reasoning ? "reasoning" : "text", text });
    }
  }
  return { role, blocks, timestamp };
}

// build/references/orca/src/shared/text/owned-utf16-suffix.ts
var COPY_BLOCK_CODE_UNITS = 4 * 1024;
function copyUtf16SuffixToOwnedString(value, suffixCodeUnits) {
  const suffixLength = Math.max(0, Math.min(value.length, suffixCodeUnits));
  const start = value.length - suffixLength;
  const blocks = [];
  const codeUnits = [];
  codeUnits.length = Math.min(COPY_BLOCK_CODE_UNITS, suffixLength);
  for (let offset = start; offset < value.length; offset += COPY_BLOCK_CODE_UNITS) {
    const blockLength = Math.min(COPY_BLOCK_CODE_UNITS, value.length - offset);
    codeUnits.length = blockLength;
    for (let index = 0; index < blockLength; index += 1) {
      codeUnits[index] = value.charCodeAt(offset + index);
    }
    blocks.push(String.fromCharCode(...codeUnits));
  }
  return blocks.join("");
}

// build/references/orca/src/shared/text/own-retained-string.ts
var MIN_SLICED_STRING_LENGTH = 13;
var ROUND_TRIP_PROBE = "\uD800a\uDFFF\0\u6F22";
var copyString = null;
function detectBufferCopier() {
  const buffer = globalThis.Buffer;
  if (typeof buffer?.from !== "function") {
    return null;
  }
  try {
    if (buffer.from(ROUND_TRIP_PROBE, "utf16le").toString("utf16le") !== ROUND_TRIP_PROBE) {
      return null;
    }
  } catch {
    return null;
  }
  return (value) => buffer.from(value, "utf16le").toString("utf16le");
}
function resolveCopyString() {
  if (!copyString) {
    copyString = detectBufferCopier() ?? ((value) => copyUtf16SuffixToOwnedString(value, value.length));
  }
  return copyString;
}
function ownRetainedString(value) {
  if (value.length < MIN_SLICED_STRING_LENGTH) {
    return value;
  }
  return resolveCopyString()(value);
}

// build/references/orca/src/main/ai-vault/transcripts/session-transcript-message-content.ts
var TRANSCRIPT_MESSAGE_TEXT_LIMIT = 256 * 1024;
var TOOL_ARGUMENT_SCAN_LIMIT = 2e3;
function transcriptMessageRole(role) {
  return role === "user" || role === "assistant" || role === "tool" ? role : null;
}
function toolCallContent(name, input) {
  return toolCallTextFromDecoded(decodeToolCall(name, input));
}
function toolCallTextFromDecoded(call) {
  const { name, argument } = call;
  const bounded2 = argument ? sliceAtCodeUnitLimit(argument, TOOL_ARGUMENT_SCAN_LIMIT) : null;
  return {
    text: name && bounded2 ? `${name}: ${bounded2}` : name ?? bounded2,
    textTruncated: argument !== null && bounded2 !== null && bounded2.length < argument.length
  };
}
function toolResultText(textParts2) {
  const parts = [];
  let length = 0;
  let omitted = false;
  for (const text of textParts2) {
    if (length >= TRANSCRIPT_MESSAGE_TEXT_LIMIT) {
      omitted = true;
      break;
    }
    parts.push(text);
    length += text.length;
  }
  const joined = boundedJoinedText(parts);
  return { ...joined, textTruncated: omitted || joined.textTruncated };
}
function transcriptMessagesFromDecodedMessage(decoded) {
  const messages = [];
  const textRole = transcriptMessageRole(decoded.role);
  const textParts2 = [];
  for (const block of decoded.blocks) {
    if (block.kind === "tool_call") {
      pushMessage(messages, "tool", toolCallTextFromDecoded(block), decoded.timestamp);
    } else if (block.kind === "tool_result") {
      pushMessage(messages, "tool", toolResultText(block.textParts), decoded.timestamp);
    } else {
      textParts2.push(block.text);
    }
  }
  if (textRole && textParts2.length > 0) {
    const content = boundedJoinedText(textParts2);
    const message = content.text ? transcriptMessageFromText(textRole, content.text, decoded.timestamp, content.textTruncated) : null;
    if (message) {
      messages.unshift(message);
    }
  }
  return messages;
}
function boundedJoinedText(parts) {
  const length = parts.reduce((total, part) => total + part.length, 0) + Math.max(0, parts.length - 1);
  if (parts.length === 1) {
    const text2 = boundedText(parts[0]);
    return { text: text2, textTruncated: text2 !== null && text2.length < length };
  }
  const prefixes = [];
  let remaining = TRANSCRIPT_MESSAGE_TEXT_LIMIT + 1;
  for (const part of parts) {
    if (prefixes.length > 0) {
      remaining--;
    }
    const prefix = part.slice(0, remaining);
    prefixes.push(prefix);
    remaining -= prefix.length;
    if (remaining === 0) {
      break;
    }
  }
  const text = boundedText(prefixes.join("\n"));
  return { text, textTruncated: text !== null && text.length < length };
}
function pushMessage(messages, role, content, timestamp) {
  const message = content.text === null ? null : transcriptMessageFromText(role, content.text, timestamp, content.textTruncated);
  if (message) {
    messages.push(message);
  }
}
function transcriptMessageFromText(role, value, timestamp, textTruncated = false) {
  const text = boundedText(value);
  return text ? {
    role,
    text,
    timestamp,
    ...textTruncated || text.length < value.length ? { textTruncated: true } : {}
  } : null;
}
function boundedText(value) {
  const sliced = sliceAtCodeUnitLimit(value, TRANSCRIPT_MESSAGE_TEXT_LIMIT);
  if (!sliced.trim()) {
    return null;
  }
  return sliced.length === value.length ? sliced : ownRetainedString(sliced);
}

// build/references/orca/src/main/ai-vault/parsing/session-scanner-messages.ts
var SESSION_PREVIEW_MESSAGE_LIMIT = 5;
function addDecodedSessionMessage(accumulator, message, options) {
  const textParts2 = message.blocks.flatMap((block) => block.kind === "text" ? [block.text] : []);
  if (message.role === "user" && options?.seedFirstUserPrompt !== false && !accumulator.firstUserPrompt && shouldCaptureFullFirstUserPrompt()) {
    accumulator.firstUserPrompt = extractFullFirstUserPromptText(textParts2);
  }
  if (accumulator.messages.active) {
    for (const transcript of transcriptMessagesFromDecodedMessage(message)) {
      accumulator.messages.push(transcript);
    }
  }
  const previewParts = options?.previewScanLimit === void 0 ? textParts2 : boundedPreviewTextParts(textParts2, options.previewScanLimit);
  return addPreviewMessage(accumulator, {
    role: message.role,
    text: extractPreviewContentText(previewParts, message.role),
    timestamp: message.timestamp
  });
}
function boundedPreviewTextParts(parts, remaining) {
  const bounded2 = [];
  for (const part of parts) {
    if (remaining <= 0) {
      break;
    }
    bounded2.push(sliceAtCodeUnitLimit(part, remaining));
    remaining -= Math.min(part.length, remaining);
  }
  return bounded2;
}
function addPreviewMessage(accumulator, message) {
  const text = normalizePreviewText(message.text ?? "", message.role);
  if (!text) {
    return false;
  }
  accumulator.previewMessages.push({
    role: message.role,
    text,
    timestamp: timestampIso(message.timestamp)
  });
  if (accumulator.previewMessages.length > SESSION_PREVIEW_MESSAGE_LIMIT) {
    accumulator.previewMessages.shift();
    accumulator.previewMessagesTruncated = true;
  }
  return true;
}

// build/references/orca/src/main/ai-vault/scanners/opencode/sqlite/session-scanner-opencode-sqlite-rows.ts
function readPartDataRow(row) {
  return typeof row.part_data === "string" ? { part_data: row.part_data } : null;
}
function readSessionRow(row) {
  if (!row || typeof row.id !== "string") {
    return null;
  }
  const text = (value) => typeof value === "string" ? value : null;
  const count = (value) => typeof value === "number" ? value : 0;
  return {
    id: row.id,
    title: text(row.title),
    directory: text(row.directory),
    time_created: count(row.time_created),
    time_updated: count(row.time_updated),
    model_json: text(row.model_json),
    agent: text(row.agent),
    tokens_input: count(row.tokens_input),
    tokens_output: count(row.tokens_output),
    tokens_reasoning: count(row.tokens_reasoning),
    tokens_cache_read: count(row.tokens_cache_read),
    cost: count(row.cost),
    message_count: count(row.message_count)
  };
}

// build/references/orca/src/main/ai-vault/scanners/opencode/sqlite/session-scanner-opencode-sqlite-schema.ts
function canCountOpenCodeMessages(db) {
  return tableExists(db, "message") && columnExists(db, "message", "session_id") && columnExists(db, "message", "data");
}
function canReadOpenCodeMessageParts(db) {
  return canCountOpenCodeMessages(db) && columnExists(db, "message", "id") && columnExists(db, "message", "time_created") && tableExists(db, "part") && columnExists(db, "part", "message_id") && columnExists(db, "part", "time_created") && columnExists(db, "part", "data");
}

// build/references/orca/src/main/ai-vault/scanners/opencode/sqlite/session-scanner-opencode-sqlite.ts
var OPENCODE_SQLITE_PREVIEW_LIMIT = 5;
var OPENCODE_SQLITE_PREVIEW_MESSAGE_WINDOW = 100;
var FIRST_USER_PROMPT_PART_LIMIT = 512;
var OPENCODE_SQLITE_PREVIEW_TEXT_CHARS = 512 * 1024;
var MAX_JSON_ESCAPE_CHARS = 6;
function canReadOpenCodeSessions(db) {
  return tableExists(db, "session") && columnExists(db, "session", "time_created") && columnExists(db, "session", "time_updated");
}
function sessionColumnSelect(db, columnName) {
  return columnExists(db, "session", columnName) ? `s.${columnName}` : "NULL";
}
function sessionNumberColumnSelect(db, columnName) {
  return columnExists(db, "session", columnName) ? `s.${columnName}` : "0";
}
function buildSessionQuery(db, agent) {
  const messageCountSubquery = canCountOpenCodeMessages(db) ? `(SELECT COUNT(*) FROM message m
        WHERE m.session_id = s.id
          ${zcodeVisibleMessageFilter(agent)}
          AND json_extract(m.data, '$.role') IN ('user','assistant'))` : "0";
  return `SELECT s.id,
                 ${sessionColumnSelect(db, "title")} AS title,
                 ${sessionColumnSelect(db, "directory")} AS directory,
                 s.time_created,
                 s.time_updated,
                 ${sessionColumnSelect(db, "model")} AS model_json,
                 ${sessionColumnSelect(db, "agent")} AS agent,
                 ${sessionNumberColumnSelect(db, "tokens_input")} AS tokens_input,
                 ${sessionNumberColumnSelect(db, "tokens_output")} AS tokens_output,
                 ${sessionNumberColumnSelect(db, "tokens_reasoning")} AS tokens_reasoning,
                 ${sessionNumberColumnSelect(db, "tokens_cache_read")} AS tokens_cache_read,
                 ${sessionNumberColumnSelect(db, "cost")} AS cost,
                 ${messageCountSubquery} AS message_count
          FROM session s
          WHERE s.id = ?
          LIMIT 1`;
}
function extractModelId(modelJson) {
  if (!modelJson) {
    return null;
  }
  try {
    const parsed = JSON.parse(modelJson);
    const record = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    if (!record) {
      return null;
    }
    return typeof record.id === "string" && record.id.trim() || typeof record.modelID === "string" && record.modelID.trim() || null;
  } catch {
    return null;
  }
}
function mapPreviewRole(role) {
  if (role === "user" || role === "assistant" || role === "system" || role === "tool") {
    return role;
  }
  return "unknown";
}
function extractPartText(partData) {
  try {
    const parsed = JSON.parse(partData);
    const record = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    if (!record) {
      return null;
    }
    if (typeof record.text === "string") {
      return record.text;
    }
    return null;
  } catch {
    return null;
  }
}
function previewTextFromJson(json) {
  if (json === null) {
    return null;
  }
  for (let dropped = -1; dropped <= MAX_JSON_ESCAPE_CHARS; dropped++) {
    const candidate = dropped === -1 ? json : `${json.slice(0, json.length - dropped)}"`;
    try {
      const text = JSON.parse(candidate);
      return typeof text === "string" ? text : null;
    } catch {
    }
  }
  return null;
}
function readFirstUserPromptFromOpenCodeDb(db, sessionId, agent) {
  if (!canReadOpenCodeMessageParts(db)) {
    return null;
  }
  try {
    const rows = db.prepare(
      `SELECT p.data AS part_data
         FROM part p
         WHERE p.message_id = (
                 SELECT m.id
                 FROM message m
                 JOIN part fp ON fp.message_id = m.id
                 WHERE m.session_id = ?
                   ${zcodeVisibleMessageFilter(agent)}
                   AND json_extract(m.data, '$.role') = 'user'
                   AND json_extract(fp.data, '$.type') = 'text'
                 ORDER BY ${zcodeTranscriptOrder(db, agent, "message", "m", "ASC")}
                 LIMIT 1
               )
           AND json_extract(p.data, '$.type') = 'text'
         ORDER BY ${zcodeTranscriptOrder(db, agent, "part", "p", "ASC")}
         LIMIT ${FIRST_USER_PROMPT_PART_LIMIT}`
    ).all(sessionId).map(readPartDataRow).filter((row) => row !== null);
    const parts = [];
    for (const row of rows) {
      const text = extractPartText(row.part_data);
      if (text) {
        parts.push(text);
      }
    }
    if (parts.length === 0) {
      return null;
    }
    return normalizeFullFirstUserPromptText(parts.join("\n"));
  } catch {
    return null;
  }
}
function buildPreviewQuery(db, agent) {
  if (!canReadOpenCodeMessageParts(db)) {
    return null;
  }
  return `SELECT json_extract(m.data, '$.role') AS role,
                 CASE WHEN json_type(p.data, '$.text') = 'text'
                   THEN substr(json_quote(json_extract(p.data, '$.text')), 1, ${OPENCODE_SQLITE_PREVIEW_TEXT_CHARS})
                 END AS part_text_json,
                 p.time_created,
                 json_extract(m.data, '$.summary.title') AS summary_title,
                 json_extract(m.data, '$.summary.body') AS summary_body
          FROM (SELECT ${agent === "zcode" ? "m.rowid AS rowid, m.*" : "m.id, m.data"} FROM message m
                WHERE m.session_id = ?
                ${zcodeVisibleMessageFilter(agent)}
                ORDER BY ${zcodeTranscriptOrder(db, agent, "message", "m", "DESC")}
                LIMIT ${OPENCODE_SQLITE_PREVIEW_MESSAGE_WINDOW}) m
          JOIN part p ON p.message_id = m.id
          WHERE json_extract(m.data, '$.role') IN ('user','assistant')
            AND json_extract(p.data, '$.type') = 'text'
          ORDER BY ${agent === "zcode" ? `${zcodeTranscriptOrder(db, agent, "message", "m", "DESC")}, ${zcodeTranscriptOrder(db, agent, "part", "p", "DESC")}` : "p.time_created DESC"}
          LIMIT ?`;
}
async function parseOpenCodeSqliteSession(args) {
  return readOpenCodeDatabase({
    dbPath: args.dbPath,
    read: (db) => readOpenCodeSqliteSession({ db, ...args })
  });
}
function readOpenCodeSqliteSession(args) {
  const { db, dbPath, sessionId, platform } = args;
  if (!canReadOpenCodeSessions(db)) {
    return null;
  }
  const agent = args.agent ?? "opencode";
  const row = readSessionRow(db.prepare(buildSessionQuery(db, agent)).get(sessionId));
  if (!row || row.id !== sessionId) {
    return null;
  }
  const mtimeMs = typeof row.time_updated === "number" && row.time_updated > 0 ? row.time_updated : row.time_created;
  const accumulator = createAccumulator({
    agent: args.agent ?? "opencode",
    file: {
      path: dbPath,
      mtimeMs,
      modifiedAt: new Date(mtimeMs).toISOString()
    },
    sessionId
  });
  accumulator.title = normalizeTitleText(row.title ?? "");
  accumulator.cwd = row.directory;
  accumulator.model = extractModelId(row.model_json);
  accumulator.totalTokens = (row.tokens_input ?? 0) + (row.tokens_output ?? 0) + (row.tokens_reasoning ?? 0);
  accumulator.messageCount = row.message_count ?? 0;
  updateTimeline(accumulator, row.time_created);
  updateTimeline(accumulator, row.time_updated);
  const previewSql = buildPreviewQuery(db, agent);
  if (previewSql) {
    const probedRows = db.prepare(previewSql).all(sessionId, OPENCODE_SQLITE_PREVIEW_LIMIT + 1);
    if (probedRows.length > OPENCODE_SQLITE_PREVIEW_LIMIT) {
      accumulator.previewMessagesTruncated = true;
    }
    const previewRows = probedRows.slice(0, OPENCODE_SQLITE_PREVIEW_LIMIT);
    for (let i = previewRows.length - 1; i >= 0; i--) {
      const previewRow = previewRows[i];
      if (!previewRow) {
        continue;
      }
      const text = previewTextFromJson(previewRow.part_text_json);
      if (!text) {
        continue;
      }
      addPreviewMessage(accumulator, {
        role: mapPreviewRole(previewRow.role),
        text,
        timestamp: previewRow.time_created
      });
      if (previewRow.role === "user" && !accumulator.title) {
        accumulator.title = normalizeTitleText(previewRow.summary_title ?? "") || normalizeTitleText(previewRow.summary_body ?? "");
      }
    }
  }
  if (shouldCaptureFullFirstUserPrompt()) {
    accumulator.firstUserPrompt = readFirstUserPromptFromOpenCodeDb(db, sessionId, agent);
  }
  return finalizeSession(accumulator, platform);
}

// build/references/orca/src/main/ai-vault/scanners/opencode/session-scanner-opencode-tool-state.ts
function openCodeToolInput(input) {
  const record = asRecord(input);
  if (!record || typeof record.filePath !== "string" || typeof record.file_path === "string") {
    return input;
  }
  return { ...record, file_path: record.filePath };
}
function openCodeToolOutcome(state) {
  const error2 = state?.error;
  if (typeof error2 === "string" && error2.trim()) {
    return error2;
  }
  const output = state?.output;
  return typeof output === "string" && output.trim() ? output : null;
}

// build/references/orca/src/main/ai-vault/scanners/opencode/sqlite/session-scanner-opencode-sqlite-capture.ts
var OPENCODE_CAPTURE_PART_TYPES = "('text','reasoning','tool')";
function toCaptureRow(value) {
  const record = asRecord(value);
  if (!record) {
    return null;
  }
  const {
    message_id: messageId,
    role,
    part_type: partType,
    part_data: partData,
    message_time: messageTime
  } = record;
  if (typeof messageId !== "string" || typeof partType !== "string" || typeof partData !== "string" || typeof messageTime !== "number") {
    return null;
  }
  return {
    messageId,
    role: typeof role === "string" ? role : null,
    partType,
    partData,
    messageTimeMs: messageTime
  };
}
function toolPartText(partData) {
  const part = asRecord(parseJson(partData));
  if (!part) {
    return null;
  }
  const state = asRecord(part.state);
  const call = toolCallContent(part.tool, openCodeToolInput(state?.input));
  const lines = [call.text, openCodeToolOutcome(state)];
  const text = lines.filter((line) => line !== null).join("\n");
  return text.trim() ? { text, textTruncated: call.textTruncated } : null;
}
function parseJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
function captureRole(role) {
  return role === "user" || role === "assistant" ? role : null;
}
function buildCaptureQuery(db, agent) {
  return `SELECT m.id AS message_id,
                 json_extract(m.data, '$.role') AS role,
                 json_extract(p.data, '$.type') AS part_type,
                 p.data AS part_data,
                 m.time_created AS message_time
          FROM message m
          JOIN part p ON p.message_id = m.id
          WHERE m.session_id = ?
            ${zcodeVisibleMessageFilter(agent)}
            AND json_extract(m.data, '$.role') IN ('user','assistant')
            AND json_extract(p.data, '$.type') IN ${OPENCODE_CAPTURE_PART_TYPES}
          ORDER BY ${zcodeTranscriptOrder(db, agent, "message", "m", "ASC")},
                   ${zcodeTranscriptOrder(db, agent, "part", "p", "ASC")}
          LIMIT ?`;
}
function readOpenCodeSessionMessages(db, sessionId, agent = "opencode") {
  const agentName = agent === "zcode" ? "ZCode" : "OpenCode";
  if (!canReadOpenCodeMessageParts(db)) {
    throw new Error(
      `${agentName} session ${sessionId} uses an unreadable message-part schema; its transcript was not read.`
    );
  }
  const rows = db.prepare(buildCaptureQuery(db, agent)).all(sessionId, OPENCODE_CAPTURE_RECORD_LIMIT + 1);
  if (rows.length > OPENCODE_CAPTURE_RECORD_LIMIT) {
    throw new Error(
      `${agentName} session ${sessionId} holds more than ${OPENCODE_CAPTURE_RECORD_LIMIT} text parts; its transcript was not read.`
    );
  }
  const messages = [];
  let captured = 0;
  let openMessageId = null;
  let openWords = [];
  let openTools = [];
  let openRole = null;
  let openTimestamp = null;
  const keep = (message) => {
    captured += message.text.length;
    if (captured > OPENCODE_CAPTURE_TEXT_LIMIT) {
      throw new Error(
        `${agentName} session ${sessionId} decodes to more than ${OPENCODE_CAPTURE_TEXT_LIMIT} characters; its transcript was not read.`
      );
    }
    messages.push(message);
  };
  const flush = () => {
    const message = openRole && openWords.length > 0 ? transcriptMessageFromText(openRole, openWords.join("\n"), openTimestamp) : null;
    if (message) {
      keep(message);
    }
    for (const tool of openTools) {
      keep(tool);
    }
    openWords = [];
    openTools = [];
  };
  for (const value of rows) {
    const row = toCaptureRow(value);
    if (!row) {
      continue;
    }
    if (row.messageId !== openMessageId) {
      flush();
      openMessageId = row.messageId;
      openRole = captureRole(row.role);
      openTimestamp = timestampIso(row.messageTimeMs);
    }
    if (row.partType === "tool") {
      const content = toolPartText(row.partData);
      const message = content ? transcriptMessageFromText("tool", content.text, openTimestamp, content.textTruncated) : null;
      if (message) {
        openTools.push(message);
      }
      continue;
    }
    const text = extractPartText(row.partData);
    if (text) {
      openWords.push(text);
    }
  }
  flush();
  return messages;
}
async function captureOpenCodeSqliteSession(args) {
  return readOpenCodeDatabase({
    dbPath: args.dbPath,
    read: (db) => {
      const session = readOpenCodeSqliteSession({ db, ...args });
      return {
        session,
        messages: session ? readOpenCodeSessionMessages(db, args.sessionId, args.agent) : []
      };
    }
  });
}

// build/references/orca/src/shared/agent-session/lifecycle/provider-handles/opencode-sqlite-session-path.ts
var OPENCODE_SQLITE_PATH_SEPARATOR = "#";
function buildOpenCodeSqliteCandidatePath(dbPath, sessionId) {
  return `${dbPath}${OPENCODE_SQLITE_PATH_SEPARATOR}${sessionId}`;
}
function splitOpenCodeSqliteCandidate(candidatePath, agent = "opencode") {
  const separatorIndex = candidatePath.lastIndexOf(OPENCODE_SQLITE_PATH_SEPARATOR);
  if (separatorIndex <= 0 || separatorIndex === candidatePath.length - 1) {
    return null;
  }
  const dbPath = candidatePath.slice(0, separatorIndex);
  const sessionId = candidatePath.slice(separatorIndex + 1);
  const databaseName = dbPath.split(/[\\/]/).at(-1) ?? "";
  const validName = agent === "zcode" ? databaseName.toLowerCase() === "db.sqlite" : agent === "hermes" ? databaseName.toLowerCase() === "state.db" : /^opencode(?:-[A-Za-z0-9_.-]+)?\.db$/i.test(databaseName);
  return validName ? { dbPath, sessionId } : null;
}

// build/references/orca/src/shared/file-access/cross-platform-path.ts
var SLASH_CHAR_CODE2 = "/".charCodeAt(0);
function isWindowsAbsolutePathLike(value) {
  const c0 = value.charCodeAt(0);
  const c1 = value.charCodeAt(1);
  if (c0 === 47 || c0 === 92) {
    return c1 === c0;
  }
  const c2 = value.charCodeAt(2);
  return c1 === 58 && (c2 === 47 || c2 === 92) && (c0 >= 65 && c0 <= 90 || c0 >= 97 && c0 <= 122);
}
function normalizeRuntimePathSeparators(value) {
  const normalized = collapseRuntimePathSlashes(
    value.includes("\\") ? value.replace(/\\/g, "/") : value
  );
  if (value.startsWith("\\\\") || value.startsWith("//")) {
    return `//${normalized.replace(/^\/+/, "")}`;
  }
  return normalized;
}
function collapseRuntimePathSlashes(value) {
  return value.includes("//") ? value.replace(/\/+/g, "/") : value;
}
function normalizeRuntimePathForComparison(rawValue) {
  const value = rawValue.normalize("NFC");
  const isWindowsPath = isWindowsAbsolutePathLike(value);
  const normalized = trimRuntimePathTrailingSlash(
    isWindowsPath ? normalizeRuntimePathSeparators(value) : collapseRuntimePathSlashes(value)
  );
  if (!isWindowsPath) {
    return normalized;
  }
  if (normalized.charCodeAt(0) === SLASH_CHAR_CODE2 && normalized.charCodeAt(1) === SLASH_CHAR_CODE2) {
    const wslUnc = normalized.match(/^\/\/(?:wsl\.localhost|wsl\$)\/([^/]+)(\/[\s\S]*)?$/i);
    if (wslUnc) {
      return `//wsl/${wslUnc[1].toLowerCase()}${wslUnc[2] ?? ""}`;
    }
  }
  return normalized.toLowerCase();
}
function createNormalizedPathInsideOrEqualMatcher(rootPath) {
  const root = normalizeRuntimePathForComparison(rootPath);
  const rootWithBoundary = root === "/" || /^[a-z]:\/$/i.test(root) ? root : `${root.replace(/\/+$/, "")}/`;
  return (normalizedCandidate) => normalizedCandidate === root || normalizedCandidate.startsWith(rootWithBoundary);
}
function trimRuntimePathTrailingSlash(value) {
  if (!value.endsWith("/")) {
    return value;
  }
  if (value === "/" || /^[A-Za-z]:\/$/.test(value)) {
    return value;
  }
  return value.replace(/\/+$/, "");
}

// build/references/orca/src/shared/ai-vault/scanning/ai-vault-scope-cwd-match.ts
function sessionFileExecutionNamespace(filePath) {
  const wslPath2 = parseWslUncPath(filePath);
  return wslPath2 ? `wsl:${wslPath2.distro.toLowerCase()}` : "native";
}
function createAiVaultScopeCwdMatcher(scopePaths) {
  const matches = createNormalizedAiVaultScopeCwdMatcher(scopePaths);
  return (cwd, filePath) => cwd ? matches(normalizeRuntimePathForComparison(cwd), filePath) : false;
}
function createNormalizedAiVaultScopeCwdMatcher(scopePaths) {
  const matchers = scopePaths.map((scopePath) => {
    const direct = createNormalizedPathInsideOrEqualMatcher(scopePath);
    const wsl = parseWslUncPath(scopePath);
    const linux = wsl && createNormalizedPathInsideOrEqualMatcher(wsl.linuxPath);
    const mounted = wsl && /^\/mnt\/[A-Za-z](?:\/|$)/.test(wsl.linuxPath) ? createNormalizedPathInsideOrEqualMatcher(toWindowsWslPath(wsl.linuxPath, wsl.distro)) : null;
    return { direct, wsl, linux, mounted };
  });
  return (cwd, filePath) => {
    if (!cwd || matchers.length === 0) {
      return false;
    }
    const normalized = cwd;
    const namespace = filePath ? sessionFileExecutionNamespace(filePath) : "native";
    return matchers.some(({ direct, wsl, linux, mounted }) => {
      if (direct(normalized)) {
        return true;
      }
      if (!wsl || !cwd.startsWith("/") || cwd.startsWith("//")) {
        return false;
      }
      return mounted ? mounted(normalizeRuntimePathForComparison(toWindowsWslPath(cwd, wsl.distro))) : namespace === `wsl:${wsl.distro.toLowerCase()}` && Boolean(linux?.(normalized));
    });
  };
}

// build/references/orca/src/main/ai-vault/scanners/session-scanner-sqlite-scope-rows.ts
function scopedSessionRows(rows, scopePaths, limit, dbPath) {
  const inScope = createAiVaultScopeCwdMatcher(scopePaths);
  const matching = [];
  for (const row of rows) {
    if (!("directory" in row) || inScope(typeof row.directory === "string" ? row.directory : null, dbPath)) {
      matching.push(row);
      if (matching.length >= limit) {
        break;
      }
    }
  }
  return matching;
}

// build/references/orca/src/main/ai-vault/scanners/opencode/sqlite/session-scanner-opencode-sqlite-list.ts
function canReadOpenCodeSessions2(db) {
  return tableExists(db, "session") && columnExists(db, "session", "time_created") && columnExists(db, "session", "time_updated");
}
function buildSessionListQuery(db, limited, scoped) {
  const parentIdPredicate = columnExists(db, "session", "parent_id") ? "AND parent_id IS NULL" : "";
  const archivedPredicate = columnExists(db, "session", "time_archived") ? "AND time_archived IS NULL" : "";
  const directory = scoped && columnExists(db, "session", "directory") ? ", directory" : "";
  return `SELECT id, time_created, time_updated${directory}
          FROM session
          WHERE 1=1 ${parentIdPredicate} ${archivedPredicate}
          ORDER BY CASE WHEN time_updated > 0 THEN time_updated ELSE time_created END DESC
          ${limited ? "LIMIT ?" : ""}`;
}
function readSessionRows(db, limit, scopePaths, dbPath) {
  if (!canReadOpenCodeSessions2(db)) {
    return [];
  }
  const scoped = scopePaths !== void 0 && scopePaths.length > 0;
  const limited = Number.isFinite(limit) && !scoped;
  const statement = db.prepare(buildSessionListQuery(db, limited, scoped));
  const rows = limited ? statement.all(limit) : scoped ? statement.iterate() : statement.all();
  return scoped && scopePaths ? scopedSessionRows(rows, scopePaths, limit, dbPath) : Array.from(rows);
}
function rowToCandidate(row, dbPath, agent) {
  const mtimeMs = typeof row.time_updated === "number" && row.time_updated > 0 ? row.time_updated : row.time_created;
  return {
    agent,
    file: {
      path: buildOpenCodeSqliteCandidatePath(dbPath, row.id),
      mtimeMs,
      modifiedAt: new Date(mtimeMs).toISOString()
    },
    codexHome: null
  };
}
function dedupeAndSortSqliteCandidates(candidates, agent) {
  const candidatesBySessionId = /* @__PURE__ */ new Map();
  for (const candidate of candidates) {
    const parsed = splitOpenCodeSqliteCandidate(candidate.file.path, agent);
    if (!parsed) {
      continue;
    }
    const previous = candidatesBySessionId.get(parsed.sessionId);
    if (!previous || candidate.file.mtimeMs > previous.file.mtimeMs) {
      candidatesBySessionId.set(parsed.sessionId, candidate);
    }
  }
  return [...candidatesBySessionId.values()].sort((left, right) => {
    return right.file.mtimeMs - left.file.mtimeMs;
  });
}
async function listOpenCodeSqliteSessions(args) {
  const candidates = [];
  const agent = args.agent ?? "opencode";
  for (const dbPath of args.dbPaths) {
    try {
      const rows = readOpenCodeDatabase({
        dbPath,
        read: (db) => readSessionRows(db, args.limit, args.scopePaths, dbPath)
      });
      for (const row of rows) {
        candidates.push(rowToCandidate(row, dbPath, agent));
      }
    } catch (err) {
      args.issues.push(openCodeDatabaseScanIssue(dbPath, err, agent));
    }
  }
  return dedupeAndSortSqliteCandidates(candidates, agent);
}

// build/references/orca/src/main/ai-vault/scanners/opencode2/session-scanner-opencode2-sqlite-list.ts
var OPENCODE2_SESSION_TABLE = "session_v2";
function openReadonlyDatabase(dbPath) {
  const db = new sync_database_default(dbPath, { readonly: true, fileMustExist: true });
  db.pragma("query_only = ON");
  return db;
}
function canReadOpenCode2Sessions(db) {
  return tableExists(db, OPENCODE2_SESSION_TABLE) && columnExists(db, OPENCODE2_SESSION_TABLE, "time_created") && columnExists(db, OPENCODE2_SESSION_TABLE, "time_updated");
}
function buildSessionListQuery2(db, limited, scoped) {
  const parentIdPredicate = columnExists(db, OPENCODE2_SESSION_TABLE, "parent_id") ? "AND parent_id IS NULL" : "";
  const archivedPredicate = columnExists(db, OPENCODE2_SESSION_TABLE, "time_archived") ? "AND time_archived IS NULL" : "";
  const directory = scoped && columnExists(db, OPENCODE2_SESSION_TABLE, "directory") ? ", directory" : "";
  return `SELECT id, time_created, time_updated${directory}
          FROM ${OPENCODE2_SESSION_TABLE}
          WHERE 1=1 ${parentIdPredicate} ${archivedPredicate}
          ORDER BY CASE WHEN time_updated > 0 THEN time_updated ELSE time_created END DESC
          ${limited ? "LIMIT ?" : ""}`;
}
function rowToCandidate2(row, dbPath) {
  const mtimeMs = typeof row.time_updated === "number" && row.time_updated > 0 ? row.time_updated : row.time_created;
  return {
    agent: "opencode2",
    file: {
      path: buildOpenCodeSqliteCandidatePath(dbPath, row.id),
      mtimeMs,
      modifiedAt: new Date(mtimeMs).toISOString()
    },
    codexHome: null
  };
}
function dedupeAndSortCandidates(candidates) {
  const candidatesBySessionId = /* @__PURE__ */ new Map();
  for (const candidate of candidates) {
    const parsed = splitOpenCodeSqliteCandidate(candidate.file.path);
    if (!parsed) {
      continue;
    }
    const previous = candidatesBySessionId.get(parsed.sessionId);
    if (!previous || candidate.file.mtimeMs > previous.file.mtimeMs) {
      candidatesBySessionId.set(parsed.sessionId, candidate);
    }
  }
  return [...candidatesBySessionId.values()].sort((left, right) => {
    return right.file.mtimeMs - left.file.mtimeMs;
  });
}
async function listOpenCode2SqliteSessions(args) {
  const candidates = [];
  const scoped = args.scopePaths !== void 0 && args.scopePaths.length > 0;
  for (const dbPath of args.dbPaths) {
    let db = null;
    try {
      db = openReadonlyDatabase(dbPath);
      if (!canReadOpenCode2Sessions(db)) {
        continue;
      }
      const limited = Number.isFinite(args.limit) && !scoped;
      const statement = db.prepare(buildSessionListQuery2(db, limited, scoped));
      const listed = limited ? statement.all(args.limit) : scoped ? statement.iterate() : statement.all();
      const rows = scoped && args.scopePaths ? scopedSessionRows(listed, args.scopePaths, args.limit, dbPath) : listed;
      for (const row of rows) {
        candidates.push(rowToCandidate2(row, dbPath));
      }
    } catch (err) {
      args.issues.push({
        agent: "opencode2",
        path: dbPath,
        message: errorMessage(err)
      });
    } finally {
      db?.close();
    }
  }
  return dedupeAndSortCandidates(candidates);
}

// build/references/orca/src/main/ai-vault/scanners/opencode2/session-scanner-opencode2-message.ts
function extractOpenCode2MessageText(data) {
  const record = parseJsonObject(data);
  if (typeof record?.text === "string") {
    return record.text;
  }
  if (Array.isArray(record?.text)) {
    return record.text.filter((part) => typeof part === "string").join("\n") || null;
  }
  if (!Array.isArray(record?.content)) {
    return null;
  }
  return record.content.flatMap((value) => {
    const item = asRecord(value);
    return item?.type === "text" && typeof item.text === "string" ? [item.text] : [];
  }).join("\n") || null;
}
function decodeOpenCode2Message(data, role, timestamp, options = {}) {
  const record = parseJsonObject(data);
  const content = Array.isArray(record?.content) ? record.content.flatMap((value) => {
    const item = asRecord(value);
    if (item?.type !== "tool") {
      return [value];
    }
    if (options.includeTools === false) {
      return [];
    }
    const state = asRecord(item.state);
    return [
      { type: "tool_use", name: item.name, input: state?.input },
      { type: "tool_result", content: state?.content }
    ];
  }) : record?.text;
  return decodeSessionMessage(role, content, timestamp, options);
}
function parseOpenCode2MessageRow(value) {
  const row = asRecord(value);
  if (typeof row?.id !== "string" || typeof row.data !== "string" || typeof row.type !== "string" || typeof row.time_created !== "number") {
    throw new Error("OpenCode 2 transcript contains an invalid message");
  }
  return { id: row.id, data: row.data, type: row.type, time_created: row.time_created };
}

// build/references/orca/src/main/ai-vault/scanners/opencode2/session-scanner-opencode2-sqlite.ts
var OPENCODE2_SESSION_TABLE2 = "session_v2";
var OPENCODE2_MESSAGE_TABLE = "session_message";
var OPENCODE2_PREVIEW_LIMIT = 5;
var OPENCODE2_PREVIEW_MESSAGE_WINDOW = 100;
var CAPTURE_PART_BATCH = 100;
function openReadonlyDatabase2(dbPath) {
  const db = new sync_database_default(dbPath, { readonly: true, fileMustExist: true });
  db.pragma("query_only = ON");
  return db;
}
function canReadOpenCode2Sessions2(db) {
  return tableExists(db, OPENCODE2_SESSION_TABLE2) && columnExists(db, OPENCODE2_SESSION_TABLE2, "time_created") && columnExists(db, OPENCODE2_SESSION_TABLE2, "time_updated");
}
function sessionColumnSelect2(db, columnName) {
  return columnExists(db, OPENCODE2_SESSION_TABLE2, columnName) ? `s.${columnName}` : "NULL";
}
function sessionNumberColumnSelect2(db, columnName) {
  return columnExists(db, OPENCODE2_SESSION_TABLE2, columnName) ? `s.${columnName}` : "0";
}
function canCountOpenCode2Messages(db) {
  return tableExists(db, OPENCODE2_MESSAGE_TABLE) && columnExists(db, OPENCODE2_MESSAGE_TABLE, "session_id") && columnExists(db, OPENCODE2_MESSAGE_TABLE, "type");
}
function buildSessionQuery2(db) {
  const messageCountSubquery = canCountOpenCode2Messages(db) ? `(SELECT COUNT(*) FROM ${OPENCODE2_MESSAGE_TABLE} m
        WHERE m.session_id = s.id
          AND m.type IN ('user','assistant'))` : "0";
  return `SELECT s.id,
                 ${sessionColumnSelect2(db, "title")} AS title,
                 ${sessionColumnSelect2(db, "directory")} AS directory,
                 ${sessionColumnSelect2(db, "agent")} AS agent,
                 ${sessionColumnSelect2(db, "model")} AS model,
                 ${sessionNumberColumnSelect2(db, "tokens_input")} AS tokens_input,
                 ${sessionNumberColumnSelect2(db, "tokens_output")} AS tokens_output,
                 ${sessionNumberColumnSelect2(db, "tokens_reasoning")} AS tokens_reasoning,
                 ${sessionNumberColumnSelect2(db, "tokens_cache_read")} AS tokens_cache_read,
                 ${sessionNumberColumnSelect2(db, "cost")} AS cost,
                 ${messageCountSubquery} AS message_count,
                 s.time_created,
                 s.time_updated
          FROM ${OPENCODE2_SESSION_TABLE2} s
          WHERE s.id = ?
          LIMIT 1`;
}
function extractModelId2(modelText) {
  if (!modelText) {
    return null;
  }
  const trimmed = modelText.trim();
  if (!trimmed) {
    return null;
  }
  if (!trimmed.startsWith("{")) {
    return trimmed;
  }
  try {
    const record = asRecord(JSON.parse(trimmed));
    if (typeof record?.id === "string" && record.id.trim()) {
      return record.id;
    }
    if (typeof record?.modelID === "string" && record.modelID.trim()) {
      return record.modelID;
    }
  } catch {
    return null;
  }
  return null;
}
function mapPreviewRole2(type) {
  if (type === "user" || type === "assistant" || type === "system" || type === "tool") {
    return type;
  }
  return "unknown";
}
function readFirstUserPromptFromDb(db, sessionId) {
  if (!canReadOpenCode2Messages(db)) {
    return null;
  }
  try {
    const rows = db.prepare(
      `SELECT data FROM ${OPENCODE2_MESSAGE_TABLE}
         WHERE session_id = ?
           AND type = 'user'
         ORDER BY time_created ASC, seq ASC
         LIMIT 1`
    ).all(sessionId);
    const text = rows[0] ? extractOpenCode2MessageText(rows[0].data) : null;
    return text ? normalizeFullFirstUserPromptText(text) : null;
  } catch {
    return null;
  }
}
function buildPreviewQuery2(db) {
  if (!canReadOpenCode2Messages(db)) {
    return null;
  }
  return `SELECT id, type, data, time_created
          FROM (SELECT id, type, data, time_created, seq FROM ${OPENCODE2_MESSAGE_TABLE}
                WHERE session_id = ?
                  AND type IN ('user','assistant')
                ORDER BY time_created DESC, seq DESC
                LIMIT ${OPENCODE2_PREVIEW_MESSAGE_WINDOW})
          ORDER BY time_created DESC, seq DESC
          LIMIT ?`;
}
function canReadOpenCode2Messages(db) {
  return canCountOpenCode2Messages(db) && ["id", "data", "time_created", "seq"].every(
    (column) => columnExists(db, OPENCODE2_MESSAGE_TABLE, column)
  );
}
function* readCaptureRows(db, sessionId) {
  if (!canReadOpenCode2Messages(db)) {
    throw new Error("OpenCode 2 transcript schema is unreadable");
  }
  const rows = db.prepare(`SELECT id, type, time_created,
    CASE WHEN length(CAST(data AS BLOB)) <= ${OPENCODE_TRANSCRIPT_MAX_ROW_BYTES} THEN data ELSE NULL END AS data
    FROM session_message WHERE session_id = ? AND type IN ('user','assistant','tool') ORDER BY time_created, seq`).iterate(sessionId);
  let count = 0;
  let batch = [];
  for (const value of rows) {
    if (++count > OPENCODE_CAPTURE_RECORD_LIMIT) {
      throw new Error("OpenCode 2 transcript exceeds capture limits; no partial read was published");
    }
    if (asRecord(value)?.data !== null) {
      batch.push(parseOpenCode2MessageRow(value));
    }
    if (batch.length === CAPTURE_PART_BATCH) {
      yield* withCappedSessionParts(db, sessionId, batch);
      batch = [];
    }
  }
  yield* withCappedSessionParts(db, sessionId, batch);
}
function withCappedSessionParts(db, sessionId, batch) {
  return withOpenCode2SessionParts(db, sessionId, batch, OPENCODE_TRANSCRIPT_MAX_ROW_BYTES).filter(
    (row) => typeof row.data === "string"
  );
}
async function parseOpenCode2SqliteSession(args) {
  const { dbPath, sessionId, platform } = args;
  let db = null;
  try {
    db = openReadonlyDatabase2(dbPath);
    if (!canReadOpenCode2Sessions2(db)) {
      return null;
    }
    const row = db.prepare(buildSessionQuery2(db)).get(sessionId);
    if (!row || row.id !== sessionId) {
      return null;
    }
    const mtimeMs = typeof row.time_updated === "number" && row.time_updated > 0 ? row.time_updated : row.time_created;
    const accumulator = createAccumulator({
      agent: "opencode2",
      file: {
        path: dbPath,
        mtimeMs,
        modifiedAt: new Date(mtimeMs).toISOString()
      },
      sessionId,
      messages: args.messages
    });
    accumulator.title = normalizeTitleText(row.title ?? "");
    accumulator.cwd = row.directory;
    accumulator.model = extractModelId2(row.model);
    accumulator.totalTokens = (row.tokens_input ?? 0) + (row.tokens_output ?? 0) + (row.tokens_reasoning ?? 0);
    accumulator.messageCount = row.message_count ?? 0;
    updateTimeline(accumulator, row.time_created);
    updateTimeline(accumulator, row.time_updated);
    const previewSql = buildPreviewQuery2(db);
    if (args.messages?.active || previewSql) {
      const probedRows = previewSql && !args.messages?.active ? withOpenCode2SessionParts(
        db,
        sessionId,
        db.prepare(previewSql).all(sessionId, OPENCODE2_PREVIEW_LIMIT + 1).map(parseOpenCode2MessageRow)
      ) : [];
      if (probedRows.length > OPENCODE2_PREVIEW_LIMIT) {
        accumulator.previewMessagesTruncated = true;
      }
      const previewRows = args.messages?.active ? readCaptureRows(db, sessionId) : probedRows.slice(0, OPENCODE2_PREVIEW_LIMIT).toReversed();
      for (const previewRow of previewRows) {
        const role = mapPreviewRole2(previewRow.type);
        addDecodedSessionMessage(
          accumulator,
          decodeOpenCode2Message(previewRow.data, role, timestampIso(previewRow.time_created), {
            includeTools: accumulator.messages.active
          }),
          { seedFirstUserPrompt: false }
        );
      }
    }
    if (shouldCaptureFullFirstUserPrompt()) {
      accumulator.firstUserPrompt = readFirstUserPromptFromDb(db, sessionId);
    }
    return finalizeSession(accumulator, platform);
  } finally {
    db?.close();
  }
}
async function captureOpenCode2SqliteSession(args) {
  const { result, messages } = captureWithTextBudget(
    "OpenCode 2",
    (sink) => parseOpenCode2SqliteSession({ ...args, messages: sink })
  );
  return { session: await result, messages };
}

// build/references/orca/src/main/ai-vault/scanners/hermes/hermes-state-db-schema.ts
var SESSION_COLUMNS = [
  "id",
  "parent_session_id",
  "started_at",
  "source",
  "session_key",
  "model",
  "model_config",
  "cwd",
  "title",
  "ended_at",
  "end_reason",
  "last_activity_at",
  "hidden",
  "archived",
  "transcript_revision"
];
function tableColumns(db, table) {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all();
  return new Set(rows.flatMap((row) => typeof row.name === "string" ? [row.name] : []));
}
var schemaCache = /* @__PURE__ */ new Map();
function readHermesSchema(db, dbPath) {
  const version2 = db.prepare("PRAGMA schema_version").get().schema_version;
  const cached2 = schemaCache.get(dbPath);
  if (cached2?.version === version2) {
    return cached2.schema;
  }
  const schema = probeHermesSchema(db);
  schemaCache.delete(dbPath);
  schemaCache.set(dbPath, { version: version2, schema });
  if (schemaCache.size > 32) {
    schemaCache.delete(schemaCache.keys().next().value);
  }
  return schema;
}
function probeHermesSchema(db) {
  const sessions = tableColumns(db, "sessions");
  const messages = tableColumns(db, "messages");
  const required2 = ["id", "parent_session_id", "started_at"].every((column) => sessions.has(column)) && ["id", "session_id", "role", "content", "timestamp"].every((column) => messages.has(column));
  if (!required2) {
    return null;
  }
  const indexes = db.prepare("PRAGMA index_list(messages)").all();
  return {
    sessions,
    messages,
    messageIndexes: new Set(
      indexes.flatMap((index) => typeof index.name === "string" ? [index.name] : [])
    ),
    hasStateMeta: tableExists(db, "state_meta")
  };
}
function sessionSelect(schema) {
  return SESSION_COLUMNS.map(
    (column) => schema.sessions.has(column) ? column : `NULL AS ${column}`
  ).join(", ");
}

// build/references/orca/src/main/ai-vault/scanners/hermes/hermes-state-db-conversations.ts
var RESET_END_REASONS = /* @__PURE__ */ new Set([
  "session_reset",
  "session_switch",
  "idle",
  "daily",
  "suspended",
  "resume_pending_expired"
]);
var LOCAL_POLICY_PREFIX = "gateway.local_policy.v1:";
function markersOf(row) {
  const config2 = row.model_config ? parseJsonObject(row.model_config) : null;
  const present = (key) => config2?.[key] !== void 0 && config2[key] !== null;
  return {
    branchedFrom: present("_branched_from"),
    resetFrom: present("_reset_from"),
    delegateFrom: present("_delegate_from")
  };
}
function isResetChild(row, markers, parent) {
  return markers.resetFrom || parent !== void 0 && RESET_END_REASONS.has(parent.end_reason ?? "") && Boolean(row.session_key) && row.session_key === parent.session_key;
}
function isBranchChild(row, markers, parent) {
  return markers.branchedFrom || parent !== void 0 && parent.end_reason === "branched" && parent.ended_at !== null && row.started_at >= parent.ended_at;
}
function isContinuation(child, parent) {
  const markers = markersOf(child);
  return parent.end_reason === "compression" && !markers.branchedFrom && !markers.delegateFrom && !isResetChild(child, markers, parent) && child.source !== "tool";
}
function continuationRank(row) {
  return row.end_reason === "compression" ? 0 : row.ended_at === null ? 1 : 2;
}
function compareContinuations(left, right) {
  const activity = (row) => Math.max(row.last_activity_at ?? 0, row.started_at);
  return continuationRank(left) - continuationRank(right) || activity(right) - activity(left) || right.started_at - left.started_at || (right.id > left.id ? 1 : right.id < left.id ? -1 : 0);
}
function compressionChain(root, childrenOf) {
  const chain = [root];
  const seen = /* @__PURE__ */ new Set([root.id]);
  let row = root;
  while (row?.end_reason === "compression") {
    const parent = row;
    row = childrenOf(parent).filter((child) => isContinuation(child, parent)).toSorted(compareContinuations)[0] ?? null;
    if (!row || seen.has(row.id)) {
      break;
    }
    seen.add(row.id);
    chain.push(row);
  }
  return chain;
}
function parseReceipt(value) {
  const receipt = typeof value === "string" ? parseJsonObject(value) : null;
  const owner = receipt?.session_id;
  const lineage = receipt?.lineage;
  if (typeof owner !== "string" || !Array.isArray(lineage)) {
    return null;
  }
  const ids = lineage.filter((id) => typeof id === "string");
  return ids.length === lineage.length ? { owner, lineage: ids } : null;
}
function resetSegmentStarts(lineage, endReason) {
  return lineage.filter(
    (_, index) => index === 0 || endReason(lineage[index - 1]) === "session_reset"
  );
}
function readLocalLineages(db, schema, source) {
  const owners = /* @__PURE__ */ new Map();
  const superseded = /* @__PURE__ */ new Set();
  if (!schema.hasStateMeta) {
    return { owners, superseded };
  }
  const receipts = db.prepare("SELECT value FROM state_meta WHERE key GLOB ?").all(`${LOCAL_POLICY_PREFIX}*`);
  for (const receipt of receipts.map(({ value }) => parseReceipt(value))) {
    if (!receipt) {
      continue;
    }
    for (const id of receipt.lineage) {
      owners.set(id, receipt.owner);
    }
    const starts = resetSegmentStarts(receipt.lineage, (id) => source.row(id)?.end_reason);
    for (const start of starts.slice(0, -1)) {
      superseded.add(start);
    }
  }
  return { owners, superseded };
}
function listHermesConversations(db, schema, recent) {
  const select = sessionSelect(schema);
  let starts;
  let source;
  if (recent === void 0 || !schema.sessions.has("last_activity_at")) {
    starts = db.prepare(`SELECT ${select} FROM sessions`).all();
    const rows = new Map(starts.map((row) => [row.id, row]));
    const children = Map.groupBy(
      starts.filter((row) => row.parent_session_id),
      (row) => row.parent_session_id
    );
    source = { row: (id) => rows.get(id), children: (row) => children.get(row.id) ?? [] };
  } else {
    const newest = db.prepare(
      `SELECT ${select} FROM sessions
         ORDER BY COALESCE(last_activity_at, started_at) DESC, started_at DESC LIMIT ?`
    ).all(recent);
    source = lazySessionRows(db, select, newest);
    const heads = /* @__PURE__ */ new Map();
    for (let row of newest) {
      const walked = /* @__PURE__ */ new Set([row.id]);
      let parent = row.parent_session_id ? source.row(row.parent_session_id) : void 0;
      while (parent && !walked.has(parent.id) && isContinuation(row, parent)) {
        walked.add(parent.id);
        row = parent;
        parent = row.parent_session_id ? source.row(row.parent_session_id) : void 0;
      }
      heads.set(row.id, row);
    }
    starts = [...heads.values()];
  }
  const { owners, superseded } = readLocalLineages(db, schema, source);
  return starts.flatMap((row) => {
    const markers = markersOf(row);
    const parent = row.parent_session_id ? source.row(row.parent_session_id) : void 0;
    const listable = !row.parent_session_id || isBranchChild(row, markers, parent) || isResetChild(row, markers, parent);
    return listable && !markers.delegateFrom && row.source !== "tool" && Number(row.hidden ?? 0) === 0 && Number(row.archived ?? 0) === 0 && !superseded.has(row.id) ? [{ id: owners.get(row.id) ?? row.id, segments: compressionChain(row, source.children) }] : [];
  });
}
function lazySessionRows(db, select, seed) {
  const rows = new Map(seed.map((row) => [row.id, row]));
  const byId = db.prepare(`SELECT ${select} FROM sessions WHERE id = ?`);
  const byParent = db.prepare(`SELECT ${select} FROM sessions WHERE parent_session_id = ?`);
  return {
    row: (id) => {
      if (!rows.has(id)) {
        rows.set(id, byId.get(id));
      }
      return rows.get(id);
    },
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: sessionSelect projects every HermesSessionRow column.
    children: (row) => byParent.all(row.id)
  };
}
function readHermesConversation(db, schema, id) {
  const select = sessionSelect(schema);
  const byId = db.prepare(`SELECT ${select} FROM sessions WHERE id = ?`);
  const childrenOf = db.prepare(`SELECT ${select} FROM sessions WHERE parent_session_id = ?`);
  const row = (sessionId) => byId.get(sessionId);
  let start = id;
  if (schema.hasStateMeta) {
    const stored = db.prepare("SELECT value FROM state_meta WHERE key = ?").get(`${LOCAL_POLICY_PREFIX}${id}`);
    const receipt = parseReceipt(stored?.value);
    if (receipt && receipt.lineage.length > 1) {
      start = resetSegmentStarts(receipt.lineage, (segment) => row(segment)?.end_reason).at(-1);
    }
  }
  const head = row(start);
  if (!head || Number(head.hidden ?? 0) !== 0 || Number(head.archived ?? 0) !== 0) {
    return null;
  }
  return {
    id,
    segments: compressionChain(
      head,
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: sessionSelect projects every HermesSessionRow column.
      (segment) => childrenOf.all(segment.id)
    )
  };
}

// build/references/orca/src/main/ai-vault/scanners/hermes/hermes-state-db-messages.ts
var CONTENT_JSON_PREFIX = "\0json:";
var PREVIEW_CONTENT_BYTES = 16 * 1024;
var MULTIMODAL = `substr(CAST(m.content AS BLOB), 1, 6) = x'006a736f6e3a'`;
var PARTS = "CAST(substr(CAST(m.content AS BLOB), 7) AS TEXT)";
var MULTIMODAL_CONTENT = `char(0) || 'json:' || (SELECT json_group_array(CASE WHEN p.type = 'object' AND json_extract(p.value, '$.type') = 'image_url' THEN json_object('type', 'image_url') ELSE p.value END ORDER BY p.key) FROM json_each(${PARTS}) p)`;
var MULTIMODAL_ARRAY = `CASE WHEN ${MULTIMODAL} AND json_valid(${PARTS}) THEN json_type(${PARTS}) = 'array' ELSE 0 END`;
function modelOnlyClause(schema) {
  return schema.messages.has("display_metadata") ? `AND (m.display_metadata IS NULL OR instr(m.display_metadata, 'model_only') = 0 OR COALESCE(json_extract(CASE WHEN json_valid(m.display_metadata) THEN m.display_metadata ELSE '{}' END, '$.model_only'), 0) = 0)` : "";
}
function readMessageIdentities(db, schema, conversation) {
  const has = (column) => schema.messages.has(column);
  const statement = db.prepare(`SELECT m.id, m.session_id, m.role, m.timestamp, ${has("active") ? "m.active" : "1 AS active"},
      ${has("compacted") ? "m.compacted" : "0 AS compacted"},
      ${has("display_order") ? "m.display_order" : "NULL AS display_order"},
      ${has("message_uid") ? "m.message_uid" : "NULL AS message_uid"}
    FROM messages m
    WHERE m.session_id = ? AND m.role IN ('user', 'assistant', 'tool') ${modelOnlyClause(schema)}
    ORDER BY m.id`);
  return conversation.segments.flatMap((segment) => statement.all(segment.id));
}
function shownCopy(current, next) {
  if (!current) {
    return next;
  }
  if (current.role === "tool" && current.active === 0 && current.compacted === 1 && next.active === 1 && (next.display_order ?? 0) > (current.display_order ?? 0)) {
    return current;
  }
  return next.active >= current.active ? next : current;
}
function displayedMessages(identities) {
  const groups = [];
  const groupOf = /* @__PURE__ */ new Map();
  for (const row of identities) {
    const removed = row.active === 0 && row.compacted === 0;
    const keys = [
      ...row.display_order !== null ? [`slot:${row.session_id}:${row.display_order}`] : [],
      ...row.message_uid ? [`uid:${row.message_uid}`] : []
    ];
    if (keys.length === 0) {
      keys.push(`copy:${row.role}:${row.timestamp}`);
    }
    let index = keys.map((key) => groupOf.get(key)).find((found) => found !== void 0);
    if (index === void 0) {
      index = groups.length;
      groups.push({ shown: null, newestRemoved: false });
    }
    keys.forEach((key) => groupOf.set(key, index));
    const group = groups[index];
    group.newestRemoved = removed;
    if (!removed) {
      group.shown = shownCopy(group.shown, row);
    }
  }
  return groups.flatMap((group) => group.shown && !group.newestRemoved ? [group.shown] : []);
}
function bodyColumns(schema, options) {
  const { full, tools, textChars } = options;
  const has = (column) => schema.messages.has(column);
  const reasoning = ["reasoning_content", "reasoning"].filter(has).map((column) => `m.${column}`);
  const reasoningColumn = reasoning.length > 1 ? `COALESCE(${reasoning.join(", ")})` : reasoning[0] ?? "NULL";
  const plainContent = !full ? `CAST(substr(CAST(m.content AS BLOB), 1, ${PREVIEW_CONTENT_BYTES}) AS TEXT)` : textChars ? `substr(m.content, 1, ${textChars})` : "m.content";
  return [
    "m.id",
    "m.session_id",
    "m.role",
    "m.timestamp",
    // Multimodal content is JSON whose text a cut would lose; only plain text is cut.
    `CASE WHEN ${MULTIMODAL_ARRAY} THEN ${MULTIMODAL_CONTENT} ELSE ${plainContent} END AS content`,
    full ? "0 AS content_truncated" : `NOT (${MULTIMODAL_ARRAY}) AND length(CAST(m.content AS BLOB)) > ${PREVIEW_CONTENT_BYTES} AS content_truncated`,
    tools && has("tool_calls") ? "m.tool_calls" : "NULL AS tool_calls",
    tools && has("tool_call_id") ? "m.tool_call_id" : "NULL AS tool_call_id",
    `${textChars && reasoning.length > 0 ? `substr(${reasoningColumn}, 1, ${textChars})` : reasoningColumn} AS reasoning`
  ].join(", ");
}
var BODY_BATCH = 200;
function* readMessageBodies(db, schema, rows, options) {
  for (let start = 0; start < rows.length; start += BODY_BATCH) {
    const batch = rows.slice(start, start + BODY_BATCH);
    const found = db.prepare(
      `SELECT ${bodyColumns(schema, options)} FROM messages m
         WHERE m.id IN (${batch.map(() => "?").join(",")})`
    ).all(...batch.map((row) => row.id));
    const byId = new Map(found.map((row) => [row.id, row]));
    for (const row of batch) {
      const body = byId.get(row.id);
      if (body) {
        yield body;
      }
    }
  }
}
function decodedContent(row) {
  const { content } = row;
  if (!content?.startsWith(CONTENT_JSON_PREFIX)) {
    return content;
  }
  try {
    const parts = JSON.parse(content.slice(CONTENT_JSON_PREFIX.length));
    return parts;
  } catch {
    return row.content_truncated ? null : content;
  }
}
function toolCallBlocks(toolCalls) {
  if (!toolCalls) {
    return [];
  }
  let calls;
  try {
    calls = JSON.parse(toolCalls);
  } catch {
    return [];
  }
  if (!Array.isArray(calls)) {
    return [];
  }
  return calls.flatMap((call) => {
    const fn = asRecord(asRecord(call)?.function);
    if (!fn) {
      return [];
    }
    const input = typeof fn.arguments === "string" ? parseJsonObject(fn.arguments) : null;
    return [{ type: "tool_use", name: fn.name, input: input ?? fn.arguments }];
  });
}
function messageRole(role) {
  return role === "user" || role === "assistant" || role === "tool" || role === "system" ? role : "unknown";
}
function decodeHermesMessage(row, includeTools) {
  const content = decodedContent(row);
  const role = messageRole(row.role);
  if (role === "tool") {
    return decodeSessionMessage(
      "tool",
      [{ type: "tool_result", content }],
      timestampIso(row.timestamp),
      { includeTools }
    );
  }
  const blocks = [];
  if (row.reasoning && role === "assistant") {
    blocks.push({ type: "reasoning", text: row.reasoning });
  }
  blocks.push(...Array.isArray(content) ? content : content ? [content] : []);
  blocks.push(...toolCallBlocks(row.tool_calls));
  return decodeSessionMessage(role, blocks, timestampIso(row.timestamp), { includeTools });
}

// build/references/orca/src/main/native-chat/transcript-history/hermes/transcript-hermes-sqlite.ts
var BLOCK_TEXT_LIMIT = 64 * 1024;
var TRANSCRIPT_BYTES = 24 * 1024 * 1024;
var bounded = (text) => sliceAtCodeUnitLimit(text, BLOCK_TEXT_LIMIT);
function textParts(content) {
  const parts = Array.isArray(content) ? content : [content];
  return parts.flatMap((part) => {
    if (asRecord(part)?.type === "image_url") {
      return ["[image]"];
    }
    const text = typeof part === "string" ? part : asRecord(part)?.type === "text" ? asRecord(part)?.text : null;
    return typeof text === "string" && text.trim() ? [bounded(text)] : [];
  });
}
function toolCallBlocks2(toolCalls) {
  let calls;
  try {
    calls = toolCalls ? JSON.parse(toolCalls) : [];
  } catch {
    return [];
  }
  return (Array.isArray(calls) ? calls : []).flatMap((call) => {
    const record = asRecord(call);
    const fn = asRecord(record?.function);
    if (typeof fn?.name !== "string") {
      return [];
    }
    const input = typeof fn.arguments === "string" ? parseJsonObject(fn.arguments) ?? fn.arguments : fn.arguments;
    return [
      {
        type: "tool-call",
        name: fn.name,
        input,
        ...typeof record?.id === "string" ? { callId: record.id } : {}
      }
    ];
  });
}
function hermesChatMessages(row) {
  const base = { id: `${row.session_id}:${row.id}`, timestamp: row.timestamp * 1e3 };
  const content = decodedContent(row);
  if (row.role === "tool") {
    const output = bounded(
      Array.isArray(content) ? textParts(content).join("\n") : typeof content === "string" ? content : JSON.stringify(content ?? "")
    );
    return [
      {
        ...base,
        role: "tool",
        blocks: [
          { type: "tool-result", output, ...row.tool_call_id ? { callId: row.tool_call_id } : {} }
        ],
        source: "transcript"
      }
    ];
  }
  if (row.role !== "user" && row.role !== "assistant") {
    return [];
  }
  const messages = [];
  const text = textParts(content).map((part) => ({ type: "text", text: part }));
  const calls = row.role === "assistant" ? toolCallBlocks2(row.tool_calls) : [];
  const parts = (row.reasoning?.trim() ? 1 : 0) + (text.length > 0 ? 1 : 0) + calls.length;
  const id = (suffix) => parts > 1 ? `${base.id}:${suffix}` : base.id;
  if (row.role === "assistant" && row.reasoning?.trim()) {
    messages.push({
      ...base,
      id: id("reasoning"),
      role: "reasoning",
      blocks: [{ type: "text", text: bounded(row.reasoning) }],
      source: "transcript"
    });
  }
  if (text.length > 0) {
    messages.push({ ...base, id: id("text"), role: row.role, blocks: text, source: "transcript" });
  }
  calls.forEach((call, index) => {
    messages.push({
      ...base,
      id: id(`call:${index}`),
      role: "assistant",
      blocks: [call],
      source: "transcript"
    });
  });
  return messages;
}
function readHermesChatTranscript(args) {
  return readOpenCodeDatabase({
    dbPath: args.dbPath,
    read: (db) => {
      const schema = readHermesSchema(db, args.dbPath);
      const conversation = schema && readHermesConversation(db, schema, args.sessionId);
      if (!schema || !conversation) {
        return null;
      }
      const newestFirst = displayedMessages(
        readMessageIdentities(db, schema, conversation)
      ).toReversed();
      const rows = [];
      let size = 0;
      for (const row of readMessageBodies(db, schema, newestFirst, {
        full: true,
        tools: true,
        textChars: BLOCK_TEXT_LIMIT
      })) {
        const messages = hermesChatMessages(row);
        size += messages.reduce(
          (total, message) => total + Buffer.byteLength(JSON.stringify(message)),
          0
        );
        if (size > TRANSCRIPT_BYTES && rows.length > 0) {
          break;
        }
        rows.push(messages);
      }
      return rows.toReversed().flat();
    }
  });
}
function hasHermesSession(args) {
  return readOpenCodeDatabase({
    dbPath: args.dbPath,
    read: (db) => !!readHermesSchema(db, args.dbPath) && db.prepare("SELECT 1 FROM sessions WHERE id = ?").get(args.sessionId) !== void 0
  });
}

// build/references/orca/src/main/ai-vault/scanners/hermes/hermes-state-db-activity.ts
var EPOCH_MAX_SECONDS = 42e8;
var SESSION_ID_BATCH = 500;
function readHermesSegmentActivity(db, schema, sessionIds) {
  const live = schema.messages.has("active");
  const index = live ? "idx_messages_session_active" : "idx_messages_session";
  const query = (count) => {
    const filters = [
      ...live ? ["active = 1"] : [],
      ...count === null ? [] : [`session_id IN (${Array.from({ length: count }, () => "?").join(",")})`]
    ];
    return db.prepare(
      `SELECT session_id, COUNT(*) AS live, MAX(id) AS max_id, MAX(timestamp) AS last_message
       FROM messages ${schema.messageIndexes.has(index) ? `INDEXED BY ${index}` : ""}
       ${filters.length ? `WHERE ${filters.join(" AND ")}` : ""}
       GROUP BY session_id`
    );
  };
  const rows = [];
  if (sessionIds) {
    for (let start = 0; start < sessionIds.length; start += SESSION_ID_BATCH) {
      const batch = sessionIds.slice(start, start + SESSION_ID_BATCH);
      rows.push(...query(batch.length).all(...batch));
    }
  } else {
    rows.push(...query(null).all());
  }
  return new Map(
    rows.map((row) => [
      row.session_id,
      { live: row.live, maxId: row.max_id, lastMessage: row.last_message }
    ])
  );
}
function hermesConversationRecency(conversation) {
  return Math.max(
    ...conversation.segments.map((segment) => segment.last_activity_at ?? segment.started_at)
  );
}
function epochMs(seconds) {
  return typeof seconds === "number" && Number.isFinite(seconds) && seconds >= 0 && seconds <= EPOCH_MAX_SECONDS ? seconds * 1e3 : null;
}
function hermesConversationActivity(conversation, activity) {
  const started = conversation.segments.map((segment) => epochMs(segment.started_at) ?? 0);
  let live = 0;
  let maxId = 0;
  let revision = 0;
  let updatedMs = Math.max(...started);
  for (const segment of conversation.segments) {
    const counts = activity.get(segment.id);
    live += counts?.live ?? 0;
    maxId = Math.max(maxId, counts?.maxId ?? 0);
    revision += Number(segment.transcript_revision ?? 0);
    updatedMs = Math.max(
      updatedMs,
      epochMs(segment.last_activity_at) ?? 0,
      epochMs(counts?.lastMessage) ?? 0
    );
  }
  return {
    updatedMs,
    createdMs: Math.min(...started),
    // A rename, background title, folder move or model switch moves no message; the row is read again.
    revision: fingerprint([
      live,
      maxId,
      revision,
      ...conversation.segments.flatMap((segment) => [
        segment.title ?? "",
        segment.cwd ?? "",
        segment.model ?? ""
      ])
    ]),
    live
  };
}
function fingerprint(values) {
  let hash = 2166136261;
  for (const char of values.join("\0")) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}

// build/references/orca/src/main/ai-vault/scanners/hermes/session-scanner-hermes-sqlite.ts
var PREVIEW_TURNS = 12;
function conversationCwd(conversation) {
  for (const segment of conversation.segments) {
    if (segment.cwd) {
      return segment.cwd;
    }
    const configured = segment.model_config ? parseJsonObject(segment.model_config)?.cwd : null;
    if (typeof configured === "string" && configured) {
      return configured;
    }
  }
  return null;
}
var RECENCY_SLACK = (limit) => Math.ceil(limit * 1.5) + 32;
function readListedRows(db, schema, dbPath, window, scopePaths) {
  const scoped = Boolean(scopePaths?.length);
  const conversations = listHermesConversations(
    db,
    schema,
    window !== void 0 && !scoped ? window : void 0
  ).map((conversation) => ({ conversation, directory: conversationCwd(conversation) }));
  const byRecency = (list) => list.toSorted(
    (left, right) => hermesConversationRecency(right.conversation) - hermesConversationRecency(left.conversation)
  );
  const inScope = scoped ? scopedSessionRows(conversations, scopePaths, Infinity, dbPath) : [];
  const chosen = window === void 0 ? new Set(conversations) : /* @__PURE__ */ new Set([
    ...byRecency(conversations).slice(0, window),
    ...byRecency(inScope).slice(0, window)
  ]);
  const segmentIds = [...chosen].flatMap(
    ({ conversation }) => conversation.segments.map((segment) => segment.id)
  );
  const activity = readHermesSegmentActivity(
    db,
    schema,
    window === void 0 ? void 0 : segmentIds
  );
  const rows = [...chosen].map((row) => ({ ...row, activity: hermesConversationActivity(row.conversation, activity) })).filter((row) => row.activity.live > 0).sort((left, right) => right.activity.updatedMs - left.activity.updatedMs);
  if (window === void 0) {
    return { rows, truncated: { all: () => false, scope: false } };
  }
  const all = () => scoped ? conversations.length > window : window < Number(db.prepare("SELECT COUNT(*) AS n FROM sessions").get()?.n ?? 0);
  return { rows, truncated: { all, scope: inScope.length > window } };
}
function listHermesSqliteSessions(args) {
  const candidates = [];
  const limited = Number.isFinite(args.limit);
  const scoped = Boolean(args.scopePaths?.length);
  for (const dbPath of args.dbPaths) {
    try {
      const rows = readOpenCodeDatabase({
        dbPath,
        read: (db) => {
          const schema = readHermesSchema(db, dbPath);
          if (!schema) {
            return [];
          }
          if (!limited || !schema.sessions.has("last_activity_at")) {
            return readListedRows(db, schema, dbPath, void 0, args.scopePaths).rows;
          }
          for (let window = RECENCY_SLACK(args.limit); ; window *= 4) {
            const { rows: rows2, truncated } = readListedRows(db, schema, dbPath, window, args.scopePaths);
            const short = rows2.length < args.limit && truncated.all() || scoped && truncated.scope && scopedSessionRows(rows2, args.scopePaths, args.limit, dbPath).length < args.limit;
            if (!short) {
              return rows2;
            }
          }
        }
      });
      const admitted = /* @__PURE__ */ new Set([
        ...rows.slice(0, limited ? args.limit : void 0),
        ...args.scopePaths?.length ? scopedSessionRows(rows, args.scopePaths, args.limit, dbPath) : []
      ]);
      for (const { conversation, activity } of admitted) {
        candidates.push({
          agent: "hermes",
          file: {
            path: buildOpenCodeSqliteCandidatePath(dbPath, conversation.id),
            mtimeMs: activity.updatedMs,
            modifiedAt: new Date(activity.updatedMs).toISOString(),
            // Times alone miss rewinds and in-place rewrites; the revision moves with every one.
            sizeBytes: activity.revision
          },
          codexHome: null
        });
      }
    } catch (error2) {
      args.issues.push(openCodeDatabaseScanIssue(dbPath, error2, "hermes"));
    }
  }
  return candidates.sort((left, right) => right.file.mtimeMs - left.file.mtimeMs);
}
function firstUserTextParts(db, schema, turns, full) {
  for (const user of turns.filter((turn) => turn.role === "user").slice(0, 5)) {
    for (const row of readMessageBodies(db, schema, [user], { full, tools: false })) {
      const parts = decodeHermesMessage(row, false).blocks.flatMap(
        (block) => block.kind === "text" ? [block.text] : []
      );
      if (parts.some((part) => part.trim())) {
        return parts;
      }
    }
  }
  return [];
}
function conversationTitle(conversation) {
  for (const segment of conversation.segments.toReversed()) {
    const title = segment.title ? normalizeTitleText(segment.title) : null;
    if (title) {
      return title;
    }
  }
  return null;
}
function parseHermesSqliteSession(args) {
  return readOpenCodeDatabase({
    dbPath: args.dbPath,
    read: (db) => {
      const schema = readHermesSchema(db, args.dbPath);
      const conversation = schema && readHermesConversation(db, schema, args.sessionId);
      if (!schema || !conversation) {
        return null;
      }
      const includeTools = Boolean(args.messages?.active);
      const displayed = displayedMessages(readMessageIdentities(db, schema, conversation));
      const turns = displayed.filter((row) => row.role === "user" || row.role === "assistant");
      if (turns.length === 0) {
        return null;
      }
      if (includeTools && displayed.length > OPENCODE_CAPTURE_RECORD_LIMIT) {
        throw new Error("Hermes transcript exceeds capture limits; no partial read was published");
      }
      const segmentIds = conversation.segments.map((segment) => segment.id);
      const activity = hermesConversationActivity(
        conversation,
        readHermesSegmentActivity(db, schema, segmentIds)
      );
      const accumulator = createAccumulator({
        agent: "hermes",
        // `<db>#<id>` names one conversation and is no readable file, so no client hands the store over.
        file: {
          path: buildOpenCodeSqliteCandidatePath(args.dbPath, conversation.id),
          mtimeMs: activity.updatedMs,
          modifiedAt: new Date(activity.updatedMs).toISOString()
        },
        sessionId: conversation.id,
        messages: args.messages
      });
      accumulator.title = conversationTitle(conversation);
      accumulator.cwd = conversationCwd(conversation);
      accumulator.model = conversation.segments.at(-1).model;
      accumulator.messageCount = turns.length;
      updateTimeline(accumulator, activity.createdMs);
      updateTimeline(accumulator, activity.updatedMs);
      const fullPrompt = shouldCaptureFullFirstUserPrompt();
      if (!accumulator.title || fullPrompt) {
        const firstUser = firstUserTextParts(db, schema, turns, fullPrompt).join("\n");
        accumulator.title ??= normalizeTitleText(firstUser);
        if (fullPrompt) {
          accumulator.firstUserPrompt = extractFullFirstUserPromptText(firstUser);
        }
      }
      const shown = includeTools ? displayed : turns.slice(-PREVIEW_TURNS);
      if (!includeTools && turns.length > shown.length) {
        accumulator.previewMessagesTruncated = true;
      }
      for (const row of readMessageBodies(db, schema, shown, {
        full: includeTools,
        tools: includeTools
      })) {
        addDecodedSessionMessage(accumulator, decodeHermesMessage(row, includeTools), {
          seedFirstUserPrompt: false
        });
      }
      return finalizeSession(accumulator, args.platform);
    }
  });
}
function captureHermesSqliteSession(args) {
  const { result, messages } = captureWithTextBudget(
    "Hermes",
    (sink) => parseHermesSqliteSession({ ...args, messages: sink })
  );
  return { session: result, messages };
}

// build/references/orca/src/main/ai-vault/scanners/opencode/reader-transport/session-scanner-opencode-sqlite-dispatch.ts
async function handleOpenCodeSqliteRequest(request) {
  try {
    if (request.kind === "fork-coverage") {
      const value = readOpenCodeDatabase({
        dbPath: request.dbPath,
        read: (db) => readOpenCode2ForkCoverage(db, request.sessionId, request.sourceSessionId)
      });
      return { id: request.id, ok: true, value };
    }
    if (request.kind === "hermes-history") {
      return { id: request.id, ok: true, value: readHermesChatTranscript(request) };
    }
    if (request.kind === "hermes-exists") {
      return { id: request.id, ok: true, value: { exists: hasHermesSession(request) } };
    }
    if (request.kind === "native-page" || request.kind === "native-signal") {
      const value = request.kind === "native-signal" ? readOpenCodeTranscriptSignal(request.dbPath, request.sessionId, request.agent) : readOpenCodeTranscriptPage({ ...request, limit: request.limit ?? 50 });
      return { id: request.id, ok: true, value };
    }
    if (request.kind === "list") {
      const issues = [];
      const candidates = request.agent === "hermes" ? listHermesSqliteSessions({
        dbPaths: request.dbPaths,
        limit: request.limit ?? Infinity,
        issues,
        scopePaths: request.scopePaths
      }) : request.agent === "opencode2" ? await listOpenCode2SqliteSessions({
        dbPaths: request.dbPaths,
        limit: request.limit ?? Infinity,
        issues,
        scopePaths: request.scopePaths
      }) : await listOpenCodeSqliteSessions({
        dbPaths: request.dbPaths,
        limit: request.limit ?? Infinity,
        issues,
        agent: request.agent === "zcode" ? "zcode" : "opencode",
        scopePaths: request.scopePaths
      });
      return { id: request.id, ok: true, value: { candidates, issues } };
    }
    if (request.kind === "capture") {
      const capture = request.agent === "hermes" ? captureHermesSqliteSession(request) : request.agent === "opencode2" ? await captureOpenCode2SqliteSession(request) : await captureOpenCodeSqliteSession({
        ...request,
        agent: request.agent === "zcode" ? "zcode" : "opencode"
      });
      return { id: request.id, ok: true, value: capture };
    }
    if (request.kind !== "parse") {
      throw new Error("Unsupported OpenCode SQLite request");
    }
    const parse2 = async () => request.agent === "hermes" ? parseHermesSqliteSession(request) : request.agent === "opencode2" ? await parseOpenCode2SqliteSession({
      dbPath: request.dbPath,
      sessionId: request.sessionId,
      platform: request.platform
    }) : await parseOpenCodeSqliteSession({
      dbPath: request.dbPath,
      sessionId: request.sessionId,
      platform: request.platform,
      agent: request.agent === "zcode" ? "zcode" : "opencode"
    });
    const session = request.fullFirstUserPrompt ? await withFullFirstUserPromptCapture(parse2) : await parse2();
    return { id: request.id, ok: true, value: session };
  } catch (err) {
    return { id: request.id, ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

// build/references/orca/src/shared/process-streams/search-subprocess-lines.ts
var SEARCH_SUBPROCESS_MAX_LINE_BYTES = 64 * 1024 * 1024;
var SEARCH_SUBPROCESS_INITIAL_LINE_BUFFER_BYTES = 4 * 1024;
var SearchSubprocessLineAccumulator = class {
  constructor(maxLineBytes = SEARCH_SUBPROCESS_MAX_LINE_BYTES, oversizedLine = "reject") {
    this.maxLineBytes = maxLineBytes;
    this.oversizedLine = oversizedLine;
    if (!Number.isSafeInteger(maxLineBytes) || maxLineBytes < 0) {
      throw new RangeError("Search line limit must be a non-negative safe integer");
    }
  }
  maxLineBytes;
  oversizedLine;
  buffer = null;
  bytes = 0;
  discardingLine = false;
  /** False reports an oversized line, even when discard mode continues with later lines. */
  push(rawChunk, onLine) {
    if (typeof rawChunk === "string" && this.bytes === 0 && !this.discardingLine && rawChunk.endsWith("\n") && rawChunk.length * 3 <= this.maxLineBytes) {
      const lines = rawChunk.split("\n");
      lines.pop();
      for (const line of lines) {
        onLine(line);
      }
      return true;
    }
    const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk, "utf8");
    let cursor = 0;
    let overflowed = false;
    while (cursor < chunk.length) {
      const newline = chunk.indexOf(10, cursor);
      const end = newline === -1 ? chunk.length : newline;
      const segmentBytes = end - cursor;
      if (this.discardingLine) {
        if (newline === -1) {
          return !overflowed;
        }
        this.discardingLine = false;
        cursor = newline + 1;
        continue;
      }
      if (this.bytes + segmentBytes > this.maxLineBytes) {
        this.clear();
        if (this.oversizedLine === "reject") {
          return false;
        }
        overflowed = true;
        this.discardingLine = newline === -1;
        if (newline === -1) {
          return false;
        }
        cursor = newline + 1;
        continue;
      }
      if (newline !== -1 && this.bytes === 0) {
        onLine(chunk.toString("utf8", cursor, end));
      } else if (segmentBytes > 0) {
        this.append(chunk.subarray(cursor, end));
        if (newline !== -1) {
          onLine(this.takeLine());
        }
      } else if (newline !== -1) {
        onLine(this.takeLine());
      }
      if (newline === -1) {
        return !overflowed;
      }
      cursor = newline + 1;
    }
    return !overflowed;
  }
  finish() {
    if (this.discardingLine) {
      this.clear();
    }
    return this.bytes > 0 ? this.takeLine() : null;
  }
  clear() {
    this.buffer = null;
    this.bytes = 0;
    this.discardingLine = false;
  }
  /** Capacity of the retained growable buffer, or null once it has been released. */
  retainedCapacityBytes() {
    return this.buffer?.length ?? null;
  }
  append(segment) {
    const requiredBytes = this.bytes + segment.length;
    if (!this.buffer || this.buffer.length < requiredBytes) {
      const doubledCapacity = this.buffer?.length ? this.buffer.length * 2 : 0;
      const nextCapacity = Math.min(
        this.maxLineBytes,
        Math.max(SEARCH_SUBPROCESS_INITIAL_LINE_BUFFER_BYTES, doubledCapacity, requiredBytes)
      );
      const next = Buffer.allocUnsafe(nextCapacity);
      this.buffer?.copy(next, 0, 0, this.bytes);
      this.buffer = next;
    }
    segment.copy(this.buffer, this.bytes);
    this.bytes = requiredBytes;
  }
  takeLine() {
    const line = this.buffer?.toString("utf8", 0, this.bytes) ?? "";
    this.clear();
    return line;
  }
};

// build/references/orca/src/main/ai-vault/scanners/opencode/reader-transport/session-scanner-opencode-sqlite-process-framing.ts
var OPENCODE_SQLITE_REQUEST_MAX_BYTES = 1024 * 1024;
var OPENCODE_SQLITE_RESPONSE_MAX_BYTES = 32 * 1024 * 1024;
var OPENCODE_SQLITE_PROCESS_MAX_TIMEOUT_MS = 6e4;
function createOpenCodeSqliteLineDecoder(maxBytes, onLine) {
  const lines = new SearchSubprocessLineAccumulator(maxBytes);
  return (chunk) => {
    if (!lines.push(chunk, onLine)) {
      throw new Error("OpenCode SQLite transport frame exceeds its byte limit.");
    }
  };
}
function encodeOpenCodeSqliteFrame(value, maxBytes) {
  const line = JSON.stringify(value);
  if (Buffer.byteLength(line) > maxBytes) {
    throw new Error("OpenCode SQLite transport frame exceeds its byte limit.");
  }
  return `${line}
`;
}

// build/references/orca/src/main/ai-vault/scanners/opencode/reader-transport/session-scanner-opencode-sqlite-process-entry.ts
function validRequest(value) {
  if (typeof value !== "object" || value === null || !("id" in value) || !Number.isSafeInteger(value.id) || !("kind" in value) || "agent" in value && value.agent !== "opencode2" && value.agent !== "zcode" && value.agent !== "hermes" || "timeoutMs" in value && (typeof value.timeoutMs !== "number" || !Number.isFinite(value.timeoutMs) || value.timeoutMs <= 0)) {
    return false;
  }
  if (value.kind === "native-page" || value.kind === "native-signal" || value.kind === "hermes-history" || value.kind === "hermes-exists") {
    return "dbPath" in value && typeof value.dbPath === "string" && "sessionId" in value && typeof value.sessionId === "string" && (!("limit" in value) || typeof value.limit === "number" && Number.isSafeInteger(value.limit) && value.limit > 0 && value.limit <= 2400) && (!("beforeMessageRowId" in value) || typeof value.beforeMessageRowId === "number" && Number.isSafeInteger(value.beforeMessageRowId) && value.beforeMessageRowId >= 0);
  }
  if (value.kind === "list") {
    return "dbPaths" in value && Array.isArray(value.dbPaths) && value.dbPaths.every((path2) => typeof path2 === "string") && "limit" in value && (value.limit === null || typeof value.limit === "number" && Number.isSafeInteger(value.limit) && value.limit >= 0);
  }
  return (value.kind === "parse" || value.kind === "capture") && "dbPath" in value && typeof value.dbPath === "string" && "sessionId" in value && typeof value.sessionId === "string" && "platform" in value && typeof value.platform === "string" && [
    "aix",
    "android",
    "darwin",
    "freebsd",
    "haiku",
    "linux",
    "openbsd",
    "sunos",
    "win32",
    "cygwin",
    "netbsd"
  ].includes(value.platform) && (!("fullFirstUserPrompt" in value) || typeof value.fullFirstUserPrompt === "boolean");
}
if (import_node_worker_threads4.isMainThread) initializeReaderPolicy();
if (!import_node_worker_threads4.isMainThread) {
  const port = import_node_worker_threads4.parentPort;
  if (!port) {
    throw new Error("Missing OpenCode SQLite process worker port.");
  }
  port.on("message", (request) => {
    void handleOpenCodeSqliteRequest(request).then((response) => {
      try {
        port.postMessage(encodeOpenCodeSqliteFrame(response, OPENCODE_SQLITE_RESPONSE_MAX_BYTES));
      } catch {
        port.postMessage(
          `${JSON.stringify({
            id: request.id,
            ok: false,
            error: "OpenCode SQLite response exceeds its byte limit."
          })}
`
        );
      }
    });
  });
} else {
  const worker = spawnWorkerThread(__filename, { name: "orca-opencode-sqlite-reader" });
  let activeId = null;
  let deadline;
  const stop = (code) => process.exit(code);
  worker.on("error", () => stop(1));
  worker.on("exit", () => stop(1));
  worker.on("message", (line) => {
    clearTimeout(deadline);
    activeId = null;
    process.stdout.write(line);
  });
  const decode2 = createOpenCodeSqliteLineDecoder(OPENCODE_SQLITE_REQUEST_MAX_BYTES, (line) => {
    const request = JSON.parse(line);
    if (!validRequest(request) || activeId !== null) {
      return stop(1);
    }
    activeId = request.id;
    deadline = setTimeout(
      () => stop(124),
      Math.min(request.timeoutMs ?? 3e4, OPENCODE_SQLITE_PROCESS_MAX_TIMEOUT_MS)
    );
    worker.postMessage(request);
  });
  process.stdin.on("data", (chunk) => {
    try {
      decode2(chunk);
    } catch {
      stop(1);
    }
  });
  process.stdin.on("end", () => stop(0));
  process.stdin.on("error", () => stop(1));
  process.stdout.on("error", () => stop(1));
}
