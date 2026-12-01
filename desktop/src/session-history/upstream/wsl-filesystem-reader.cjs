/* Orca session search, MIT Copyright (c) 2026 Lovecast Inc. Pinned v1.4.284. See LICENSE.orca and provenance.json. */
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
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
function initializeReaderPolicy(wslAdmitted = false) {
  const roots = JSON.parse(process.argv[2] || "null");
  if (!Array.isArray(roots) || roots.length > 64 || roots.some((root) => typeof root !== "string" || !root || root.length > 4096 || root.includes("\0") || root !== "*" && !import_node_path.default.isAbsolute(root))) throw new Error("Invalid session reader filesystem policy");
  (0, import_node_worker_threads.setEnvironmentData)("constellation-session-allowed-roots", roots);
  if (wslAdmitted) (0, import_node_worker_threads.setEnvironmentData)("constellation-session-wsl-admitted", true);
}

// tools/session-history/adapters/wsl-watch.ts
var import_node_fs2 = require("node:fs");
var import_promises = require("node:fs/promises");
var import_node_path2 = __toESM(require("node:path"), 1);
var groups = /* @__PURE__ */ new Map();
async function watchSessionPath(target) {
  checkSessionPath(target);
  let current = import_node_path2.default.resolve(target);
  for (; ; ) {
    checkSessionPath(current);
    try {
      if (!(await (0, import_promises.stat)(current)).isDirectory()) current = import_node_path2.default.dirname(current);
      break;
    } catch (error) {
      if (!["ENOENT", "ENOTDIR"].includes(error.code)) throw error;
      const parent = import_node_path2.default.dirname(current);
      if (parent === current) throw error;
      current = parent;
    }
  }
  checkSessionPath(current);
  const existing = groups.get(current);
  if (existing) {
    existing.targets.add(import_node_path2.default.resolve(target));
    return true;
  }
  const targets = /* @__PURE__ */ new Set([import_node_path2.default.resolve(target)]), send = (value) => {
    try {
      process.send?.(value, () => {
      });
    } catch {
    }
  };
  const watcher = (0, import_node_fs2.watch)(current, { recursive: true }, (_event, filename) => {
    const changed = filename ? import_node_path2.default.resolve(current, String(filename)) : null;
    if (!changed || [...targets].some((value) => changed === value || changed === value + "-wal" || changed === value + "-shm" || changed.startsWith(value + import_node_path2.default.sep) || value.startsWith(changed + import_node_path2.default.sep))) send({ event: "session-source-change" });
  });
  watcher.on("error", (error) => send({ event: "session-source-watch-error", error: String(error.message || error) }));
  groups.set(current, { targets, close: () => watcher.close() });
  return true;
}

// build/references/orca/src/main/native-chat/transcript-filesystem/process/wsl-transcript-fs-process-operations.ts
var import_promises2 = require("node:fs/promises");

// build/references/orca/src/main/native-chat/transcript-filesystem/process/wsl-transcript-fs-process-protocol.ts
function invalidTranscriptHandleError() {
  return Object.assign(new Error("WSL transcript file handle is no longer available"), {
    code: "EBADF"
  });
}

// build/references/orca/src/main/native-chat/transcript-filesystem/process/wsl-transcript-fs-process-operations.ts
function serializeDirent(entry) {
  return {
    name: entry.name,
    parentPath: entry.parentPath,
    isBlockDevice: entry.isBlockDevice(),
    isCharacterDevice: entry.isCharacterDevice(),
    isDirectory: entry.isDirectory(),
    isFIFO: entry.isFIFO(),
    isFile: entry.isFile(),
    isSocket: entry.isSocket(),
    isSymbolicLink: entry.isSymbolicLink()
  };
}
var WslTranscriptFsProcessOperations = class {
  handles = /* @__PURE__ */ new Map();
  nextHandleId = 1;
  async execute(request) {
    if ("path" in request) checkSessionPath(request.path);
    switch (request.operation) {
      case "watch":
        return watchSessionPath(request.path);
      case "access":
        await (0, import_promises2.access)(request.path);
        return true;
      case "stat":
        return (0, import_promises2.stat)(request.path);
      case "lstat":
        return (0, import_promises2.lstat)(request.path);
      case "readdir":
        return (await (0, import_promises2.readdir)(request.path, { withFileTypes: true })).map(serializeDirent);
      case "readfile":
        return (0, import_promises2.readFile)(request.path, request.encoding);
      case "open": {
        const handle = await (0, import_promises2.open)(request.path, "r");
        const handleId = this.nextHandleId++;
        this.handles.set(handleId, handle);
        return handleId;
      }
      case "read": {
        const handle = this.handles.get(request.handleId);
        if (!handle) {
          throw invalidTranscriptHandleError();
        }
        const buffer = Buffer.allocUnsafe(request.length);
        const { bytesRead } = await handle.read(buffer, 0, request.length, request.position);
        return buffer.subarray(0, bytesRead);
      }
      case "close": {
        const handle = this.handles.get(request.handleId);
        this.handles.delete(request.handleId);
        await handle?.close();
        return true;
      }
    }
  }
};

// build/references/orca/src/main/native-chat/transcript-filesystem/process/wsl-transcript-fs-process-entry.ts
initializeReaderPolicy(true);
var operations = new WslTranscriptFsProcessOperations();
function serializeError(error) {
  const value = error;
  return {
    name: value?.name ?? "Error",
    message: value?.message ?? String(error),
    ...typeof value?.code === "string" ? { code: value.code } : {},
    ...typeof value?.errno === "number" ? { errno: value.errno } : {},
    ...typeof value?.syscall === "string" ? { syscall: value.syscall } : {},
    ...typeof value?.path === "string" ? { path: value.path } : {}
  };
}
function respond(response) {
  try {
    process.send?.(response, () => {
    });
  } catch {
  }
}
process.on("message", (request) => {
  void operations.execute(request).then(
    (value) => respond({ id: request.id, ok: true, value }),
    (error) => respond({ id: request.id, ok: false, error: serializeError(error) })
  );
});
process.on("disconnect", () => process.exit(0));
