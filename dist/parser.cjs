var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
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

// src/dependencies/Code/WebGL/runtime/BackupRuntime.ts
var BackupRuntime_exports = {};
__export(BackupRuntime_exports, {
  BackupRuntime: () => BackupRuntime,
  detectUse: () => detectUse,
  runtimeFeature: () => runtimeFeature
});
var BackupPaths, BackupServer, BackupValues, BackupGenerations, BackupDrawWriter, BackupReader, BackupConsoleLogger, BackupRuntime, runtimeFeature, detectUse;
var init_BackupRuntime = __esm({
  "src/dependencies/Code/WebGL/runtime/BackupRuntime.ts"() {
    BackupPaths = class {
      /** Captures the project-relative backup root. */
      constructor(defaultScope) {
        this.defaultScope = defaultScope;
        /** Formats one date component for a stable timestamp. */
        this.pad2 = (n) => String(n).padStart(2, "0");
        /** Produces the timestamp used by saved filenames. */
        this.stamp = () => {
          const d = /* @__PURE__ */ new Date();
          return String(d.getFullYear()) + this.pad2(d.getMonth() + 1) + this.pad2(d.getDate()) + this.pad2(d.getHours()) + this.pad2(d.getMinutes());
        };
        /** Prevents path separators and control characters in generated names. */
        this.safeName = (name) => String(name ?? "backup").replace(/[^A-Za-z0-9_.-]+/g, "_").replace(/^_+|_+$/g, "") || "backup";
        /** Names a standalone backup from its variable and texture metadata. */
        this.defaultPath = (value, varName) => {
          const isTex = value && typeof value === "object" && ("w" in value || "h" in value || "unit" in value || value instanceof WebGLTexture);
          const parts = [this.safeName(varName)];
          if (isTex) {
            parts.push(String(value.w ?? value.width ?? "x"));
            parts.push(String(value.h ?? value.height ?? "y"));
            parts.push("TexUnit" + String(value.unit ?? "NA").replace(/^TexUnit/i, ""));
            parts.push(this.safeName(value.__backupProgram ?? value.programName ?? value.program ?? "programNA"));
          }
          parts.push(this.stamp());
          return parts.join("_") + ".txt";
        };
        /** Anchors a DSL path hint under the active backup scope. */
        this.normalizeScopePath = (pathHint) => {
          const raw = String(pathHint ?? "").trim().replace(/\\/g, "/");
          const scope = String(this.defaultScope || "").replace(/^\/+|\/+$/g, "");
          const withScope = (value) => {
            const clean = String(value || "").replace(/^\/+/, "");
            if (!scope) return clean;
            if (!clean) return scope;
            if (clean === scope || clean.startsWith(scope + "/")) return clean;
            return scope + "/" + clean;
          };
          if (!raw || raw === "/" || raw === ".") return { path: withScope(""), directoryMode: true };
          if (raw.startsWith("./")) {
            const rest = raw.slice(2);
            return { path: withScope(rest), directoryMode: !rest || /\/$/.test(rest) };
          }
          if (raw.startsWith("/")) return { path: withScope(raw.slice(1)), directoryMode: true };
          return { path: withScope(raw), directoryMode: true };
        };
        /** Chooses the base folder or a numbered draw-iteration folder. */
        this.resolveMultiTarget = (pathHint, defaultStem, suffix, generation = 1) => {
          const target = this.normalizeScopePath(pathHint);
          const stem = this.safeName(defaultStem);
          const cleanSuffix = String(suffix ?? "").replace(/^_+/, "");
          const fileName = stem + "_" + cleanSuffix + "_" + this.stamp() + ".txt";
          const gen = Math.max(1, Number(generation) || 1);
          if (target.directoryMode) {
            const dirPath2 = gen > 1 ? target.path ? String(target.path).replace(/\/+$/g, "") + "/" + String(gen) : String(gen) : target.path;
            return { path: dirPath2, directoryMode: true, suggestedName: fileName, generation: gen };
          }
          const p = target.path;
          if (/\.txt$/i.test(p)) {
            const slash = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
            const dir = slash >= 0 ? p.slice(0, slash + 1) : "";
            const base = slash >= 0 ? p.slice(slash + 1) : p;
            const dot = base.toLowerCase().endsWith(".txt") ? base.slice(0, -4) : base;
            const genDir = gen > 1 ? dir ? dir.replace(/\/+$/g, "") + "/" + String(gen) + "/" : String(gen) + "/" : dir;
            return { path: genDir + dot + "_" + cleanSuffix + ".txt", directoryMode: false, generation: gen };
          }
          const dirPath = gen > 1 ? p ? String(p).replace(/\/+$/g, "") + "/" + String(gen) : String(gen) : p;
          return { path: dirPath, directoryMode: true, suggestedName: fileName, generation: gen };
        };
      }
    };
    BackupServer = class {
      /** Binds path resolution to the API endpoint. */
      constructor(paths, baseUrl = "/api/backups") {
        this.paths = paths;
        this.baseUrl = baseUrl;
        /** Writes a file, appends a log, or requests generation cleanup. */
        this.put = async (route, path, content, extra = {}) => {
          const response = await fetch(this.baseUrl + route, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ path, content, ...extra })
          });
          const raw = await response.text();
          if (!response.ok) throw new Error("Backup request failed: " + response.status + " " + raw);
          try {
            return raw ? JSON.parse(raw) : { ok: true, path: String(path ?? "") };
          } catch {
            return { ok: true, path: String(path ?? ""), raw };
          }
        };
        /** Reads a saved backup file as text from the server. */
        this.fetchText = async (pathHint) => {
          const target = this.paths.normalizeScopePath(pathHint);
          const response = await fetch(this.baseUrl + "/file?path=" + encodeURIComponent(target.path));
          if (!response.ok) throw new Error("Backup restore failed: " + response.status + " " + await response.text());
          return await response.text();
        };
      }
    };
    BackupValues = class {
      /** Uses the active WebGL context for GPU readback. */
      constructor(gl, TexExamples2) {
        this.gl = gl;
        this.TexExamples = TexExamples2;
        /** Formats the texture grid as aligned, readable rows. */
        this.texturePreview = (tex, varName) => {
          if (!tex || tex.__backupType !== "texture2D") return "";
          const w = Number(tex.w ?? 0) || 0;
          const h = Number(tex.h ?? 0) || 0;
          const dim = Number(tex.dim ?? 1) || 1;
          const name = String(varName ?? "texture");
          const program = String(tex.program ?? "programNA");
          const values = Array.isArray(tex.data) ? tex.data : [];
          const formatScalar = (value) => {
            const num = Number(value);
            if (!Number.isFinite(num)) return String(value ?? "").padStart(10, " ");
            return num.toFixed(4).padStart(10, " ");
          };
          const lines = [name + " [" + w + " x " + h + "] " + program];
          for (let y = 0; y < h; y++) {
            const row = [];
            for (let x = 0; x < w; x++) {
              const base = (y * w + x) * dim;
              for (let c = 0; c < dim; c++) {
                row.push(formatScalar(values[base + c]));
              }
            }
            lines.push(row.join(" "));
          }
          return lines.join("\n");
        };
        /** Reads GPU pixels into a serializable texture snapshot. */
        this.readTexture2D = (tex) => {
          if (!tex || typeof tex !== "object" || !(tex instanceof WebGLTexture)) return null;
          const w = Number(tex.w ?? tex.width ?? 1) || 1;
          const h = Number(tex.h ?? tex.height ?? 1) || 1;
          const format = tex.format || this.TexExamples.RGBAFloat;
          const dim = format?.[0] === this.gl.RED ? 1 : format?.[0] === this.gl.RG ? 2 : format?.[0] === this.gl.RGB ? 3 : 4;
          const fbo = this.gl.createFramebuffer();
          this.gl.bindFramebuffer(this.gl.READ_FRAMEBUFFER, fbo);
          this.gl.framebufferTexture2D(this.gl.READ_FRAMEBUFFER, this.gl.COLOR_ATTACHMENT0, this.gl.TEXTURE_2D, tex, 0);
          this.gl.readBuffer(this.gl.COLOR_ATTACHMENT0);
          const data = new Float32Array(w * h * dim);
          this.gl.readPixels(0, 0, w, h, format[0], format[2], data);
          this.gl.bindFramebuffer(this.gl.READ_FRAMEBUFFER, null);
          this.gl.deleteFramebuffer(fbo);
          return { __backupType: "texture2D", w, h, dim, format: Array.from(format || []), unit: tex.unit, program: tex.__backupProgram, data: Array.from(data) };
        };
        /** Serializes a value, including a readable texture preview. */
        this.serializeValue = (value, varName) => {
          const tex = this.readTexture2D(value);
          if (tex) {
            const jsonLine = JSON.stringify({ varName, savedAt: (/* @__PURE__ */ new Date()).toISOString(), value: tex });
            return this.texturePreview(tex, varName) + "\n" + jsonLine;
          }
          if (value instanceof Float32Array || value instanceof Int32Array || value instanceof Uint32Array || value instanceof Uint8Array) {
            return JSON.stringify({ varName, savedAt: (/* @__PURE__ */ new Date()).toISOString(), value: { __backupType: value.constructor.name, data: Array.from(value) } });
          }
          try {
            return JSON.stringify({ varName, savedAt: (/* @__PURE__ */ new Date()).toISOString(), value });
          } catch {
            return String(value);
          }
        };
        /** Converts textures and typed arrays to JSON-safe values. */
        this.normalizeValue = (value, varName) => {
          const tex = this.readTexture2D(value);
          if (tex) return { varName, value: tex };
          if (value instanceof Float32Array || value instanceof Int32Array || value instanceof Uint32Array || value instanceof Uint8Array) {
            return { varName, value: { __backupType: value.constructor.name, data: Array.from(value) } };
          }
          return { varName, value };
        };
        /** Decodes the final JSON line or a plain numeric backup. */
        this.decodeValue = (text) => {
          try {
            const lines = String(text ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
            const jsonLine = lines.length ? lines[lines.length - 1] : "";
            const parsed = JSON.parse(jsonLine);
            return parsed && Object.prototype.hasOwnProperty.call(parsed, "value") ? parsed.value : parsed;
          } catch {
            const nums = text.trim().split(/[\s,;]+/).map(Number).filter(Number.isFinite);
            return nums.length ? new Float32Array(nums) : text;
          }
        };
      }
    };
    BackupGenerations = class {
      /** Starts with no counters or cleared scopes. */
      constructor(paths, server, generationContext) {
        this.paths = paths;
        this.server = server;
        this.generationContext = generationContext;
        /** Holds counters and cleanup state for the current model stamp. */
        this.drawGenerationState = { stamp: /* @__PURE__ */ Symbol("init"), counts: /* @__PURE__ */ new Map(), clearedScopes: /* @__PURE__ */ new Set() };
        /** Resets counters when the model stamp changes. */
        this.refreshGenerationState = () => {
          try {
            if (!this.generationContext().recomputeTau) return;
            const stamp = this.generationContext().tauModelStamp ?? "__recompute__";
            if (this.drawGenerationState.stamp !== stamp) {
              this.drawGenerationState.stamp = stamp;
              this.drawGenerationState.counts = /* @__PURE__ */ new Map();
              this.drawGenerationState.clearedScopes = /* @__PURE__ */ new Set();
            }
          } catch {
          }
        };
        /** Requests one cleanup per draw scope on recomputation. */
        this.clearDrawScopeGenerationsIfNeeded = async (pathHint) => {
          this.refreshGenerationState();
          try {
            if (!this.generationContext().recomputeTau) return;
            const target = this.paths.normalizeScopePath(pathHint);
            const key = String(target.path || "");
            if (this.drawGenerationState.clearedScopes.has(key)) return;
            this.drawGenerationState.clearedScopes.add(key);
            await this.server.put("/clear-generations", target.path, "");
          } catch (err) {
            console.warn("[backUp clear-generations] failed", pathHint, err);
          }
        };
        /** Returns the next numbered pass for one draw and shader. */
        this.nextDrawGeneration = (drawKind, pathHint, program, trackWithoutRecompute = false) => {
          this.refreshGenerationState();
          try {
            if (!trackWithoutRecompute && !this.generationContext().recomputeTau) return 1;
            const target = this.paths.normalizeScopePath(pathHint);
            const drawName = this.paths.safeName(drawKind || "draw");
            const programName = this.paths.safeName(program?.ID ?? program?.fragPath ?? program?.name ?? "program");
            const key = target.path + "::" + programName + "::" + drawName;
            const next = (this.drawGenerationState.counts.get(key) || 0) + 1;
            this.drawGenerationState.counts.set(key, next);
            return next;
          } catch {
            return 1;
          }
        };
      }
    };
    BackupDrawWriter = class {
      /** Shares path, server, codec, and iteration state with the public runtime. */
      constructor(paths, server, values, generations) {
        this.paths = paths;
        this.server = server;
        this.values = values;
        this.generations = generations;
        this.writes = /* @__PURE__ */ new Map();
        /** Captures uniforms and outputs, then uploads their snapshots. */
        this.storeDrawBlock = async (drawKind, pathHint, outputTextures, uniformEntries, program, options = {}) => {
          try {
            const drawName = this.paths.safeName(drawKind || "draw");
            const generation = this.generations.nextDrawGeneration(
              drawKind,
              pathHint,
              program,
              options?.maxBackUpIterations !== void 0 || options?.priority !== void 0
            );
            const maximum = Number(options?.maxBackUpIterations);
            const limit = Number.isInteger(maximum) && maximum > 0 ? maximum : Infinity;
            const priority = String(options?.priority || "first").toLowerCase();
            const every = /^each-(\d+)$/.exec(priority);
            if (priority !== "first" && priority !== "last" && (!every || Number(every[1]) < 1)) {
              throw new Error(`Prioridad de backup invalida: ${priority}`);
            }
            if (priority === "first" && generation > limit) return { ok: true, skipped: true };
            if (every && ((generation - 1) % Number(every[1]) !== 0 || Math.ceil(generation / Number(every[1])) > limit)) {
              return { ok: true, skipped: true };
            }
            const outputs = Array.isArray(outputTextures) ? outputTextures.filter(Boolean) : [];
            const outputSet = new Set(outputs.map((item) => item?.tex).filter(Boolean));
            const programTextures = Array.isArray(program?.textures) ? program.textures.filter((tex) => tex && !outputSet.has(tex)) : [];
            const prependedInputs = programTextures.map((tex, idx) => this.values.normalizeValue(tex, tex.__backupVarName || tex.__backupUniformName || "inputTex" + idx));
            const normalizedUniforms = (Array.isArray(uniformEntries) ? uniformEntries : []).map((entry) => ({
              kind: entry?.kind || "uniform",
              name: entry?.name || "uniform",
              ...this.values.normalizeValue(entry?.value, entry?.name || "uniform")
            }));
            const serializedOutputs = outputs.map((output) => {
              const outputName = output?.name || "output";
              try {
                return { outputName, ok: true, payload: this.values.serializeValue(output?.tex, outputName) };
              } catch (err) {
                return {
                  outputName,
                  ok: false,
                  payload: JSON.stringify({
                    varName: outputName,
                    savedAt: (/* @__PURE__ */ new Date()).toISOString(),
                    error: String(err)
                  })
                };
              }
            });
            const uniformPayload = JSON.stringify({
              source: drawKind,
              savedAt: (/* @__PURE__ */ new Date()).toISOString(),
              entries: [
                ...prependedInputs.map((entry) => ({ kind: "programTexture", name: entry.varName, value: entry.value })),
                ...normalizedUniforms
              ]
            });
            const scope = this.paths.normalizeScopePath(pathHint).path;
            const prior = this.writes.get(scope) || Promise.resolve();
            const work = prior.catch(() => void 0).then(async () => {
              await this.generations.clearDrawScopeGenerationsIfNeeded(pathHint);
              const uniformTarget = this.paths.resolveMultiTarget(pathHint, drawName, "uniforms", generation);
              await this.server.put("/file", uniformTarget.path, uniformPayload, uniformTarget.directoryMode ? { directoryMode: true, suggestedName: uniformTarget.suggestedName } : {});
              for (const snapshot of serializedOutputs) {
                try {
                  const outputTarget = this.paths.resolveMultiTarget(pathHint, drawName, this.paths.safeName(snapshot.outputName), generation);
                  await this.server.put("/file", outputTarget.path, snapshot.payload, outputTarget.directoryMode ? { directoryMode: true, suggestedName: outputTarget.suggestedName } : {});
                  if (!snapshot.ok) {
                    console.warn("[backUp draw] stored output fallback payload", snapshot.outputName, pathHint);
                  }
                } catch (err) {
                  console.error("[backUp draw] output store failed", snapshot.outputName, pathHint, err);
                }
              }
              if (priority === "last" && Number.isFinite(limit) && generation > limit) {
                const old = this.paths.resolveMultiTarget(pathHint, drawName, "uniforms", generation - limit);
                if (old.directoryMode) {
                  await this.server.put("/clear-generation", old.path, "", { prefix: drawName + "_" });
                } else {
                  const previous = [old, ...serializedOutputs.map((snapshot) => this.paths.resolveMultiTarget(pathHint, drawName, this.paths.safeName(snapshot.outputName), generation - limit))];
                  const folder = old.path.replace(/\/[^/]*$/, "");
                  await this.server.put("/clear-generation", folder, "", {
                    filenames: previous.map((item) => item.path.slice(folder.length + 1))
                  });
                }
              }
              return { ok: true };
            });
            this.writes.set(scope, work);
            void work.then(
              () => {
                if (this.writes.get(scope) === work) this.writes.delete(scope);
              },
              () => {
                if (this.writes.get(scope) === work) this.writes.delete(scope);
              }
            );
            return await work;
          } catch (err) {
            console.error("[backUp draw] failed", drawKind, pathHint, err);
            return { ok: false, error: String(err) };
          }
        };
      }
    };
    BackupReader = class {
      /** Connects API text retrieval with value decoding. */
      constructor(server, values) {
        this.server = server;
        this.values = values;
        /** Fills a texture or returns an array/scalar from a backup. */
        this.restoreInto = async (target, pathHint) => {
          const value = await this.readBackup(pathHint);
          if (target && typeof target.fill === "function" && value?.__backupType === "texture2D") {
            target.fill(new Float32Array(value.data || []), 0, 0, value.w, value.h);
            return target;
          }
          if (value?.__backupType && Array.isArray(value.data)) return new Float32Array(value.data);
          return value;
        };
      }
      /** Reads one backup without changing a target object. */
      async readBackup(pathHint) {
        return this.values.decodeValue(await this.server.fetchText(pathHint));
      }
    };
    BackupConsoleLogger = class {
      /** Uses the same scoped path and HTTP server as other backup operations. */
      constructor(paths, server) {
        this.paths = paths;
        this.server = server;
        /** Installs console mirrors for one DSL log destination. */
        this.log = async (pathHint) => {
          const target = this.paths.normalizeScopePath(pathHint);
          const p = target.path;
          const prevLog = console.log.bind(console);
          const prevWarn = console.warn.bind(console);
          const prevError = console.error.bind(console);
          const append = (level, args) => {
            const line = "[" + (/* @__PURE__ */ new Date()).toISOString() + "] " + level + " " + args.map((a) => {
              try {
                return typeof a === "string" ? a : JSON.stringify(a);
              } catch {
                return String(a);
              }
            }).join(" ") + "\n";
            this.server.put("/append", p, line, target.directoryMode ? { directoryMode: true, suggestedName: "log_" + this.paths.stamp() + ".txt" } : {}).catch(prevError);
          };
          console.log = (...args) => {
            prevLog(...args);
            append("log", args);
          };
          console.warn = (...args) => {
            prevWarn(...args);
            append("warn", args);
          };
          console.error = (...args) => {
            prevError(...args);
            append("error", args);
          };
          console.log("[backUp log]", p);
        };
      }
    };
    BackupRuntime = class {
      /** Connects the browser WebGL context and recomputation state to the backup API. */
      constructor(gl, TexExamples2, defaultScope, generationContext = () => ({})) {
        this.taggedValues = /* @__PURE__ */ new Map();
        /** Stores one named value at a DSL path hint. */
        this.store = async (value, varName, pathHint) => {
          try {
            const target = this.paths.normalizeScopePath(pathHint);
            const result = await this.server.put("/file", target.path, this.values.serializeValue(value, varName), target.directoryMode ? { directoryMode: true, suggestedName: this.paths.defaultPath(value, varName) } : {});
            console.log("[backUp store]", result.path);
            return result;
          } catch (err) {
            console.error("[backUp store] failed", err);
            return { ok: false, error: String(err) };
          }
        };
        /** Restores a texture in place or returns decoded scalar/array data. */
        this.restoreInto = (target, pathHint) => this.reader.restoreInto(target, pathHint);
        /** Mirrors console messages to a backup log file. */
        this.log = (pathHint) => this.logger.log(pathHint);
        /** Captures all outputs of one draw block. */
        this.storeDrawBlock = (drawKind, pathHint, outputTextures, uniformEntries, program, options = {}) => this.draws.storeDrawBlock(drawKind, pathHint, outputTextures, uniformEntries, program, options);
        this.paths = new BackupPaths(defaultScope);
        this.server = new BackupServer(this.paths);
        this.values = new BackupValues(gl, TexExamples2);
        this.generations = new BackupGenerations(this.paths, this.server, generationContext);
        this.draws = new BackupDrawWriter(this.paths, this.server, this.values, this.generations);
        this.reader = new BackupReader(this.server, this.values);
        this.logger = new BackupConsoleLogger(this.paths, this.server);
      }
      /** Reads one backup value without mutating an existing target. */
      async readBackup(pathHint) {
        return this.reader.readBackup(pathHint);
      }
      /** Saves the latest value observed at a tagged DSL block, at most once per second. */
      captureTaggedValue(block, tag, name, value) {
        const key = [block, tag, name].map(this.paths.safeName).join("_");
        const previous = this.taggedValues.get(key);
        const now = Date.now();
        if (previous?.pending || previous && now - previous.time < 1e3) return;
        let formatted;
        try {
          formatted = JSON.stringify(value) ?? String(value);
        } catch {
          formatted = String(value);
        }
        if (formatted.length > 4096) formatted = formatted.slice(0, 4096) + "...";
        if (previous && previous.value === formatted) {
          previous.time = now;
          return;
        }
        const state = { time: now, pending: true, value: formatted };
        this.taggedValues.set(key, state);
        const scope = this.paths.normalizeScopePath("./.dnti-tags/").path.replace(/\/+$/, "");
        void this.server.put("/file", `${scope}/${key}.json`, JSON.stringify({ block, tag, name, value: formatted, at: new Date(now).toISOString() })).catch(() => {
          state.time = Date.now() + 3e4;
          state.value = "";
        }).finally(() => {
          state.pending = false;
        });
      }
    };
    runtimeFeature = {
      imports: ['import { BackupRuntime } from "/Code/WebGL/runtime/BackupRuntime.js";'],
      setup: ({ backupScope }) => [
        `const backupRuntime = new BackupRuntime(gl, TexExamples, ${JSON.stringify(backupScope)}, () => ({`,
        `    recomputeTau: typeof recomputeTau !== "undefined" && !!recomputeTau,`,
        `    tauModelStamp: typeof tauModelStamp !== "undefined" ? tauModelStamp : undefined`,
        `}));`,
        `const readBackup = (path: string) => backupRuntime.readBackup(path);`
      ]
    };
    detectUse = ({ source }) => /\bbackUp\s*(?::|store\b|restore\b|log\b)|\breadBackup\s*\(|\b\w+\s+-\s*[A-Za-z0-9_]+\s*-[^\n]*\{[A-Za-z_$][\w$]*\}[^\n]*-\s*\{/i.test(source);
  }
});

// src/dependencies/Code/WebGL/runtime/RuntimeLetSource.ts
var RuntimeLetSource_exports = {};
__export(RuntimeLetSource_exports, {
  RuntimeLetSource: () => RuntimeLetSource,
  detectUse: () => detectUse2,
  runtimeFeature: () => runtimeFeature2
});
var RuntimeLetSource, runtimeFeature2, detectUse2;
var init_RuntimeLetSource = __esm({
  "src/dependencies/Code/WebGL/runtime/RuntimeLetSource.ts"() {
    RuntimeLetSource = class {
      /** Resolves relative paths against the generated module URL. */
      constructor(baseUrl) {
        this.baseUrl = baseUrl;
        /** Keeps one parsed value per absolute URL. */
        this.cache = /* @__PURE__ */ new Map();
        /** Converts a text value into a JSON-like scalar where possible. */
        this.coerceRuntimeLetValue = (raw) => {
          const text = String(raw ?? "").trim();
          if (!text) return void 0;
          if (/^(true|false)$/i.test(text)) return text.toLowerCase() === "true";
          if (/^null$/i.test(text)) return null;
          if (/^[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(text)) return Number(text);
          if (text.startsWith("[") && text.endsWith("]") || text.startsWith("{") && text.endsWith("}")) {
            try {
              return JSON.parse(text);
            } catch {
            }
          }
          if (text.startsWith('"') && text.endsWith('"') || text.startsWith("'") && text.endsWith("'")) {
            return text.slice(1, -1);
          }
          return text;
        };
        /** Makes array entries addressable by their object keys. */
        this.mergeRuntimeLetArray = (arr) => {
          const out = { __array: arr };
          if (arr.every((item) => item && typeof item === "object" && !Array.isArray(item))) {
            for (const item of arr) Object.assign(out, item);
          }
          return out;
        };
        /** Parses comma- or newline-delimited `name=value` text. */
        this.parseRuntimeLetText = (text) => {
          const out = {};
          const chunks = String(text ?? "").split(/[\r\n]+/).flatMap((line) => line.split(","));
          for (const chunk of chunks) {
            const entry = chunk.trim();
            if (!entry) continue;
            const eq = entry.indexOf("=");
            if (eq < 0) {
              out[entry] = true;
              continue;
            }
            const key = entry.slice(0, eq).trim();
            const value = entry.slice(eq + 1).trim();
            if (key) out[key] = this.coerceRuntimeLetValue(value);
          }
          return out;
        };
        /** Fetches, decodes, and caches one external variable source. */
        this.load = async (sourcePath) => {
          const rawPath = String(sourcePath ?? "").trim();
          if (!rawPath) return {};
          const resolvedPath = new URL(rawPath, this.baseUrl).toString();
          if (this.cache.has(resolvedPath)) return this.cache.get(resolvedPath);
          const response = await fetch(resolvedPath);
          if (!response.ok) throw new Error("Could not load let source: " + rawPath + " (" + response.status + ")");
          let parsed = {};
          if (/\.json(?:$|\?)/i.test(rawPath)) {
            const json = await response.json();
            if (Array.isArray(json)) parsed = this.mergeRuntimeLetArray(json);
            else if (json && typeof json === "object") parsed = json;
            else parsed = { __array: json };
          } else {
            parsed = this.parseRuntimeLetText(await response.text());
          }
          this.cache.set(resolvedPath, parsed);
          return parsed;
        };
      }
    };
    runtimeFeature2 = {
      imports: ['import { RuntimeLetSource } from "/Code/WebGL/runtime/RuntimeLetSource.js";'],
      setup: () => ["const runtimeLetSource = new RuntimeLetSource(import.meta.url);"]
    };
    detectUse2 = ({ source }) => /\b(?:let|var)\s+[^={\n]+?\s*\{/m.test(source);
  }
});

// src/dependencies/Code/WebGL/runtime/ShaderFilterSet.ts
var ShaderFilterSet_exports = {};
__export(ShaderFilterSet_exports, {
  ShaderFilterSet: () => ShaderFilterSet,
  detectUse: () => detectUse3,
  runtimeFeature: () => runtimeFeature3
});
var ShaderFilterSet, runtimeFeature3, detectUse3;
var init_ShaderFilterSet = __esm({
  "src/dependencies/Code/WebGL/runtime/ShaderFilterSet.ts"() {
    ShaderFilterSet = class {
      /** Retains rules without evaluating DSL expressions before shader load. */
      constructor(rules) {
        this.rules = rules;
      }
      /** Builds the stage- and file-specific source transform. */
      make(stage, filePathRaw) {
        return (source) => {
          let out = String(source ?? "");
          const filePath = String(filePathRaw ?? "");
          for (const rule of this.rules) {
            if (rule.stage !== "both" && rule.stage !== stage) continue;
            const filePattern = rule.filePattern();
            if (filePattern != null && filePattern !== "*") {
              const matches = filePattern instanceof RegExp ? (filePattern.lastIndex = 0, filePattern.test(filePath)) : filePath.includes(String(filePattern));
              if (!matches) continue;
            }
            const pattern = rule.searchPattern();
            const search = pattern instanceof RegExp ? new RegExp(pattern.source, pattern.flags) : String(pattern ?? "");
            const replacement = String(rule.replacement() ?? "");
            out = search instanceof RegExp ? out.replace(search, replacement) : out.split(search).join(replacement);
          }
          return out;
        };
      }
    };
    runtimeFeature3 = {
      imports: ['import { ShaderFilterSet } from "/Code/WebGL/runtime/ShaderFilterSet.js";'],
      setup: ({ shaderFilterRules }) => [`const shaderFilters = new ShaderFilterSet([${shaderFilterRules}]);`]
    };
    detectUse3 = ({ shaderFilterRules }) => !!shaderFilterRules;
  }
});

// src/dependencies/Code/HTML/HtmlControls.ts
var HtmlControls_exports = {};
__export(HtmlControls_exports, {
  HtmlControl: () => HtmlControl,
  HtmlUI: () => HtmlUI,
  controlTemplates: () => controlTemplates,
  detectUse: () => detectUse4,
  runtimeFeature: () => runtimeFeature4
});
var controlTemplates, HtmlControl, HtmlUI, runtimeFeature4, detectUse4;
var init_HtmlControls = __esm({
  "src/dependencies/Code/HTML/HtmlControls.ts"() {
    controlTemplates = {
      Slider: { tag: "input", attributes: { type: "range", step: "0.001" } },
      NumberSelect: { tag: "input", attributes: { type: "number", step: "0.001" } },
      Select: { tag: "select", attributes: {} },
      Checkbox: { tag: "input", attributes: { type: "checkbox" } },
      Button: { tag: "button", attributes: { type: "button" } },
      TextInput: { tag: "input", attributes: { type: "text" } },
      Output: { tag: "output", attributes: {} }
    };
    HtmlControl = class {
      /** Connect a generated native element and initialize it without emitting artificial user events. */
      constructor(ui, kind, id2, options = {}) {
        this.ui = ui;
        this.kind = kind;
        this.id = id2;
        this.optionValues = [];
        this.handlers = /* @__PURE__ */ new Map();
        this.removers = [];
        this.listened = /* @__PURE__ */ new Set();
        this.disposed = false;
        const element = document.getElementById(id2);
        if (!element || element.tagName.toLowerCase() !== controlTemplates[kind].tag) throw new Error(`Missing or incompatible HTML ${kind}: ${id2}`);
        this.element = element;
        if ((kind === "Slider" || kind === "NumberSelect") && !element.hasAttribute("value")) element.value = String(options.min ?? 0);
        if (kind === "Select") this.optionValues = Array.from(element.options).map((option) => option.value);
        this.configure(options);
        this.committed = this.read();
        this.binding = options.bind;
        this.binding?.(this.committed);
        for (const name of ["input", "change", "click"]) this.listen(name);
      }
      /** Register native events once; additional DOM/custom events are connected on demand. */
      listen(name) {
        if (this.listened.has(name)) return;
        this.listened.add(name);
        const listener = (event) => {
          try {
            const value = this.read();
            void this.ui.enqueue(async () => {
              this.committed = value;
              this.binding?.(value);
              await this.handlers.get(name)?.(event);
            });
          } catch (error) {
            this.ui.report(error);
          }
        };
        this.element.addEventListener(name, listener);
        this.removers.push(() => this.element.removeEventListener(name, listener));
      }
      /** Last committed event value, rather than the value of a later queued DOM event. */
      get value() {
        return this.committed;
      }
      /** Assigning a value follows the same binding/event path as user input. */
      set value(value) {
        this.setValue(value);
      }
      /** Replace the callback associated with one native event without duplicating listeners. */
      on(name, handler) {
        if (this.disposed || !/^[A-Za-z][\w:-]*$/.test(name)) throw new Error(`Disposed control or invalid event: ${name}`);
        this.listen(name);
        this.handlers.set(name, handler);
        return this;
      }
      get onInput() {
        return this.handlers.get("input");
      }
      set onInput(handler) {
        if (handler) this.on("input", handler);
        else this.handlers.delete("input");
      }
      get onChange() {
        return this.handlers.get("change");
      }
      set onChange(handler) {
        if (handler) this.on("change", handler);
        else this.handlers.delete("change");
      }
      get onClick() {
        return this.handlers.get("click");
      }
      set onClick(handler) {
        if (handler) this.on("click", handler);
        else this.handlers.delete("click");
      }
      /** Read the native representation, preserving the original value type of select options. */
      read() {
        const input = this.element;
        if (this.kind === "Slider" || this.kind === "NumberSelect") {
          if (!Number.isFinite(input.valueAsNumber) || !input.checkValidity()) throw new Error(`Invalid numeric value for ${this.id}`);
          return input.valueAsNumber;
        }
        if (this.kind === "Checkbox") return input.checked;
        if (this.kind === "Select") return this.optionValues[this.element.selectedIndex];
        if (this.kind === "Output" || this.kind === "Button") return this.element.textContent;
        return input.value;
      }
      /** Change min/max/step and optionally vertical orientation; explicitly emit to update a linked variable. */
      range(min, max, step = 1e-3, vertical = false) {
        if (![min, max, step].every(Number.isFinite) || max < min || step <= 0) throw new Error(`Invalid range for ${this.id}`);
        const input = this.element;
        input.min = String(min);
        input.max = String(max);
        input.step = String(step);
        const value = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : min;
        const steps = Math.min(Math.floor((max - min) / step + 1e-9), Math.max(0, Math.round((value - min) / step)));
        input.value = String(Number((min + steps * step).toPrecision(15)));
        if (vertical) {
          input.style.writingMode = "vertical-lr";
          input.style.direction = "rtl";
        } else {
          input.style.removeProperty("writing-mode");
          input.style.removeProperty("direction");
        }
        this.committed = this.read();
        this.binding?.(this.committed);
        return this;
      }
      /** Replace select entries while retaining values as strings, numbers or caller-defined objects. */
      choices(values) {
        if (this.kind !== "Select" || !values.length) throw new Error(`Select ${this.id} needs nonempty choices`);
        this.element.replaceChildren();
        this.optionValues = [];
        for (const value of values) {
          const entry = typeof value === "object" ? value : { label: String(value), value };
          const option = document.createElement("option");
          option.value = String(this.optionValues.length);
          option.textContent = entry.label;
          this.optionValues.push(entry.value);
          this.element.append(option);
        }
        this.committed = this.read();
        return this;
      }
      /** Configure a control without dispatching events; event bindings update on the next emitted change. */
      configure(options) {
        if (this.kind === "Slider" || this.kind === "NumberSelect") {
          const input = this.element;
          this.range(options.min ?? (input.min ? Number(input.min) : 0), options.max ?? (input.max ? Number(input.max) : 100), options.step ?? (input.step ? Number(input.step) : 1e-3), options.vertical ?? false);
        }
        if (options.choices) this.choices(options.choices);
        if (options.label !== void 0) {
          if (this.kind === "Button" || this.kind === "Output") this.element.textContent = options.label;
          else this.element.setAttribute("aria-label", options.label);
        }
        if (options.bind) this.binding = options.bind;
        if (options.value !== void 0) this.setValue(options.value, false);
        return this;
      }
      /** Set a value, optionally notifying bindings and onInput listeners through the event queue. */
      setValue(value, emit = true) {
        const input = this.element;
        if (this.kind === "Checkbox") input.checked = Boolean(value);
        else if (this.kind === "Select") {
          const index = this.optionValues.findIndex((item) => Object.is(item, value));
          if (index < 0) throw new Error(`Unknown option for ${this.id}`);
          this.element.selectedIndex = index;
        } else if (this.kind === "Button" || this.kind === "Output") this.element.textContent = String(value);
        else input.value = String(value);
        this.committed = this.read();
        if (emit) this.element.dispatchEvent(new Event("input", { bubbles: true }));
        else this.binding?.(this.committed);
        return this;
      }
      /** Remove callbacks/listeners without removing the authored HTML element. */
      dispose() {
        this.disposed = true;
        this.removers.forEach((remove) => remove());
        this.removers.length = 0;
        this.handlers.clear();
        this.listened.clear();
        this.binding = void 0;
      }
    };
    HtmlUI = class {
      constructor() {
        this.controls = /* @__PURE__ */ new Map();
        this.tail = Promise.resolve();
        this.disposed = false;
      }
      /** Register each ID once, matching the native tag generated from its template placeholder. */
      control(kind, id2, options = {}) {
        if (this.disposed || this.controls.has(id2)) throw new Error(`Disposed UI or duplicate control: ${id2}`);
        const control = new HtmlControl(this, kind, id2, options);
        this.controls.set(id2, control);
        return control;
      }
      /** Serialize native events across all controls and route asynchronous failures to the error outlet. */
      enqueue(callback) {
        const operation = this.tail.catch(() => {
        }).then(async () => {
          if (!this.disposed) {
            await callback();
            const outlet = document.querySelector("[data-dnti-errors]");
            if (outlet) outlet.textContent = "";
          }
        });
        this.tail = operation.catch((error) => this.report(error));
        return this.tail;
      }
      /** Create a callable serialized step; its queue is independent so awaiting it inside an event cannot deadlock. */
      step(name, callback) {
        let tail = Promise.resolve();
        return (event) => {
          const operation = tail.catch(() => {
          }).then(async () => {
            if (this.disposed) throw new Error(`Disposed step: ${name}`);
            try {
              await callback(event);
            } catch (error) {
              throw new Error(`Step ${name}: ${String(error)}`);
            }
          });
          tail = operation;
          return operation;
        };
      }
      /** Fill arrays in place, preserving references held by calculations or snippets. */
      readInto(target, controls) {
        const values = controls.map((control) => control.value);
        if (Array.isArray(target)) {
          target.splice(0, target.length, ...values);
          return target;
        }
        if (target instanceof Float32Array || target instanceof Int32Array || target instanceof Uint32Array) {
          if (target.length !== values.length || values.some((value) => typeof value !== "number" || !Number.isFinite(value))) throw new Error("Control values must match the numeric typed array shape");
          if (target instanceof Float32Array && values.some((value) => !Number.isFinite(Math.fround(value)))) throw new Error("Control value does not fit f32");
          if (!(target instanceof Float32Array) && values.some((value) => !Number.isInteger(value) || value < (target instanceof Uint32Array ? 0 : -2147483648) || value > (target instanceof Uint32Array ? 4294967295 : 2147483647))) throw new Error("Control value does not fit the integer array");
          target.set(values);
          return target;
        }
        if (controls.length !== 1) throw new Error("Multiple controls require an array destination");
        return values[0];
      }
      /** Display errors in an authored outlet, falling back to the browser console. */
      report(error) {
        const outlet = document.querySelector("[data-dnti-errors]");
        if (outlet) outlet.textContent = String(error);
        else console.error(error);
      }
      /** Await committed UI events, including any steps awaited by their callbacks. */
      async settled() {
        await this.tail;
      }
      /** Remove listeners and ignore queued events; already submitted GPU work is not cancelled. */
      dispose() {
        this.disposed = true;
        this.controls.forEach((control) => control.dispose());
        this.controls.clear();
      }
    };
    runtimeFeature4 = {
      imports: ['import { HtmlUI } from "/Code/HTML/HtmlControls.js";'],
      setup: () => ["const htmlUI = new HtmlUI();"]
    };
    detectUse4 = ({ source }) => /^\s*(?:html\s+["']|(?:[A-Za-z_]\w*\s*=\s*)?(?:Slider|NumberSelect|Select|Checkbox|Button|TextInput|Output)\s+["']|step\s+[A-Za-z_]\w*\s*\{|(?:event|onInput|onChange|onClick)\s+)/m.test(source) || /\bhtmlUI\.(?:control|step|readInto)\s*\(/.test(source);
  }
});

// src/dependencies/Code/WebGPU/GPUStruct.ts
var GPUStruct;
var init_GPUStruct = __esm({
  "src/dependencies/Code/WebGPU/GPUStruct.ts"() {
    GPUStruct = class _GPUStruct {
      /** Infer fields from initial values, with an optional explicit type per field. */
      constructor(values, schema = {}) {
        const fields = [];
        let offset = 0;
        for (const [name, value] of Object.entries(values)) {
          _GPUStruct.identifier(name);
          const type = schema[name] ?? _GPUStruct.infer(value);
          const components = type === "mat4x4<f32>" ? 16 : Number(/^vec([234])</.exec(type)?.[1] ?? 1);
          if (!/^(f32|i32|u32|vec[234]<(f32|i32|u32)>|mat4x4<f32>)$/.test(type)) {
            throw new Error(`Unsupported GPU field type: ${type}`);
          }
          const alignment = components === 1 ? 4 : components === 2 ? 8 : 16;
          offset = Math.ceil(offset / alignment) * alignment;
          fields.push({ name, type, offset, components });
          offset += components * 4;
        }
        if (!fields.length) throw new Error("A GPU structure needs at least one field");
        for (const name of Object.keys(schema)) {
          if (!Object.prototype.hasOwnProperty.call(values, name)) throw new Error(`Schema field has no initial value: ${name}`);
        }
        this.fields = fields;
        this.byteLength = Math.ceil(offset / 16) * 16;
        this.pack(values);
      }
      /** Validate names before inserting them into generated WGSL declarations. */
      static identifier(name) {
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || name === "_" || name.startsWith("__") || name.startsWith("dnti")) {
          throw new Error(`Invalid or reserved GPU name: ${name}`);
        }
        return name;
      }
      /** Infer one field; ambiguous or unsupported shapes must be specified differently. */
      static infer(value) {
        if (typeof value === "boolean") return "u32";
        if (typeof value === "number") return "f32";
        if (!Array.isArray(value) && !(value instanceof Float32Array) && !(value instanceof Int32Array) && !(value instanceof Uint32Array)) throw new Error("GPU fields must be numeric scalars, vectors or matrices; declare nested data separately");
        const scalar = value instanceof Int32Array ? "i32" : value instanceof Uint32Array ? "u32" : "f32";
        if (value.length >= 2 && value.length <= 4) return `vec${value.length}<${scalar}>`;
        if (value.length === 16 && scalar === "f32") return "mat4x4<f32>";
        throw new Error("GPU fields must be scalars, vectors of 2-4 values, or a 4x4 float matrix");
      }
      /** Emit a WGSL struct matching the packed offsets; matrices are column-major. */
      declaration(name) {
        _GPUStruct.identifier(name);
        return `struct ${name} {
${this.fields.map((field) => `    ${field.name}: ${field.type},`).join("\n")}
};`;
      }
      /** Pack complete values, rejecting invalid integers, nonfinite values and wrong lengths. */
      pack(values) {
        for (const name of Object.keys(values)) {
          if (!this.fields.some((field) => field.name === name)) throw new Error(`Unknown GPU field: ${name}`);
        }
        const bytes = new Uint8Array(this.byteLength);
        const view = new DataView(bytes.buffer);
        for (const field of this.fields) {
          const value = values[field.name];
          if (value === void 0) throw new Error(`Missing GPU field: ${field.name}`);
          const components = typeof value === "number" || typeof value === "boolean" ? [Number(value)] : value;
          if (components.length !== field.components) throw new Error(`Wrong component count for ${field.name}`);
          const scalar = field.type.includes("u32") ? "u32" : field.type.includes("i32") ? "i32" : "f32";
          for (let i = 0; i < components.length; i++) {
            const number = components[i];
            if (!Number.isFinite(number)) throw new Error(`Nonfinite GPU value in ${field.name}`);
            if (scalar !== "f32" && (!Number.isInteger(number) || number < (scalar === "u32" ? 0 : -2147483648) || number > (scalar === "u32" ? 4294967295 : 2147483647))) {
              throw new Error(`Value does not fit ${scalar}: ${field.name}`);
            }
            if (scalar === "f32" && !Number.isFinite(Math.fround(number))) throw new Error(`Value does not fit f32: ${field.name}`);
            const offset = field.offset + i * 4;
            if (scalar === "u32") view.setUint32(offset, number, true);
            else if (scalar === "i32") view.setInt32(offset, number, true);
            else view.setFloat32(offset, number, true);
          }
        }
        return bytes;
      }
    };
  }
});

// src/dependencies/Code/WebGPU/webgpuMan.ts
var BUFFER, TEXTURE, STAGE, WebGPUMan, GPUDataBuffer, GPUUniforms, GPUImage, GPUImageSampler, GPUCommandBatch, GPUProgram, GPUComputeProgram, GPURenderProgram;
var init_webgpuMan = __esm({
  "src/dependencies/Code/WebGPU/webgpuMan.ts"() {
    init_GPUStruct();
    init_GPUStruct();
    BUFFER = { MAP_READ: 1, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128 };
    TEXTURE = { COPY_SRC: 1, COPY_DST: 2, BINDING: 4, STORAGE: 8, ATTACHMENT: 16 };
    STAGE = { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
    WebGPUMan = class _WebGPUMan {
      /** Wrap a device directly, optionally configuring a canvas for presentation. */
      constructor(device, options = {}, ownsDevice = false) {
        this.device = device;
        this.resources = /* @__PURE__ */ new Set();
        this.programs = /* @__PURE__ */ new Set();
        this.disposed = false;
        this.ownsDevice = ownsDevice;
        this.format = options.format ?? options.gpu?.getPreferredCanvasFormat() ?? globalThis.navigator?.gpu?.getPreferredCanvasFormat() ?? "bgra8unorm";
        if (options.canvas) this.attachCanvas(options.canvas, options.alphaMode);
      }
      get context() {
        return this.canvasContext;
      }
      get canvas() {
        return this.canvasElement;
      }
      /** Select an adapter unless an existing device was supplied; never request all limits blindly. */
      static async create(options = {}) {
        if (options.device) return new _WebGPUMan(options.device, options);
        const gpu = options.gpu ?? globalThis.navigator?.gpu;
        if (!gpu) throw new Error("WebGPU is unavailable; in Node.js pass { gpu } or { device }");
        const adapter = await gpu.requestAdapter(options.adapter ?? { powerPreference: "high-performance" });
        if (!adapter) throw new Error("No compatible WebGPU adapter found");
        const device = await adapter.requestDevice(options.deviceOptions);
        try {
          return new _WebGPUMan(device, { ...options, gpu }, true);
        } catch (error) {
          device.destroy();
          throw error;
        }
      }
      /** Reject new operations after disposal. */
      assertAlive() {
        if (this.disposed) throw new Error("WebGPU manager has been disposed");
      }
      /** Attach presentation after compute initialization without creating another device. */
      attachCanvas(canvas, alphaMode = "opaque") {
        this.assertAlive();
        const context = canvas.getContext("webgpu");
        if (!context) throw new Error("Cannot create a WebGPU canvas context");
        context.configure({ device: this.device, format: this.format, alphaMode });
        if (this.canvasContext && this.canvasContext !== context) this.canvasContext.unconfigure();
        this.canvasContext = context;
        this.canvasElement = canvas;
        return this;
      }
      /** Report enabled device features and the limits used to validate this library's resources. */
      capabilities() {
        this.assertAlive();
        const names = ["maxBufferSize", "maxStorageBufferBindingSize", "maxUniformBufferBindingSize", "maxTextureDimension2D", "maxBindGroups", "maxBindingsPerBindGroup", "maxComputeWorkgroupSizeX", "maxComputeWorkgroupSizeY", "maxComputeWorkgroupSizeZ", "maxComputeInvocationsPerWorkgroup", "maxComputeWorkgroupsPerDimension"];
        return { features: Array.from(this.device.features), limits: Object.fromEntries(names.map((name) => [name, this.device.limits[name]])) };
      }
      /** Upload an array, or allocate a number of scalar elements; numbers default to f32. */
      buffer(data, options = {}) {
        this.assertAlive();
        return new GPUDataBuffer(this, data, options);
      }
      /** Create float or integer vertex data without manually specifying usage flags. */
      vertexBuffer(data, options = {}) {
        return this.buffer(data, { ...options, usage: options.usage ?? BUFFER.VERTEX | BUFFER.STORAGE | BUFFER.COPY_SRC | BUFFER.COPY_DST });
      }
      /** Create unsigned 32-bit indices, still copyable and usable by compute programs. */
      indexBuffer(data, options = {}) {
        return this.buffer(data, { ...options, type: "u32", usage: options.usage ?? BUFFER.INDEX | BUFFER.STORAGE | BUFFER.COPY_SRC | BUFFER.COPY_DST });
      }
      /** Allocate structured uniforms whose field types can be inferred or supplied. */
      uniforms(values, schema = {}, label) {
        this.assertAlive();
        return new GPUUniforms(this, values, schema, label);
      }
      /** Create a 2D image; dimensions default to the attached canvas when available. */
      texture(options = {}) {
        this.assertAlive();
        return new GPUImage(this, options);
      }
      /** Create a sampler, defaulting to nearest sampling and clamped coordinates. */
      sampler(options = {}) {
        this.assertAlive();
        return new GPUImageSampler(this, options);
      }
      /** Construct a compute program from a WGSL body or explicit complete source. */
      compute(code, options = {}) {
        this.assertAlive();
        const program = new GPUComputeProgram(this, code, options);
        this.programs.add(program);
        return program;
      }
      /** Construct a render program, using a fullscreen triangle if no vertex entry is specified. */
      render(code, options = {}) {
        this.assertAlive();
        const program = new GPURenderProgram(this, code, options);
        this.programs.add(program);
        return program;
      }
      /** Group several GPU operations into a single command-buffer submission. */
      batch(label) {
        this.assertAlive();
        return new GPUCommandBatch(this, label);
      }
      /** Wait for submitted work; run/draw themselves only submit or encode commands. */
      async done() {
        this.assertAlive();
        await this.device.queue.onSubmittedWorkDone();
        return this;
      }
      /** Compile WGSL and report source locations before creating a pipeline. */
      async shader(code, label) {
        this.assertAlive();
        const module2 = this.device.createShaderModule({ code, label });
        const info = await module2.getCompilationInfo();
        const errors = info.messages.filter((message) => message.type === "error");
        if (errors.length) throw new Error(errors.map((error) => `${label ?? "WGSL"}:${error.lineNum}:${error.linePos} ${error.message}`).join("\n"));
        return module2;
      }
      /** Release owned resources; externally supplied devices remain usable. */
      dispose() {
        if (this.disposed) return;
        for (const program of this.programs) program.dispose();
        for (const resource of [...this.resources]) resource.dispose();
        this.context?.unconfigure();
        if (this.ownsDevice) this.device.destroy();
        this.disposed = true;
      }
    };
    GPUDataBuffer = class {
      /** Infer type from typed arrays and allocation size from the number of elements. */
      constructor(gpu, data, options = {}) {
        this.gpu = gpu;
        this.disposed = false;
        gpu.assertAlive();
        this.type = options.type ?? (data instanceof Uint32Array ? "u32" : data instanceof Int32Array ? "i32" : "f32");
        this.length = typeof data === "number" ? data : data.length;
        if (!Number.isSafeInteger(this.length) || this.length < 0) throw new Error("Buffer length must be a nonnegative integer");
        this.byteLength = Math.max(4, this.length * 4);
        if (this.byteLength > gpu.device.limits.maxBufferSize) throw new Error("Buffer exceeds device maxBufferSize");
        const initial = typeof data === "number" ? void 0 : this.convert(data);
        this.handle = gpu.device.createBuffer({
          label: options.label,
          size: this.byteLength,
          usage: options.usage ?? BUFFER.STORAGE | BUFFER.COPY_SRC | BUFFER.COPY_DST,
          mappedAtCreation: !!initial
        });
        if (initial) {
          new Uint8Array(this.handle.getMappedRange()).set(new Uint8Array(initial.buffer, initial.byteOffset, initial.byteLength));
          this.handle.unmap();
        }
        gpu.resources.add(this);
      }
      /** Validate the lifetime and optional usage flags of a resource. */
      assertUsable(usage = 0) {
        this.gpu.assertAlive();
        if (this.disposed) throw new Error("GPU buffer has been disposed");
        if ((this.handle.usage & usage) !== usage) throw new Error("GPU buffer is missing the required usage flags");
      }
      /** Convert values without silently truncating integers or overflowing float32. */
      convert(data) {
        for (const value of data) {
          if (!Number.isFinite(value)) throw new Error("GPU arrays require finite numbers");
          if (this.type === "f32" ? !Number.isFinite(Math.fround(value)) : !Number.isInteger(value) || value < (this.type === "u32" ? 0 : -2147483648) || value > (this.type === "u32" ? 4294967295 : 2147483647)) {
            throw new Error(`GPU value does not fit ${this.type}`);
          }
        }
        const ArrayType = this.type === "u32" ? Uint32Array : this.type === "i32" ? Int32Array : Float32Array;
        return data instanceof ArrayType ? data : new ArrayType(data);
      }
      /** Update elements within capacity; offsets are elements, not bytes. */
      fill(data, offset = 0) {
        this.assertUsable(BUFFER.COPY_DST);
        if (!Number.isSafeInteger(offset) || offset < 0 || offset + data.length > this.length) throw new Error("Buffer write exceeds allocated length");
        const values = this.convert(data);
        if (values.byteLength) this.gpu.device.queue.writeBuffer(this.handle, offset * 4, values);
        return this;
      }
      /** Copy GPU data without a CPU read; partial copies use element offsets. */
      copyFrom(source, options = {}, batch) {
        this.assertUsable(BUFFER.COPY_DST);
        source.assertUsable(BUFFER.COPY_SRC);
        if (source.gpu !== this.gpu || source.type !== this.type || source === this) throw new Error("Copy requires distinct buffers with the same device and scalar type");
        const sourceOffset = options.sourceOffset ?? 0;
        const offset = options.offset ?? 0;
        const length = options.length ?? source.length - sourceOffset;
        if (![sourceOffset, offset, length].every((value) => Number.isSafeInteger(value) && value >= 0) || sourceOffset + length > source.length || offset + length > this.length) throw new Error("Invalid buffer copy range");
        const commands = batch ?? this.gpu.batch("Buffer copy");
        commands.assertOwner(this.gpu);
        if (length) commands.encoder.copyBufferToBuffer(source.handle, sourceOffset * 4, this.handle, offset * 4, length * 4);
        if (!batch) commands.submit();
        return this;
      }
      /** Read the logical array through a temporary staging buffer, always released afterwards. */
      async read() {
        this.assertUsable(BUFFER.COPY_SRC);
        const ArrayType = this.type === "u32" ? Uint32Array : this.type === "i32" ? Int32Array : Float32Array;
        if (!this.length) return new ArrayType(0);
        const staging = this.gpu.device.createBuffer({ size: this.byteLength, usage: BUFFER.MAP_READ | BUFFER.COPY_DST });
        try {
          const commands = this.gpu.batch("Buffer readback");
          commands.encoder.copyBufferToBuffer(this.handle, 0, staging, 0, this.byteLength);
          commands.submit();
          await staging.mapAsync(1);
          return new ArrayType(staging.getMappedRange().slice(0, this.length * 4));
        } finally {
          staging.destroy();
        }
      }
      /** Release the allocation and remove it from its owner's resource list. */
      dispose() {
        if (!this.disposed) {
          this.handle.destroy();
          this.gpu.resources.delete(this);
          this.disposed = true;
        }
      }
    };
    GPUUniforms = class _GPUUniforms extends GPUDataBuffer {
      /** Infer or override a flat uniform schema and upload its initial values. */
      constructor(gpu, values, schema = {}, label) {
        const structure = new GPUStruct(values, schema);
        super(gpu, structure.byteLength / 4, { usage: BUFFER.UNIFORM | BUFFER.COPY_DST | BUFFER.COPY_SRC, label });
        this.structure = structure;
        this.values = _GPUUniforms.snapshot(values);
        this.set(values);
      }
      /** Keep private copies of vectors so later external mutations are not uploaded accidentally. */
      static snapshot(values) {
        return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, typeof value === "number" || typeof value === "boolean" ? value : Array.from(value)]));
      }
      /** Update only specified fields while retaining the rest of the current values. */
      set(values) {
        this.assertUsable(BUFFER.COPY_DST);
        const next = { ...this.values, ..._GPUUniforms.snapshot(values) };
        const bytes = this.structure.pack(next);
        this.gpu.device.queue.writeBuffer(this.handle, 0, bytes);
        this.values = next;
        return this;
      }
    };
    GPUImage = class {
      /** Default to rgba8unorm and sampled/renderable/copyable usage; storage is opt-in. */
      constructor(gpu, options = {}) {
        this.gpu = gpu;
        this.disposed = false;
        gpu.assertAlive();
        const size = options.size ?? (gpu.canvas ? [gpu.canvas.width, gpu.canvas.height] : void 0);
        if (!size || !size.every((value) => Number.isSafeInteger(value) && value > 0 && value <= gpu.device.limits.maxTextureDimension2D)) throw new Error("Provide valid texture dimensions or attach a canvas");
        [this.width, this.height] = size;
        this.format = options.format ?? "rgba8unorm";
        this.handle = gpu.device.createTexture({
          label: options.label,
          size: [this.width, this.height],
          format: this.format,
          usage: options.usage ?? TEXTURE.COPY_SRC | TEXTURE.COPY_DST | TEXTURE.BINDING | TEXTURE.ATTACHMENT
        });
        this.view = this.handle.createView();
        gpu.resources.add(this);
      }
      /** Validate that the image can still be used for the requested operation. */
      assertUsable(usage = 0) {
        this.gpu.assertAlive();
        if (this.disposed || (this.handle.usage & usage) !== usage) throw new Error("Texture is disposed or lacks required usage flags");
      }
      /** Upload texels with an explicit byte stride, preserving the selected texture format. */
      fill(data, bytesPerRow) {
        this.assertUsable(TEXTURE.COPY_DST);
        this.gpu.device.queue.writeTexture({ texture: this.handle }, data, { bytesPerRow, rowsPerImage: this.height }, [this.width, this.height]);
        return this;
      }
      /** Read uncompressed color texels, removing the 256-byte row padding used for GPU copies. */
      async read() {
        this.assertUsable(TEXTURE.COPY_SRC);
        const match = /^(r|rg|rgba|bgra)(8|16|32)(unorm|snorm|uint|sint|float)(-srgb)?$/.exec(this.format);
        if (!match) throw new Error(`Readback is not implemented for texture format ${this.format}`);
        const components = match[1] === "r" ? 1 : match[1] === "rg" ? 2 : 4;
        const rowBytes = this.width * components * Number(match[2]) / 8;
        const stride = Math.ceil(rowBytes / 256) * 256;
        const size = stride * this.height;
        if (size > this.gpu.device.limits.maxBufferSize) throw new Error("Texture readback exceeds device buffer limit");
        const staging = this.gpu.device.createBuffer({ size, usage: BUFFER.MAP_READ | BUFFER.COPY_DST });
        try {
          const commands = this.gpu.batch("Texture readback");
          commands.encoder.copyTextureToBuffer({ texture: this.handle }, { buffer: staging, bytesPerRow: stride, rowsPerImage: this.height }, [this.width, this.height]);
          commands.submit();
          await staging.mapAsync(1);
          const source = new Uint8Array(staging.getMappedRange());
          const result = new Uint8Array(rowBytes * this.height);
          for (let row = 0; row < this.height; row++) result.set(source.subarray(row * stride, row * stride + rowBytes), row * rowBytes);
          return result;
        } finally {
          staging.destroy();
        }
      }
      /** Release the texture; views must not be used after this call. */
      dispose() {
        if (!this.disposed) {
          this.handle.destroy();
          this.gpu.resources.delete(this);
          this.disposed = true;
        }
      }
    };
    GPUImageSampler = class {
      /** Infer the layout type from the sampler descriptor. */
      constructor(gpu, options = {}) {
        this.gpu = gpu;
        this.handle = gpu.device.createSampler(options);
        this.type = options.compare ? "comparison" : [options.minFilter, options.magFilter, options.mipmapFilter].includes("linear") || (options.maxAnisotropy ?? 1) > 1 ? "filtering" : "non-filtering";
      }
    };
    GPUCommandBatch = class {
      /** Create a command encoder without starting a pass. */
      constructor(gpu, label) {
        this.gpu = gpu;
        this.submitted = false;
        this.encoder = gpu.device.createCommandEncoder({ label });
      }
      /** Guard against mixing devices or adding commands after submission. */
      assertOwner(gpu) {
        gpu.assertAlive();
        if (gpu !== this.gpu || this.submitted) throw new Error("Command batch belongs to another device or has already been submitted");
      }
      /** Submit once; completion can be awaited using gpu.done(). */
      submit() {
        this.assertOwner(this.gpu);
        this.gpu.device.queue.submit([this.encoder.finish()]);
        this.submitted = true;
        return this;
      }
    };
    GPUProgram = class {
      /** Programs own only resources they create from raw data, never supplied resources. */
      constructor(gpu, code) {
        this.gpu = gpu;
        this.code = code;
        this.bindings = /* @__PURE__ */ new Map();
        this.owned = /* @__PURE__ */ new Set();
        this.version = 0;
        this.disposed = false;
      }
      /** Reject operations on a disposed program or its disposed owner. */
      assertAlive() {
        this.gpu.assertAlive();
        if (this.disposed) throw new Error("GPU program has been disposed");
      }
      /** Add or replace a named binding, allocating its index unless explicitly specified. */
      bind(name, value, kind, options = {}, texture) {
        this.assertAlive();
        GPUStruct.identifier(name);
        if (value.gpu !== this.gpu) throw new Error("Program resource belongs to another device");
        const previous = this.bindings.get(name);
        const group = options.group ?? previous?.group ?? 0;
        let binding = options.binding ?? (previous?.group === group ? previous.binding : void 0);
        if (!Number.isInteger(group) || group < 0 || group >= this.gpu.device.limits.maxBindGroups) throw new Error("Invalid bind group index");
        if (binding === void 0) {
          binding = 0;
          while ([...this.bindings.values()].some((item) => item.name !== name && item.group === group && item.binding === binding)) binding++;
        }
        if (!Number.isInteger(binding) || binding < 0 || binding >= this.gpu.device.limits.maxBindingsPerBindGroup) throw new Error("Invalid binding index");
        if ([...this.bindings.values()].some((item) => item.name !== name && item.group === group && item.binding === binding)) throw new Error("Duplicate GPU binding index");
        this.bindings.set(name, { name, value, kind, group, binding, visibility: options.visibility ?? previous?.visibility, texture });
        this.version++;
        this.groupCache = void 0;
        if (previous && previous.value !== value && previous.value instanceof GPUDataBuffer && ![...this.bindings.values()].some((item) => item.value === previous.value) && this.owned.delete(previous.value)) previous.value.dispose();
        return this;
      }
      /** Bind read-only scalar data, uploading raw arrays automatically. */
      read(name, data, options = {}) {
        this.assertAlive();
        const buffer = data instanceof GPUDataBuffer ? data : this.gpu.buffer(data, options);
        try {
          this.bind(name, buffer, "read", options);
          if (!(data instanceof GPUDataBuffer)) this.owned.add(buffer);
          return this;
        } catch (error) {
          if (!(data instanceof GPUDataBuffer)) buffer.dispose();
          throw error;
        }
      }
      /** Bind writable scalar data; omit size to match the first storage input. */
      output(name, data, binding = {}) {
        this.assertAlive();
        if (data instanceof GPUDataBuffer) return this.bind(name, data, "write", binding);
        const options = { ...data, ...binding };
        const like = options.like ?? [...this.bindings.values()].find((item) => item.kind === "read" || item.kind === "write")?.value;
        const length = options.length ?? like?.length;
        if (length === void 0) throw new Error("Specify output length or bind an input first");
        const buffer = this.gpu.buffer(length, { ...options, type: options.type ?? like?.type });
        try {
          this.bind(name, buffer, "write", options);
          this.owned.add(buffer);
          return this;
        } catch (error) {
          buffer.dispose();
          throw error;
        }
      }
      /** Infer structured parameters, or reuse an existing uniform resource. */
      uniforms(name, values, options = {}) {
        this.assertAlive();
        const buffer = values instanceof GPUUniforms ? values : this.gpu.uniforms(values, options.schema, name);
        try {
          this.bind(name, buffer, "uniform", options);
          if (!(values instanceof GPUUniforms)) this.owned.add(buffer);
          return this;
        } catch (error) {
          if (!(values instanceof GPUUniforms)) buffer.dispose();
          throw error;
        }
      }
      /** Update a previously declared parameter structure without rebuilding its pipeline. */
      setUniforms(name, values) {
        const buffer = this.buffer(name);
        if (!(buffer instanceof GPUUniforms)) throw new Error(`Not a uniform structure: ${name}`);
        buffer.set(values);
        return this;
      }
      /** Retrieve a resource for readback, reuse in another program or direct updates. */
      buffer(name) {
        this.assertAlive();
        const value = this.bindings.get(name)?.value;
        if (!(value instanceof GPUDataBuffer)) throw new Error(`Unknown buffer: ${name}`);
        return value;
      }
      /** Bind a sampled or storage image; storage access defaults to write-only. */
      texture(name, image, options = {}) {
        return this.bind(name, image, options.storage ? "storageTexture" : "texture", options, options);
      }
      /** Bind a sampler, automatically creating it from options when omitted. */
      sampler(name, sampler = {}, options = {}) {
        return this.bind(name, sampler instanceof GPUImageSampler ? sampler : this.gpu.sampler(sampler), "sampler", options);
      }
      /** Generate WGSL declarations from binding metadata, with no source-code reflection. */
      declarations() {
        return [...this.bindings.values()].map((item) => {
          const prefix = `@group(${item.group}) @binding(${item.binding})`;
          if (item.kind === "uniform") {
            const type = `Params_${item.name}`;
            return `${item.value.structure.declaration(type)}
${prefix} var<uniform> ${item.name}: ${type};`;
          }
          if (item.kind === "read" || item.kind === "write") return `${prefix} var<storage, ${item.kind === "read" ? "read" : "read_write"}> ${item.name}: array<${item.value.type}>;`;
          if (item.kind === "sampler") return `${prefix} var ${item.name}: ${item.value.type === "comparison" ? "sampler_comparison" : "sampler"};`;
          const image = item.value;
          if (item.kind === "storageTexture") {
            const access = item.texture?.access ?? "write-only";
            return `${prefix} var ${item.name}: texture_storage_2d<${image.format}, ${access === "write-only" ? "write" : access === "read-only" ? "read" : "read_write"}>;`;
          }
          const sample = this.sampleType(item);
          return `${prefix} var ${item.name}: ${sample === "depth" ? "texture_depth_2d" : `texture_2d<${sample === "sint" ? "i32" : sample === "uint" ? "u32" : "f32"}>`};`;
        }).join("\n");
      }
      /** Infer texture sample type; 32-bit float textures default to unfilterable. */
      sampleType(item) {
        const format = item.value.format;
        return item.texture?.sampleType ?? (format.startsWith("depth") ? "depth" : format.endsWith("sint") ? "sint" : format.endsWith("uint") ? "uint" : format.includes("32float") ? "unfilterable-float" : "float");
      }
      /** Build explicit layouts so unused declared resources remain valid bindings. */
      layout(compute) {
        const count = Math.max(-1, ...[...this.bindings.values()].map((item) => item.group)) + 1;
        const layouts = [];
        for (let group = 0; group < count; group++) {
          const entries = [...this.bindings.values()].filter((item) => item.group === group).map((item) => {
            const entry = { binding: item.binding, visibility: item.visibility ?? (compute ? STAGE.COMPUTE : item.kind === "write" || item.kind === "storageTexture" ? STAGE.FRAGMENT : STAGE.VERTEX | STAGE.FRAGMENT) };
            if (item.kind === "uniform" || item.kind === "read" || item.kind === "write") entry.buffer = { type: item.kind === "uniform" ? "uniform" : item.kind === "read" ? "read-only-storage" : "storage" };
            else if (item.kind === "sampler") entry.sampler = { type: item.value.type };
            else if (item.kind === "storageTexture") entry.storageTexture = { access: item.texture?.access ?? "write-only", format: item.value.format, viewDimension: "2d" };
            else entry.texture = { sampleType: this.sampleType(item), viewDimension: "2d" };
            return entry;
          });
          layouts.push(this.gpu.device.createBindGroupLayout({ entries }));
        }
        return this.gpu.device.createPipelineLayout({ bindGroupLayouts: layouts });
      }
      /** Validate resources and reuse groups until a binding or pipeline changes. */
      groups(pipeline) {
        for (const item of this.bindings.values()) {
          if (item.value instanceof GPUDataBuffer) {
            item.value.assertUsable(item.kind === "uniform" ? BUFFER.UNIFORM : BUFFER.STORAGE);
            const limit = item.kind === "uniform" ? this.gpu.device.limits.maxUniformBufferBindingSize : this.gpu.device.limits.maxStorageBufferBindingSize;
            if (item.value.byteLength > limit) throw new Error(`Binding exceeds device size limit: ${item.name}`);
          } else if (item.value instanceof GPUImage) item.value.assertUsable(item.kind === "storageTexture" ? TEXTURE.STORAGE : TEXTURE.BINDING);
        }
        if (this.groupCache?.pipeline === pipeline && this.groupCache.version === this.version) return this.groupCache.groups;
        const count = Math.max(-1, ...[...this.bindings.values()].map((item) => item.group)) + 1;
        const groups = [];
        for (let group = 0; group < count; group++) {
          const entries = [...this.bindings.values()].filter((item) => item.group === group).map((item) => ({
            binding: item.binding,
            resource: item.value instanceof GPUDataBuffer ? { buffer: item.value.handle } : item.value instanceof GPUImage ? item.value.view : item.value.handle
          }));
          groups.push(this.gpu.device.createBindGroup({ layout: pipeline.getBindGroupLayout(group), entries }));
        }
        this.groupCache = { pipeline, groups, version: this.version };
        return groups;
      }
      /** Infer dispatch length only from storage resources, never from parameter buffers. */
      dataLength() {
        const buffer = [...this.bindings.values()].find((item) => item.kind === "read" || item.kind === "write")?.value;
        if (!buffer) throw new Error("Specify dispatch dimensions or bind a storage buffer");
        return buffer.length;
      }
      /** Release program-created buffers; borrowed resources stay alive for other programs. */
      dispose() {
        if (this.disposed) return;
        for (const resource of this.owned) resource.dispose();
        this.owned.clear();
        this.bindings.clear();
        this.groupCache = void 0;
        this.gpu.programs.delete(this);
        this.disposed = true;
      }
    };
    GPUComputeProgram = class _GPUComputeProgram extends GPUProgram {
      /** Default to 64 invocations along X, with explicit size and entry point overrides. */
      constructor(gpu, code, options = {}) {
        super(gpu, code);
        this.options = options;
        this.pipelineKey = "";
        this.workgroupSize = _GPUComputeProgram.grid(options.workgroupSize ?? 64);
        const limits = gpu.device.limits;
        if (this.workgroupSize.some((value) => value < 1) || this.workgroupSize[0] > limits.maxComputeWorkgroupSizeX || this.workgroupSize[1] > limits.maxComputeWorkgroupSizeY || this.workgroupSize[2] > limits.maxComputeWorkgroupSizeZ || this.workgroupSize.reduce((a, b) => a * b, 1) > limits.maxComputeInvocationsPerWorkgroup) throw new Error("Workgroup size exceeds device limits");
        if (options.entryPoint) GPUStruct.identifier(options.entryPoint);
      }
      /** Normalize logical invocation dimensions; zero-sized work is allowed. */
      static grid(value) {
        const grid = typeof value === "number" ? [value, 1, 1] : [...value];
        if (!grid.every((item) => Number.isSafeInteger(item) && item >= 0)) throw new Error("GPU dimensions must be nonnegative integers");
        return grid;
      }
      /** Return the complete generated source for inspection or diagnostics. */
      source(size = this.dataLength()) {
        if (this.options.source) return `${this.declarations()}
${this.code}`;
        const grid = _GPUComputeProgram.grid(size);
        const bounds = this.options.boundsCheck === false ? "" : `if (id.x >= ${grid[0]}u || id.y >= ${grid[1]}u || id.z >= ${grid[2]}u) { return; }`;
        return `${this.declarations()}
@compute @workgroup_size(${this.workgroupSize.join(", ")})
fn ${this.options.entryPoint ?? "main"}(@builtin(global_invocation_id) id: vec3<u32>) {
${bounds}
${this.code}
}`;
      }
      /** Encode or submit a dispatch; dimensions count elements, not workgroups. */
      async run(size = this.dataLength(), batch) {
        this.assertAlive();
        const grid = _GPUComputeProgram.grid(size);
        if (grid.some((value) => value === 0)) return this;
        const dispatch = grid.map((value, axis) => Math.ceil(value / this.workgroupSize[axis]));
        if (dispatch.some((value) => value > this.gpu.device.limits.maxComputeWorkgroupsPerDimension)) throw new Error("Dispatch exceeds device limits; split the operation into batches");
        const commands = batch ?? this.gpu.batch(this.options.label);
        commands.assertOwner(this.gpu);
        const key = `${this.version}/${grid.join(",")}`;
        const version = this.version;
        if (this.pipelineKey !== key || !this.pipeline) {
          this.pipelineKey = key;
          const layout = this.layout(true);
          this.pipeline = this.gpu.shader(this.source(grid), this.options.label).then((module2) => this.gpu.device.createComputePipelineAsync({ label: this.options.label, layout, compute: { module: module2, entryPoint: this.options.entryPoint ?? "main", constants: this.options.constants } }));
        }
        const pipeline = await this.pipeline;
        this.assertAlive();
        commands.assertOwner(this.gpu);
        if (version !== this.version) throw new Error("Bindings changed during pipeline preparation; await run before changing resources");
        const groups = this.groups(pipeline);
        const pass = commands.encoder.beginComputePass({ label: this.options.label });
        pass.setPipeline(pipeline);
        groups.forEach((group, index) => pass.setBindGroup(index, group));
        pass.dispatchWorkgroups(dispatch[0], dispatch[1], dispatch[2]);
        pass.end();
        if (!batch) commands.submit();
        return this;
      }
    };
    GPURenderProgram = class extends GPUProgram {
      /** Accept WGSL functions; fragmentMain and a fullscreen vertex are the defaults. */
      constructor(gpu, code, options = {}) {
        super(gpu, code);
        this.options = options;
        this.pipelineKey = "";
        this.vertexBuffers = /* @__PURE__ */ new Map();
        if (options.vertexEntry) GPUStruct.identifier(options.vertexEntry);
        if (options.fragmentEntry) GPUStruct.identifier(options.fragmentEntry);
      }
      /** Bind a vertex buffer with either an explicit layout or an inferred packed vector. */
      vertex(slot, buffer, options = {}) {
        this.assertAlive();
        buffer.assertUsable(BUFFER.VERTEX);
        if (buffer.gpu !== this.gpu || !Number.isInteger(slot) || slot < 0 || slot >= this.gpu.device.limits.maxVertexBuffers) throw new Error("Invalid vertex buffer device or slot");
        const components = options.components ?? 2;
        const format = `${buffer.type === "f32" ? "float" : buffer.type === "i32" ? "sint" : "uint"}32${components === 1 ? "" : `x${components}`}`;
        const layout = options.layout ?? { arrayStride: components * 4, attributes: [{ shaderLocation: options.location ?? slot, offset: 0, format }] };
        if (layout.arrayStride <= 0 || buffer.length * 4 % layout.arrayStride) throw new Error("Vertex data must contain complete vertices");
        this.vertexBuffers.set(slot, { buffer, layout, count: buffer.length * 4 / layout.arrayStride });
        this.version++;
        return this;
      }
      /** Use an unsigned 32-bit index array already allocated with INDEX usage. */
      indices(buffer) {
        this.assertAlive();
        buffer.assertUsable(BUFFER.INDEX);
        if (buffer.gpu !== this.gpu || buffer.type !== "u32") throw new Error("Index buffer must contain u32 values on this device");
        this.indexBuffer = buffer;
        this.version++;
        return this;
      }
      /** Return generated declarations and, when needed, a procedural fullscreen vertex. */
      source() {
        const fullscreen = this.options.vertexEntry ? "" : `@vertex fn dntiFullscreenVertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4<f32> {
let p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
return vec4<f32>(p[index], 0.0, 1.0);
}`;
        return `${this.declarations()}
${fullscreen}
${this.code}`;
      }
      /** Draw inferred vertices, or specify a count, target, viewport and instances. */
      async draw(count, options = {}, batch) {
        this.assertAlive();
        const target = options.target;
        if (target) {
          target.assertUsable(TEXTURE.ATTACHMENT);
          if (target.gpu !== this.gpu) throw new Error("Render target belongs to another device");
        }
        if (!target && !this.gpu.context) throw new Error("Drawing requires a canvas or a target texture");
        const instances = options.instances ?? 1;
        const first = this.indexBuffer ? options.firstIndex ?? 0 : options.firstVertex ?? 0;
        count ??= this.indexBuffer ? this.indexBuffer.length - first : (this.vertexBuffers.get(0)?.count ?? 3) - first;
        if (![count, instances, first, options.firstInstance ?? 0].every((value) => Number.isSafeInteger(value) && value >= 0)) throw new Error("Invalid draw range");
        if (!count || !instances) return this;
        if (!Number.isSafeInteger(options.baseVertex ?? 0)) throw new Error("Invalid base vertex");
        if (this.indexBuffer && first + count > this.indexBuffer.length) throw new Error("Draw exceeds index buffer length");
        for (const vertex of this.vertexBuffers.values()) {
          const needed = vertex.layout.stepMode === "instance" ? (options.firstInstance ?? 0) + instances : this.indexBuffer ? 0 : first + count;
          if (needed > vertex.count) throw new Error("Draw exceeds vertex buffer length");
        }
        if (!this.options.vertexEntry && (first + count > 3 || this.indexBuffer)) throw new Error("The default fullscreen vertex draws at most three non-indexed vertices");
        const commands = batch ?? this.gpu.batch(this.options.label);
        commands.assertOwner(this.gpu);
        const format = target?.format ?? this.gpu.format;
        const key = `${this.version}/${format}`;
        const version = this.version;
        if (this.pipelineKey !== key || !this.pipeline) {
          this.pipelineKey = key;
          const slots = Math.max(-1, ...this.vertexBuffers.keys()) + 1;
          const buffers = Array.from({ length: slots }, (_, slot) => this.vertexBuffers.get(slot)?.layout ?? null);
          const layout = this.layout(false);
          const primitive = { topology: "triangle-list", ...this.options.primitive };
          if (this.indexBuffer && (primitive.topology === "triangle-strip" || primitive.topology === "line-strip")) {
            primitive.stripIndexFormat ??= "uint32";
            if (primitive.stripIndexFormat !== "uint32") throw new Error("Index buffers in this API require uint32 stripIndexFormat");
          }
          this.pipeline = this.gpu.shader(this.source(), this.options.label).then((module2) => this.gpu.device.createRenderPipelineAsync({
            label: this.options.label,
            layout,
            vertex: { module: module2, entryPoint: this.options.vertexEntry ?? "dntiFullscreenVertex", buffers, constants: this.options.constants },
            fragment: { module: module2, entryPoint: this.options.fragmentEntry ?? "fragmentMain", constants: this.options.constants, targets: [{ format, blend: this.options.blend }] },
            primitive
          }));
        }
        const pipeline = await this.pipeline;
        this.assertAlive();
        commands.assertOwner(this.gpu);
        if (version !== this.version) throw new Error("Bindings changed during pipeline preparation; await draw before changing resources");
        for (const vertex of this.vertexBuffers.values()) vertex.buffer.assertUsable(BUFFER.VERTEX);
        this.indexBuffer?.assertUsable(BUFFER.INDEX);
        const groups = this.groups(pipeline);
        const pass = commands.encoder.beginRenderPass({ label: this.options.label, colorAttachments: [{
          view: target?.view ?? this.gpu.context.getCurrentTexture().createView(),
          clearValue: options.clear ?? [0, 0, 0, 1],
          loadOp: options.load ? "load" : "clear",
          storeOp: "store"
        }] });
        pass.setPipeline(pipeline);
        groups.forEach((group, index) => pass.setBindGroup(index, group));
        this.vertexBuffers.forEach((vertex, slot) => pass.setVertexBuffer(slot, vertex.buffer.handle));
        if (options.viewport) pass.setViewport(...options.viewport, 0, 1);
        if (this.indexBuffer) {
          pass.setIndexBuffer(this.indexBuffer.handle, "uint32");
          pass.drawIndexed(count, instances, first, options.baseVertex ?? 0, options.firstInstance ?? 0);
        } else pass.draw(count, instances, first, options.firstInstance ?? 0);
        pass.end();
        if (!batch) commands.submit();
        return this;
      }
    };
  }
});

// src/dependencies/Code/WebGPU/WGSLPrograms.ts
function bind(program, bindings, reserved = []) {
  const names = new Set(reserved);
  for (const [name, value] of Object.entries(bindings.reads ?? {})) {
    if (names.has(name)) throw new Error(`Duplicate WGSL resource: ${name}`);
    names.add(name);
    program.read(name, value);
  }
  for (const [name, value] of Object.entries(bindings.uniforms ?? {})) {
    if (names.has(name)) throw new Error(`Duplicate WGSL resource: ${name}`);
    names.add(name);
    program.uniforms(name, value);
  }
}
var WGSLCompute, WGSLRender;
var init_WGSLPrograms = __esm({
  "src/dependencies/Code/WebGPU/WGSLPrograms.ts"() {
    init_webgpuMan();
    WGSLCompute = class {
      /** Construct bindings without executing the shader or reading its output. */
      constructor(gpu, code, options, refresh) {
        this.options = options;
        this.refresh = refresh;
        this.program = gpu.compute(code, options);
        try {
          if (options.input !== void 0) this.program.read("kernelInput", options.input);
          bind(this.program, options, ["kernelInput", "kernelOutput"]);
          this.program.output("kernelOutput", options.output ?? (typeof options.size === "number" ? { length: options.size } : void 0));
          this.output = this.program.buffer("kernelOutput");
          if (options.input instanceof GPUDataBuffer && options.input === this.output || Object.values(options.reads ?? {}).includes(this.output)) throw new Error("WGSL compute input and output must be separate buffers; use ping-pong");
        } catch (error) {
          this.program.dispose();
          throw error;
        }
      }
      /** Update referenced structures and dispatch; output remains on the GPU. */
      async run(size = this.options.size ?? this.output.length) {
        this.refresh();
        if (typeof size === "number" && size > this.output.length) throw new Error("compute size exceeds output length");
        if (!this.options.source && typeof size === "number" && this.options.input !== void 0 && size > this.program.buffer("kernelInput").length) throw new Error("compute size exceeds input length: kernelInput");
        await this.program.run(size);
        return this;
      }
      /** Release program-owned resources, preserving borrowed inputs, uniforms and outputs. */
      dispose() {
        this.program.dispose();
      }
    };
    WGSLRender = class {
      /** Create presentation using the compute device and named resources. */
      constructor(gpu, code, options, refresh) {
        this.gpu = gpu;
        this.options = options;
        this.refresh = refresh;
        if (options.canvas) gpu.attachCanvas(options.canvas);
        this.program = gpu.render(code, options);
        try {
          bind(this.program, options);
        } catch (error) {
          this.program.dispose();
          throw error;
        }
      }
      /** Update referenced structures, select this canvas and submit a draw. */
      async draw(count = this.options.count, options = this.options.draw ?? {}) {
        this.refresh();
        if (this.options.canvas && this.gpu.canvas !== this.options.canvas) this.gpu.attachCanvas(this.options.canvas);
        await this.program.draw(count, options);
        return this;
      }
      /** Release this render program without destroying buffers supplied by compute. */
      dispose() {
        this.program.dispose();
      }
    };
  }
});

// src/dependencies/Code/WebGPU/GPUKernel.ts
var EnumParameter, GPUKernel, GPUCalculation;
var init_GPUKernel = __esm({
  "src/dependencies/Code/WebGPU/GPUKernel.ts"() {
    init_webgpuMan();
    EnumParameter = class {
      constructor(values, fallback = false) {
        this.values = values;
        this.fallback = fallback;
      }
      /** Unknown strings use the fallback; already encoded values can be passed explicitly. */
      encode(value) {
        if (typeof value === "number" || typeof value === "boolean") return value;
        return typeof value === "string" && Object.prototype.hasOwnProperty.call(this.values, value) ? this.values[value] : this.fallback;
      }
    };
    GPUKernel = class {
      constructor(runtime, definition, scope) {
        this.runtime = runtime;
        this.definition = definition;
        this.scope = scope;
        this.calculations = /* @__PURE__ */ new Map();
        this.extras = () => ({});
        this.disposed = false;
      }
      /** Supply defaults such as time; per-invocation overrides have higher priority. */
      uniforms(values) {
        this.extras = values;
        return this;
      }
      /** Refresh the lexical scope when an inline definition is reused from another invocation. */
      bindScope(scope) {
        this.scope = scope;
        return this;
      }
      /** Resolve only captured values, converting enum arguments before uploading them. */
      values(overrides) {
        const defaults = { ...this.scope(), ...this.extras() };
        const known = /* @__PURE__ */ new Set([...this.definition.parameters.map((parameter) => parameter.name), ...this.definition.compiled.captures.map((capture) => capture.path)]);
        for (const key of Object.keys(overrides)) if (!known.has(key)) throw new Error(`Unknown kernel parameter: ${key}`);
        for (const [name, value] of Object.entries(overrides)) defaults[name] = value;
        for (const parameter of this.definition.parameters) {
          if (defaults[parameter.name] === void 0 && parameter.default !== void 0) defaults[parameter.name] = parameter.default;
          if (parameter.choice) defaults[parameter.name] = new EnumParameter(parameter.choice.values, parameter.choice.fallback).encode(defaults[parameter.name]);
        }
        return defaults;
      }
      /** Retrieve a reusable calculation with its own output and serialized execution. */
      calculation(slot = "default") {
        if (this.disposed) throw new Error("GPU kernel has been disposed");
        let calculation = this.calculations.get(slot);
        if (!calculation) {
          calculation = new GPUCalculation(this);
          this.calculations.set(slot, calculation);
        }
        return calculation;
      }
      /** Compute over the first declared array, returning GPU data rather than CPU values. */
      compute(input, overrides = {}, slot = "default") {
        const array = this.definition.parameters.find((parameter) => parameter.array)?.name;
        if (input !== void 0 && !array) throw new Error("compute input requires an array parameter in create wgsl");
        if (array && input !== void 0 && Object.prototype.hasOwnProperty.call(overrides, array)) throw new Error(`Input and override both specify ${array}`);
        return this.calculation(slot).run({ ...overrides, ...array && input !== void 0 ? { [array]: input } : {} });
      }
      /** Bind scalar, array and enum arguments in declaration order. */
      calculate(argumentsList, slot = "default") {
        if (argumentsList.length > this.definition.parameters.length) throw new Error("Too many calculate arguments");
        return this.calculation(slot).run(Object.fromEntries(argumentsList.map((value, index) => [this.definition.parameters[index].name, value])));
      }
      /** Explicitly release a slot before changing its data shape; old results then become invalid. */
      reset(slot = "default") {
        this.calculations.get(slot)?.dispose();
        this.calculations.delete(slot);
        return this;
      }
      /** Release this program's calculations without destroying externally provided inputs. */
      dispose() {
        for (const calculation of this.calculations.values()) calculation.dispose();
        this.calculations.clear();
        this.disposed = true;
      }
    };
    GPUCalculation = class {
      constructor(kernel) {
        this.kernel = kernel;
        this.current = {};
        this.tail = Promise.resolve();
        this.disposed = false;
      }
      /** Serialize updates so overlapping calls cannot overwrite parameters of an in-flight preparation. */
      run(overrides = {}) {
        const operation = this.tail.catch(() => {
        }).then(async () => {
          if (this.disposed) throw new Error("GPU calculation has been disposed");
          this.current = this.kernel.values(overrides);
          const arrays = this.kernel.definition.compiled.captures.filter((capture) => capture.kind === "array");
          const first = this.current[this.kernel.definition.parameters.find((parameter) => parameter.array)?.name ?? arrays[0]?.path];
          const size = first instanceof GPUDataBuffer ? first.length : Array.isArray(first) || ArrayBuffer.isView(first) ? first.length : 1;
          if (size > 16777216) throw new Error("Mathematical kernels currently use f32 indices; use explicit WGSL for more than 2**24 elements");
          if (this.output && size !== this.output.length) throw new Error("Kernel input length changed; reset the calculation slot explicitly");
          if (this.output && arrays.some((capture) => this.current[capture.path] === this.output)) throw new Error("Kernel input aliases its output; use another calculation slot or ping-pong buffers");
          if (!this.fn) {
            const gpu = await this.kernel.runtime.manager();
            const output = gpu.buffer(size);
            try {
              this.fn = await this.kernel.runtime.create(this.kernel.definition.compiled, () => this.current, { output, label: this.kernel.definition.label });
              if (this.disposed) {
                this.fn.dispose();
                throw new Error("GPU calculation was disposed during preparation");
              }
              this.output = output;
            } catch (error) {
              output.dispose();
              throw error;
            }
          }
          await this.fn.run(size);
          return this.output;
        });
        this.tail = operation;
        return operation;
      }
      /** Explicit readback of this calculation's latest output. */
      async read() {
        await this.tail;
        if (!this.output) throw new Error("Run the calculation before reading");
        return this.output.read();
      }
      /** Release output and function; borrowed input buffers are preserved. */
      dispose() {
        this.disposed = true;
        this.fn?.dispose();
        this.output?.dispose();
      }
    };
  }
});

// src/dependencies/Code/WebGPU/WGSLSource.ts
var WGSLSource;
var init_WGSLSource = __esm({
  "src/dependencies/Code/WebGPU/WGSLSource.ts"() {
    WGSLSource = class {
      /** Retain the source and diagnostic label without guessing whether a string is code. */
      constructor(text, label = "inline WGSL") {
        this.text = text;
        this.label = label;
        if (typeof text !== "string") throw new Error("WGSL source must be text");
        Object.freeze(this);
      }
      /** Return the original shader for inspection/export. */
      toString() {
        return this.text;
      }
    };
  }
});

// src/dependencies/Code/WebGPU/ComputeRuntime.ts
var ComputeRuntime_exports = {};
__export(ComputeRuntime_exports, {
  ComputeFunction: () => ComputeFunction,
  ComputeRuntime: () => ComputeRuntime,
  detectUse: () => detectUse5,
  runtimeFeature: () => runtimeFeature5
});
var ComputeFunction, ComputeRuntime, runtimeFeature5, detectUse5;
var init_ComputeRuntime = __esm({
  "src/dependencies/Code/WebGPU/ComputeRuntime.ts"() {
    init_webgpuMan();
    init_webgpuMan();
    init_WGSLPrograms();
    init_GPUKernel();
    init_WGSLSource();
    ComputeFunction = class {
      /** Create the program, infer its output size and capture only referenced variables. */
      constructor(gpu, compiled, scope, options = {}) {
        this.gpu = gpu;
        this.compiled = compiled;
        this.scope = scope;
        this.options = options;
        this.arrays = /* @__PURE__ */ new Map();
        this.external = /* @__PURE__ */ new Set();
        const workgroup = options.workgroupSize ?? 64;
        const argumentsWGSL = compiled.arguments.map((argument) => argument === "value" && options.input ? "f32(kernelInput[id.x])" : "f32(id.x)");
        const code = `${compiled.wgsl}
@compute @workgroup_size(${workgroup})
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
if (id.x >= kernelDispatch.count || id.x >= arrayLength(&kernelOutput)) { return; }
${options.input ? "if (id.x >= arrayLength(&kernelInput)) { return; }" : ""}
kernelOutput[id.x] = kernelFunction(${argumentsWGSL.join(", ")});
}`;
        this.program = gpu.compute(code, { source: true, workgroupSize: workgroup, label: options.label });
        try {
          const values = scope();
          if (options.input) this.array("kernelInput", options.input());
          for (const capture of compiled.captures) if (capture.kind === "array") this.array(capture.name, values[capture.path]);
          const inferred = options.input ? this.program.buffer("kernelInput").length : this.arrays.values().next().value?.length ?? 1;
          this.program.output("kernelOutput", options.output ?? { length: options.size ?? inferred, type: "f32" });
          this.output = this.program.buffer("kernelOutput");
          if (this.output.type !== "f32") throw new Error("Computed functions currently produce f32 arrays");
          this.program.uniforms("kernelDispatch", { count: this.output.length }, { schema: { count: "u32" } });
          const uniforms = this.parameters(values);
          if (Object.keys(uniforms).length) this.program.uniforms("kernelParams", uniforms, { schema: Object.fromEntries(compiled.captures.filter((capture) => capture.type && capture.kind === "scalar").map((capture) => [capture.name, capture.type])) });
        } catch (error) {
          this.program.dispose();
          throw error;
        }
      }
      /** Bind a captured array once, or upload its latest contents within the existing capacity. */
      array(name, value) {
        if (!(value instanceof GPUDataBuffer) && !Array.isArray(value) && !(value instanceof Float32Array) && !(value instanceof Int32Array) && !(value instanceof Uint32Array)) throw new Error(`compute expects an array or GPU buffer for ${name}`);
        const current = this.arrays.get(name);
        if (!current) {
          this.program.read(name, value);
          this.arrays.set(name, this.program.buffer(name));
          if (value instanceof GPUDataBuffer) this.external.add(name);
        } else if (this.external.has(name)) {
          if (!(value instanceof GPUDataBuffer) || value.length !== current.length || value.type !== current.type) throw new Error(`Captured GPU buffer ${name} changed shape or type; create a new compute function`);
          if (value !== current) {
            this.program.read(name, value);
            this.arrays.set(name, value);
          }
          value.assertUsable();
        } else {
          if (value instanceof GPUDataBuffer || value.length !== current.length) throw new Error(`Captured array ${name} changed length; create a new compute function`);
          current.fill(value);
        }
      }
      /** Keep numeric/boolean captures in a uniform structure; object fields are individual captures. */
      parameters(values) {
        const params = {};
        for (const capture of this.compiled.captures) {
          if (capture.kind !== "scalar") continue;
          const value = values[capture.path];
          if (typeof value !== "number" && typeof value !== "boolean") throw new Error(`compute expects a number or boolean for ${capture.path}`);
          params[capture.name] = value;
        }
        return params;
      }
      /** Refresh captures and submit the function; no result is implicitly copied back to CPU. */
      async run(size = this.options.size ?? this.output.length) {
        const values = this.scope();
        if (this.options.input) this.array("kernelInput", this.options.input());
        for (const capture of this.compiled.captures) if (capture.kind === "array") this.array(capture.name, values[capture.path]);
        const params = this.parameters(values);
        if (Object.keys(params).length) this.program.setUniforms("kernelParams", params);
        if (!Number.isSafeInteger(size) || size < 0 || size > this.output.length) throw new Error("compute size must fit the output length");
        this.program.setUniforms("kernelDispatch", { count: size });
        await this.program.run(size);
        return this;
      }
      /** Release resources created by this function, preserving explicitly supplied buffers. */
      dispose() {
        this.program.dispose();
      }
    };
    ComputeRuntime = class {
      /** Supply a manager explicitly for Node.js or reuse automatic browser initialization. */
      constructor(gpu, loadSource = async (path) => {
        const response = await fetch(path);
        if (!response.ok) throw new Error(`Cannot load WGSL ${path}: HTTP ${response.status}`);
        return response.text();
      }) {
        this.loadSource = loadSource;
        this.disposed = false;
        this.structures = /* @__PURE__ */ new WeakMap();
        this.kernels = /* @__PURE__ */ new Map();
        this.ownsManager = !gpu;
        if (gpu) this.gpu = Promise.resolve(gpu);
      }
      /** Obtain the single device shared by structures, compute and render in this document. */
      async manager() {
        if (this.disposed) throw new Error("Compute runtime has been disposed");
        this.gpu ??= WebGPUMan.create();
        return this.gpu;
      }
      /** Define a mathematical program once; repeated inline calculations reuse their named instance. */
      kernel(id2, definition, scope) {
        if (this.disposed) throw new Error("Compute runtime has been disposed");
        let kernel = this.kernels.get(id2);
        if (!kernel) {
          kernel = new GPUKernel(this, definition, scope);
          this.kernels.set(id2, kernel);
        } else kernel.bindScope(scope);
        return kernel;
      }
      /** Select the mathematical program used by the short compute expression. */
      use(kernel) {
        if (kernel.runtime !== this) throw new Error("Kernel belongs to another runtime");
        this.activeKernel = kernel;
        return this;
      }
      /** Execute the selected program, preserving the result buffer of each destination slot. */
      compute(input, overrides = {}, slot = "default") {
        if (!this.activeKernel) throw new Error("Select a mathematical program with use before compute");
        return this.activeKernel.compute(input, overrides, slot);
      }
      /** Define a flat structure from object/class fields or DSL expressions, retaining a getter for updates. */
      async uniforms(values, schema = {}) {
        const fields = () => Object.fromEntries(Object.entries(values()).filter(([, value]) => typeof value !== "function"));
        const uniforms = (await this.manager()).uniforms(fields(), schema);
        this.structures.set(uniforms, fields);
        return uniforms;
      }
      /** Refresh only the structures referenced by the program being executed. */
      refresh(bindings) {
        for (const value of new Set(Object.values(bindings.uniforms ?? {}))) {
          if (!(value instanceof GPUUniforms)) continue;
          const getter = this.structures.get(value);
          if (getter) value.set(getter());
        }
      }
      /** Load WGSL from a file or use inline source; Node can inject fs.readFile as the loader. */
      async code(source) {
        if (source.file !== void 0 === (source.wgsl !== void 0)) throw new Error("Specify exactly one WGSL file or inline wgsl source");
        const value = source.file ?? source.wgsl;
        if (value instanceof WGSLSource) return value.text;
        if (typeof value !== "string") throw new Error("Shader source must be a path, string or wgsl value");
        return source.file !== void 0 ? this.loadSource(value) : value;
      }
      /** Prepare a WGSL compute program sharing the same buffers as translated functions. */
      async fromWGSL(source, options = {}) {
        const value = source.file ?? source.wgsl;
        return new WGSLCompute(await this.manager(), await this.code(source), { label: value instanceof WGSLSource ? value.label : source.file, ...options }, () => this.refresh(options));
      }
      /** Prepare a WGSL renderer; no readback is performed to display compute output. */
      async render(source, options = {}) {
        const value = source.file ?? source.wgsl;
        return new WGSLRender(await this.manager(), await this.code(source), { label: value instanceof WGSLSource ? value.label : source.file, ...options }, () => this.refresh(options));
      }
      /** Construct a compiled compute function without compiling TypeScript in the browser. */
      async create(compiled, scope, options = {}) {
        return new ComputeFunction(await this.manager(), compiled, scope, options);
      }
      /** Release this runtime's automatically created manager when the document is no longer used. */
      async dispose() {
        this.disposed = true;
        for (const kernel of this.kernels.values()) kernel.dispose();
        this.kernels.clear();
        this.activeKernel = void 0;
        if (this.ownsManager && this.gpu) (await this.gpu).dispose();
      }
    };
    runtimeFeature5 = {
      imports: ['import { ComputeRuntime } from "/Code/WebGPU/ComputeRuntime.js";', 'import { wgsl } from "/Code/WebGPU/WGSLSource.js";', 'import { randomInt, clamp, mix, GPUFlow, GPUResults, LiveControls } from "/Code/WebGPU/GPUHelpers.js";'],
      setup: () => ["const computeRuntime = new ComputeRuntime();"]
    };
    detectUse5 = ({ source }) => /^\s*(?:(?:compute|renderGPU)(?:\s+[A-Za-z_]\w*)?\s*\{|gpuStruct\s+[A-Za-z_]\w*\s+(?:\{|from\b)|(?:let\s+|const\s+|var\s+)?[A-Za-z_]\w*\s*=\s*(?:calculate|compute)\b)/m.test(source) || /\bcreate\s+wgsl\b|\b(?:GPUFlow|GPUResults|LiveControls)\b/.test(source) || /\bwgsl\s*\(/.test(source) || /\bcomputeRuntime\.(?:create|fromWGSL|render|kernel|manager|compute|use)\s*\(/.test(source) || /^\s*(?:(?:let|const|var)\s+)?[A-Za-z_]\w*\s*=\s*(?:randomInt|clamp|mix)\s*\(/m.test(source);
  }
});

// src/dependencies/Code/WebGL/parser/registry-entry.ts
var registry_entry_exports = {};
__export(registry_entry_exports, {
  DetailedParser: () => DetailedParser
});
module.exports = __toCommonJS(registry_entry_exports);

// src/dependencies/Code/WebGL/parser/webglParser.ts
init_BackupRuntime();
init_RuntimeLetSource();
init_ShaderFilterSet();

// src/dependencies/Code/WebGL/parser/toggleLines.ts
function parseMarker(line) {
  const match = /^(\s*)(?:(\S+?)\s*)?([+-]>)(\|)?[ \t]*(.*)$/.exec(line);
  if (!match) return null;
  const group = match[2] || null;
  const content = match[5];
  if (group && match[3] === "->" && !match[4] && (/^\[/.test(content) || /^(?:TexUnit|texUnit)\d+\b/.test(content))) return null;
  return {
    indent: match[1],
    group,
    enabled: match[3] === "+>",
    pipe: !!match[4],
    content,
    markerStart: match[1].length + (group ? match[0].slice(match[1].length).indexOf(match[3]) : 0),
    markerEnd: match[0].length - content.length
  };
}
function scopeAfter(line, stack, lineNumber) {
  const code = line.trim();
  if (!code || code.startsWith("//")) return;
  if (/^}\s*[,;]?$/.test(code)) stack.pop();
  if (/\{\s*$/.test(code) && !code.startsWith("//")) stack.push(lineNumber);
}
function analyzeToggleLines(source) {
  const lines = source.split(/\r?\n/);
  const output = lines.slice();
  const choices = [];
  const stack = [];
  for (let index = 0; index < lines.length; index++) {
    const marker = parseMarker(lines[index]);
    if (!marker) {
      scopeAfter(lines[index], stack, index);
      continue;
    }
    const scope = marker.group ? `global:${marker.group}` : `local:${stack.join("/")}`;
    let end = index;
    let kind = "line";
    if (marker.pipe) {
      kind = "pipe";
      while (end + 1 < lines.length && /^\s*\|(?!\|)/.test(lines[end + 1])) end++;
    } else if (!marker.content) {
      const close = lines.findIndex((line, candidate) => candidate > index && /^\s*<-\s*$/.test(line));
      if (close >= 0) {
        kind = "block";
        end = close;
      }
    }
    choices.push({
      start: index,
      end,
      markerStart: marker.markerStart,
      markerEnd: marker.markerStart + 2,
      scope,
      group: marker.group,
      enabled: marker.enabled,
      kind
    });
    output[index] = kind === "block" || !marker.enabled ? "" : marker.indent + marker.content;
    if (marker.enabled && output[index]) scopeAfter(output[index], stack, index);
    for (let member = index + 1; member <= end; member++) {
      if (kind === "pipe") {
        const continuation = /^(\s*)\|[ \t]?(.*)$/.exec(lines[member]);
        output[member] = marker.enabled && continuation ? marker.indent + continuation[2].trimStart() : "";
      } else {
        output[member] = member === end || !marker.enabled ? "" : lines[member];
      }
      if (marker.enabled && output[member]) scopeAfter(output[member], stack, member);
    }
    index = end;
  }
  return { choices, output: output.join("\n") };
}

// src/dependencies/Code/WebGPU/ComputeFunctionCompiler.ts
var ComputeFunctionCompiler = class {
  /** Receive the compiler API from Node rather than importing it into browser bundles. */
  constructor(ts) {
    this.ts = ts;
  }
  /** Translate a function or string expression, preserving its external dependencies. */
  compile(source) {
    const ts = this.ts;
    let text = typeof source === "function" ? source.toString() : source.trim();
    let file = ts.createSourceFile("compute.ts", `const callback = (${text});`, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    let expression = file.statements[0]?.declarationList?.declarations[0]?.initializer;
    while (expression && ts.isParenthesizedExpression(expression)) expression = expression.expression;
    if (expression && (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression))) return this.compile(expression.text);
    if (!expression || !(ts.isArrowFunction(expression) || ts.isFunctionExpression(expression))) {
      text = `(value, index) => (${text})`;
      file = ts.createSourceFile("compute.ts", `const callback = ${text};`, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
      expression = file.statements[0].declarationList.declarations[0].initializer;
    }
    const diagnostics = file.parseDiagnostics;
    if (diagnostics.length) throw new Error(`compute: ${ts.flattenDiagnosticMessageText(diagnostics[0].messageText, " ")}`);
    if (!expression || !(ts.isArrowFunction(expression) || ts.isFunctionExpression(expression))) throw new Error("compute requires a numeric function or expression");
    if (expression.parameters.length > 2 || expression.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword) || ts.isFunctionExpression(expression) && expression.asteriskToken) throw new Error("compute supports synchronous functions with value and optional index parameters");
    const captures = [];
    const scopes = [/* @__PURE__ */ new Map()];
    const math = /* @__PURE__ */ new Set(["sin", "cos", "tan", "asin", "acos", "atan", "atan2", "exp", "log", "log2", "sqrt", "abs", "floor", "ceil", "round", "trunc", "min", "max", "pow", "clamp", "mix"]);
    const fail = (node) => {
      throw new Error(`compute does not support: ${node.getText(file)}`);
    };
    const lookup = (name) => {
      for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i].has(name)) return scopes[i].get(name);
      return void 0;
    };
    const capture = (path2, kind) => {
      const existing = captures.find((item2) => item2.path === path2);
      if (existing && existing.kind !== kind) throw new Error(`compute uses ${path2} both as a scalar and an array`);
      if (existing) return existing;
      const item = { path: path2, kind, name: `global${captures.length}` };
      captures.push(item);
      return item;
    };
    const path = (node) => {
      if (ts.isIdentifier(node)) return lookup(node.text) ? void 0 : node.text;
      if (ts.isPropertyAccessExpression(node)) {
        const base = path(node.expression);
        return base ? `${base}.${node.name.text}` : void 0;
      }
      return void 0;
    };
    const number = (value) => value.kind === "bool" ? `select(0.0, 1.0, ${value.code})` : value.code;
    const boolean = (value) => value.kind === "bool" ? value.code : `(${value.code} != 0.0)`;
    const expr = (node) => {
      if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) return expr(node.expression);
      if (ts.isNumericLiteral(node)) return { code: `${Number(node.text).toExponential()}`, kind: "number" };
      if (node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword) return { code: node.kind === ts.SyntaxKind.TrueKeyword ? "true" : "false", kind: "bool" };
      if (ts.isIdentifier(node)) {
        const kind = lookup(node.text);
        if (kind) return { code: node.text, kind };
        if (node.text === "PI") return { code: "3.141592653589793", kind: "number" };
        const item = capture(node.text, "scalar");
        return { code: `f32(kernelParams.${item.name})`, kind: "number" };
      }
      if (ts.isPropertyAccessExpression(node)) {
        if (node.expression.getText(file) === "Math" && node.name.text === "PI") return { code: "3.141592653589793", kind: "number" };
        if (node.expression.getText(file) === "Math" && node.name.text === "E") return { code: "2.718281828459045", kind: "number" };
        const parent = path(node.expression);
        if (node.name.text === "length" && parent) return { code: `f32(arrayLength(&${capture(parent, "array").name}))`, kind: "number" };
        const name = path(node);
        if (name) return { code: `f32(kernelParams.${capture(name, "scalar").name})`, kind: "number" };
        return fail(node);
      }
      if (ts.isElementAccessExpression(node)) {
        const name = path(node.expression);
        if (!name || !node.argumentExpression) return fail(node);
        return { code: `f32(${capture(name, "array").name}[u32(${number(expr(node.argumentExpression))})])`, kind: "number" };
      }
      if (ts.isPrefixUnaryExpression(node)) {
        const operand = expr(node.operand);
        if (node.operator === ts.SyntaxKind.ExclamationToken) return { code: `!${boolean(operand)}`, kind: "bool" };
        if (node.operator === ts.SyntaxKind.MinusToken) return { code: `(-${number(operand)})`, kind: "number" };
        if (node.operator === ts.SyntaxKind.PlusToken) return { code: number(operand), kind: "number" };
        return fail(node);
      }
      if (ts.isBinaryExpression(node)) {
        const left = expr(node.left), right = expr(node.right);
        const token = node.operatorToken.kind;
        if (token === ts.SyntaxKind.AsteriskAsteriskToken) {
          const exponent = ts.isNumericLiteral(node.right) ? Number(node.right.text) : void 0;
          if (exponent !== void 0 && Number.isInteger(exponent) && exponent >= 0 && exponent <= 8) return { code: exponent === 0 ? "1.0" : `(${Array(exponent).fill(number(left)).join(" * ")})`, kind: "number" };
          return { code: `pow(${number(left)}, ${number(right)})`, kind: "number" };
        }
        if (token === ts.SyntaxKind.AmpersandAmpersandToken || token === ts.SyntaxKind.BarBarToken) return { code: `(${boolean(left)} ${node.operatorToken.getText(file)} ${boolean(right)})`, kind: "bool" };
        const operator = node.operatorToken.getText(file).replace("===", "==").replace("!==", "!=");
        if (["<", "<=", ">", ">=", "==", "!="].includes(operator)) return { code: `(${number(left)} ${operator} ${number(right)})`, kind: "bool" };
        if (["+", "-", "*", "/", "%"].includes(operator)) return { code: `(${number(left)} ${operator} ${number(right)})`, kind: "number" };
        return fail(node);
      }
      if (ts.isConditionalExpression(node)) return { code: `select(${number(expr(node.whenFalse))}, ${number(expr(node.whenTrue))}, ${boolean(expr(node.condition))})`, kind: "number" };
      if (ts.isCallExpression(node)) {
        const name = ts.isIdentifier(node.expression) ? node.expression.text : ts.isPropertyAccessExpression(node.expression) && node.expression.expression.getText(file) === "Math" ? node.expression.name.text : "";
        if (!math.has(name)) return fail(node);
        const args = node.arguments.map((argument) => number(expr(argument)));
        const expected = ["clamp", "mix"].includes(name) ? 3 : ["atan2", "pow"].includes(name) ? 2 : ["min", "max"].includes(name) ? void 0 : 1;
        if (expected !== void 0 && args.length !== expected || expected === void 0 && args.length < 2) return fail(node);
        const code = name === "round" ? `floor(${args[0]} + 0.5)` : ["min", "max"].includes(name) ? args.slice(1).reduce((left, right) => `${name}(${left}, ${right})`, args[0]) : `${name}(${args.join(", ")})`;
        return { code, kind: "number" };
      }
      return fail(node);
    };
    const declaration = (list) => list.declarations.map((item) => {
      if (!ts.isIdentifier(item.name) || !item.initializer || lookup(item.name.text)) return fail(item);
      const value = expr(item.initializer);
      scopes[scopes.length - 1].set(item.name.text, value.kind);
      return `var ${item.name.text} = ${value.code};`;
    }).join("\n");
    const update = (node) => {
      if ((ts.isPostfixUnaryExpression(node) || ts.isPrefixUnaryExpression(node)) && [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(node.operator)) {
        if (!ts.isIdentifier(node.operand) || lookup(node.operand.text) !== "number") return fail(node);
        return `${node.operand.text} ${node.operator === ts.SyntaxKind.PlusPlusToken ? "+=" : "-="} 1.0`;
      }
      if (ts.isBinaryExpression(node) && ts.isIdentifier(node.left) && lookup(node.left.text)) {
        const operator = node.operatorToken.getText(file);
        if (["=", "+=", "-=", "*=", "/=", "%="].includes(operator)) {
          const value = expr(node.right);
          if (lookup(node.left.text) !== value.kind) return fail(node);
          return `${node.left.text} ${operator} ${value.code}`;
        }
      }
      return fail(node);
    };
    const block = (node) => {
      scopes.push(/* @__PURE__ */ new Map());
      const code = ts.isBlock(node) ? node.statements.map(statement).join("\n") : statement(node);
      scopes.pop();
      return `{
${code}
}`;
    };
    const statement = (node) => {
      if (ts.isBlock(node)) return block(node);
      if (ts.isVariableStatement(node)) return declaration(node.declarationList);
      if (ts.isReturnStatement(node) && node.expression) return `return ${number(expr(node.expression))};`;
      if (ts.isIfStatement(node)) return `if (${boolean(expr(node.expression))}) ${block(node.thenStatement)}${node.elseStatement ? ` else ${block(node.elseStatement)}` : ""}`;
      if (ts.isWhileStatement(node)) return `while (${boolean(expr(node.expression))}) ${block(node.statement)}`;
      if (ts.isForStatement(node)) {
        scopes.push(/* @__PURE__ */ new Map());
        const initial = !node.initializer ? "" : ts.isVariableDeclarationList(node.initializer) ? declaration(node.initializer).replace(/;$/, "") : update(node.initializer);
        if (initial.includes("\n")) return fail(node);
        const code = `for (${initial}; ${node.condition ? boolean(expr(node.condition)) : "true"}; ${node.incrementor ? update(node.incrementor) : ""}) ${block(node.statement)}`;
        scopes.pop();
        return code;
      }
      if (ts.isExpressionStatement(node)) return `${update(node.expression)};`;
      if (ts.isBreakStatement(node) && !node.label) return "break;";
      if (ts.isContinueStatement(node) && !node.label) return "continue;";
      if (ts.isEmptyStatement(node)) return "";
      return fail(node);
    };
    const parameters = expression.parameters.map((parameter, index) => {
      if (!ts.isIdentifier(parameter.name) || parameter.initializer || parameter.dotDotDotToken) return fail(parameter);
      scopes[0].set(parameter.name.text, "number");
      return { name: parameter.name.text, argument: index === 0 ? "value" : "index" };
    });
    const body = ts.isBlock(expression.body) ? expression.body.statements.map(statement).join("\n") : `return ${number(expr(expression.body))};`;
    const argumentsWGSL = parameters.map((parameter) => `${parameter.name}: f32`).join(", ");
    return { wgsl: `fn kernelFunction(${argumentsWGSL}) -> f32 {
${body}
}`, captures, arguments: parameters.map((parameter) => parameter.argument) };
  }
};

// src/dependencies/Code/WebGL/parser/ComputeBlock.ts
var ComputeBlock = class {
  /** Remove TS comments while retaining newlines and quoted WGSL/string contents. */
  static uncomment(text, ts) {
    const characters = text.split("");
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, text);
    for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
      if (token !== ts.SyntaxKind.SingleLineCommentTrivia && token !== ts.SyntaxKind.MultiLineCommentTrivia) continue;
      for (let i = scanner.getTokenPos(); i < scanner.getTextPos(); i++) if (characters[i] !== "\n" && characters[i] !== "\r") characters[i] = " ";
    }
    return characters.join("");
  }
  /** Read balanced braces with the TS scanner, ignoring braces inside strings and comments. */
  static take(lines, start2, ts) {
    const text = lines.slice(start2).join("\n");
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, text);
    let depth = 0, first = -1;
    for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
      if (token === ts.SyntaxKind.TemplateHead) throw new Error("compute strings must not contain template interpolation; reference globals in the function instead");
      if (token === ts.SyntaxKind.OpenBraceToken) {
        if (first < 0) first = scanner.getTextPos();
        depth++;
      }
      if (token === ts.SyntaxKind.CloseBraceToken && --depth === 0) {
        const close = scanner.getTokenPos();
        const end = start2 + text.slice(0, scanner.getTextPos()).split("\n").length - 1;
        const suffix = text.slice(scanner.getTextPos()).split("\n")[0].trim();
        if (suffix && suffix !== ";") throw new Error("compute closing brace must end its line");
        return { body: text.slice(first, close), end };
      }
    }
    throw new Error("Unclosed compute block");
  }
  /** Preserve TS callbacks and keyed object literals instead of treating their braces as DSL interpolation. */
  static functionDeclaration(lines, start2, ts) {
    if (!/^\s*(?:let|var|const)\s+[A-Za-z_]\w*\s*=/.test(lines[start2])) return;
    const helper = /=\s*new\s+(?:GPUFlow|LiveControls)\b/.test(lines[start2]);
    if (!helper && !/=>|=\s*(?:function\b|\{)/.test(lines[start2])) return;
    const text = lines.slice(start2).join("\n");
    const file = ts.createSourceFile("function.ts", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const statement = file.statements[0];
    if (!statement || !ts.isVariableStatement(statement) || statement.declarationList.declarations.length !== 1) return;
    const declaration = statement.declarationList.declarations[0];
    if (!ts.isIdentifier(declaration.name) || !declaration.initializer) return;
    let expression = declaration.initializer;
    while (ts.isParenthesizedExpression(expression)) expression = expression.expression;
    const object = ts.isObjectLiteralExpression(expression) && expression.properties.some((property) => ts.isPropertyAssignment(property));
    if (!helper && !ts.isArrowFunction(expression) && !ts.isFunctionExpression(expression) && !object) return;
    return { name: declaration.name.text, code: statement.getText(file), end: start2 + text.slice(0, statement.end).split("\n").length - 1 };
  }
  /** Preserve ordinary TS calls with inline callbacks rather than treating their bodies as DSL substitutions. */
  static callbackCall(lines, start2, ts) {
    if (!/=>/.test(lines[start2])) return;
    const text = lines.slice(start2).join("\n").split(/\n\s*<(?:Pre\/?|Pos|Mid)>/)[0];
    const file = ts.createSourceFile("callback-call.ts", text, ts.ScriptTarget.Latest, true);
    const statement = file.statements[0];
    if (!statement || !ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression)) return;
    const code = statement.getText(file);
    const isolated = ts.createSourceFile("call.ts", code, ts.ScriptTarget.Latest, true);
    if (isolated.parseDiagnostics.length) return;
    return { code, end: start2 + text.slice(0, statement.end).split("\n").length - 1 };
  }
  /** Collect multiline options without confusing nested callbacks/objects with block options. */
  static options(body, ts) {
    const fields = {};
    let key = "", value = [], depth = 0;
    const flush = () => {
      if (key) fields[key] = value.join("\n").trim().replace(/;$/, "");
    };
    for (const line of this.uncomment(body, ts).split("\n")) {
      const property = depth === 0 ? /^\s*([A-Za-z_]\w*)\s*:\s*(.*)$/.exec(line) : null;
      if (property) {
        flush();
        key = property[1];
        value = [property[2]];
        if (Object.prototype.hasOwnProperty.call(fields, key)) throw new Error(`Duplicate compute option: ${key}`);
      } else if (key) value.push(line);
      else if (line.trim() && !line.trim().startsWith("//")) throw new Error(`Expected a GPU block option: ${line}`);
      const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, property ? property[2] : line);
      for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
        if ([ts.SyntaxKind.OpenBraceToken, ts.SyntaxKind.OpenParenToken, ts.SyntaxKind.OpenBracketToken].includes(token)) depth++;
        if ([ts.SyntaxKind.CloseBraceToken, ts.SyntaxKind.CloseParenToken, ts.SyntaxKind.CloseBracketToken].includes(token)) depth--;
      }
    }
    flush();
    return fields;
  }
  /** Emit structured uniforms with the same explicit field types used for binary packing and WGSL. */
  static structure(header, body, declared, ts) {
    const match = /^gpuStruct\s+([A-Za-z_]\w*)\s+(?:from\s+(.+)|\{)$/.exec(this.uncomment(header, ts).trim());
    if (!match) throw new Error("Expected gpuStruct name { ... } or gpuStruct name from object");
    const name = match[1];
    const values = [], schema = {};
    for (const line of this.uncomment(body ?? "", ts).split("\n")) {
      if (!line.trim() || line.trim().startsWith("//")) continue;
      const field = /^\s*([A-Za-z_]\w*)\s*:\s*(f32|i32|u32|vec[234]<(?:f32|i32|u32)>|mat4x4<f32>)\s*=\s*(.+?)\s*;?$/.exec(line);
      if (!field) throw new Error(`Expected gpuStruct field: name: type = value; got ${line.trim()}`);
      if (schema[field[1]]) throw new Error(`Duplicate GPU structure field: ${field[1]}`);
      schema[field[1]] = field[2];
      values.push(`${JSON.stringify(field[1])}: (${field[3].trim().replace(/;$/, "")})`);
    }
    if (!match[2] && !values.length) throw new Error("gpuStruct needs at least one field");
    const getter = match[2] ? `(${match[2].replace(/;$/, "")})` : `({ ${values.join(", ")} })`;
    const code = `${declared.has(name) ? name : `var ${name}`} = await computeRuntime.uniforms(() => ${getter}, ${JSON.stringify(schema)});`;
    declared.add(name);
    return [code];
  }
  /** Emit a WGSL compute or render block using shared buffers and structured uniforms. */
  static wgsl(header, fields, declared) {
    const render = header.startsWith("renderGPU");
    const allowed = new Set(render ? ["wgsl", "file", "reads", "uniforms", "canvas", "count", "draw", "vertexEntry", "fragmentEntry", "primitive", "blend", "constants", "run"] : ["wgsl", "file", "reads", "uniforms", "input", "output", "size", "type", "workgroupSize", "source", "entryPoint", "constants", "run"]);
    for (const key of Object.keys(fields)) if (!allowed.has(key)) throw new Error(`Unknown ${render ? "renderGPU" : "WGSL compute"} option: ${key}`);
    if (Boolean(fields.file) === Boolean(fields.wgsl)) throw new Error("Specify exactly one WGSL file or inline wgsl source");
    if (!render && fields.size && /^\s*\[/.test(fields.size)) throw new Error("DSL WGSL compute currently uses a scalar size; use the runtime API for multidimensional dispatch");
    if (fields.run && !["true", "false"].includes(fields.run)) throw new Error("GPU block run must be true or false");
    let name = /^(?:compute|renderGPU)\s+([A-Za-z_]\w*)\s*\{$/.exec(header)?.[1];
    if (!name) {
      const base = render ? "renderProgram" : "computeProgram";
      name = base;
      let index = 2;
      while (declared.has(name)) name = `${base}${index++}`;
    }
    const output = fields.output;
    if (output && (!/^[A-Za-z_]\w*$/.test(output) || output === name)) throw new Error("compute output needs a distinct buffer variable name");
    const options = Object.entries(fields).filter(([key]) => !["file", "wgsl", "output", "type", "run"].includes(key)).map(([key, value]) => `${key}: (${value})`);
    if (!render) {
      if (output && declared.has(output)) {
        if (fields.type) throw new Error("Existing output already defines its type");
        options.push(`output: ${output}`);
      } else if (fields.type || fields.size) {
        options.push(`output: { ${fields.type ? `type: (${fields.type}), ` : ""}${fields.size ? `length: (${fields.size})` : ""} }`);
      }
    }
    const shader = fields.file ? `file: (${fields.file})` : `wgsl: (${fields.wgsl})`;
    const emitted = [`${declared.has(name) ? name : `var ${name}`} = await computeRuntime.${render ? "render" : "fromWGSL"}({ ${shader} }, { ${options.join(", ")} });`];
    declared.add(name);
    if (output) {
      emitted.push(`${declared.has(output) ? output : `var ${output}`} = ${name}.output;`);
      declared.add(output);
    }
    if (fields.run !== "false") emitted.push(`await ${name}.${render ? "draw" : "run"}();`);
    return emitted;
  }
  /** Emit lexical getters for every free scalar/array referenced by the translated callback. */
  static transpile(header, body, source, declared, ts) {
    const fields = this.options(body, ts);
    if (header.startsWith("renderGPU") || fields.file || fields.wgsl) return this.wgsl(header, fields, declared);
    const allowed = /* @__PURE__ */ new Set(["function", "input", "output", "size", "workgroupSize", "run"]);
    for (const name2 of Object.keys(fields)) if (!allowed.has(name2)) throw new Error(`Unknown compute option: ${name2}`);
    if (!fields.function) throw new Error("compute requires function: a TypeScript function or string expression");
    let callback = fields.function;
    if (/^[A-Za-z_]\w*$/.test(callback)) {
      const pattern = new RegExp(`^\\s*(?:let|var|const)\\s+${callback}\\s*=`, "m");
      const match = pattern.exec(source);
      if (!match) throw new Error(`compute function ${callback} must be defined in the DSL for this proof of concept`);
      const file = ts.createSourceFile("callback.ts", source.slice(match.index), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
      const statement = file.statements[0];
      callback = statement.declarationList.declarations[0].initializer.getText(file);
    }
    const compiled = new ComputeFunctionCompiler(ts).compile(callback);
    const captures = compiled.captures.map((item) => `${JSON.stringify(item.path)}: ${item.path}`).join(", ");
    let name = /^compute\s+([A-Za-z_]\w*)\s*\{$/.exec(header)?.[1];
    if (!name) {
      name = "computeProgram";
      let index = 2;
      while (declared.has(name)) name = `computeProgram${index++}`;
    }
    const options = [];
    if (fields.input) options.push(`input: () => (${fields.input})`);
    if (fields.size) options.push(`size: (${fields.size})`);
    if (fields.workgroupSize) options.push(`workgroupSize: (${fields.workgroupSize})`);
    const output = fields.output;
    if (output && !/^[A-Za-z_]\w*$/.test(output)) throw new Error("compute output must be a buffer variable name");
    if (output === name) throw new Error("compute program and output need different names");
    if (output && declared.has(output)) options.push(`output: ${output}`);
    const declaration = declared.has(name) ? name : `var ${name}`;
    const emitted = [`${declaration} = await computeRuntime.create(${JSON.stringify(compiled)}, () => ({ ${captures} }), { ${options.join(", ")} });`];
    declared.add(name);
    if (output) {
      emitted.push(`${declared.has(output) ? output : `var ${output}`} = ${name}.output;`);
      declared.add(output);
    }
    if (fields.run && !["true", "false"].includes(fields.run)) throw new Error("compute run must be true or false");
    if (fields.run !== "false") emitted.push(`await ${name}.run();`);
    return emitted;
  }
};

// src/dependencies/Code/WebGPU/MathKernelCompiler.ts
var MathKernelCompiler = class {
  constructor(ts) {
    this.ts = ts;
  }
  /** Split a list without splitting commas inside arrays, strings, calls or choices. */
  split(text) {
    const scanner = this.ts.createScanner(this.ts.ScriptTarget.Latest, true, this.ts.LanguageVariant.Standard, text);
    let depth = 0, start2 = 0;
    const parts = [];
    for (let token = scanner.scan(); token !== this.ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
      if ([this.ts.SyntaxKind.OpenParenToken, this.ts.SyntaxKind.OpenBracketToken, this.ts.SyntaxKind.OpenBraceToken].includes(token)) depth++;
      if ([this.ts.SyntaxKind.CloseParenToken, this.ts.SyntaxKind.CloseBracketToken, this.ts.SyntaxKind.CloseBraceToken].includes(token)) depth--;
      if (token === this.ts.SyntaxKind.CommaToken && depth === 0) {
        parts.push(text.slice(start2, scanner.getTokenPos()).trim());
        start2 = scanner.getTextPos();
      }
    }
    const last = text.slice(start2).trim();
    if (last) parts.push(last);
    return parts;
  }
  /** Return a balanced leading argument list and the remaining expression. */
  list(text, opening) {
    text = text.trim();
    if (!text.startsWith(opening)) throw new Error(`Expected ${opening} argument list`);
    const scanner = this.ts.createScanner(this.ts.ScriptTarget.Latest, true, this.ts.LanguageVariant.Standard, text);
    const open = opening === "(" ? this.ts.SyntaxKind.OpenParenToken : this.ts.SyntaxKind.OpenBracketToken;
    const close = opening === "(" ? this.ts.SyntaxKind.CloseParenToken : this.ts.SyntaxKind.CloseBracketToken;
    let depth = 0;
    for (let token = scanner.scan(); token !== this.ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
      if (token === open) depth++;
      if (token === close && --depth === 0) return { inside: text.slice(1, scanner.getTokenPos()), rest: text.slice(scanner.getTextPos()).trim() };
    }
    throw new Error("Unclosed mathematical argument list");
  }
  /** Read literal defaults only; never evaluate arbitrary Node/CPU code during compilation. */
  literal(text) {
    const file = this.ts.createSourceFile("literal.ts", `const value = ${text};`, this.ts.ScriptTarget.Latest, true);
    const node = file.statements[0]?.declarationList?.declarations[0]?.initializer;
    if (node && this.ts.isStringLiteral(node)) return node.text;
    if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text.trim()) && Number.isFinite(Number(text))) return Number(text);
    if (text.trim() === "true" || text.trim() === "false") return text.trim() === "true";
    throw new Error(`Mathematical defaults must be literals: ${text}`);
  }
  /** Encode tuple choices as boolean matches or numeric mappings with an optional final fallback. */
  choice(text) {
    const list = this.list(text, "(");
    if (list.rest) throw new Error("Unexpected text after choice declaration");
    const values = /* @__PURE__ */ Object.create(null);
    let fallback = false;
    let hasFallback = false;
    const entries = this.split(list.inside);
    for (const [index, entry] of entries.entries()) {
      const mapping = /^((?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'))\s*:\s*(.+)$/.exec(entry);
      const key = this.literal(mapping ? mapping[1] : entry);
      if (typeof key !== "string") {
        if (index !== entries.length - 1) throw new Error("Choice fallback must be the final value");
        fallback = key;
        hasFallback = true;
        continue;
      }
      if (Object.prototype.hasOwnProperty.call(values, key)) throw new Error(`Duplicate choice: ${key}`);
      const value = mapping ? this.literal(mapping[2]) : true;
      if (typeof value === "string") throw new Error("GPU choice values must be numeric or boolean");
      values[key] = value;
    }
    if (!Object.keys(values).length) throw new Error("A choice needs at least one string alternative");
    if (Object.values(values).every((value) => typeof value === "number") && !hasFallback) fallback = 0;
    if (new Set([...Object.values(values), fallback].map((value) => typeof value)).size > 1) throw new Error("Choice mappings and fallback must have the same numeric/boolean type");
    return { values, fallback };
  }
  /** Translate the mathematical signature/body into the existing numeric AST compiler. */
  compile(source, label) {
    const signature = this.list(source, "(");
    if (!signature.rest.startsWith("=>")) throw new Error("create wgsl requires an arrow function");
    const parameters = [];
    const types = /* @__PURE__ */ new Map();
    let indexName = "i";
    let hasIndex = false;
    for (const entry of this.split(signature.inside)) {
      const match = /^([A-Za-z_]\w*)\s*(?::\s*([A-Za-z_]\w*(?:\[\])?))?\s*(?:=\s*([\s\S]+))?$/.exec(entry);
      if (!match) throw new Error(`Invalid mathematical parameter: ${entry}`);
      const [, name, type, initial] = match;
      if (name === "i" || name === "index") {
        if (initial || type && !["int", "i32", "u32", "number"].includes(type)) throw new Error("Invocation index must be an integer without a default");
        if (hasIndex) throw new Error("Only one invocation index is supported");
        indexName = name;
        hasIndex = true;
        continue;
      }
      if (parameters.some((parameter2) => parameter2.name === name)) throw new Error(`Duplicate mathematical parameter: ${name}`);
      if (type && !/^(?:f32|i32|u32|int|number|bool)(?:\[\])?$/.test(type)) throw new Error(`Unsupported mathematical parameter type: ${type}`);
      const parameter = { name, ...type?.endsWith("[]") ? { array: true } : {} };
      if (initial) {
        if (initial.trim().startsWith("(")) parameter.choice = this.choice(initial);
        else {
          const value = this.literal(initial);
          if (typeof value === "string") throw new Error("Use a choice declaration for strings");
          parameter.default = value;
        }
      }
      parameters.push(parameter);
      if (type) types.set(name, type);
    }
    let body = signature.rest.slice(2).trim().replace(/;$/, "");
    const conditional = /^IF\s+([A-Za-z_]\w*)\s+([\s\S]+?)\s+ELSE\s+([\s\S]+)$/.exec(body);
    if (conditional) body = `(${conditional[1]} ? (${conditional[2]}) : (${conditional[3]}))`;
    if (body.startsWith("{")) {
      const file = this.ts.createSourceFile("body.ts", `const fn = () => ${body}`, this.ts.ScriptTarget.Latest, true);
      const arrow = file.statements[0].declarationList.declarations[0].initializer;
      if (this.ts.isBlock(arrow.body)) {
        const last = arrow.body.statements[arrow.body.statements.length - 1];
        if (last && this.ts.isExpressionStatement(last)) {
          const relative = last.getStart(file) - arrow.body.getStart(file);
          body = body.slice(0, relative) + "return " + body.slice(relative);
        }
      }
    }
    const compiled = new ComputeFunctionCompiler(this.ts).compile(`(${indexName}) => ${body}`);
    for (const parameter of parameters) {
      const capture = compiled.captures.find((item) => item.path === parameter.name);
      if (capture?.kind === "array") parameter.array = true;
      const type = types.get(parameter.name);
      if (capture?.kind === "scalar" && ["f32", "i32", "u32", "int"].includes(type ?? "")) capture.type = type === "int" ? "i32" : type;
    }
    return { compiled, parameters, label };
  }
};

// src/dependencies/Code/WebGL/parser/MathProgramBlock.ts
var MathProgramBlock = class {
  /** Recognize the mathematical body after optional comments, without confusing WebGL programs. */
  static definition(body, ts) {
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, body);
    scanner.scan();
    if (scanner.getTokenText() !== "create") return;
    scanner.scan();
    if (scanner.getTokenText() !== "wgsl") return;
    return body.slice(scanner.getTextPos()).trim();
  }
  /** Generate lazy lexical getters; undeclared formal arguments are supplied at invocation. */
  static scope(definition) {
    const names = /* @__PURE__ */ new Set([...definition.compiled.captures.map((capture) => capture.path), ...definition.parameters.map((parameter) => parameter.name)]);
    return `() => ({ ${[...names].map((name) => `${JSON.stringify(name)}: typeof ${name.split(".")[0]} !== "undefined" ? ${name} : undefined`).join(", ")} })`;
  }
  /** Create an unexecuted reusable program from a mathematical arrow expression. */
  static program(header, body, declared, ts) {
    const match = /^program\s+([A-Za-z_]\w*)(?:\s+("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'))?\s*\{$/.exec(header);
    if (!match) throw new Error('Expected program name ["source label"] { create wgsl (...) => ... }');
    const math = this.definition(body, ts);
    if (!math) throw new Error("A mathematical program needs one create wgsl expression");
    const label = match[2] ? ts.createSourceFile("label.ts", `const label=${match[2]}`, ts.ScriptTarget.Latest, true).statements[0].declarationList.declarations[0].initializer : void 0;
    const definition = new MathKernelCompiler(ts).compile(math, label?.text ?? match[1]);
    const name = match[1];
    if (declared.has(name)) throw new Error(`Mathematical program already declared: ${name}`);
    declared.add(name);
    return { name, code: [`var ${name} = computeRuntime.kernel(${JSON.stringify(`program:${name}`)}, ${JSON.stringify(definition)}, ${this.scope(definition)});`] };
  }
  /** Read named overrides, including shorthand names and expressions with nested commas. */
  static overrides(text, ts) {
    const values = [], seen = /* @__PURE__ */ new Set();
    for (const entry of new MathKernelCompiler(ts).split(text)) {
      if (!entry) continue;
      const match = /^([A-Za-z_]\w*)(?:\s*=\s*([\s\S]+))?$/.exec(entry);
      if (!match) throw new Error(`Expected parameter or parameter=value: ${entry}`);
      if (seen.has(match[1])) throw new Error(`Duplicate mathematical override: ${match[1]}`);
      seen.add(match[1]);
      values.push(`${JSON.stringify(match[1])}: (${match[2] ?? match[1]})`);
    }
    return `{ ${values.join(", ")} }`;
  }
  /** Emit compute/calculate assignment expressions, keyed by destination for stable output reuse. */
  static assignment(line, declared, ts, id2) {
    const match = /^(?:(let|const|var)\s+)?([A-Za-z_]\w*)\s*=\s*(compute|calculate)\b\s*([\s\S]+)$/.exec(line);
    if (!match) return;
    const [, keyword, destination, kind, tail] = match;
    const compiler = new MathKernelCompiler(ts);
    const declaration = declared.has(destination) ? destination : `${keyword ?? "var"} ${destination}`;
    declared.add(destination);
    if (kind === "compute") {
      const bracket = tail.startsWith("[") ? compiler.list(tail, "[") : void 0;
      const list2 = bracket && bracket.rest && !bracket.rest.startsWith(".") ? bracket : { inside: "", rest: tail };
      const overrides = this.overrides(list2.inside, ts);
      return [`${declaration} = await computeRuntime.compute((${list2.rest.replace(/;$/, "") || "undefined"}), ${overrides}, ${JSON.stringify(destination)});`];
    }
    const list = compiler.list(tail, "[");
    const definition = compiler.compile(list.rest);
    return [`${declaration} = await computeRuntime.kernel(${JSON.stringify(`calculate:${id2}`)}, ${JSON.stringify(definition)}, ${this.scope(definition)}).calculate([${list.inside}], ${JSON.stringify(destination)});`];
  }
};

// src/dependencies/Code/WebGL/parser/HtmlBlock.ts
init_HtmlControls();
var HtmlBlock = class {
  /** Split ranges/bindings using the TS scanner so expressions and strings retain their delimiters. */
  static split(text, separator, ts) {
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, text);
    let depth = 0, start2 = 0;
    const result = [];
    for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
      if ([ts.SyntaxKind.OpenBraceToken, ts.SyntaxKind.OpenParenToken, ts.SyntaxKind.OpenBracketToken].includes(token)) depth++;
      if ([ts.SyntaxKind.CloseBraceToken, ts.SyntaxKind.CloseParenToken, ts.SyntaxKind.CloseBracketToken].includes(token)) depth--;
      if (!depth && scanner.getTokenText() === separator) {
        result.push(text.slice(start2, scanner.getTokenPos()).trim());
        start2 = scanner.getTextPos();
      }
    }
    result.push(text.slice(start2).trim());
    return result;
  }
  /** Decode literal IDs/paths through the TS parser rather than evaluating user code. */
  static literal(text, ts) {
    const file = ts.createSourceFile("html-literal.ts", `const value=${text}`, ts.ScriptTarget.Latest, true);
    const value = file.statements[0].declarationList.declarations[0].initializer;
    if (!value || !ts.isStringLiteral(value)) throw new Error("HTML paths and control IDs must be string literals");
    return value.text;
  }
  /** Read one control declaration, retaining expressions until runtime initialization. */
  static control(line, ts) {
    line = ComputeBlock.uncomment(line, ts).trim();
    const match = /^(?:([A-Za-z_]\w*)\s*=\s*)?(Slider|NumberSelect|Select|Checkbox|Button|TextInput|Output)\s+("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')(.*)$/.exec(line.trim());
    if (!match) return;
    const kind = match[2], id2 = this.literal(match[3], ts);
    if (!/^[A-Za-z_][\w-]*$/.test(id2)) throw new Error(`Invalid control ID: ${id2}`);
    const name = match[1] ?? id2.replace(/-([A-Za-z0-9])/g, (_, letter) => letter.toUpperCase());
    let argumentsText = match[4].trim().replace(/;$/, "");
    const arrow = /\s*=>\s*([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\s*$/.exec(argumentsText);
    if (arrow) argumentsText = argumentsText.slice(0, arrow.index).trim();
    const vertical = /\s+vertical$/.test(argumentsText);
    if (vertical) argumentsText = argumentsText.replace(/\s+vertical$/, "").trim();
    const expression = (text) => text.startsWith("{") && text.endsWith("}") ? text.slice(1, -1) : text;
    const options = [];
    if (kind === "Slider" || kind === "NumberSelect") {
      const range = this.split(argumentsText, ":", ts);
      if (range.length !== 2 && range.length !== 3 || range.some((value) => !value)) throw new Error(`${kind} range must be min:max or min:step:max`);
      options.push(`min: (${expression(range[0])})`, `max: (${expression(range[range.length - 1])})`, `step: (${range.length === 3 ? expression(range[1]) : "0.001"})`, `vertical: ${vertical}`);
    } else if (kind === "Select") {
      if (!argumentsText) throw new Error("Select requires an array of options");
      options.push(`choices: (${expression(argumentsText)})`);
    } else if (argumentsText) options.push(`${kind === "Button" || kind === "Output" ? "label" : "value"}: (${expression(argumentsText)})`);
    if (arrow) {
      if (kind === "Button" || kind === "Output") throw new Error(`${kind} does not support a value binding`);
      options.push(`value: (${arrow[1]})`, `bind: (value) => { ${arrow[1]} = value; }`);
    }
    return { kind, id: id2, name, options: options.join(", "), template: controlTemplates[kind] };
  }
  /** Collect the template directive and controls for the Node-generated web page. */
  static document(source, ts) {
    const controls = [];
    let template;
    for (const raw of source.split(/\r?\n/)) {
      const line = ComputeBlock.uncomment(raw, ts).trim();
      const html = /^html\s+("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')\s*;?$/.exec(line);
      if (/^html\s+/.test(line) && !html) throw new Error('Expected html "template.html"');
      if (html) {
        if (template) throw new Error("Only one html template may be declared");
        template = this.literal(html[1], ts);
      }
      const control = this.control(line, ts);
      if (control) {
        if (controls.some((value) => value?.id === control.id)) throw new Error(`Duplicate control ID: ${control.id}`);
        controls.push(control);
      }
    }
    return { template, controls };
  }
  /** Read controls into scalar/array variables; texture <= transfers remain with their existing parser. */
  static transfer(line, controls, ts) {
    line = ComputeBlock.uncomment(line, ts).trim();
    const match = /^([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\s*<=\s*(.+?)\s*;?$/.exec(line);
    if (!match) return;
    const names = this.split(match[2].replace(/;$/, ""), ",", ts);
    if (!names.every((name) => controls.has(name))) return;
    return `${match[1]} = htmlUI.readInto(${match[1]}, [${names.join(", ")}]);`;
  }
  /** Normalize event sugar and direct callback assignment to the same asynchronous DSL body. */
  static callback(line) {
    const step = /^step\s+([A-Za-z_]\w*)\s*\{/.exec(line);
    if (step) return { step: true, name: step[1], header: `var ${step[1]} = htmlUI.step(${JSON.stringify(step[1])}, async (event) => {` };
    const event = /^event\s+([A-Za-z_]\w*)\s+["']([A-Za-z][\w:-]*)["']\s*\{/.exec(line);
    const sugar = /^(onInput|onChange|onClick)\s+([A-Za-z_]\w*)\s*\{/.exec(line);
    const assignment = /^([A-Za-z_]\w*)\.(onInput|onChange|onClick)\s*=\s*(?:async\s*)?\(\s*\)\s*=>\s*\{/.exec(line);
    const name = event?.[1] ?? sugar?.[2] ?? assignment?.[1];
    const type = event?.[2] ?? (sugar?.[1] ?? assignment?.[2])?.slice(2).toLowerCase();
    if (name && type) return { step: false, name, header: `${name}.on(${JSON.stringify(type)}, async (event) => {` };
  }
  /** Expand semicolon-separated inline DSL statements while preserving nested blocks and strings. */
  static statements(text, ts) {
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, text);
    let depth = 0;
    const characters = text.split("");
    for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
      if ([ts.SyntaxKind.OpenBraceToken, ts.SyntaxKind.OpenParenToken, ts.SyntaxKind.OpenBracketToken].includes(token)) depth++;
      if ([ts.SyntaxKind.CloseBraceToken, ts.SyntaxKind.CloseParenToken, ts.SyntaxKind.CloseBracketToken].includes(token)) depth--;
      if (!depth && token === ts.SyntaxKind.SemicolonToken) characters[scanner.getTokenPos()] = "\n";
    }
    return characters.join("").split("\n");
  }
};

// src/dependencies/Code/DSL/InlineWgsl.ts
var InlineWgsl = class {
  /** Skip ordinary JS strings without treating their contents as shader declarations. */
  static quote(text, start2, delimiter) {
    for (let i = start2 + 1; i < text.length; i++) {
      if (text[i] === "\\") {
        i++;
        continue;
      }
      if (text[i] === delimiter) return i + 1;
    }
    return text.length;
  }
  /** Skip ordinary templates, including nested strings/templates inside interpolations. */
  static template(text, start2) {
    let depth = 0;
    for (let i = start2 + 1; i < text.length; i++) {
      if (text[i] === "\\") {
        i++;
        continue;
      }
      if (!depth && text[i] === "`") return i + 1;
      if (!depth && text.startsWith("${", i)) {
        depth = 1;
        i++;
        continue;
      }
      if (depth) {
        if (text[i] === "'" || text[i] === '"') {
          i = this.quote(text, i, text[i]) - 1;
          continue;
        }
        if (text[i] === "`") {
          i = this.template(text, i) - 1;
          continue;
        }
        if (text.startsWith("//", i)) {
          const end = text.indexOf("\n", i);
          i = end < 0 ? text.length : end;
          continue;
        }
        if (text.startsWith("/*", i)) {
          const end = text.indexOf("*/", i + 2);
          i = end < 0 ? text.length : end + 1;
          continue;
        }
        if (text[i] === "{") depth++;
        if (text[i] === "}") depth--;
      }
    }
    return text.length;
  }
  /** Locate tagged WGSL and raw multiline file/wgsl option literals outside comments/strings. */
  static regions(text) {
    const regions = [];
    for (let i = 0; i < text.length; i++) {
      if (text.startsWith("//", i)) {
        const end = text.indexOf("\n", i);
        i = end < 0 ? text.length : end;
        continue;
      }
      if (text.startsWith("/*", i)) {
        const end = text.indexOf("*/", i + 2);
        i = end < 0 ? text.length : end + 1;
        continue;
      }
      const delimiter = text.startsWith('"""', i) ? '"""' : text[i] === "`" ? "`" : void 0;
      if (delimiter) {
        const prefix = text.slice(0, i);
        const tag = /(?<![\w$.])wgsl\s*$/.exec(prefix);
        const property = /\b(?:file|wgsl)\s*:\s*$/.test(prefix);
        if (tag || property) {
          const contentStart = i + delimiter.length;
          let close = contentStart;
          for (; close < text.length; close++) {
            if (text[close] === "\\") {
              close++;
              continue;
            }
            if (text.startsWith("${", close)) throw new Error(`Inline WGSL at line ${text.slice(0, close).split("\n").length}: interpolation is not supported; pass uniforms instead`);
            if (text.startsWith(delimiter, close)) break;
          }
          if (close >= text.length) throw new Error(`Unclosed inline WGSL at line ${prefix.split("\n").length}`);
          const raw = text.slice(contentStart, close);
          const source = delimiter === '"""' ? raw.replace(/\\"""/g, '"""') : raw.replace(/\\`/g, "`").replace(/\\\$\{/g, "${");
          const end = close + delimiter.length;
          regions.push({ start: tag ? tag.index : i, end, contentStart, contentEnd: close, delimiter, tagged: !!tag, source });
          i = end - 1;
          continue;
        }
        if (delimiter === "`") {
          i = this.template(text, i) - 1;
          continue;
        }
      }
      if (text[i] === "'" || text[i] === '"') i = this.quote(text, i, text[i]) - 1;
    }
    return regions;
  }
  /** Emit branded values as JSON strings and preserve surrounding source line numbering. */
  static normalize(text) {
    const regions = this.regions(text);
    let output = text;
    for (const region of regions.reverse()) {
      const line = text.slice(0, region.start).split("\n").length;
      const padding = "\n".repeat(text.slice(region.start, region.end).split("\n").length - 1);
      const quoted = JSON.stringify(region.source).replace(/[{}<>]/g, (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`);
      const newline = output.indexOf("\n", region.end);
      const lineEnd = newline < 0 ? output.length : newline;
      output = output.slice(0, region.start) + `wgsl(${quoted}, ${JSON.stringify(`inline WGSL:${line}`)})` + output.slice(region.end, lineEnd) + padding + output.slice(lineEnd);
    }
    return output;
  }
};

// src/dependencies/Code/DSL/prefabs/PrefabEngine.ts
var OPEN = "/* @prefab:v1 ";
var CLOSE = "/* @prefab:end */";
var BINDINGS_END = "\n// @prefab runtime bindings end\n";
var IDENT = /^[A-Za-z_]\w*$/;
var hole = (key) => `{{${key}}}`;
var escapeRE = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
var builtinPrefabs = [
  { family: "scale", aliases: ["multiply", "affine"], positional: ["input", "factor"], required: ["input"], defaults: { factor: 1, offset: 0, workgroupSize: 64 }, levels: {} },
  { family: "map", aliases: ["math", "math-function"], positional: ["input", "expression"], required: ["input"], defaults: { expression: "value", workgroupSize: 64 }, levels: {} },
  { family: "combine", aliases: ["zip", "element-wise"], positional: ["input", "other"], required: ["input", "other"], defaults: { operation: '"add"', workgroupSize: 64 }, levels: {} },
  { family: "render-bars", aliases: ["bars"], positional: ["input", "canvas"], required: ["input", "canvas"], defaults: { gain: 1, width: "canvas.width", height: "canvas.height", gap: 0.1 }, levels: {} },
  { family: "normalize", aliases: ["normalize-range"], positional: ["input", "min", "max"], required: ["input"], defaults: { min: 0, max: 1, workgroupSize: 64 }, levels: {} },
  { family: "signal-viewer", aliases: ["exploratory-signal-viewer"], positional: ["input", "canvas"], required: ["input", "canvas"], defaults: { min: 0, max: 1, gain: 1, width: "canvas.width", height: "canvas.height", gap: 0.1, workgroupSize: 64 }, levels: {} }
];
var PrefabEngine = class {
  constructor(ts, definitions = []) {
    this.definitions = /* @__PURE__ */ new Map();
    this.aliases = /* @__PURE__ */ new Map();
    this.ts = ts.createSourceFile ? ts : ts.default;
    if (!this.ts?.createSourceFile) throw new Error("PrefabEngine requires an injected TypeScript compiler API");
    for (const item of builtinPrefabs) this.register({ ...item, builtin: true, invocationLevel: 3 });
    for (const item of Array.isArray(definitions) ? definitions : definitions.families) {
      const levels = Object.keys(item.levels).map(Number);
      if (!levels.length || levels.some((n) => !Number.isSafeInteger(n) || n < 0)) throw new Error("Prefab levels must be nonnegative safe integers; level -1 is reserved for the universal parser projection");
      const invocationLevel = item.invocationLevel ?? Math.max(...levels) + 1;
      if (!Number.isSafeInteger(invocationLevel) || invocationLevel <= Math.max(...levels)) throw new Error("invocationLevel must exceed all template levels");
      this.register({ ...item, invocationLevel });
    }
  }
  register(definition) {
    if (!/^[A-Za-z_][\w-]*$/.test(definition.family) || this.aliases.has(definition.family)) throw new Error(`Duplicate or invalid prefab family: ${definition.family}`);
    const copy = JSON.parse(JSON.stringify(definition));
    this.definitions.set(copy.family, copy);
    for (const name of [copy.family, ...copy.aliases ?? []]) {
      if (this.aliases.has(name)) throw new Error(`Duplicate prefab alias: ${name}`);
      this.aliases.set(name, copy.family);
    }
  }
  /** Lower every invocation/tracked level to explicit DSL, including event bodies. */
  expand(source) {
    const reserved = new Set([...source.matchAll(/\b(?:__)?(pf\d+)(?:\b|_)/g)].map((match) => `__${match[1]}`));
    return this.lower(source, [], reserved);
  }
  lower(source, ancestry, reserved) {
    const candidates = this.discover(source);
    for (const candidate of candidates.reverse()) {
      const def = this.definitions.get(candidate.family);
      if (ancestry.includes(def.family)) throw new Error(`Recursive prefab expansion: ${[...ancestry, def.family].join(" -> ")}`);
      let id2 = candidate.id;
      if (!id2) {
        let serial = 1;
        while (reserved.has(`__pf${serial}`)) serial++;
        id2 = `__pf${serial}`;
        reserved.add(id2);
      }
      const level = Math.min(...this.levels(def));
      const rendered = this.render(def, candidate.options, level, id2);
      const text = this.lower(this.fill(rendered.template, rendered.values), [...ancestry, def.family], reserved);
      source = source.slice(0, candidate.start) + text + source.slice(candidate.end);
    }
    return source;
  }
  /** Discover once, returning independent public candidates in source order. */
  instances(source) {
    return this.discover(source).map((item) => ({ start: item.start, end: item.end, level: item.level, family: item.family, options: { ...item.options } }));
  }
  inspect(source, offset) {
    return this.instances(source).find((item) => offset >= item.start && offset < item.end);
  }
  transform(source, offset, direction) {
    if (direction !== "backprop" && direction !== "postprop") throw new Error("Expected backprop or postprop");
    const candidates = this.discover(source);
    const item = candidates.find((item2) => offset >= item2.start && offset < item2.end);
    if (!item) throw new Error("No prefab at cursor. Raw DSL is not inferred; start with a prefab invocation or a tracked example.");
    const def = this.definitions.get(item.family);
    const levels = this.levels(def);
    const index = levels.indexOf(item.level);
    const level = levels[index + (direction === "backprop" ? -1 : 1)];
    if (level === void 0) throw new Error(`Prefab ${item.family} is already at its ${direction === "backprop" ? "most explicit" : "most concise"} level (${item.level})`);
    const reserved = /* @__PURE__ */ new Set();
    let id2 = item.id;
    if (!id2) for (const candidate of candidates) {
      if (candidate.id) continue;
      const allocated = this.allocate(source, reserved);
      reserved.add(allocated);
      if (candidate === item) {
        id2 = allocated;
        break;
      }
    }
    const generated = this.render(def, item.options, level, id2);
    const state = { v: 1, family: item.family, level, id: id2, options: item.options, ...generated };
    const payload = encodeURIComponent(JSON.stringify(state)).replace(/\*/g, "%2A");
    const chunks = payload.match(/.{1,120}/g).join("\n");
    const lineStart = source.lastIndexOf("\n", item.start - 1) + 1;
    const indentation = /^[ \t]*/.exec(source.slice(lineStart, item.start))[0];
    const text = `${OPEN}
${chunks}
*/
${this.fill(generated.template, generated.values)}
${CLOSE}`;
    return { start: item.start, end: item.end, level, family: item.family, text: this.indent(text, indentation) };
  }
  levels(def) {
    return [...def.builtin ? [0, 1, 2] : Object.keys(def.levels).map(Number), def.invocationLevel].sort((a, b) => a - b);
  }
  allocate(source, reserved = /* @__PURE__ */ new Set()) {
    let serial = 1;
    while (reserved.has(`__pf${serial}`) || new RegExp(`\\b(?:__)?pf${serial}(?:\\b|_)`).test(source)) serial++;
    return `__pf${serial}`;
  }
  /** Ignore line margins/blank padding outside quoted data, including multiline templates. */
  layout(text) {
    const literals = this.tokens(text).filter((token) => token.text === "<literal>");
    let index = 0;
    return text.replace(/^[ \t]*\r?\n|^[ \t]+|[ \t]+(?=\r?$)|\r(?=\n)/gm, (value, offset) => {
      while (literals[index] && literals[index].end <= offset) index++;
      return literals[index] && literals[index].start <= offset ? value : "";
    }).replace(/\n+$/, "");
  }
  indent(text, indentation) {
    if (!indentation) return text;
    const literals = this.tokens(text).filter((token) => token.text === "<literal>");
    let index = 0;
    return text.replace(/\n/g, (value, offset) => {
      while (literals[index] && literals[index].end <= offset) index++;
      return literals[index] && literals[index].start <= offset ? value : value + indentation;
    });
  }
  /** Lexer hides all string forms, regex literals, templates and WGSL triple quotes. */
  tokens(source) {
    const ts = this.ts;
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, source);
    const result = [];
    let previous = "", templateDepth = 0;
    let templateStart = 0;
    const templateBraces = [];
    for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan()) {
      const start2 = scanner.getTokenPos();
      if (source.startsWith('"""', start2) || source.startsWith("'''", start2)) {
        const end = source.indexOf(source.slice(start2, start2 + 3), start2 + 3);
        if (end < 0) throw new Error("Unclosed triple-quoted WGSL string");
        result.push({ text: "<literal>", start: start2, end: end + 3 });
        scanner.setTextPos(end + 3);
        previous = "literal";
        continue;
      }
      if (kind === ts.SyntaxKind.SingleLineCommentTrivia || kind === ts.SyntaxKind.MultiLineCommentTrivia) {
        if (!templateDepth) result.push({ text: scanner.getTokenText(), start: start2, end: scanner.getTextPos(), comment: true });
        continue;
      }
      if (kind === ts.SyntaxKind.TemplateHead) {
        if (!templateDepth) templateStart = start2;
        templateDepth++;
        templateBraces.push(0);
        continue;
      }
      if (templateDepth) {
        if (kind === ts.SyntaxKind.OpenBraceToken) templateBraces[templateBraces.length - 1]++;
        if (kind === ts.SyntaxKind.CloseBraceToken) {
          if (templateBraces[templateBraces.length - 1] === 0) {
            kind = scanner.reScanTemplateToken(false);
            if (kind === ts.SyntaxKind.TemplateTail) {
              templateDepth--;
              templateBraces.pop();
              if (!templateDepth) result.push({ text: "<literal>", start: templateStart, end: scanner.getTextPos() });
            }
          } else templateBraces[templateBraces.length - 1]--;
        }
        continue;
      }
      if (kind === ts.SyntaxKind.SlashToken && (!previous || /^(?:=|\(|\[|\{|,|:|;|return|=>)$/.test(previous))) {
        scanner.reScanSlashToken();
        previous = "literal";
        continue;
      }
      if ([ts.SyntaxKind.StringLiteral, ts.SyntaxKind.NoSubstitutionTemplateLiteral].includes(kind)) {
        result.push({ text: "<literal>", start: start2, end: scanner.getTextPos() });
        previous = "literal";
        continue;
      }
      if (kind <= ts.SyntaxKind.LastTriviaToken) continue;
      const text = scanner.getTokenText();
      result.push({ text, start: start2, end: scanner.getTextPos() });
      previous = text;
    }
    return result;
  }
  discover(source) {
    const tokens = this.tokens(source);
    const result = [];
    const ids = /* @__PURE__ */ new Set();
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.comment && token.text.startsWith("/* @prefab:v")) {
        if (!token.text.startsWith(OPEN)) throw new Error("Unsupported prefab marker version; use the engine version that created it");
        let state;
        try {
          state = JSON.parse(decodeURIComponent(token.text.slice(OPEN.length, -2).replace(/\s+/g, "")));
        } catch {
          throw new Error("Damaged prefab marker. Restore its comment from undo/version control before transforming.");
        }
        const endIndex = tokens.findIndex((next, j) => j > i && next.comment && next.text === CLOSE);
        if (endIndex < 0) throw new Error("Missing prefab end marker; restore it before transforming");
        if (tokens.slice(i + 1, endIndex).some((next) => next.comment && next.text.startsWith(OPEN))) throw new Error("Nested prefab markers are not supported; restore the original boundaries");
        const def = this.definitions.get(state.family);
        if (state.v !== 1 || !def || !this.levels(def).includes(state.level) || !IDENT.test(state.id) || typeof state.template !== "string" || !state.values || !state.options) throw new Error("Unknown or invalid tracked prefab definition/version; load the original registry");
        if (ids.has(state.id)) throw new Error("Duplicate tracked prefab instance ID (possibly pasted). Detach both markers on the copy, or recreate the copy from its concise invocation.");
        ids.add(state.id);
        const body = source.slice(token.end, tokens[endIndex].start).replace(/^\r?\n/, "").replace(/\r?\n$/, "");
        const options = this.reconcile(state, body);
        result.push({ start: token.start, end: tokens[endIndex].end, level: state.level, family: state.family, options, snapshot: state, id: state.id });
        i = endIndex;
        continue;
      }
      if (token.comment || token.text !== "prefab") continue;
      if (tokens[i + 1]?.text === ":") continue;
      const prefix = source.slice(source.lastIndexOf("\n", token.start - 1) + 1, token.start).trim();
      if (prefix && !/[{;}]$/.test(prefix)) continue;
      const parsed = this.invocation(source, tokens, i);
      result.push(parsed.candidate);
      i = parsed.last;
    }
    return result;
  }
  invocation(source, tokens, index) {
    const active = tokens.map((token, i2) => ({ ...token, original: i2 })).filter((token) => !token.comment);
    let i = active.findIndex((token) => token.original === index) + 1;
    const start2 = tokens[index].start;
    let name = active[i++]?.text ?? "";
    while (active[i]?.text === "-" && active[i + 1]) {
      name += "-" + active[i + 1].text;
      i += 2;
    }
    const family = this.aliases.get(name);
    if (!family) throw new Error(`Unknown prefab family: ${name}`);
    const def = this.definitions.get(family);
    const supplied = /* @__PURE__ */ Object.create(null);
    const take = (open, close) => {
      if (active[i]?.text !== open) throw new Error(`Expected ${open} after prefab ${name}`);
      const begin = active[i++].end;
      let depth = 1;
      while (i < active.length) {
        const token = active[i++];
        if (token.text === open) depth++;
        if (token.text === close && --depth === 0) return source.slice(begin, token.start);
      }
      throw new Error(`Unclosed prefab ${name} ${open}`);
    };
    if (active[i]?.text === "(") {
      const args = this.split(take("(", ")"));
      if (args.length === 1 && args[0].startsWith("{") && args[0].endsWith("}")) Object.assign(supplied, this.object(args[0].slice(1, -1)));
      else {
        if (args.length > (def.positional?.length ?? 0)) throw new Error(`Too many arguments for prefab ${name}`);
        args.forEach((value, n) => supplied[def.positional[n]] = value);
      }
    } else if (active[i]?.text !== "{") throw new Error(`Expected prefab ${name}(...) or prefab ${name} { ... }`);
    if (active[i]?.text === "->" || active[i]?.text === "-" && active[i + 1]?.text === ">") {
      i += active[i].text === "->" ? 1 : 2;
      supplied.output = active[i++]?.text ?? "";
    }
    if (active[i]?.text === "{") {
      for (const [key, value] of Object.entries(this.object(take("{", "}")))) {
        if (key in supplied) throw new Error(`Duplicate prefab option: ${key}`);
        supplied[key] = value;
      }
    }
    if (active[i]?.text === ";") i++;
    const end = active[i - 1].end;
    const options = this.canonical(def, supplied);
    return { candidate: { start: start2, end, level: def.invocationLevel, family, options }, last: active[i - 1].original };
  }
  split(text) {
    const tokens = this.tokens(text).filter((t) => !t.comment);
    let depth = 0, start2 = 0;
    const values = [];
    for (const token of tokens) {
      if (["(", "[", "{"].includes(token.text)) depth++;
      if ([")", "]", "}"].includes(token.text)) depth--;
      if (token.text === "," && !depth) {
        values.push(text.slice(start2, token.start).trim());
        start2 = token.end;
      }
    }
    const last = text.slice(start2).trim();
    if (last) values.push(last);
    return values;
  }
  object(text) {
    const tokens = this.tokens(text).filter((t) => !t.comment);
    const keys = [];
    let depth = 0;
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (depth === 0 && IDENT.test(token.text) && tokens[i + 1]?.text === ":") keys.push({ key: token.text, start: token.start, end: tokens[i + 1].end });
      if (["(", "[", "{"].includes(token.text)) depth++;
      if ([")", "]", "}"].includes(token.text)) depth--;
    }
    if (!keys.length && text.trim()) throw new Error("Prefab options require key: expression entries");
    if (keys.length && this.tokens(text.slice(0, keys[0].start)).some((token) => !token.comment)) throw new Error("Unexpected text before the first prefab option; expected key: expression");
    const options = /* @__PURE__ */ Object.create(null);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (key.key in options) throw new Error(`Duplicate prefab option: ${key.key}`);
      options[key.key] = text.slice(key.end, keys[i + 1]?.start ?? text.length).trim().replace(/[,;]\s*$/, "").trim();
    }
    return options;
  }
  expression(text) {
    const ts = this.ts;
    const file = ts.createSourceFile("prefab-option.ts", `const option = (${text});`, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const diagnostics = file.parseDiagnostics;
    if (diagnostics.length || file.statements.length !== 1) throw new Error(`Invalid prefab option expression: ${text}`);
    let node = file.statements[0].declarationList.declarations[0].initializer;
    while (ts.isParenthesizedExpression(node)) node = node.expression;
    const allowedCalls = /^(?:Math\.)?(?:sin|cos|tan|asin|acos|atan|atan2|exp|log|log2|sqrt|abs|floor|ceil|round|trunc|min|max|pow|clamp|mix)$/;
    const check = (part) => {
      if (ts.isCallExpression(part) && !allowedCalls.test(part.expression.getText(file))) throw new Error(`Unsafe prefab expression: ${text}. Use numeric expressions, not executable calls.`);
      if (ts.isNewExpression(part) || ts.isArrowFunction(part) || ts.isFunctionExpression(part) || ts.isAwaitExpression(part) || ts.isDeleteExpression(part) || ts.isTaggedTemplateExpression(part) || ts.isTemplateExpression(part) || ts.isPostfixUnaryExpression(part) || ts.isBinaryExpression(part) && part.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && part.operatorToken.kind <= ts.SyntaxKind.LastAssignment || ts.isPrefixUnaryExpression(part) && [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(part.operator)) throw new Error(`Unsafe prefab expression: ${text}`);
      ts.forEachChild(part, check);
    };
    check(node);
    return node;
  }
  canonical(def, supplied) {
    const aliases = { data: "input", samples: "input", multiplier: "factor", scale: "factor", result: "output", destination: "output", fn: "expression", ...def.optionAliases };
    const options = /* @__PURE__ */ Object.create(null);
    for (const [key, value] of Object.entries(supplied)) {
      const canonical = aliases[key] ?? key;
      if (canonical in options) throw new Error(`Duplicate prefab option/alias: ${canonical}`);
      options[canonical] = value;
    }
    const defaults = Object.fromEntries(Object.entries(def.defaults ?? {}).map(([key, value]) => [key, String(value)]));
    if (def.builtin && options.canvas && !supplied.width && defaults.width === "canvas.width") defaults.width = `(${options.canvas}).width`;
    if (def.builtin && options.canvas && !supplied.height && defaults.height === "canvas.height") defaults.height = `(${options.canvas}).height`;
    const complete = { ...defaults, ...options };
    for (const key of def.required ?? []) if (!complete[key]) throw new Error(`Prefab ${def.family} requires option ${key}`);
    const known = /* @__PURE__ */ new Set([
      ...def.required ?? [],
      ...def.positional ?? [],
      ...Object.keys(defaults),
      ...Object.values(def.levels).flatMap((template) => [...template.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1])),
      ...def.builtin ? ["output", "shader", "shaderMode", "renderShader", "renderShaderMode"] : []
    ]);
    for (const [key, value] of Object.entries(complete)) {
      if (!known.has(key) || key === "id") throw new Error(`Unknown prefab ${def.family} option: ${key}`);
      if (key === "output") {
        if (!IDENT.test(value)) throw new Error("Prefab output must be a simple variable name");
      } else if (key === "shader" || key === "renderShader") complete[key] = JSON.stringify(this.shaderText(value));
      else if (key === "shaderMode" || key === "renderShaderMode") {
        const mode = this.expression(value);
        if (!this.ts.isStringLiteral(mode) || !["source", "body"].includes(mode.text)) throw new Error("shaderMode must be the literal source or body");
        complete[key] = JSON.stringify(mode.text);
      } else this.expression(value);
    }
    if (complete.workgroupSize && (!/^\d+$/.test(complete.workgroupSize) || Number(complete.workgroupSize) < 1 || Number(complete.workgroupSize) > 256)) throw new Error("workgroupSize must be an integer literal from 1 to 256 (portable GPU limit)");
    for (const key of ["shader", "renderShader"]) if (complete[key]) {
      const shader = this.expression(complete[key]);
      if (!this.ts.isStringLiteral(shader) && !this.ts.isNoSubstitutionTemplateLiteral(shader)) throw new Error("shader must be a literal WGSL string");
    }
    if (def.family === "combine" && !['"add"', '"subtract"', '"multiply"', '"min"', '"max"', "'add'", "'subtract'", "'multiply'", "'min'", "'max'"].includes(complete.operation)) throw new Error("combine operation must be add, subtract, multiply, min or max");
    if (def.family === "combine" && !/^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*$/.test(complete.other)) throw new Error("combine other must be an array/buffer variable or dotted property path");
    return complete;
  }
  fill(template, values) {
    return template.replace(/\{\{([\w@]+)\}\}/g, (_, key) => {
      if (!(key in values)) throw new Error(`Missing prefab template option: ${key}`);
      return values[key];
    });
  }
  reconcile(state, body) {
    const definition = this.definitions.get(state.family);
    const expected = this.render(definition, state.options, state.level, state.id);
    if (this.fill(expected.template, expected.values) !== this.fill(state.template, state.values)) throw new Error("Prefab registry definition changed since this snapshot; load the original registry or detach both markers to keep visible code");
    if (state.level === definition.invocationLevel) {
      const tokens = this.tokens(body);
      const invocation = tokens.findIndex((t) => !t.comment);
      if (tokens[invocation]?.text !== "prefab") throw new Error("Tracked invocation was structurally changed; restore it or detach both markers");
      const parsed = this.invocation(body, tokens, invocation).candidate;
      if (parsed.family !== state.family || body.slice(parsed.end).trim() || body.slice(0, parsed.start).trim()) throw new Error("Tracked invocation contains structural edits; restore it or detach both markers");
      return parsed.options;
    }
    const normalizedBody = this.layout(body);
    if (normalizedBody === this.layout(this.fill(state.template, state.values))) return this.canonical(definition, state.options);
    const keys = [];
    let pattern = "^", last = 0;
    const template = this.layout(state.template);
    for (const match of template.matchAll(/\{\{([\w@]+)\}\}/g)) {
      pattern += escapeRE(template.slice(last, match.index)) + "([\\s\\S]*?)";
      keys.push(match[1]);
      last = match.index + match[0].length;
    }
    pattern += escapeRE(template.slice(last)) + "$";
    const matches = new RegExp(pattern).exec(normalizedBody);
    if (!matches) throw new Error(`Prefab ${state.family}: unsupported structural edit. Keep the visible code, undo the structural edit, or remove BOTH marker comments to detach it; no edits were discarded.`);
    const changes = /* @__PURE__ */ new Map();
    keys.forEach((key, i) => {
      if (matches[i + 1] !== state.values[key]) {
        if (!changes.has(key)) changes.set(key, /* @__PURE__ */ new Set());
        changes.get(key).add(matches[i + 1]);
      }
    });
    let options = { ...state.options };
    for (const [key, values] of changes) {
      if (values.size > 1) throw new Error(`Conflicting edits to prefab option ${key}; make repeated occurrences agree before transforming`);
      const value = [...values][0];
      if (key === "@shader" || key === "@barsShader") {
        if (this.shaderText(value) === this.shaderText(state.values[key])) continue;
        if (key === "@shader" && state.level === 0 && !state.options.shader) {
          const before = this.shaderText(state.values[key]);
          const after = this.shaderText(value);
          const match = /@workgroup_size\((\d+)\)/.exec(after);
          if (match && after.replace(/@workgroup_size\(\d+\)/, "@workgroup_size(*)") === before.replace(/@workgroup_size\(\d+\)/, "@workgroup_size(*)")) {
            if (changes.has("workgroupSize") && [...changes.get("workgroupSize")][0] !== match[1]) throw new Error("Conflicting workgroupSize edits; make the WGSL literal and dispatch option agree");
            options.workgroupSize = match[1];
            continue;
          }
        }
        const name = key === "@barsShader" && state.family === "signal-viewer" ? "renderShader" : "shader";
        options[name] = JSON.stringify(this.shaderText(value));
        options[name + "Mode"] = state.options[name + "Mode"] ?? JSON.stringify(state.level === 0 ? "source" : "body");
      } else if (key.startsWith("@") || key === "id") throw new Error(`Generated prefab name ${key} was changed; restore it or detach both markers`);
      else options[key] = value;
    }
    for (const [key, value] of Object.entries(options)) {
      const locals = [state.values["@value"], state.values["@index"]].filter(Boolean);
      if (key !== "expression" && locals.some((local) => new RegExp(`\\b${escapeRE(local)}\\b`).test(value))) throw new Error(`Option ${key} depends on a local compute parameter; keep this level or detach both markers instead of replacing it with a scalar uniform`);
    }
    try {
      return this.canonical(definition, options);
    } catch (error) {
      throw new Error(`Invalid option or unsupported structural edit in prefab ${state.family}: ${error.message}. Restore the edited slot or detach BOTH markers; no edits were discarded.`);
    }
  }
  render(def, original, level, id2) {
    const options = { ...original };
    if (!options.output && def.builtin && def.family !== "render-bars") options.output = `${id2}_values`;
    const values = { ...options, id: id2 };
    if (level === def.invocationLevel) {
      return { template: `prefab ${def.family} {
${Object.keys(options).map((key) => `  ${key}: ${hole(key)}`).join("\n")}
}`, values };
    }
    if (!def.builtin) return { template: def.levels[String(level)], values };
    if (def.family === "signal-viewer") {
      const normalized = this.compute("normalize", options, level, `${id2}_normalize`);
      const bars = this.bars({ ...options, input: options.output, shader: options.renderShader, shaderMode: options.renderShaderMode }, level, `${id2}_bars`);
      const barTemplate = bars.template.replace(/\{\{input\}\}/g, hole("output"));
      return {
        template: normalized.template + "\n" + barTemplate,
        values: { ...values, ...normalized.values, ...Object.fromEntries(Object.entries(bars.values).filter(([key]) => key.startsWith("@bars"))) }
      };
    }
    return def.family === "render-bars" ? this.bars(options, level, id2, true) : this.compute(def.family, options, level, id2);
  }
  compute(family, options, level, id2) {
    const values = { ...options, "@program": `${id2}_compute`, "@params": `${id2}_params` };
    let expression, body, params = [];
    if (family === "scale") {
      expression = `value * (${hole("factor")}) + (${hole("offset")})`;
      body = "kernelOutput[id.x] = f32(kernelInput[id.x]) * params.factor + params.offset;";
      params = ["factor", "offset"];
    } else if (family === "normalize") {
      expression = `Math.min(1, Math.max(0, (value - (${hole("min")})) / Math.max((${hole("max")}) - (${hole("min")}), 0.0000001)))`;
      body = "kernelOutput[id.x] = clamp((f32(kernelInput[id.x]) - params.min) / max(params.max - params.min, 0.0000001), 0.0, 1.0);";
      params = ["min", "max"];
    } else if (family === "combine") {
      const operation = options.operation.slice(1, -1);
      const second = `${hole("other")}[index]`;
      expression = ["min", "max"].includes(operation) ? `Math.${operation}(value, ${second})` : `value ${{ add: "+", subtract: "-", multiply: "*" }[operation]} ${second}`;
      body = ["min", "max"].includes(operation) ? `kernelOutput[id.x] = ${operation}(f32(kernelInput[id.x]), f32(other[id.x]));` : `kernelOutput[id.x] = f32(kernelInput[id.x]) ${{ add: "+", subtract: "-", multiply: "*" }[operation]} f32(other[id.x]);`;
      body = `if (id.x >= arrayLength(&other)) { kernelOutput[id.x] = 0.0; return; }
${body}`;
      expression = `index < ${hole("other")}.length ? (${expression}) : 0`;
    } else {
      expression = hole("expression");
      const compiled = this.math(options.expression);
      body = `kernelOutput[id.x] = ${compiled};`;
    }
    if (level === 2 && !options.shader) {
      values["@value"] = family === "map" ? "value" : `${id2.slice(2)}_value`;
      values["@index"] = family === "map" ? "index" : `${id2.slice(2)}_index`;
      if (family !== "map") expression = expression.replace(/\bvalue\b/g, hole("@value")).replace(/\bindex\b/g, hole("@index"));
      return { template: `compute ${hole("@program")} {
  function: (${hole("@value")}, ${hole("@index")}) => ${expression}
  input: ${hole("input")}
  output: ${hole("output")}
  workgroupSize: ${hole("workgroupSize")}
}`, values };
    }
    let prefix = "", uniforms = "";
    if (params.length) {
      prefix = `gpuStruct ${hole("@params")} {
${params.map((key) => `  ${key}: f32 = ${hole(key)}`).join("\n")}
}
`;
      uniforms = `  uniforms: { params: ${hole("@params")} }
`;
    }
    const reads = family === "combine" ? `  reads: { other: ${hole("other")} }
` : "";
    let shader = body;
    if (level === 0) {
      const declarations = ["@group(0) @binding(0) var<storage, read> kernelInput: array<f32>;"];
      if (family === "combine") declarations.push("@group(0) @binding(1) var<storage, read> other: array<f32>;");
      if (params.length) declarations.push(`struct Params_params { ${params.map((key) => `${key}: f32,`).join(" ")} };
@group(0) @binding(1) var<uniform> params: Params_params;`);
      declarations.push(`@group(0) @binding(${family === "combine" || params.length ? 2 : 1}) var<storage, read_write> kernelOutput: array<f32>;`);
      shader = declarations.join("\n") + BINDINGS_END + `@compute @workgroup_size(${options.workgroupSize})
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
if (id.x >= arrayLength(&kernelInput) || id.x >= arrayLength(&kernelOutput)) { return; }
${body}
}`;
    }
    values["@shader"] = this.visibleShader(options.shader ? this.shaderText(options.shader) : shader);
    const source = options.shader ? options.shaderMode === '"source"' : level === 0;
    const adapter = source && !options.shader ? `.text.split(${JSON.stringify(BINDINGS_END)})[1]` : "";
    const customAdapter = source && options.shader && this.shaderText(options.shader).includes(BINDINGS_END) ? `.text.split(${JSON.stringify(BINDINGS_END)})[1]` : "";
    return { template: `${prefix}compute ${hole("@program")} {
  wgsl: ${hole("@shader")}${adapter}${customAdapter}
${source ? "  source: true\n" : ""}  input: ${hole("input")}
${reads}${uniforms}  output: ${hole("output")}
  workgroupSize: ${hole("workgroupSize")}
}`, values };
  }
  visibleShader(text) {
    const escaped = text.replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
    return `wgsl\`${text.startsWith("\n") ? "" : "\n"}${escaped}${text.endsWith("\n") ? "" : "\n"}\``;
  }
  shaderText(text) {
    const ts = this.ts;
    const file = ts.createSourceFile("prefab-shader.ts", `const shader = (${text});`, ts.ScriptTarget.Latest, true);
    if (file.parseDiagnostics.length || file.statements.length !== 1) throw new Error("shader must be a literal WGSL string");
    let node = file.statements[0].declarationList.declarations[0].initializer;
    while (ts.isParenthesizedExpression(node)) node = node.expression;
    if (ts.isTaggedTemplateExpression(node) && ts.isIdentifier(node.tag) && node.tag.text === "wgsl" && ts.isNoSubstitutionTemplateLiteral(node.template)) return (node.template.rawText ?? node.template.text).replace(/\\`/g, "`").replace(/\\\$\{/g, "${");
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "wgsl" && node.arguments.length >= 1 && node.arguments.length <= 2 && node.arguments.every((arg) => ts.isStringLiteral(arg))) return node.arguments[0].text;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
    throw new Error("shader must be a literal WGSL string, wgsl`...`, or normalized wgsl(string, label); interpolation and executable shader loaders are not allowed");
  }
  /** AST-only numeric map translation with no free captures (use scale/combine for data). */
  math(text) {
    const ts = this.ts;
    const node = this.expression(text);
    const expression = (part) => {
      if (ts.isParenthesizedExpression(part)) return `(${expression(part.expression)})`;
      if (ts.isNumericLiteral(part)) return `${Number(part.text).toExponential()}`;
      if (ts.isIdentifier(part) && ["value", "index"].includes(part.text)) return part.text;
      if (ts.isPropertyAccessExpression(part) && part.getText() === "Math.PI") return "3.141592653589793";
      if (ts.isPrefixUnaryExpression(part) && [ts.SyntaxKind.PlusToken, ts.SyntaxKind.MinusToken].includes(part.operator)) return `(${part.operator === ts.SyntaxKind.MinusToken ? "-" : ""}${expression(part.operand)})`;
      if (ts.isBinaryExpression(part) && ["+", "-", "*", "/"].includes(part.operatorToken.getText())) return `(${expression(part.left)} ${part.operatorToken.getText()} ${expression(part.right)})`;
      if (ts.isCallExpression(part)) {
        const name = part.expression.getText().replace(/^Math\./, "");
        const arity = ["pow", "atan2", "min", "max"].includes(name) ? 2 : ["clamp", "mix"].includes(name) ? 3 : 1;
        if (part.arguments.length !== arity) throw new Error(`Prefab map ${name} needs ${arity} arguments`);
        const args = part.arguments.map(expression);
        return name === "round" ? `floor(${args[0]} + 0.5)` : `${name}(${args.join(", ")})`;
      }
      throw new Error(`Prefab map supports value/index, arithmetic and numeric math intrinsics only: ${part.getText()}`);
    };
    return expression(node).replace(/\bvalue\b/g, "f32(kernelInput[id.x])").replace(/\bindex\b/g, "f32(id.x)");
  }
  bars(options, level, id2, namedOutput = false) {
    const values = { ...options, "@barsProgram": `${id2}_render`, "@barsParams": `${id2}_view` };
    const fragment = `@fragment fn fragmentMain(@builtin(position) p: vec4<f32>) -> @location(0) vec4<f32> {
let n = arrayLength(&values);
if (n == 0u) { return vec4<f32>(0.04, 0.06, 0.08, 1.0); }
let x = p.x / max(view.width, 1.0) * f32(n);
let i = min(u32(x), n - 1u);
let h = clamp(f32(values[i]) * view.gain, 0.0, 1.0);
let y = 1.0 - p.y / max(view.height, 1.0);
if (fract(x) < 1.0 - clamp(view.gap, 0.0, 1.0) && y <= h) { return vec4<f32>(0.1, 0.8, 0.55, 1.0); }
return vec4<f32>(0.04, 0.06, 0.08, 1.0);
}`;
    const vertex = `@vertex fn vertexMain(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
let p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
return vec4<f32>(p[i], 0.0, 1.0);
}
`;
    const declarations = "@group(0) @binding(0) var<storage, read> values: array<f32>;\nstruct Params_view { gain: f32, width: f32, height: f32, gap: f32, };\n@group(0) @binding(1) var<uniform> view: Params_view;";
    values["@barsShader"] = this.visibleShader(options.shader ? this.shaderText(options.shader) : level === 0 ? declarations + BINDINGS_END + vertex + fragment : fragment);
    const full = options.shader ? options.shaderMode === '"source"' : level === 0;
    const adapter = full && this.shaderText(values["@barsShader"]).includes(BINDINGS_END) ? `.text.split(${JSON.stringify(BINDINGS_END)})[1]` : "";
    const keys = ["gain", "width", "height", "gap"];
    const prefix = level === 2 ? "" : `gpuStruct ${hole("@barsParams")} {
${keys.map((key) => `  ${key}: f32 = ${hole(key)}`).join("\n")}
}
`;
    const uniforms = level === 2 ? `{ ${keys.map((key) => `${key}: (${hole(key)})`).join(", ")} }` : hole("@barsParams");
    return { template: `${prefix}renderGPU ${hole(namedOutput && options.output ? "output" : "@barsProgram")} {
  wgsl: ${hole("@barsShader")}${adapter}
  reads: { values: ${hole("input")} }
  uniforms: { view: ${uniforms} }
  canvas: ${hole("canvas")}
${full ? '  vertexEntry: "vertexMain"\n' : ""}  count: 3
}`, values };
  }
};

// src/dependencies/Code/DSL/VerbatimTypeScript.ts
function encodeCodeUnits(value) {
  let result = "";
  for (let i = 0; i < value.length; i++) result += value.charCodeAt(i).toString(16).padStart(4, "0");
  return result;
}
function decodeCodeUnits(value) {
  if (!/^(?:[\da-f]{4})*$/i.test(value)) throw new Error("Invalid encoded TypeScript payload");
  let result = "";
  for (let i = 0; i < value.length; i += 4) result += String.fromCharCode(parseInt(value.slice(i, i + 4), 16));
  return result;
}
function dslTokens(source, ts, trivia = false) {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, source);
  const tokens = [];
  let previous = "", expression = true;
  const parens = [];
  for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan()) {
    const start2 = scanner.getTokenPos();
    if (kind >= ts.SyntaxKind.FirstTriviaToken && kind <= ts.SyntaxKind.LastTriviaToken) {
      if (trivia) tokens.push({ kind, start: start2, end: scanner.getTextPos(), text: scanner.getTokenText() });
      continue;
    }
    if (source.startsWith('"""', start2)) {
      let end2 = start2 + 3;
      for (; end2 < source.length; end2++) {
        if (source[end2] === "\\") {
          end2++;
          continue;
        }
        if (source.startsWith('"""', end2)) {
          end2 += 3;
          break;
        }
      }
      scanner.setTextPos(Math.min(end2, source.length));
      kind = ts.SyntaxKind.StringLiteral;
    } else if (kind === ts.SyntaxKind.TemplateHead) {
      const prefix = "const __dsl_value = ";
      const file = ts.createSourceFile("dsl-template.ts", prefix + source.slice(start2), ts.ScriptTarget.Latest, true);
      const statement = file.statements[0];
      if (statement && ts.isVariableStatement(statement)) {
        const initializer = statement.declarationList.declarations[0]?.initializer;
        if (initializer && ts.isTemplateExpression(initializer)) scanner.setTextPos(start2 + initializer.end - prefix.length);
      }
    } else if ((kind === ts.SyntaxKind.SlashToken || kind === ts.SyntaxKind.SlashEqualsToken) && expression) {
      kind = scanner.reScanSlashToken();
    }
    const end = scanner.getTextPos(), text = source.slice(start2, end);
    tokens.push({ kind, start: start2, end, text });
    if (text === "(") {
      parens.push(/^(?:if|while|for|with|switch|catch)$/.test(previous));
      expression = true;
    } else if (text === ")") expression = parens.pop() ?? false;
    else expression = !(kind === ts.SyntaxKind.Identifier || kind === ts.SyntaxKind.StringLiteral || kind === ts.SyntaxKind.NumericLiteral || kind === ts.SyntaxKind.BigIntLiteral || kind === ts.SyntaxKind.RegularExpressionLiteral || kind === ts.SyntaxKind.NoSubstitutionTemplateLiteral || kind === ts.SyntaxKind.TemplateHead || /^(?:\]|\+\+|--|true|false|null|this|super)$/.test(text));
    previous = text;
  }
  return tokens;
}
var VerbatimTypeScript = class {
  static {
    this.marker = "__DSL_VERBATIM_TS_V1_";
  }
  static regions(source, ts) {
    const tokens = dslTokens(source, ts);
    const regions = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i], previous = tokens[i - 1];
      if (token.kind !== ts.SyntaxKind.Identifier || token.text !== "typescript" || tokens[i + 1]?.text !== "{") continue;
      if (previous && !/^(?:;|\{|\})$/.test(previous.text) && !/[\r\n]/.test(source.slice(previous.end, token.start))) continue;
      if (previous?.text === "." || previous?.text === "?.") continue;
      const open = tokens[i + 1].start;
      const file = ts.createSourceFile("verbatim.ts", source.slice(open), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
      const block = file.statements[0];
      const children = block && ts.isBlock(block) ? block.getChildren(file) : [];
      const close = children[children.length - 1];
      if (!close || close.kind !== ts.SyntaxKind.CloseBraceToken || close.end <= 1) throw new Error(`Unclosed typescript block at UTF-16 offset ${token.start}`);
      const diagnostics = file.parseDiagnostics;
      const invalid = diagnostics.find((diagnostic) => (diagnostic.start ?? 0) < block.end);
      if (invalid) throw new Error(`Invalid typescript block at UTF-16 offset ${token.start}: ${ts.flattenDiagnosticMessageText(invalid.messageText, " ")}`);
      const contentStart = open + 1, contentEnd = open + close.getStart(file);
      const end = open + block.end;
      regions.push({ start: token.start, end, contentStart, contentEnd, code: source.slice(contentStart, contentEnd) });
      while (tokens[i + 1] && tokens[i + 1].start < end) i++;
    }
    return regions;
  }
  /** Replace each block with a single safe marker plus its original newline sequences. */
  static protect(source, ts) {
    let result = source;
    for (const region of this.regions(source, ts).reverse()) {
      const padding = source.slice(region.start, region.end).match(/\r\n|\r|\n/g)?.join("") ?? "";
      result = result.slice(0, region.start) + this.marker + encodeCodeUnits(region.code) + "__" + padding + result.slice(region.end);
    }
    return result;
  }
  static decodeLine(line) {
    const match = /^\s*__DSL_VERBATIM_TS_V1_((?:[\da-f]{4})*)__\s*;?\s*$/i.exec(line);
    return match ? decodeCodeUnits(match[1]) : void 0;
  }
  /** Inspect syntax, never strings/comments or evaluated values, for parser declaration state. */
  static inspect(code, ts) {
    const file = ts.createSourceFile("verbatim-inspect.ts", code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const declared = /* @__PURE__ */ new Set(), kernels = /* @__PURE__ */ new Set(), steps = /* @__PURE__ */ new Set();
    const controls = [];
    const binding = (name) => {
      if (ts.isIdentifier(name)) declared.add(name.text);
      else for (const element of name.elements) if (ts.isBindingElement(element)) binding(element.name);
    };
    const call = (name, expression) => {
      if (!expression) return;
      while (ts.isParenthesizedExpression(expression) || ts.isAwaitExpression(expression)) expression = expression.expression;
      if (!ts.isCallExpression(expression) || !ts.isPropertyAccessExpression(expression.expression)) return;
      const access = expression.expression, receiver = access.expression;
      if (!ts.isIdentifier(receiver)) return;
      if (receiver.text === "htmlUI" && access.name.text === "control") {
        const [kind, id2] = expression.arguments;
        if (kind && id2 && ts.isStringLiteralLike(kind) && ts.isStringLiteralLike(id2)) controls.push({ name, kind: kind.text, id: id2.text });
      }
      if (receiver.text === "htmlUI" && access.name.text === "step") steps.add(name);
      if (receiver.text === "computeRuntime" && access.name.text === "kernel") kernels.add(name);
    };
    const visit = (node, topLevel = false) => {
      if (ts.isVariableStatement(node)) {
        for (const declaration of node.declarationList.declarations) {
          if (topLevel || !(node.declarationList.flags & ts.NodeFlags.BlockScoped)) {
            binding(declaration.name);
            if (ts.isIdentifier(declaration.name)) call(declaration.name.text, declaration.initializer);
          }
        }
      }
      if (ts.isVariableDeclarationList(node) && !ts.isVariableStatement(node.parent) && !(node.flags & ts.NodeFlags.BlockScoped)) {
        for (const declaration of node.declarations) {
          binding(declaration.name);
          if (ts.isIdentifier(declaration.name)) call(declaration.name.text, declaration.initializer);
        }
      }
      if (topLevel && (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isEnumDeclaration(node)) && node.name) declared.add(node.name.text);
      if (topLevel && ts.isExpressionStatement(node) && ts.isBinaryExpression(node.expression)) {
        const assignment = node.expression;
        if (assignment.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(assignment.left)) call(assignment.left.text, assignment.right);
      }
      if (ts.isFunctionLike(node) || ts.isClassLike(node)) return;
      ts.forEachChild(node, (child) => visit(child));
    };
    for (const statement of file.statements) visit(statement, true);
    return { declared: [...declared], controls, kernels: [...kernels], steps: [...steps] };
  }
};

// src/dependencies/Code/DSL/SourceProjection.ts
var TypeScript = __toESM(require("typescript"));
var metadataHeader = "/*__DSLProjection_v1\n";
var SourceProjection = class {
  /** Smallest first; omit offset to enumerate all owners. Buffered bodies have no child owners. */
  static candidates(source, offset, ts = TypeScript) {
    if (offset !== void 0) this.checkRange(source, { start: offset, end: offset });
    const tokens = dslTokens(source, ts), raw = VerbatimTypeScript.regions(source, ts);
    if (offset !== void 0 && raw.some((region) => this.contains(source, region, offset))) return [];
    const rawAt = new Map(raw.map((region) => [region.start, region]));
    const pairs = /* @__PURE__ */ new Map(), stack = [];
    const opens = /* @__PURE__ */ new Map([["{", "}"], ["(", ")"], ["[", "]"]]);
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (opens.has(token.text)) stack.push(i);
      else if (["}", ")", "]"].includes(token.text)) {
        const open = stack.pop();
        if (open !== void 0 && opens.get(tokens[open].text) === token.text) pairs.set(open, i);
      }
    }
    const result = [];
    const lineBreak = (left, right) => /[\r\n]/.test(source.slice(left.end, right.start));
    const isBlock = (header) => {
      if (/^(?:uniforms|rebind|framebuffer|attributes|let|var)\b/.test(header) && !/=/.test(header)) return true;
      if (/^\w+\s*=\s*(?:uniforms|rebind|framebuffer|attributes)\b/.test(header)) return true;
      if (/^(?:if|else|while|for|switch|try|catch|finally|function|class)\b/.test(header)) return true;
      if (/\.(?:onInput|onChange|onClick)\s*=/.test(header)) return true;
      return !/[=]/.test(header);
    };
    const buffered = (header) => /^(?:compute|renderGPU|gpuStruct|program|resource|rebind|framebuffer|unbindFBO|uniforms|attributes|drawPoints|drawLineStrip|drawLineLoop|drawLines|drawTriangleStrip|drawTriangleFan|drawTriangles|let|var|const|function|class)\b/i.test(header) || /^\w+\s*=\s*(?:uniforms|rebind|framebuffer|attributes)\b/.test(header) || // Parameterized DSL functions buffer their bodies before expansion at their call sites.
    /^(?!(?:if|while|for|switch|catch)\b)[A-Za-z_$][\w$]*\s*\([^)]*\S[^)]*\)\s*$/.test(header);
    const collect = (from, to) => {
      for (let i = from; i < to; ) {
        if ([";", "}"].includes(tokens[i].text)) {
          i++;
          continue;
        }
        const startIndex = i, start2 = tokens[i].start;
        const rawRegion = rawAt.get(start2);
        if (rawRegion) {
          while (i < to && tokens[i].start < rawRegion.end) i++;
          continue;
        }
        const lineEnd = source.indexOf("\n", start2);
        const marker = /^<(?:\/)?[A-Za-z_][\w-]*(?:\/)?>\s*(?:\r?$)/.test(source.slice(start2, lineEnd < 0 ? source.length : lineEnd));
        if (marker) {
          while (i < to && (lineEnd < 0 || tokens[i].start < lineEnd)) i++;
          continue;
        }
        let blockOpen = -1, blockClose = -1;
        let endIndex = i;
        for (let j = i; j < to; j++) {
          const token = tokens[j];
          const paired = pairs.get(j);
          if (paired !== void 0 && paired < to) {
            if (token.text === "{" && isBlock(source.slice(start2, token.start).trim())) {
              blockOpen = j;
              blockClose = paired;
              endIndex = paired;
              if (tokens[paired + 1]?.text === ";") endIndex++;
              break;
            }
            j = paired;
          }
          endIndex = j;
          if (tokens[j].text === ";" || j + 1 >= to || lineBreak(tokens[j], tokens[j + 1])) break;
        }
        const segments = blockOpen < 0 ? [] : [{ open: blockOpen, close: blockClose }];
        const header = source.slice(start2, blockOpen < 0 ? tokens[endIndex].end : tokens[blockOpen].start).trim();
        const clause = /^if\b/.test(header) ? /^(?:else)$/ : /^try\b/.test(header) ? /^(?:catch|finally)$/ : void 0;
        while (clause && clause.test(tokens[endIndex + 1]?.text ?? "")) {
          let open = endIndex + 2;
          for (; open < to && tokens[open].text !== "{"; open++) {
            const pair = pairs.get(open);
            if (pair !== void 0 && tokens[open].text === "(") open = pair;
            else if ([";", "}"].includes(tokens[open].text)) break;
          }
          const close = pairs.get(open);
          if (tokens[open]?.text !== "{" || close === void 0 || close >= to) break;
          segments.push({ open, close });
          endIndex = close;
        }
        const end = tokens[endIndex].end;
        const candidate = { start: start2, end, kind: blockOpen < 0 ? "statement" : "block", label: header.split(/\r?\n/, 1)[0] };
        result.push(candidate);
        if (blockOpen >= 0 && !buffered(header)) for (const segment of segments) collect(segment.open + 1, segment.close);
        i = Math.max(startIndex + 1, endIndex + 1);
      }
    };
    collect(0, tokens.length);
    return result.filter((candidate) => offset === void 0 || this.contains(source, candidate, offset)).sort((left, right) => left.end - left.start - (right.end - right.start) || left.start - right.start);
  }
  static find(source, offset, ts = TypeScript) {
    return this.candidates(source, offset, ts)[0];
  }
  /** Nonempty ranges are resolved atomic owners, including full tracked prefab regions. */
  static async project(source, ranges, compile) {
    const resolved = ranges.map((range) => {
      this.checkRange(source, range);
      if (range.start !== range.end) return { start: range.start, end: range.end };
      const candidate = this.find(source, range.start);
      if (!candidate) throw new Error(`No executable DSL operation at UTF-16 offset ${range.start}`);
      return { start: candidate.start, end: candidate.end };
    });
    const unique = resolved.filter((range, index) => !resolved.slice(0, index).some((other) => other.start === range.start && other.end === range.end));
    unique.sort((left, right) => left.start - right.start);
    for (let i = 1; i < unique.length; i++) {
      if (unique[i].start < unique[i - 1].end) throw new Error("Projection ranges overlap; choose independent operations");
    }
    const existing = VerbatimTypeScript.regions(source, TypeScript);
    for (const range of unique) {
      if (existing.some((region) => range.start < region.end && range.end > region.start)) throw new Error("Selection contains an existing typescript block; restore it first");
      this.checkOwner(source, range);
    }
    if (!unique.length) return [];
    let serial = 0;
    while (source.includes(`__ProjectionStart_${serial}`) || source.includes(`__ProjectionEnd_${serial}`)) serial++;
    const names = unique.map(() => {
      let name = serial;
      while (source.includes(`__ProjectionStart_${name}`) || source.includes(`__ProjectionEnd_${name}`)) name++;
      serial = name + 1;
      return { start: `__ProjectionStart_${name}`, end: `__ProjectionEnd_${name}` };
    });
    let anchored = source;
    for (let i = unique.length - 1; i >= 0; i--) {
      const range = unique[i], name = names[i];
      anchored = anchored.slice(0, range.start) + `
<${name.start}>
` + source.slice(range.start, range.end) + `
<${name.end}>
` + anchored.slice(range.end);
    }
    const generated = await compile(anchored);
    return unique.map((range, index) => {
      const emittedTS = this.between(generated, names[index].start, names[index].end);
      if (!this.hasStatements(emittedTS)) throw new Error(`Selected DSL operation at ${range.start} emits no executable TypeScript (compile-time-only directive)`);
      const original = source.slice(range.start, range.end);
      const snapshot = { version: 1, original, emittedTS, checksum: this.checksum(original, emittedTS) };
      const payload = encodeCodeUnits(JSON.stringify(snapshot));
      const chunks = payload.match(/.{1,240}/g) ?? [];
      const text = `typescript {
${metadataHeader}${chunks.join("\n")}
*/
${emittedTS}
}`;
      VerbatimTypeScript.regions(text, TypeScript);
      return { ...range, text };
    });
  }
  static inspectProjection(source, offset) {
    this.checkRange(source, { start: offset, end: offset });
    const region = VerbatimTypeScript.regions(source, TypeScript).find((value) => this.contains(source, value, offset));
    if (!region) return;
    const decoded = this.snapshot(region.code);
    if (!decoded) return;
    const rawTS = region.code.slice(decoded.end);
    const framing = /\r?\n$/.exec(rawTS);
    if (!framing) throw new Error("Projection framing changed; raw TypeScript was retained");
    const raw = rawTS.slice(0, -framing[0].length);
    return {
      start: region.start,
      end: region.end,
      contentStart: region.contentStart,
      contentEnd: region.contentEnd,
      original: decoded.value.original,
      emittedTS: decoded.value.emittedTS,
      rawTS: raw,
      unchanged: this.normalizeNewlines(raw) === this.normalizeNewlines(decoded.value.emittedTS)
    };
  }
  /** Dependency view only. Compilation must continue to use the actual, possibly edited raw body. */
  static originalView(source) {
    let result = source;
    for (const region of VerbatimTypeScript.regions(source, TypeScript).reverse()) {
      const snapshot = this.snapshot(region.code);
      if (snapshot) result = result.slice(0, region.start) + snapshot.value.original + result.slice(region.end);
    }
    return result;
  }
  /** Exact restore needs no compiler; changed raw code is never silently discarded. */
  static async restore(source, offset, compile) {
    const projection = this.inspectProjection(source, offset);
    if (!projection) throw new Error("No saved DSL projection at this position");
    if (projection.unchanged) return { start: projection.start, end: projection.end, text: projection.original };
    if (!compile) throw new Error("Raw TypeScript changed; a compiler is required for safe restoration");
    const original = this.mappedMutation(projection.original, this.normalizeNewlines(projection.emittedTS), this.normalizeNewlines(projection.rawTS));
    if (original === void 0) throw new Error("Raw TypeScript edits cannot be mapped uniquely to DSL; raw code was retained");
    const restored = source.slice(0, projection.start) + original + source.slice(projection.end);
    const rawCode = await compile(source);
    const restoredCode = await compile(restored);
    if (this.canonical(rawCode) !== this.canonical(restoredCode)) throw new Error("Restored DSL does not compile to the edited TypeScript; raw code was retained");
    return { start: projection.start, end: projection.end, text: original };
  }
  static checkRange(source, range) {
    if (!Number.isInteger(range.start) || !Number.isInteger(range.end) || range.start < 0 || range.end < range.start || range.end > source.length) throw new Error("Invalid UTF-16 projection range");
    for (const offset of [range.start, range.end]) {
      if (offset > 0 && /[\uD800-\uDBFF]/.test(source[offset - 1]) && /[\uDC00-\uDFFF]/.test(source[offset] ?? "")) throw new Error("Projection range splits a UTF-16 surrogate pair");
    }
  }
  static contains(source, range, offset) {
    if (offset >= range.start && offset <= range.end) return true;
    const lineStart = source.lastIndexOf("\n", range.start - 1) + 1;
    return offset >= lineStart && offset < range.start && /^[\t \r]*$/.test(source.slice(lineStart, range.start));
  }
  static checkOwner(source, range) {
    const tokens = dslTokens(source, TypeScript);
    if (!source.slice(range.start, range.end).trim()) throw new Error("An empty selection is not executable DSL");
    if (tokens.some((token) => token.start < range.start && token.end > range.start || token.start < range.end && token.end > range.end)) throw new Error("Projection selection cuts through a source token");
    const owners = this.candidates(source);
    const contained = owners.filter((owner) => range.start <= owner.start && range.end >= owner.end);
    let enclosed = false;
    for (const owner of owners) {
      const intersects = range.start < owner.end && range.end > owner.start;
      const contains = range.start <= owner.start && range.end >= owner.end;
      const inside = owner.start <= range.start && owner.end >= range.end;
      if (intersects && !contains && !inside) throw new Error("Projection selection cuts through an executable operation");
      if (inside && !contains) enclosed = true;
    }
    if (enclosed && tokens.some((token) => token.start >= range.start && token.end <= range.end && !contained.some((owner) => owner.start <= token.start && owner.end >= token.end))) throw new Error("Select complete executable owners, not a buffered option or expression");
  }
  static snapshot(code) {
    const start2 = /^\s*/.exec(code)[0].length;
    const header = /^\/\*__DSLProjection_v1\r?\n/.exec(code.slice(start2));
    if (!header) {
      if (code.slice(start2).startsWith("/*__DSLProjection_")) throw new Error("Unsupported or damaged DSL projection metadata");
      return;
    }
    const close = code.indexOf("*/", start2 + header[0].length);
    const following = close < 0 ? null : /^\r?\n/.exec(code.slice(close + 2));
    if (!following) throw new Error("Damaged DSL projection metadata");
    const encoded = code.slice(start2 + header[0].length, close).replace(/\r?\n/g, "");
    let value;
    try {
      value = JSON.parse(decodeCodeUnits(encoded));
    } catch {
      throw new Error("Damaged DSL projection metadata; raw TypeScript was retained");
    }
    if (value?.version !== 1 || typeof value.original !== "string" || typeof value.emittedTS !== "string") throw new Error("Unsupported DSL projection metadata");
    if (value.checksum !== this.checksum(value.original, value.emittedTS)) throw new Error("Damaged DSL projection metadata checksum; raw TypeScript was retained");
    return { value, end: close + 2 + following[0].length };
  }
  static normalizeNewlines(source) {
    return source.replace(/\r\n/g, "\n");
  }
  /** Detect accidental changes to valid JSON/hex too; this is integrity checking, not authentication. */
  static checksum(original, emittedTS) {
    const serialized = JSON.stringify([1, original, emittedTS]);
    let hash = 2166136261;
    for (let i = 0; i < serialized.length; i++) hash = Math.imul(hash ^ serialized.charCodeAt(i), 16777619);
    return (hash >>> 0).toString(16).padStart(8, "0");
  }
  static between(generated, start2, end) {
    const comments = dslTokens(generated, TypeScript, true).filter((token) => token.kind === TypeScript.SyntaxKind.SingleLineCommentTrivia);
    const locate = (name, closing) => {
      const exact = `//<${closing ? "/" : ""}${name}>`;
      const matches = comments.filter((token) => token.text.trim() === exact);
      if (matches.length !== 1) throw new Error(`Compiler did not emit one isolated projection anchor ${exact}`);
      return matches[0];
    };
    const startOpen = locate(start2, false), startClose = locate(start2, true), endOpen = locate(end, false), endClose = locate(end, true);
    if (!(startOpen.start < startClose.start && startClose.end < endOpen.start && endOpen.end < endClose.start)) throw new Error("Compiler reordered projection anchors");
    if (generated.slice(startOpen.end, startClose.start).trim() || generated.slice(endOpen.end, endClose.start).trim()) throw new Error("Projection anchors contain preserved generated sections");
    const lineEnd = generated.indexOf("\n", startClose.end);
    const endLine = generated.lastIndexOf("\n", endOpen.start) + 1;
    if (lineEnd < 0 || endLine < lineEnd) throw new Error("Compiler did not emit line-isolated projection anchors");
    let code = generated.slice(lineEnd + 1, endLine);
    if (code.endsWith("\n")) code = code.slice(0, -1);
    return code;
  }
  static hasStatements(code) {
    const file = TypeScript.createSourceFile("projection.ts", code, TypeScript.ScriptTarget.Latest, true);
    const diagnostics = file.parseDiagnostics;
    if (diagnostics.length) throw new Error("Compiler emitted invalid projected TypeScript");
    return file.statements.some((statement) => !TypeScript.isEmptyStatement(statement) && !TypeScript.isNotEmittedStatement(statement));
  }
  static mappedMutation(original, baseline, edited) {
    const before = dslTokens(baseline, TypeScript), after = dslTokens(edited, TypeScript);
    if (before.length !== after.length) return;
    const changes = before.map((token, index) => token.kind === after[index].kind && token.text === after[index].text ? -1 : index).filter((index) => index >= 0);
    if (!changes.length) return;
    const allowed = [TypeScript.SyntaxKind.Identifier, TypeScript.SyntaxKind.NumericLiteral, TypeScript.SyntaxKind.BigIntLiteral, TypeScript.SyntaxKind.StringLiteral, TypeScript.SyntaxKind.TrueKeyword, TypeScript.SyntaxKind.FalseKeyword];
    const sourceTokens = dslTokens(original, TypeScript), mapped = [];
    let patchedBaseline = baseline;
    for (const index of changes.reverse()) {
      const previous = before[index], next = after[index];
      if (!allowed.includes(previous.kind) || !allowed.includes(next.kind)) return;
      if (previous.kind !== next.kind && !(["true", "false"].includes(previous.text) && ["true", "false"].includes(next.text))) return;
      if (before.filter((token) => token.text === previous.text).length !== 1) return;
      const matches = sourceTokens.filter((token) => token.kind === previous.kind && token.text === previous.text);
      if (matches.length !== 1) return;
      mapped.push({ start: matches[0].start, end: matches[0].end, text: next.text });
      patchedBaseline = patchedBaseline.slice(0, previous.start) + next.text + patchedBaseline.slice(previous.end);
    }
    if (patchedBaseline !== edited) return;
    let patchedOriginal = original;
    for (const edit of mapped.sort((left, right) => right.start - left.start)) patchedOriginal = patchedOriginal.slice(0, edit.start) + edit.text + patchedOriginal.slice(edit.end);
    return patchedOriginal;
  }
  static canonical(code) {
    const file = TypeScript.createSourceFile("projection-verify.ts", code, TypeScript.ScriptTarget.Latest, true);
    const diagnostics = file.parseDiagnostics;
    if (diagnostics.length) throw new Error("Cannot verify generated TypeScript with syntax errors; raw code was retained");
    return TypeScript.createPrinter({ removeComments: true, newLine: TypeScript.NewLineKind.LineFeed }).printFile(file);
  }
};

// src/dependencies/Code/WebGL/parser/webglParser.ts
init_HtmlControls();
init_ComputeRuntime();

// src/dependencies/Code/Matrix/Matrix.mjs
var ObjList = class _ObjList {
  values;
  lastReturnValues;
  clase = this;
  constructor(...coords) {
    let vals = [];
    for (let i = 0; i < coords.length; i++) {
      const coord = coords[i];
      if (Array.isArray(coord)) {
        for (let j = 0; j < coord.length; j++) {
          const c = coord[j];
          vals.push(c);
        }
      } else {
        vals.push(coord);
      }
    }
    this.values = vals;
  }
  Fill(dim, val) {
    let vals = [];
    for (let i = 0; i < dim; i++) {
      vals.push(val);
    }
    this.values = vals;
  }
  static Fill(dim, val) {
    let vals = [];
    for (let i = 0; i < dim; i++) {
      vals.push(val);
    }
    return new _ObjList(vals);
  }
  dim() {
    return this.values.length;
  }
  get coords() {
    return this.values;
  }
  get vals() {
    return this.values;
  }
  toString() {
    let str = "";
    for (let i = 0; i < this.values.length; i++) {
      const val = this.values[i];
      str += val;
      if (i !== this.values.length) {
        str += ", ";
      }
    }
    return str;
  }
  opp(operator, ...comps) {
    let newValues = [];
    if (typeof comps[0] === "object") {
      let vect = comps[0];
      for (let i = 0; i < this.values.length; i++) {
        newValues[i] = operator(this.values[i], vect.values[i]);
      }
    } else {
      for (let i = 0; i < this.values.length; i++) {
        newValues[i] = operator(this.values[i], comps[i]);
      }
    }
    return new _ObjList(newValues);
  }
  val() {
    if (!!this.lastReturnValues) {
      this.values = this.lastReturnValues;
    }
    return this;
  }
  set(...vals) {
    if (vals?.[0] instanceof _ObjList)
      vals = vals?.[0].values;
    for (let i = 0; i < vals.length; i++)
      if (typeof vals[i] == "number")
        this.values[i] = vals[i];
    if (this.updated && typeof this.updated == "function")
      this.updated(-1);
  }
  setVal(i, val) {
    this.values[i] = val;
    this.lastReturnValues = void 0;
    return this;
  }
  get(i) {
    return this.values[i];
  }
  clone(vec = this) {
    return new _ObjList(...vec.values);
  }
  static clone(vec) {
    return vec.clone();
  }
  set _(v) {
    this.set(v);
  }
  get _() {
    return (v) => {
      this._ = v;
    };
  }
};
var Vector = class _Vector extends ObjList {
  constructor(...coords) {
    super(...coords);
  }
  static Fill(dim, val) {
    let vals = [];
    for (let i = 0; i < dim; i++) {
      vals.push(val);
    }
    return new _Vector(vals);
  }
  static Zeros(n) {
    return _Vector.Fill(n, 0);
  }
  dim() {
    return this.values.length;
  }
  get vals() {
    return this.values;
  }
  equals(v, forced = false) {
    if (forced && v.values.length !== v?.values.length)
      return false;
    for (let i = 0; i < Math.min(this.values.length, v?.values?.length); i++) {
      if (this.values[i] !== v?.values[i])
        return false;
    }
  }
  toString() {
    let str = "";
    for (let i = 0; i < this.values.length; i++) {
      const val = this.values[i];
      str += val;
      if (i !== this.values.length) {
        str += ", ";
      }
    }
    return str;
  }
  get getConstructor() {
    return Object.getPrototypeOf(this).constructor;
  }
  opp(operator, ...comps) {
    return new this.getConstructor(super.opp(operator, ...comps).values);
  }
  add(...comps) {
    let last = this.opp((a, b) => a + b, ...comps);
    this.lastReturnValues = last.values;
    return last;
  }
  substract(...comps) {
    let last = this.opp((a, b) => a - b, ...comps);
    this.lastReturnValues = last.values;
    return last;
  }
  dot(...comps) {
    return this.opp((a, b) => a * b, ...comps).values.reduce((a, b) => a + b, 0);
  }
  mult(...comps) {
    let last = this.opp((a, b) => a * b);
    this.lastReturnValues = last.values;
    return last;
  }
  multiplyScalar(scalar) {
    let last = new this.getConstructor(this.values.map((a) => a * scalar));
    this.lastReturnValues = last.values;
    return last;
  }
  scalar(scalar) {
    return this.multiplyScalar(scalar);
  }
  length() {
    return Math.sqrt(this.dot(this));
  }
  norm() {
    return this.dot(this);
  }
  normalize() {
    let len = this.length();
    if (len === 0)
      return this;
    return this.multiplyScalar(1 / len);
  }
  snap() {
    return new this.getConstructor(...this.values.map((a) => a > 0.5 ? Math.sign(a) : 0));
  }
  val() {
    if (!!this.lastReturnValues) {
      this.values = this.lastReturnValues;
    }
    return this;
  }
  get(i) {
    return this.values[i];
  }
  clone(vec = this) {
    return new this.getConstructor(...vec.values);
  }
  static clone(vec) {
    return vec.clone();
  }
  updated() {
  }
  get x() {
    return this.values[0];
  }
  get y() {
    return this.values[1];
  }
  get z() {
    return this.values[2];
  }
  get w() {
    return this.values[3];
  }
  set x(x) {
    this.updated();
    this.values[0] = x;
  }
  set y(y) {
    this.updated();
    this.values[1] = y;
  }
  set z(z) {
    this.updated();
    this.values[2] = z;
  }
  set w(w) {
    this.updated();
    this.values[3] = w;
  }
  [Symbol.iterator]() {
    return this.values[Symbol.iterator]();
  }
};
var Vector2D = class _Vector2D extends Vector {
  static Identity = new _Vector2D(1, 1);
  static Zero = new _Vector2D(0, 0);
  static XAxis = new _Vector2D(1, 0);
  static YAxis = new _Vector2D(0, 1);
  constructor(x, y) {
    if (Array.isArray(x) && y !== 0 && !y) {
      y = x[1];
      x = x[0];
    }
    super(x, y);
  }
  cross(vx, vy) {
    if (typeof vx === "object") {
      let vect = vx;
      return new _Vector2D(-this.y * vect.x, this.x * vect.y);
    } else {
      if (!vy && vy !== 0)
        return this;
      return new _Vector2D(-this.y * vx, this.x * vy);
    }
  }
  normalizedDot(vx, vy) {
    if (typeof vx === "object") {
      let vect = vx;
      return (-this.y * vect.x + this.x * vect.y) / (vx.dot(vx) * this.dot(this));
    } else {
      if (!vy && vy !== 0)
        return 0;
      return (-this.y * vx + this.x * vy) / (vx * vx + vy * vy + this.dot(this));
    }
  }
  clone() {
    return super.clone();
  }
  get arguments() {
    return [];
  }
  static createArray(...vs) {
    let v2arr = [];
    for (let i = 0; i < vs.length - 1; i += 2) {
      v2arr.push(new _Vector2D(vs[i], vs[i + 1]));
    }
    return v2arr;
  }
  static fromRadiusAndAngle(r, ang) {
    return new _Vector2D(r * Math.cos(ang), r * Math.sin(ang));
  }
  getRadiusAndAngle() {
    return [Math.hypot(this.x, this.y), Math.atan2(this.y, this.x)];
  }
  [Symbol.hasInstance]() {
    return true;
  }
};
var Vector3D = class _Vector3D extends Vector {
  static Identity = new _Vector3D(1, 1, 1);
  static Zero = new _Vector3D(0, 0, 0);
  static UP = new _Vector3D(0, 1, 0);
  static DOWN = new _Vector3D(0, -1, 0);
  static LEFT = new _Vector3D(-1, 0, 0);
  static RIGHT = new _Vector3D(1, 0, 0);
  static FRONT = new _Vector3D(0, 0, 1);
  static BACK = new _Vector3D(0, 0, -1);
  constructor(x, y, z) {
    if (Array.isArray(x) && (y !== 0 && !y || z !== 0 && !z)) {
      z = x[2];
      y = x[1];
      x = x[0];
    }
    super(x, y, z);
  }
  static From(arr) {
    return new _Vector3D(arr[0], arr[1], arr[2]);
  }
  isZero() {
    return this.x == 0 && this.y == 0 && this.z == 0;
  }
  cross(vx, vy, vz) {
    if (typeof vx === "object") {
      let vect = vx;
      const resultX = this.y * vect.z - this.z * vect.y;
      const resultY = this.z * vect.x - this.x * vect.z;
      const resultZ = this.x * vect.y - this.y * vect.x;
      return new _Vector3D(resultX, resultY, resultZ);
    } else if (typeof vx === "number" && typeof vy === "number" && typeof vz === "number") {
      const resultX = this.y * vz - this.z * vy;
      const resultY = this.z * vx - this.x * vz;
      const resultZ = this.x * vy - this.y * vx;
      return new _Vector3D(resultX, resultY, resultZ);
    } else {
      return this;
    }
  }
  toQuaternion(w = 0) {
    return new Quaternion(this.x, this.y, this.z, w);
  }
  clone() {
    return super.clone();
  }
};
var Quaternion = class _Quaternion extends Vector {
  static Identity = new _Quaternion(1, 0, 0, 0);
  constructor(x, y, z, w) {
    super(x, y, z, w);
  }
  multiply(q) {
    let w1 = this.w;
    let x1 = this.x;
    let y1 = this.y;
    let z1 = this.z;
    let w2 = q.w;
    let x2 = q.x;
    let y2 = q.y;
    let z2 = q.z;
    let w = w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2;
    let x = w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2;
    let y = w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2;
    let z = w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2;
    return new _Quaternion(x, y, z, w);
  }
  toVector3D() {
    return new Vector3D(this.x, this.y, this.z);
  }
  toVector() {
    return new Vector3D(this.x, this.y, this.z);
  }
  getScalar() {
    return this.w;
  }
  add(q) {
    return new _Quaternion(this.x + q.x, this.y + q.y, this.z + q.z, this.w + q.w);
  }
  substract(q) {
    return new _Quaternion(this.x - q.x, this.y - q.y, this.z - q.z, this.w - q.w);
  }
  conjugate() {
    return new _Quaternion(-this.x, -this.y, -this.z, this.w);
  }
  dot(q) {
    return this.w * q.w + this.x * q.x + this.y * q.y + this.z * q.z;
  }
  normalize() {
    return super.normalize();
  }
  static rotateVector(point, rot = this, angle) {
    let p = point.toQuaternion();
    let rotation = rot;
    let sin = Math.sin(angle / 2);
    let cos = Math.cos(angle / 2);
    var r = new _Quaternion((rotation.x || 0) * sin, (rotation.y || 0) * sin, (rotation.z || 0) * sin, cos);
    r = r.normalize();
    let rCon = r.conjugate();
    let resultP = r.multiply(p).multiply(rCon);
    return resultP.toVector3D();
  }
  static getRotQuaternion(rot = this, angle) {
    let rotation = rot;
    let sin = Math.sin(angle / 2);
    let cos = Math.cos(angle / 2);
    var r = new _Quaternion((rotation.x || 0) * sin, (rotation.y || 0) * sin, (rotation.z || 0) * sin, cos);
    r = r.normalize();
    return r;
  }
  getPositivePolarForm() {
    if (this.w < 0) {
      let unitQ = this.normalize();
      return new _Quaternion(-unitQ.x, -unitQ.y, -unitQ.z, -unitQ.w);
    } else {
      return this.normalize();
    }
  }
  toEuler() {
    const [x, y, z, w] = [this.x, this.y, this.z, this.w];
    const sinr_cosp = 2 * (w * x + y * z);
    const cosr_cosp = 1 - 2 * (x * x + y * y);
    const roll = Math.atan2(sinr_cosp, cosr_cosp);
    const sinp = 2 * (w * y - z * x);
    let pitch;
    if (Math.abs(sinp) >= 1) {
      pitch = Math.sign(sinp) * (Math.PI / 2);
    } else {
      pitch = Math.asin(sinp);
    }
    const siny_cosp = 2 * (w * z + x * y);
    const cosy_cosp = 1 - 2 * (y * y + z * z);
    const yaw = Math.atan2(siny_cosp, cosy_cosp);
    return [roll, pitch, yaw];
  }
  static fromEuler(euler) {
    const [roll, pitch, yaw] = euler;
    const cy = Math.cos(yaw * 0.5);
    const sy = Math.sin(yaw * 0.5);
    const cp = Math.cos(pitch * 0.5);
    const sp = Math.sin(pitch * 0.5);
    const cr = Math.cos(roll * 0.5);
    const sr = Math.sin(roll * 0.5);
    const w = cr * cp * cy + sr * sp * sy;
    const x = sr * cp * cy - cr * sp * sy;
    const y = cr * sp * cy + sr * cp * sy;
    const z = cr * cp * sy - sr * sp * cy;
    return new _Quaternion(x, y, z, w);
  }
};
var MatrixNM = class _MatrixNM {
  n;
  m;
  vecs;
  constructor(vs) {
    let maxn = 0;
    this.m = vs.length;
    this.vecs = vs || [];
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      if (v.dim() > maxn) {
        maxn = v.dim();
      }
    }
    this.n = maxn;
  }
  static Zeros(n, m) {
    let vecs = [];
    for (let col = 0; col < m; col++) {
      vecs.push(Vector.Zeros(n));
    }
    return new _MatrixNM(vecs);
  }
  dim() {
    return [this.n, this.m];
  }
  submatrix(matrix, rows, cols) {
    const subVectors = [];
    for (let i = 0; i < matrix.m; i++) {
      const tmpCol = matrix.vecs[i];
      if (cols.indexOf(i) != -1) {
        let subValues = [];
        for (let j = 0; j < matrix.n; j++) {
          if (rows.indexOf(j) != -1) {
            subValues.push(tmpCol.values[j] || 0);
          }
        }
        subVectors.push(new Vector(subValues));
      }
    }
    return new this.getConstructor(subVectors);
  }
  getInnerSquareMatrices(matrix) {
    const innerMatrices = [];
    const maxSize = Math.max(matrix.n, matrix.m);
    const minSize = Math.min(matrix.n, matrix.m);
    const nMatrices = maxSize - minSize + 1;
    let rows, cols;
    let maxSlice = new Array(minSize).fill(1).map((v, ti) => {
      return ti;
    });
    for (let i = 0; i < nMatrices; i++) {
      let nslice = new Array(minSize).fill(1).map((v, ti) => {
        return ti + i;
      });
      if (minSize == matrix.n) {
        rows = maxSlice;
        cols = nslice;
      } else {
        cols = maxSlice;
        rows = nslice;
      }
      const innerMatrix = this.submatrix(this, rows, cols);
      innerMatrices.push(innerMatrix);
    }
    return innerMatrices;
  }
  set(i, j, val) {
    this.vecs[j].values[i] = val;
    return this;
  }
  trace() {
    let minN = Math.min(this.n, this.m);
    let sum = 0;
    for (let i = 0; i < minN; i++) {
      sum += this.get(i, i);
    }
    return sum;
  }
  mulTrace() {
    let minN = Math.min(this.n, this.m);
    let mul = 1;
    for (let i = 0; i < minN; i++) {
      mul *= this.get(i, i);
    }
    return mul;
  }
  get(i, j) {
    return this.vecs[j].values[i];
  }
  luDecomposition() {
    const rows = this.n;
    const cols = this.m;
    const L = _MatrixNM.Zeros(rows, cols);
    const U = _MatrixNM.Zeros(rows, cols);
    for (let i = 0; i < rows; i++) {
      L.set(i, i, 1);
      for (let j = i; j < cols; j++) {
        let sum = 0;
        for (let k = 0; k < i; k++) {
          sum += L.get(i, k) * U.get(k, j);
        }
        U.set(i, j, this.get(i, j) - sum);
      }
      for (let j = i + 1; j < rows; j++) {
        let sum = 0;
        for (let k = 0; k < i; k++) {
          sum += L.get(j, k) * U.get(k, i);
        }
        L.set(j, i, (this.get(j, i) - sum) / U.get(i, i));
      }
    }
    L.det = L.mulTrace;
    U.det = U.mulTrace;
    return { L, U };
  }
  determinant() {
    if (this.n != this.m) {
      console.log("rect");
      const innerMatrices = this.getInnerSquareMatrices(this);
      const determinants = [];
      for (const innerMatrix of innerMatrices) {
        determinants.push(innerMatrix.determinant());
      }
      return determinants;
    }
    if (this.n === 1) {
      return this.vecs[0].values[0];
    }
    if (this.n === 2) {
      return this.vecs[0].values[0] * this.vecs[1].values[1] - this.vecs[0].values[1] * this.vecs[1].values[0];
    }
    const { L, U } = this.luDecomposition();
    return L.det() * U.det();
  }
  det() {
    return this.determinant();
  }
  toString() {
    let str = "";
    for (let i = 0; i < this.vecs.length; i++) {
      str += this.vecs[i] + "";
      if (i !== this.vecs.length - 1) {
        str += "\\\\ ";
      }
    }
    return str;
  }
  static toLaTex(mat, pre = "", end = "", brtype = 0) {
    let wtxt = pre;
    for (let i = 0; i < mat.vecs.length; i++) {
      wtxt += "c";
    }
    let brs = ["(", ")"];
    switch (brtype) {
      case 1:
        brs = ["[", "]"];
        break;
      case 0:
      default:
        brs = ["(", ")"];
        break;
    }
    let txt = "\\left" + brs[0] + " \\begin{array}{" + wtxt + "} ";
    for (let i = 0; i < mat.vecs?.[0]?.values.length || 0; i++) {
      for (let j = 0; j < mat.vecs.length; j++) {
        txt += mat.vecs[j].values[i] + "";
        if (j !== mat.vecs.length - 1) {
          txt += " & ";
        }
      }
      if (i !== mat.vecs?.[0]?.values.length - 1) {
        txt += " \\\\ ";
      }
    }
    txt += " \\end{array} \\right" + brs[1] + " " + end;
    return txt;
  }
  rows() {
    const rows = [];
    for (let row = 0; row < this.n; row++) {
      const rowData = [];
      for (let col = 0; col < this.m; col++) {
        const vector = this.vecs[col];
        rowData.push(vector.values[row]);
      }
      rows.push(new Vector(...rowData));
    }
    return rows;
  }
  get getConstructor() {
    return Object.getPrototypeOf(this).constructor;
  }
  mult(mat) {
    let rows = mat.rows();
    let cols = this.vecs;
    let newCols = [];
    let minN = Math.min(this.n, mat.m);
    let minM = Math.min(this.m, mat.n);
    for (let nCol = 0; nCol < minM; nCol++) {
      let newColValues = [];
      for (let nRow = 0; nRow < minN; nRow++) {
        newColValues[nRow] = rows[nRow].dot(cols[nCol]);
      }
      newCols.push(new Vector(newColValues));
    }
    return new this.getConstructor(...newCols);
  }
  multVector(vec) {
    let rows = this.rows();
    let newColValues = [];
    let minN = Math.min(vec.dim(), this.n);
    for (let nRow = 0; nRow < minN; nRow++) {
      newColValues[nRow] = rows[nRow].dot(vec);
    }
    return new vec.getConstructor(...newColValues);
  }
  static fromValues(nums, n, m) {
    if (nums && nums[0] && Array.isArray(nums[0])) {
      m = nums.length;
      n = nums[0].length;
      nums = nums.flat();
    }
    if (!m && n) {
      let l = nums.length;
      m = Math.floor(l / n);
    }
    if (!n && m) {
      let l = nums.length;
      n = Math.floor(l / m);
    }
    if (!m && !n) {
      let l = nums.length;
      n = m = Math.floor(Math.sqrt(l));
    }
    return this.fromValuesFlat(nums, n, m);
  }
  static fromValuesFlat(nums, n, m) {
    nums = nums.flat();
    let vs = [];
    for (let i = 0; i < m; i++) {
      let nnums = [];
      for (let j = 0; j < n; j++) {
        nnums.push(nums[i * m + j]);
      }
      vs[i] = new Vector(...nnums);
    }
    return new _MatrixNM(vs);
  }
  scale(n) {
    n = Math.sqrt(n);
    for (let i = 0; i < this.vecs.length; i++) {
      this.vecs[i]._ = this.vecs[i].multiplyScalar(n);
    }
    return this;
  }
  toArray() {
    return this.vecs.map((v) => v.vals).flat();
  }
  toFloat32() {
    return new Float32Array(this.toArray());
  }
  [Symbol.iterator]() {
    return this.vecs.map((a) => a.toString())[Symbol.iterator]();
  }
};
var MatrixNN = class _MatrixNN extends MatrixNM {
  constructor(vs) {
    super(vs);
    let minN = Math.min(this.n, this.m);
    this.n = this.m = minN;
  }
  static Zeros(n) {
    return super.Zeros(n, n);
  }
  getRows() {
    let rowVecs = [];
    for (let i = 0; i < this.n; i++) {
      let tRow = [];
      for (let j = 0; j < this.m; j++) {
        const element = this.m[j];
      }
      rowVecs.push(new Vector(tRow));
    }
    return rowVecs;
  }
  dim() {
    return this.n;
  }
  static fromValues(nums, n) {
    nums = nums.flat();
    let vs = [];
    for (let i = 0; i < n; i++) {
      let nnums = [];
      for (let j = 0; j < n; j++) {
        nnums.push(nums[i * n + j]);
      }
      vs[i] = new Vector(...nnums);
    }
    return new _MatrixNN(vs);
  }
  transpose() {
    let vecs = new Array(this.n);
    for (let i = 0; i < this.n; i++) {
      vecs[i] = new Vector(new Array(this.n));
      for (let j = 0; j < this.n; j++) {
        vecs[i].vals[j] = this.get(j, i);
      }
    }
    return new this.getConstructor(...vecs);
  }
};
var Matrix2D = class _Matrix2D extends MatrixNN {
  vecs = [];
  static Identity = new _Matrix2D();
  constructor(v1 = new Vector2D(1, 0), v2 = new Vector2D(0, 1)) {
    super([v1, v2]);
    this.vecs = [v1, v2];
  }
  determinant() {
    return this.vecs[0].x * this.vecs[1].y - this.vecs[0].y * this.vecs[1].x;
  }
  det() {
    return this.determinant();
  }
  set(v1, v2 = Vector2D.Zero) {
    if (v1 instanceof _Matrix2D) {
      this.vecs = [v1.vecs[0], v1.vecs[1]];
    } else {
      this.vecs = [v1.clone(), v2.clone()];
    }
    return this;
  }
  rows() {
    return [new Vector2D(this.vecs[0].x, this.vecs[1].x), new Vector2D(this.vecs[0].y, this.vecs[1].y)];
  }
  mult(mat) {
    let rows = mat.rows();
    let cols = this.vecs;
    return new _Matrix2D(new Vector2D(cols[0].dot(rows[0]), cols[0].dot(rows[1])), new Vector2D(cols[1].dot(rows[0]), cols[1].dot(rows[1])));
  }
  rotate(angle) {
    return this.set(this.mult(_Matrix2D.fromRotation(angle)));
  }
  inverse() {
    let det = this.det();
    if (det == 0)
      det = Number.EPSILON;
    return _Matrix2D.fromValues([this.vecs[1].y / det, -this.vecs[0].y / det, -this.vecs[1].x / det, this.vecs[0].x / det]);
  }
  transpose() {
    return _Matrix2D.fromValues([this.vecs[0].x, this.vecs[1].x, this.vecs[0].y, this.vecs[1].y]);
  }
  adjugate() {
    return _Matrix2D.fromValues([this.vecs[1].y, -this.vecs[1].x, -this.vecs[0].y, this.vecs[0].x]);
  }
  static fromRotation(angle, scale = 1) {
    return new _Matrix2D(new Vector2D(Math.cos(angle) * scale, Math.sin(angle) * scale), new Vector2D(-Math.sin(angle) * scale, Math.cos(angle)));
  }
  toString() {
    return `${this.vecs[0].x}, ${this.vecs[0].y} \\\\ ${this.vecs[1].x}, ${this.vecs[1].y}`;
  }
  toArrayString() {
    return `[${this.vecs[0].x}, ${this.vecs[0].y}, ${this.vecs[1].x}, ${this.vecs[1].y}]`;
  }
  equals(m) {
    return this.vecs[0].equals(m?.vecs?.[0]) && this.vecs[1].equals(m?.vecs?.[1]);
  }
  static fromValues(nums) {
    nums = nums.flat();
    let vs = [];
    for (let i = 0; i < 2; i++) {
      let nnums = [];
      for (let j = 0; j < 2; j++) {
        nnums.push(nums[i * 2 + j]);
      }
      vs[i] = new Vector2D(...nnums);
    }
    return new _Matrix2D(vs[0], vs[1]);
  }
  static rotMatrix(ang) {
    return _Matrix2D.fromValues([
      [Math.cos(ang), Math.sin(ang)],
      [Math.sin(-ang), Math.cos(ang)]
    ]);
  }
  static rotMatrixDeg(deg) {
    return _Matrix2D.rotMatrix(deg / 180 * Math.PI);
  }
  [Symbol.iterator]() {
    return this.vecs.map((a) => a.toString())[Symbol.iterator]();
  }
};
var Matrix3D = class _Matrix3D extends MatrixNN {
  vecs = [];
  static Identity = new _Matrix3D();
  constructor(v1 = new Vector3D(1, 0, 0), v2 = new Vector3D(0, 1, 0), v3 = new Vector3D(0, 0, 1)) {
    super([v1, v2, v3]);
    this.vecs = [v1, v2, v3];
  }
  set(v1, v2 = Vector3D.Zero, v3 = Vector3D.Zero) {
    if (v1 instanceof _Matrix3D) {
      this.vecs = [v1.vecs[0], v1.vecs[1], v1.vecs[2]];
    } else {
      this.vecs = [v1.clone(), v2.clone(), v3.clone()];
    }
    return this;
  }
  mult(mat) {
    return super.mult(mat);
  }
  rotate(phi, theta, psi) {
    return this.mult(_Matrix3D.fromRotation(phi, theta, psi));
  }
  static fromRotation(phi, theta, psi, scale = 1) {
    const phiRad = phi * Math.PI / 180;
    const thetaRad = theta * Math.PI / 180;
    const psiRad = psi * Math.PI / 180;
    const cosPhi = Math.cos(phiRad);
    const sinPhi = Math.sin(phiRad);
    const cosTheta = Math.cos(thetaRad);
    const sinTheta = Math.sin(thetaRad);
    const cosPsi = Math.cos(psiRad);
    const sinPsi = Math.sin(psiRad);
    const rotationMatrix = [
      new Vector3D(cosTheta * cosPsi * scale, cosPhi * sinPsi + sinPhi * sinTheta * cosPsi * scale, sinPhi * sinPsi - cosPhi * sinTheta * cosPsi),
      new Vector3D(-cosTheta * sinPsi * scale, cosPhi * cosPsi - sinPhi * sinTheta * sinPsi * scale, sinPhi * cosPsi + cosPhi * sinTheta * sinPsi),
      new Vector3D(sinTheta * scale, -sinPhi * cosTheta * scale, cosPhi * cosTheta)
    ];
    if (scale !== 1) {
      for (let i = 0; i < 9; i++) {
        rotationMatrix[i];
      }
    }
    return new _Matrix3D(...rotationMatrix);
  }
  static fromValues(nums) {
    nums = nums.flat();
    let vs = [];
    for (let i = 0; i < 3; i++) {
      let nnums = [];
      for (let j = 0; j < 3; j++) {
        nnums.push(nums[i * 3 + j]);
      }
      vs[i] = new Vector3D(...nnums);
    }
    return new _Matrix3D(vs[0], vs[1], vs[2]);
  }
};
var Matrix4D = class _Matrix4D extends MatrixNN {
  vecs = [];
  static Identity = new _Matrix4D();
  constructor(v1 = new Quaternion(1, 0, 0, 0), v2 = new Quaternion(0, 1, 0, 0), v3 = new Quaternion(0, 0, 1, 0), v4 = new Quaternion(0, 0, 0, 1)) {
    super([v1, v2, v3, v4]);
    this.vecs = [v1, v2, v3, v4];
  }
  static createViewMatrix(cameraX, cameraY, cameraZ) {
    return new _Matrix4D(new Quaternion(1, 0, 0, 0), new Quaternion(0, 1, 0, 0), new Quaternion(0, 0, 1, 0), new Quaternion(-cameraX, -cameraY, -cameraZ, 1));
  }
  static createProjectionMatrix(fov, aspectRatio, near, far) {
    const f = 1 / Math.tan(fov / 2 * Math.PI / 360);
    const rangeInv = 1 / (near - far);
    return new _Matrix4D(new Quaternion(f / aspectRatio, 0, 0, 0), new Quaternion(0, f, 0, 0), new Quaternion(0, 0, (far + near) * rangeInv, -1), new Quaternion(0, 0, 2 * far * near * rangeInv, 0));
  }
  static createRotationMatrix(direction, angle) {
    const [dx, dy, dz] = direction;
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (length === 0)
      throw new Error("Direction vector cannot be zero.");
    const x = dx / length, y = dy / length, z = dz / length;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const t = 1 - c;
    return new _Matrix4D(new Quaternion(t * x * x + c, t * x * y - s * z, t * x * z + s * y, 0), new Quaternion(t * x * y + s * z, t * y * y + c, t * y * z - s * x, 0), new Quaternion(t * x * z - s * y, t * y * z + s * x, t * z * z + c, 0), new Quaternion(0, 0, 0, 1));
  }
  static createLookAtMatrix(cameraPosition, target, upDirection = [0, 1, 0]) {
    const [cx, cy, cz] = cameraPosition;
    const [tx, ty, tz] = target;
    const [ux, uy, uz] = upDirection;
    let fx = tx - cx, fy = ty - cy, fz = tz - cz;
    const fLength = Math.sqrt(fx * fx + fy * fy + fz * fz);
    fx /= fLength;
    fy /= fLength;
    fz /= fLength;
    let rx = fy * uz - fz * uy, ry = fz * ux - fx * uz, rz = fx * uy - fy * ux;
    const rLength = Math.sqrt(rx * rx + ry * ry + rz * rz);
    rx /= rLength;
    ry /= rLength;
    rz /= rLength;
    const uxAdjusted = ry * fz - rz * fy;
    const uyAdjusted = rz * fx - rx * fz;
    const uzAdjusted = rx * fy - ry * fx;
    return new _Matrix4D(new Quaternion(rx, ry, rz, 0), new Quaternion(uxAdjusted, uyAdjusted, uzAdjusted, 0), new Quaternion(-fx, -fy, -fz, 0), new Quaternion(-cx, -cy, -cz, 1));
  }
  static createRotationMatrixFromDirection(cameraDir, upDirection = new Vector3D(0, 1, 0)) {
    const cameraDirNormalized = cameraDir;
    const upDirNormalized = upDirection;
    const right = cameraDirNormalized.cross(upDirNormalized);
    const up = right.cross(cameraDirNormalized);
    return new _Matrix4D(new Quaternion(right.x, right.y, right.z, 0), new Quaternion(up.x, up.y, up.z, 0), new Quaternion(-cameraDirNormalized.x, -cameraDirNormalized.y, -cameraDirNormalized.z, 0), new Quaternion(0, 0, 0, 1));
  }
  static createCameraViewMatrix(cameraPosition, cameraDir, upDirection = new Vector3D(0, 1, 0)) {
    const [cx, cy, cz] = cameraPosition;
    let rotMatrix = _Matrix4D.createRotationMatrixFromDirection(cameraDir, upDirection);
    let translationMatrix = new _Matrix4D(new Quaternion(1, 0, 0, 0), new Quaternion(0, 1, 0, 0), new Quaternion(0, 0, 1, 0), new Quaternion(cx, cy, cz, 0));
    let inverseTranslationMatrix = new _Matrix4D(new Quaternion(1, 0, 0, 0), new Quaternion(0, 1, 0, 0), new Quaternion(0, 0, 1, 0), new Quaternion(-cx, -cy, -cz, 0));
    let viewMatrix = translationMatrix.mult(rotMatrix).mult(inverseTranslationMatrix);
    return viewMatrix.transpose();
  }
  static createLookAtMatrixFromDirection(cameraPosition, cameraDir, upDirection = [0, 1, 0]) {
    const [cx, cy, cz] = cameraPosition;
    let [fx, fy, fz] = cameraDir;
    let [ux, uy, uz] = upDirection;
    const fLen = Math.hypot(fx, fy, fz);
    fx /= fLen;
    fy /= fLen;
    fz /= fLen;
    let rx = fy * uz - fz * uy;
    let ry = fz * ux - fx * uz;
    let rz = fx * uy - fy * ux;
    const rLen = Math.hypot(rx, ry, rz);
    rx /= rLen;
    ry /= rLen;
    rz /= rLen;
    const uxAdj = ry * fz - rz * fy;
    const uyAdj = rz * fx - rx * fz;
    const uzAdj = rx * fy - ry * fx;
    return new _Matrix4D(new Quaternion(rx, uxAdj, -fx, 0), new Quaternion(ry, uyAdj, -fy, 0), new Quaternion(rz, uzAdj, -fz, 0), new Quaternion(-(rx * cx + ry * cy + rz * cz), -(uxAdj * cx + uyAdj * cy + uzAdj * cz), fx * cx + fy * cy + fz * cz, 1));
  }
  static createSnapLookAtMatrixFromDirection(cameraPosition, cameraDir, upDirection = [0, 1, 0]) {
    const EPS = 1e-6;
    const pos = Vector3D.From([...cameraPosition]);
    const dirToCenter = Vector3D.Zero.substract(pos).normalize();
    let camF = Vector3D.From([...cameraDir]).normalize();
    if (isNaN(camF.x) || Math.abs(camF.x) < EPS && Math.abs(camF.y) < EPS && Math.abs(camF.z) < EPS) {
      camF = dirToCenter.clone();
    }
    const camUpOrig = Vector3D.From([...upDirection]).normalize();
    const worldUp = new Vector3D(0, 1, 0);
    let projWorldUp = worldUp.substract(camF.multiplyScalar(worldUp.dot(camF)));
    if (projWorldUp.length() < EPS) {
      projWorldUp = new Vector3D(0, 0, 1).substract(camF.multiplyScalar(new Vector3D(0, 0, 1).dot(camF)));
    }
    projWorldUp = projWorldUp.normalize();
    let projCamUp = camUpOrig.substract(camF.multiplyScalar(camUpOrig.dot(camF)));
    if (projCamUp.length() < EPS) {
      projCamUp = projWorldUp.clone();
    }
    projCamUp = projCamUp.normalize();
    const sinRoll = camF.dot(projWorldUp.cross(projCamUp));
    const cosRoll = Math.max(-1, Math.min(1, projWorldUp.dot(projCamUp)));
    const rollCurrent = Math.atan2(sinRoll, cosRoll);
    const quarter = Math.PI / 2;
    const rollSnapped = Math.round(rollCurrent / quarter) * quarter;
    const deltaRoll = rollSnapped - rollCurrent;
    function rotateAroundAxis(v, axis, angle) {
      const k = axis.normalize();
      const cosA = Math.cos(angle), sinA = Math.sin(angle);
      const term1 = v.multiplyScalar(cosA);
      const term2 = k.cross(v).multiplyScalar(sinA);
      const term3 = k.multiplyScalar(k.dot(v) * (1 - cosA));
      return term1.add(term2).add(term3);
    }
    const adjustedUp = rotateAroundAxis(camUpOrig, camF, deltaRoll).normalize();
    const candidates = [
      new Vector3D(1, 0, 0),
      new Vector3D(-1, 0, 0),
      new Vector3D(0, 1, 0),
      new Vector3D(0, -1, 0),
      new Vector3D(0, 0, 1),
      new Vector3D(0, 0, -1)
    ];
    function snapToAxis(v) {
      const ax = Math.abs(v.x), ay = Math.abs(v.y), az = Math.abs(v.z);
      if (ax >= ay && ax >= az)
        return new Vector3D(Math.sign(v.x), 0, 0);
      if (ay >= ax && ay >= az)
        return new Vector3D(0, Math.sign(v.y), 0);
      return new Vector3D(0, 0, Math.sign(v.z));
    }
    const snappedForward = snapToAxis(dirToCenter);
    let projectedUp = adjustedUp.substract(snappedForward.multiplyScalar(adjustedUp.dot(snappedForward)));
    if (projectedUp.length() < EPS) {
      if (Math.abs(snappedForward.x) === 1)
        projectedUp = new Vector3D(0, 1, 0);
      else if (Math.abs(snappedForward.y) === 1)
        projectedUp = new Vector3D(0, 0, 1);
      else
        projectedUp = new Vector3D(0, 1, 0);
    }
    projectedUp = projectedUp.normalize();
    const snappedRight = projectedUp.cross(snappedForward).normalize();
    const snappedUp = snappedForward.cross(snappedRight).normalize();
    const m00 = snappedRight.x, m01 = snappedRight.y, m02 = snappedRight.z;
    const m10 = snappedUp.x, m11 = snappedUp.y, m12 = snappedUp.z;
    const m20 = snappedForward.x, m21 = snappedForward.y, m22 = snappedForward.z;
    const tx = -snappedRight.dot(pos);
    const ty = -snappedUp.dot(pos);
    const tz = -snappedForward.dot(pos);
    const lookAt = _Matrix4D.From([
      m00,
      m10,
      m20,
      0,
      m01,
      m11,
      m21,
      0,
      m02,
      m12,
      m22,
      0,
      0,
      0,
      0,
      1
    ]);
    return lookAt;
  }
  static createLookAt(eye, center, up) {
    const f = center.add(eye.multiplyScalar(-1)).normalize();
    const s = f.cross(up).normalize();
    const u = s.cross(f);
    return new _Matrix4D(new Quaternion(s.x, u.x, -f.x, 0), new Quaternion(s.y, u.y, -f.y, 0), new Quaternion(s.z, u.z, -f.z, 0), new Quaternion(-s.dot(eye), -u.dot(eye), f.dot(eye), 1));
  }
  multVector3d(v) {
    return Vector3D.From(super.multVector(new Quaternion(v.x, v.y, v.z, 1)).vals);
  }
  static From(arr) {
    return new _Matrix4D(new Quaternion(arr[0], arr[1], arr[2], arr[3]), new Quaternion(arr[4], arr[5], arr[6], arr[7]), new Quaternion(arr[8], arr[9], arr[10], arr[11]), new Quaternion(arr[12], arr[13], arr[14], arr[15]));
  }
};
var MatrixStack = class {
  stack;
  constructor(start2) {
    this.stack = [start2];
  }
  last() {
    if (this.stack.length == 0)
      return void 0;
    return this.stack[this.stack.length - 1];
  }
  apply(v) {
    return this.last().multVector(v);
  }
  propagateBack() {
    if (this.stack.length < 2)
      return this.last();
    this.stack[this.stack.length - 2] = this.last();
    this.stack.pop();
  }
};
var MatrixStack2D = class _MatrixStack2D extends MatrixStack {
  total_rotation = 0;
  total_scale = new Vector2D(1, 1);
  total_shear = new Vector2D(0, 0);
  total_translation = new Vector2D(0, 0);
  total_stack = [];
  constructor() {
    super(Matrix3D.Identity);
    this.total_stack.last = () => {
      return this.total_stack[this.total_stack.length - 1];
    };
    this.total_stack.first = () => {
      return this.total_stack[0];
    };
    this.total_stack.total = () => {
      return [this.total_rotation, this.total_scale, this.total_shear];
    };
  }
  push(matrix) {
    const topMatrix = this.stack[this.stack.length - 1];
    const newMatrix = topMatrix.mult(matrix);
    this.stack.push(newMatrix);
    this.total_translation = newMatrix.multVector(new Vector(0, 0, 1));
    let new_transform = [0, new Vector2D(1, 1), new Vector2D(0, 0)];
    this.total_stack.push(new_transform);
    return newMatrix;
  }
  pop() {
    if (this.stack.length > 1) {
      this.total_stack.pop();
      return this.stack.pop();
    }
    return Matrix3D.Identity;
  }
  resetStack() {
    this.stack = [Matrix3D.Identity];
  }
  getCurrentMatrix() {
    return this.stack[this.stack.length - 1];
  }
  static translation(x, y) {
    return new Matrix3D(new Vector3D(1, 0, 0), new Vector3D(0, 1, 0), new Vector3D(x, y, 1));
  }
  translate(x, y) {
    const translationMatrix = _MatrixStack2D.translation(x, y);
    this.push(translationMatrix);
    return this;
  }
  static rotation(angle) {
    return new Matrix3D(new Vector3D(Math.cos(angle), Math.sin(angle), 0), new Vector3D(-Math.sin(angle), Math.cos(angle), 0), new Vector3D(0, 0, 1));
  }
  rotate(angle) {
    const rotationMatrix = _MatrixStack2D.rotation(angle);
    this.push(rotationMatrix);
    this.total_rotation += angle;
    this.total_stack.last()[0] += angle;
    return this;
  }
  static rotationAround(angle, cx = 0, cy = 0) {
    const translationMatrixInv = _MatrixStack2D.translation(-cx, -cy);
    const rotationMatrix = _MatrixStack2D.rotation(angle);
    const translationMatrix = _MatrixStack2D.translation(cx, cy);
    return translationMatrixInv.mult(rotationMatrix).mult(translationMatrix);
  }
  rotateAround(angle, cx = 0, cy = 0) {
    this.push(_MatrixStack2D.rotationAround(angle, cx, cy));
    this.total_rotation += angle;
    this.total_stack.last()[0] += angle;
    return this;
  }
  static scaling(sx, sy) {
    return new Matrix3D(new Vector3D(sx, 0, 0), new Vector3D(0, sy, 0), new Vector3D(0, 0, 1));
  }
  scale(sx, sy) {
    const scalingMatrix = _MatrixStack2D.scaling(sx, sy);
    this.push(scalingMatrix);
    this.total_scale.mult(sx, sy);
    this.total_stack.last()[1].mult(sx, sy);
    return this;
  }
  static shearing(sx = 0, sy = 0) {
    return new Matrix3D(new Vector3D(1 + sx * sy, sx, 0), new Vector3D(sy, 1, 0), new Vector3D(0, 0, 1));
  }
  shear(sx, sy) {
    const scalingMatrix = _MatrixStack2D.shearing(sx, sy);
    this.push(scalingMatrix);
    this.total_shear.add(sx, sy);
    this.total_stack.last()[2].add(sx, sy);
    return this;
  }
  apply(v) {
    if (v.dim() < 3) {
      return this.last().multVector(new Vector3D(v.x ?? 0, v.y ?? 0, 1));
    }
    return this.last().multVector(v);
  }
};

// src/dependencies/Code/Game/Game.js
var __awaiter = function(thisArg, _arguments, P, generator) {
  function adopt(value) {
    return value instanceof P ? value : new P(function(resolve) {
      resolve(value);
    });
  }
  return new (P || (P = Promise))(function(resolve, reject) {
    function fulfilled(value) {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    }
    function rejected(value) {
      try {
        step(generator["throw"](value));
      } catch (e) {
        reject(e);
      }
    }
    function step(result) {
      result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
    }
    step((generator = generator.apply(thisArg, _arguments || [])).next());
  });
};
var _a;
var _b;
var _c;
var H = 720;
var W = 1080;
if (typeof window === "undefined") {
  globalThis.window = {};
}
if (typeof document === "undefined") {
  globalThis.document = {
    createElement: () => ({}),
    getElementById: () => null,
    querySelector: () => null
  };
}
var GameObject = class _GameObject {
  constructor(x = 0, y = 0, w = 1, h = 1, color = "black") {
    this.w = w;
    this.h = h;
    this.color = color;
    this.layer = 0;
    this.rotation = 0;
    this.dead = false;
    this.m = 1;
    this.inertia = 1;
    this.added = false;
    this.shown = true;
    this.info = {
      changed: {
        position: false,
        size: false,
        velocity: false,
        any: false
      },
      is_static: false
    };
    this.pos = new Vector2D(x, y);
    this.size = new Vector2D(w, h);
    this.vel = new Vector2D(0, 0);
    this.polygon = new Polygon(0, 0, 0 + w, 0, 0 + w, 0 + h, 0, 0 + h);
  }
  selfAdd(layer = 0, sc = Scene.sc) {
    if (this.added)
      return;
    sc.getLayer(layer).add(this);
    this.added = true;
    return this;
  }
  getPosition(sc) {
    var _a2, _b2;
    if (!sc)
      return this.position;
    let applyPos = (sc instanceof Scene ? sc.stack : sc).apply(this.pos);
    let zoom = 1;
    if (sc instanceof Scene && ((_a2 = sc === null || sc === void 0 ? void 0 : sc.cam) === null || _a2 === void 0 ? void 0 : _a2.zoom) !== void 0) {
      zoom = (_b2 = sc === null || sc === void 0 ? void 0 : sc.cam) === null || _b2 === void 0 ? void 0 : _b2.zoom;
    }
    return [applyPos.x, applyPos.y, this.size.x * zoom, this.size.y * zoom];
  }
  get position() {
    let vals = [this.pos.x, this.pos.y, this.size.x, this.size.y];
    vals.pos = [vals[0], vals[1]];
    vals.bounds = [vals[2], vals[3]];
    return vals;
  }
  get poscolor() {
    return [this.pos.x, this.pos.y, this.size.x, this.size.y, this.color];
  }
  draw(ctx) {
  }
  extratick(dt) {
  }
  tick(dt) {
    var _a2;
    (_a2 = this === null || this === void 0 ? void 0 : this.extratick) === null || _a2 === void 0 ? void 0 : _a2.call(this, dt);
  }
  get x() {
    return this.pos.x;
  }
  get y() {
    return this.pos.y;
  }
  set x(x) {
    this.pos.x = x;
  }
  set y(y) {
    this.pos.y = y;
  }
  get vx() {
    return this.vel.x;
  }
  get vy() {
    return this.vel.y;
  }
  set vx(x) {
    this.vel.x = x;
  }
  set vy(y) {
    this.vel.y = y;
  }
  getPol() {
    return this.polygon;
  }
  get pol() {
    return this.getPol();
  }
  set pol(pol) {
    this.polygon = pol;
  }
  get rot() {
    return this.rotation;
  }
  get mass() {
    return this.m;
  }
  set rot(rot) {
    this.rotation = rot;
  }
  set mass(mass) {
    this.m = mass;
  }
  get bounds() {
    return { x: this.w, y: this.h };
  }
  set bounds({ x, y }) {
    this.w = x;
    this.h = y;
  }
  findNearObjects(x, y, radius, conditions, sc = Scene.sc) {
    return sc.findObjects((o) => {
      if (!o)
        return false;
      if (o instanceof _GameObject) {
        let pos = o.getPosition(sc);
        let r = Math.hypot(x - pos[0], y - pos[1]);
        return r < radius;
      } else {
        return false;
      }
    }, void 0);
  }
  distanceTo(obj) {
    if (!obj)
      return Infinity;
    return Math.hypot(this.x - obj.x, this.y - obj.y);
  }
};
var Polygon = class _Polygon {
  constructor(...vs) {
    this.lines = [];
    this.type = _Polygon.PolygonType;
    this.pos = void 0;
    this.r = void 0;
    let vecs = [];
    if (Array.isArray(vs) && !(vs[0] instanceof Vector))
      vecs = vs.flat();
    else if (Array.isArray(vs)) {
      let numarr = vs.flat().map((v) => [v.x, v.y]);
      for (let i = 0; i < numarr.length; i++) {
        vecs.push(...numarr[i]);
      }
    }
    let vecarr = [];
    for (let i = 0; i < vecs.length - 1; i += 2) {
      let obj = [vecs[i], vecs[i + 1]];
      vecarr[i / 2] = obj;
    }
    this.vecs = vecarr;
    for (let i = 0, j = this.vecs.length - 1; i < this.vecs.length; j = i++) {
      this.lines.push([this.vecs[i], this.vecs[j]]);
    }
  }
  get w() {
    return 100;
  }
  get h() {
    return 100;
  }
  static createCirclePolygon(x, y, r) {
    let circlePol = new _Polygon([x, y, r, r]);
    circlePol.type = _Polygon.CircleType;
    circlePol.pos = [x, y];
    circlePol.r = r;
  }
};
Polygon.CircleType = "Circle";
Polygon.EllipseType = "Ellipse";
Polygon.PolygonType = "Polygon";
var ImgLoader = class _ImgLoader {
  static load(url, w, h) {
    return _ImgLoader.loadImage(url, w, h);
  }
  static loadSync(url, w, h) {
    return __awaiter(this, void 0, void 0, function* () {
      let img = this.loadImage(url, w, h);
      return new Promise((res, rej) => {
        img.next = () => {
          res(img);
        };
      });
    });
  }
  static loadImage(url, w, h) {
    let img = new Image(w, h);
    img.src = url;
    img.loaded = false;
    if (_ImgLoader.enableCors) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      var _a2, _b2;
      img.loaded = true;
      if (typeof img.next == "function") {
        (_b2 = (_a2 = img).next) === null || _b2 === void 0 ? void 0 : _b2.call(_a2);
      }
    };
    return img;
  }
  static loadImages(...url) {
    let imgs = [];
    url.forEach((u) => {
      if (Array.isArray(u)) {
        u.forEach((ur) => {
          let timg = this.loadImage(ur);
          if (timg)
            imgs.push(timg);
          if (_ImgLoader.enableCors) {
            timg.crossOrigin = "anonymous";
          }
        });
      } else {
        let timg = this.loadImage(u);
        if (_ImgLoader.enableCors) {
          timg.crossOrigin = "anonymous";
        }
        if (timg)
          imgs.push(timg);
      }
    });
    return imgs;
  }
  static loadDirImages(dir, ...url) {
    let imgs = [];
    url.forEach((u) => {
      if (Array.isArray(u)) {
        u.forEach((ur) => {
          let timg = this.loadImage(dir + ur);
          if (_ImgLoader.enableCors) {
            timg.crossOrigin = "anonymous";
          }
          if (timg)
            imgs.push(timg);
        });
      } else {
        let timg = this.loadImage(dir + u);
        if (_ImgLoader.enableCors) {
          timg.crossOrigin = "anonymous";
        }
        if (timg)
          imgs.push(timg);
      }
    });
    return imgs;
  }
  static getPathArray(preffix = "", values = "", suffix = "") {
    if (!Array.isArray(values)) {
      return [preffix + values + suffix];
    }
    return values.map((val) => preffix + val + suffix);
  }
  static join(...imgs) {
    let allloaded = true;
    let wtot = 0;
    let maxh = 10;
    let maxoffy = 0;
    imgs.forEach((ec2) => {
      var _a2, _b2;
      let offx = 0, offy = 0;
      if (Array.isArray(ec2)) {
        offx = (_a2 = ec2[1]) !== null && _a2 !== void 0 ? _a2 : 0;
        offy = (_b2 = ec2[2]) !== null && _b2 !== void 0 ? _b2 : 0;
        ec2 = ec2[0];
      }
      ;
      if (!(ec2 === null || ec2 === void 0 ? void 0 : ec2.loaded))
        allloaded = false;
      wtot += (ec2 === null || ec2 === void 0 ? void 0 : ec2.w) + offx;
      if ((ec2 === null || ec2 === void 0 ? void 0 : ec2.h) > maxh) {
        maxh = ec2.h;
      }
      if (offy < 0 && offy < maxoffy) {
        maxoffy = offy;
      }
      ;
    });
    maxh += Math.abs(maxoffy) * 2;
    if (!allloaded)
      return void 0;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    const canvasWidth = wtot;
    const canvasHeight = maxh;
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    let tx = 0;
    for (let i = 0; i < imgs.length; i++) {
      var ec = imgs[i];
      let offx = 0, offy = 0;
      if (Array.isArray(ec)) {
        offx = ec[1];
        offy = ec[2];
        ec = ec[0];
      }
      ;
      if (!ec)
        continue;
      context.drawImage(ec.img, tx + offx, (maxh - ec.h) / 2 + offy - maxoffy, ec.w, ec.h);
      tx += ec.w + offx;
    }
    let newimg = new Image(canvasWidth, canvasHeight);
    newimg.loaded = false;
    newimg.src = canvas.toDataURL();
    newimg.onload = () => {
      var _a2, _b2;
      newimg.loaded = true;
      if (typeof newimg.next == "function") {
        (_b2 = (_a2 = newimg).next) === null || _b2 === void 0 ? void 0 : _b2.call(_a2);
      }
    };
    return newimg;
  }
  static applyFilter(img, r, g, b, w, h) {
    let apply = function() {
      img.loaded = false;
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      const canvasWidth = w || img.width;
      const canvasHeight = h || img.height;
      canvas.width = canvasWidth;
      canvas.height = canvasHeight;
      context.drawImage(img, 0, 0, canvasWidth, canvasHeight);
      const sourceImageData = context.getImageData(0, 0, canvasWidth, canvasHeight);
      const src = sourceImageData.data;
      for (let i = 0; i < src.length; i += 4) {
        src[i] = ~~Math.min(r * src[i] / 255, 255);
        src[i + 1] = ~~Math.min(g * src[i + 1] / 255, 255);
        src[i + 2] = ~~Math.min(b * src[i + 2] / 255, 255);
      }
      context.putImageData(sourceImageData, 0, 0);
      img.src = canvas.toDataURL();
      img.onload = () => {
        var _a2, _b2;
        img.loaded = true;
        if (typeof img.next == "function" && img.next !== apply) {
          (_b2 = (_a2 = img).next) === null || _b2 === void 0 ? void 0 : _b2.call(_a2);
        }
      };
    };
    if (!img.loaded) {
      img.next = apply;
    } else {
      apply();
    }
  }
  static fromCanvasOrBitmap(source, w, h) {
    return __awaiter(this, void 0, void 0, function* () {
      let blob;
      if (source instanceof HTMLCanvasElement) {
        blob = yield new Promise((res) => source.toBlob(res));
      } else if (source instanceof ImageBitmap) {
        const tmp = document.createElement("canvas");
        tmp.width = source.width;
        tmp.height = source.height;
        const ctx = tmp.getContext("2d");
        if (!ctx)
          throw new Error("No se pudo crear contexto 2D");
        ctx.drawImage(source, 0, 0);
        blob = yield new Promise((res) => tmp.toBlob(res));
      } else {
        throw new Error("Tipo no soportado");
      }
      const url = URL.createObjectURL(blob);
      const img = this.loadImage(url, w, h);
      return new Promise((res) => {
        img.next = () => {
          URL.revokeObjectURL(url);
          res(img);
        };
      });
    });
  }
};
ImgLoader.enableCors = false;
ImgLoader.subimg = ImgLoader.subimage = ImgLoader.cut = ImgLoader.cutimg = ImgLoader.cutImage = (img, x, y, w, h) => {
  if (!img)
    return;
  let canvas2 = document.createElement("canvas");
  canvas2.className = "canvas2";
  if (ImgLoader.enableCors) {
    img.crossOrigin = "anonymous";
  }
  canvas2.width = w;
  canvas2.height = h;
  if (w > img.width)
    w = img.width;
  if (h > img.height)
    h = img.height;
  let context = canvas2.getContext("2d");
  document.body.appendChild(canvas2);
  context.drawImage(img, x, y, w, h, 0, 0, canvas2.width, canvas2.height);
  let imgurl = canvas2.toDataURL();
  canvas2.remove();
  return ImgLoader.loadImage(imgurl, w, h);
};
ImgLoader.subimgs = ImgLoader.subimages = ImgLoader.cuts = ImgLoader.cutimgs = ImgLoader.cutImages = (img, imgs) => {
  let timgs = [];
  imgs.forEach((u) => {
    var _a2, _b2, _d, _e;
    if (Array.isArray(u) && isNaN(u[0])) {
      if (!u)
        return;
      u.forEach((ur) => {
        var _a3, _b3, _d2, _e2;
        if (!ur)
          return;
        let timg = ImgLoader.cut(img, (_a3 = ur.x) !== null && _a3 !== void 0 ? _a3 : ur[0], (_b3 = ur.y) !== null && _b3 !== void 0 ? _b3 : ur[1], (_d2 = ur.w) !== null && _d2 !== void 0 ? _d2 : ur[2], (_e2 = ur.h) !== null && _e2 !== void 0 ? _e2 : ur[3]);
        if (timg)
          timgs.push(timg);
      });
    } else {
      let timg = ImgLoader.cut(img, (_a2 = u.x) !== null && _a2 !== void 0 ? _a2 : u[0], (_b2 = u.y) !== null && _b2 !== void 0 ? _b2 : u[1], (_d = u.w) !== null && _d !== void 0 ? _d : u[2], (_e = u.h) !== null && _e !== void 0 ? _e : u[3]);
      if (timg)
        timgs.push(timg);
    }
  });
  return timgs;
};
var Camera2D = class extends GameObject {
  constructor(x, y, w, h, zoom = 1) {
    super(x, y, w, h);
    this.zoom = zoom;
    this.obj = this;
    this.calculateTransformMatrix();
  }
  calculateTransformMatrix() {
    var _a2, _b2, _d, _e, _f, _g;
    let z = this.zoom > 0 ? this.zoom : -1 / this.zoom;
    let px = this.obj.pos.x;
    let py = this.obj.pos.y;
    let offzx = ((_d = (_b2 = (_a2 = this.zoomCenter) === null || _a2 === void 0 ? void 0 : _a2.pos) === null || _b2 === void 0 ? void 0 : _b2.x) !== null && _d !== void 0 ? _d : 0) - W / 2;
    let offzy = ((_g = (_f = (_e = this.zoomCenter) === null || _e === void 0 ? void 0 : _e.pos) === null || _f === void 0 ? void 0 : _f.y) !== null && _g !== void 0 ? _g : 0) - H / 2;
    if (this.obj !== this) {
      px += this.x;
      py += this.y;
    }
    let transformMatrix = MatrixStack2D.translation(-px - offzx, -py - offzy).mult(MatrixStack2D.translation(-W / 2, -H / 2)).mult(MatrixStack2D.rotation(this.rotation)).mult(MatrixStack2D.scaling(z, z)).mult(MatrixStack2D.translation(W / 2 + offzx, H / 2 + offzy));
    this.lastTransformMatrix = transformMatrix;
    return transformMatrix;
  }
  get transformMatrix() {
    if (this.info.changed.any) {
      this.calculateTransformMatrix();
    }
    return this.lastTransformMatrix;
  }
  follow(obj) {
    if (!obj)
      this.obj = this;
    this.obj = obj;
    return this;
  }
  setZoomCenter(obj) {
    if (!obj)
      this.zoomCenter = void 0;
    this.zoomCenter = obj;
    return this;
  }
};
var ObjectManager = class {
  constructor(objs = []) {
    this.ManagerFilter = void 0;
    this.objs = objs;
  }
  add(...objs) {
    for (let i = 0; i < objs.length; i++) {
      this.objs.push(objs[i]);
    }
  }
  func(name, ...args) {
    var _a2;
    for (let i = 0; i < this.objs.length; i++) {
      const obj = this.objs[i];
      (_a2 = obj === null || obj === void 0 ? void 0 : obj[name]) === null || _a2 === void 0 ? void 0 : _a2.call(obj, ...args);
    }
  }
  filterObjects(filter) {
    let retObjs = this.objs.filter(filter);
    if (!!this.ManagerFilter) {
      return retObjs.filter(this.ManagerFilter);
    }
    return retObjs;
  }
};
var Layer = class extends ObjectManager {
  constructor(id2, canvas, scene = Scene.sc) {
    super([]);
    this.id = id2;
    this.canvas = canvas;
    this.scene = scene;
    this.stack = new MatrixStack2D();
    this.uuid = generateUUID();
  }
  getWidth() {
    return this.canvas.width;
  }
  getHeight() {
    return this.canvas.height;
  }
  draw(...args) {
    var _a2, _b2;
    this.canvas.ctx.lastDrawnLayer = this;
    (_a2 = this === null || this === void 0 ? void 0 : this.preExtraDraw) === null || _a2 === void 0 ? void 0 : _a2.call(this, this.canvas.ctx, ...args);
    this.func("draw", this.canvas.ctx, ...args);
    (_b2 = this === null || this === void 0 ? void 0 : this.posExtraDraw) === null || _b2 === void 0 ? void 0 : _b2.call(this, this.canvas.ctx, ...args);
  }
  tick(...args) {
    var _a2, _b2;
    this.canvas.ctx;
    (_a2 = this === null || this === void 0 ? void 0 : this.preExtraTick) === null || _a2 === void 0 ? void 0 : _a2.call(this, ...args);
    this.func("tick", ...args);
    (_b2 = this === null || this === void 0 ? void 0 : this.posExtraTick) === null || _b2 === void 0 ? void 0 : _b2.call(this, ...args);
  }
  killObjs(filterfc = (o) => !!o && (o === null || o === void 0 ? void 0 : o.dead) !== true) {
    this.objs = this.objs.filter(filterfc);
  }
  findObjects(filter, conditions) {
    let retObjs = [];
    for (let i = 0; i < this.objs.length; i++) {
      let obj = this.objs[i];
      if (obj instanceof GameObject && filter(obj)) {
        retObjs.push(obj);
      } else if (obj instanceof ObjectGroup) {
        retObjs.push(...obj.findObjects(filter, conditions));
      }
    }
    return retObjs;
  }
};
var ObjectGroup = class _ObjectGroup extends ObjectManager {
  constructor(name, layer, objs = []) {
    super(objs);
    this.name = name;
    this.layer = layer;
  }
  draw(...args) {
    this.func("draw", ...args);
  }
  tick(...args) {
    this.func("tick", ...args);
  }
  killObjs(filterfc = () => true) {
    this.objs = this.objs.filter(filterfc);
  }
  findObjects(filter, conditions) {
    return this.filterObjects(filter);
  }
  static create(layer, ...objs) {
    let length = objs.length;
    let group = new _ObjectGroup(`(${length}) ObjGroup`, layer);
  }
};
var Scene = class extends ObjectManager {
  constructor(objs = [], cam = new Camera2D(0, 0, 1)) {
    super(objs);
    this.cam = cam;
    this.stack = new MatrixStack2D();
    this.uuid = generateUUID();
    this.ManagerFilter = void 0;
  }
  setMatrixStack(stack) {
    this.stack = stack;
    return this;
  }
  addLayer(lay) {
    super.add(lay);
  }
  getLayer(n) {
    var _a2;
    return ((_a2 = this === null || this === void 0 ? void 0 : this.objs) === null || _a2 === void 0 ? void 0 : _a2[n]) || void 0;
  }
  getLastLayer() {
    var _a2, _b2;
    return ((_a2 = this === null || this === void 0 ? void 0 : this.objs) === null || _a2 === void 0 ? void 0 : _a2[(((_b2 = this === null || this === void 0 ? void 0 : this.objs) === null || _b2 === void 0 ? void 0 : _b2.length) || 1) - 1]) || void 0;
  }
  getFirstLayer() {
    var _a2;
    return ((_a2 = this === null || this === void 0 ? void 0 : this.objs) === null || _a2 === void 0 ? void 0 : _a2[0]) || void 0;
  }
  add(layer = 0, ...objs) {
    var _a2;
    let lay = layer;
    if (!objs)
      objs = [];
    if (layer instanceof Layer)
      lay = this.objs.indexOf(layer);
    else if (typeof layer !== "number") {
      (_a2 = objs === null || objs === void 0 ? void 0 : objs.push) === null || _a2 === void 0 ? void 0 : _a2.call(objs, layer);
      lay = 0;
    }
    this.objs[lay].add(...objs);
    return this;
  }
  draw(...args) {
    var _a2, _b2;
    (_a2 = this === null || this === void 0 ? void 0 : this.preExtraDraw) === null || _a2 === void 0 ? void 0 : _a2.call(this, ...args);
    this.func("draw", ...args);
    (_b2 = this === null || this === void 0 ? void 0 : this.posExtraDraw) === null || _b2 === void 0 ? void 0 : _b2.call(this, ...args);
  }
  tick(...args) {
    this.func("tick", ...args);
  }
  setCamera2D(cam = this.cam || new Camera2D(0, 0, 10, 10)) {
    this.cam = cam;
    return this;
  }
  funcLayers(name, ...args) {
    var _a2;
    for (let i = 0; i < this.objs.length; i++) {
      const obj = this.objs[i];
      (_a2 = obj === null || obj === void 0 ? void 0 : obj.func) === null || _a2 === void 0 ? void 0 : _a2.call(obj, name, ...args);
    }
  }
  killObjs(filterfc) {
    this.func("killObjs", filterfc);
  }
  findObjects(filter, conditions) {
    let retObjs = [];
    for (let i = 0; i < this.objs.length; i++) {
      retObjs.push(...this.objs[i].findObjects(filter, conditions));
    }
    return retObjs;
  }
};
Scene.sc = new Scene();
var keypress = {
  a: false,
  w: false,
  s: false,
  d: false,
  up: false,
  down: false,
  right: false,
  left: false,
  ctrl: false,
  shift: false,
  q: false,
  e: false,
  t: false,
  g: false,
  r: false,
  f: false,
  i: false,
  o: false,
  h: false,
  y: false,
  p: false,
  m: false,
  n: false,
  b: false,
  v: false,
  c: false,
  x: false,
  z: false,
  u: false,
  l: false,
  j: false,
  Enter: false,
  Backspace: false,
  none: false
};
keypress.createSwitch = (k1, k2) => {
  return () => {
    return keypress[k1] ? -1 : keypress[k2] ? 1 : 0;
  };
};
keypress.Hor = keypress.Horizontal = () => {
  return keypress.a ? -1 : keypress.d ? 1 : 0;
};
keypress.Ver = keypress.Vertical = () => {
  return keypress.w ? -1 : keypress.s ? 1 : 0;
};
keypress.Depth = () => {
  return keypress.q ? -1 : keypress.e ? 1 : 0;
};
keypress.mv2D = (vel = 1) => {
  return new Vector2D(keypress.Hor() * vel, keypress.Ver() * vel);
};
keypress.mv3D = (vel = 1) => {
  return new Vector3D(keypress.Hor() * vel, keypress.Ver() * vel, keypress.Depth() * vel);
};
Object.defineProperty(keypress, "space", {
  get: function() {
    return keypress[" "];
  }
});
Object.defineProperty(keypress, "Backspace", {
  get: function() {
    return keypress["backspace"];
  }
});
Object.defineProperty(keypress, "Enter", {
  get: function() {
    return keypress["enter"];
  }
});
var KeyManager = class {
  static presscb(e) {
    var _a2;
    for (let i = 0; i < this.presscbs.length; i++) {
      const cb = this.presscbs[i];
      if (!!cb && cb.key !== void 0 && cb.key.toLowerCase() == e.key.toLowerCase() && cb.cb !== void 0 && typeof cb.cb == "function") {
        (_a2 = cb.cb) === null || _a2 === void 0 ? void 0 : _a2.call(cb, e);
      }
    }
  }
  static addEventOnPress(key, cb) {
    this.presscbs.push({ key, cb });
  }
  static OnKey(key, cb) {
    this.addEventOnPress(key, cb);
  }
  static OnPress(key, cb) {
    this.addEventOnPress(key, cb);
  }
};
_c = KeyManager;
KeyManager.keypress = keypress;
KeyManager.detectKeys = (keys = keypress) => {
  var _a2, _b2, _d, _e;
  let space;
  if (!keys || keys.detected === true)
    return;
  keys.detected = true;
  let pressfun = (e) => {
    var _a3;
    keys[e.key.toLowerCase()] = true;
    if (_c.presscb)
      (_a3 = _c.presscb) === null || _a3 === void 0 ? void 0 : _a3.call(_c, e);
  };
  (_a2 = window === null || window === void 0 ? void 0 : window.addEventListener) === null || _a2 === void 0 ? void 0 : _a2.call(window, "keydown", pressfun);
  (_b2 = window === null || window === void 0 ? void 0 : window.addEventListener) === null || _b2 === void 0 ? void 0 : _b2.call(window, "keyup", (e) => {
    keys[e.key.toLowerCase()] = false;
  });
  (_d = window === null || window === void 0 ? void 0 : window.addEventListener) === null || _d === void 0 ? void 0 : _d.call(window, "keydown", (e) => {
    if (e.key === "ArrowLeft") {
      keypress.left = true;
    }
    if (e.key === "ArrowRight") {
      keypress.right = true;
    }
    if (e.key === "ArrowUp") {
      keypress.up = true;
    }
    if (e.key === "ArrowDown") {
      keypress.down = true;
    }
    if (e.code === "ShiftRight") {
      keypress["ShiftRight"] = true;
    } else if (e.code === "ShiftLeft") {
      keypress["ShiftLeft"] = true;
    }
  });
  (_e = window === null || window === void 0 ? void 0 : window.addEventListener) === null || _e === void 0 ? void 0 : _e.call(window, "keyup", (e) => {
    if (e.key === "ArrowLeft") {
      keypress.left = false;
    }
    if (e.key === "ArrowRight") {
      keypress.right = false;
    }
    if (e.key === "ArrowUp") {
      keypress.up = false;
    }
    if (e.key === "ArrowDown") {
      keypress.down = false;
    }
    if (e.code === "ShiftRight") {
      keypress["ShiftRight"] = false;
    } else if (e.code === "ShiftLeft") {
      keypress["ShiftLeft"] = false;
    }
  });
};
KeyManager.presscbs = [];
keypress.listen = () => {
  KeyManager.detectKeys(keypress);
};
var mousepos = { x: 0, y: 0, lastid: "" };
var mouseposes = [];
var mouseclick = [false, false, false];
mouseclick.isAny = () => {
  for (let i = 0; i < mouseclick.length; i++) {
    if (mouseclick[i])
      return true;
  }
  return false;
};
mouseclick.isAnyFalse = () => {
  for (let i = 0; i < mouseclick.length; i++) {
    if (!mouseclick[i])
      return true;
  }
  return false;
};
mouseclick.count = () => {
  let count = 0;
  for (let i = 0; i < mouseclick.length; i++) {
    if (mouseclick[i])
      count++;
  }
  return count;
};
var getElementFromIdOrElement = (id2) => {
  let element;
  if (typeof id2 == "string")
    element = document.getElementById(id2);
  if (!(element instanceof HTMLElement))
    return;
  return element;
};
var mousemove = (e, ic, id2) => {
  var _a2, _b2, _d, _e, _f, _g, _h, _j, _k;
  if (!ic)
    return;
  let canvas = id2;
  if (typeof id2 == "string")
    canvas = document.getElementById(id2);
  if (!(canvas instanceof HTMLElement))
    return;
  const pos = (_d = (_b2 = (_a2 = e === null || e === void 0 ? void 0 : e.currentTarget) === null || _a2 === void 0 ? void 0 : _a2.getBoundingClientRect) === null || _b2 === void 0 ? void 0 : _b2.call(_a2)) !== null && _d !== void 0 ? _d : { left: parseInt(canvas.style.marginLeft.substring(0, canvas.style.marginLeft.length - 2)), top: 0 };
  let x, y;
  let x2m, y2m;
  if (e.touches && e.touches.length > 0) {
    x = (_e = e.touches[0].clientX - pos.left) !== null && _e !== void 0 ? _e : e.touches[0].screenX;
    y = (_f = e.touches[0].clientY - pos.top) !== null && _f !== void 0 ? _f : e.touches[0].screenY;
    for (let i = 0; i < e.touches.length; i++) {
      x2m = (_g = e.touches[i].clientX - pos.left) !== null && _g !== void 0 ? _g : e.touches[i].screenX;
      y2m = (_h = e.touches[i].clientY - pos.top) !== null && _h !== void 0 ? _h : e.touches[i].screenY;
      if (!mouseposes[e.touches[i].identifier]) {
        mouseposes[e.touches[i].identifier] = { x: 0, y: 0, lastid: "" };
      }
      mouseposes[e.touches[i].identifier].x = x2m;
      mouseposes[e.touches[i].identifier].y = y2m;
      calculatemousepos(x2m, y2m, id2, mouseposes[e.touches[i].identifier]);
      mouseclick[e.touches[i].identifier] = true;
    }
  } else {
    x = (_j = e.clientX - pos.left) !== null && _j !== void 0 ? _j : e.offsetX;
    y = (_k = e.clientY - pos.top) !== null && _k !== void 0 ? _k : e.offsetY;
  }
  calculatemousepos(x, y, id2);
};
function isFullScreen() {
  return window.fullScreen || (window === null || window === void 0 ? void 0 : window.innerWidth) == screen.width && (window === null || window === void 0 ? void 0 : window.innerHeight) == screen.height;
}
(_a = window === null || window === void 0 ? void 0 : window.addEventListener) === null || _a === void 0 ? void 0 : _a.call(window, "mousemove", (e) => {
  if (isFullScreen()) {
    mousemove(e, true, e.target);
  }
});
(_b = window === null || window === void 0 ? void 0 : window.addEventListener) === null || _b === void 0 ? void 0 : _b.call(window, "touchmove", (e) => {
  if (isFullScreen())
    mousemove(e, true, e.target);
});
function calculatemousepos(x, y, canvasid, mpos = mousepos) {
  var _a2, _b2;
  let can = getElementFromIdOrElement(canvasid);
  if (!can || !window)
    return;
  let stylew;
  let styleh;
  let boundingBox = (_b2 = (_a2 = can === null || can === void 0 ? void 0 : can.getBoundingClientRect) === null || _a2 === void 0 ? void 0 : _a2.call(can)) !== null && _b2 !== void 0 ? _b2 : { left: parseInt(can.style.marginLeft.substring(0, can.style.marginLeft.length - 2)), top: 0 };
  stylew = can.getBoundingClientRect().width;
  styleh = can.getBoundingClientRect().height;
  if (!isFullScreen()) {
  } else {
    x += boundingBox.left - can.getBoundingClientRect().x;
  }
  let cw = stylew, ch = styleh;
  if (can instanceof HTMLCanvasElement) {
    cw = can.width;
    ch = can.height;
  }
  mpos.x = cw * x / stylew;
  mpos.y = ch * y / styleh;
  mpos.lastid = canvasid;
  return mpos;
}
function openFullscreen(canv) {
  if (canv.requestFullscreen) {
    canv.requestFullscreen();
  } else if (canv.webkitRequestFullscreen) {
    canv.webkitRequestFullscreen();
  } else if (canv.msRequestFullscreen) {
    canv.msRequestFullscreen();
  }
}
function generateUUID() {
  const hex = [];
  for (let i = 0; i < 256; i++) {
    hex[i] = (i < 16 ? "0" : "") + i.toString(16);
  }
  const buffer = new Uint8Array(16);
  crypto.getRandomValues(buffer);
  buffer[6] = buffer[6] & 15 | 64;
  buffer[8] = buffer[8] & 63 | 128;
  return hex[buffer[0]] + hex[buffer[1]] + hex[buffer[2]] + hex[buffer[3]] + "-" + hex[buffer[4]] + hex[buffer[5]] + "-" + hex[buffer[6]] + hex[buffer[7]] + "-" + hex[buffer[8]] + hex[buffer[9]] + "-" + hex[buffer[10]] + hex[buffer[11]] + hex[buffer[12]] + hex[buffer[13]] + hex[buffer[14]] + hex[buffer[15]];
}

// src/dependencies/Code/Matrix/Matrix.js
var ObjList2 = class _ObjList {
  constructor(...coords) {
    this.clase = this;
    let vals = [];
    for (let i = 0; i < coords.length; i++) {
      const coord = coords[i];
      if (Array.isArray(coord)) {
        for (let j = 0; j < coord.length; j++) {
          const c = coord[j];
          vals.push(c);
        }
      } else {
        vals.push(coord);
      }
    }
    this.values = vals;
  }
  Fill(dim, val) {
    let vals = [];
    for (let i = 0; i < dim; i++) {
      vals.push(val);
    }
    this.values = vals;
  }
  static Fill(dim, val) {
    let vals = [];
    for (let i = 0; i < dim; i++) {
      vals.push(val);
    }
    return new _ObjList(vals);
  }
  dim() {
    return this.values.length;
  }
  get coords() {
    return this.values;
  }
  get vals() {
    return this.values;
  }
  toString() {
    let str = "";
    for (let i = 0; i < this.values.length; i++) {
      const val = this.values[i];
      str += val;
      if (i !== this.values.length) {
        str += ", ";
      }
    }
    return str;
  }
  opp(operator, ...comps) {
    let newValues = [];
    if (typeof comps[0] === "object") {
      let vect = comps[0];
      for (let i = 0; i < this.values.length; i++) {
        newValues[i] = operator(this.values[i], vect.values[i]);
      }
    } else {
      for (let i = 0; i < this.values.length; i++) {
        newValues[i] = operator(this.values[i], comps[i]);
      }
    }
    return new _ObjList(newValues);
  }
  val() {
    if (!!this.lastReturnValues) {
      this.values = this.lastReturnValues;
    }
    return this;
  }
  set(...vals) {
    if ((vals === null || vals === void 0 ? void 0 : vals[0]) instanceof _ObjList)
      vals = vals === null || vals === void 0 ? void 0 : vals[0].values;
    for (let i = 0; i < vals.length; i++)
      if (typeof vals[i] == "number")
        this.values[i] = vals[i];
    if (this.updated && typeof this.updated == "function")
      this.updated(-1);
  }
  setVal(i, val) {
    this.values[i] = val;
    this.lastReturnValues = void 0;
    return this;
  }
  get(i) {
    return this.values[i];
  }
  clone(vec = this) {
    return new _ObjList(...vec.values);
  }
  static clone(vec) {
    return vec.clone();
  }
  set _(v) {
    this.set(v);
  }
  get _() {
    return (v) => {
      this._ = v;
    };
  }
};
var Vector2 = class _Vector extends ObjList2 {
  constructor(...coords) {
    super(...coords);
  }
  static Fill(dim, val) {
    let vals = [];
    for (let i = 0; i < dim; i++) {
      vals.push(val);
    }
    return new _Vector(vals);
  }
  static Zeros(n) {
    return _Vector.Fill(n, 0);
  }
  dim() {
    return this.values.length;
  }
  get vals() {
    return this.values;
  }
  equals(v, forced = false) {
    var _a2;
    if (forced && v.values.length !== (v === null || v === void 0 ? void 0 : v.values.length))
      return false;
    for (let i = 0; i < Math.min(this.values.length, (_a2 = v === null || v === void 0 ? void 0 : v.values) === null || _a2 === void 0 ? void 0 : _a2.length); i++) {
      if (this.values[i] !== (v === null || v === void 0 ? void 0 : v.values[i]))
        return false;
    }
  }
  toString() {
    let str = "";
    for (let i = 0; i < this.values.length; i++) {
      const val = this.values[i];
      str += val;
      if (i !== this.values.length) {
        str += ", ";
      }
    }
    return str;
  }
  get getConstructor() {
    return Object.getPrototypeOf(this).constructor;
  }
  opp(operator, ...comps) {
    return new this.getConstructor(super.opp(operator, ...comps).values);
  }
  add(...comps) {
    let last = this.opp((a, b) => a + b, ...comps);
    this.lastReturnValues = last.values;
    return last;
  }
  substract(...comps) {
    let last = this.opp((a, b) => a - b, ...comps);
    this.lastReturnValues = last.values;
    return last;
  }
  dot(...comps) {
    return this.opp((a, b) => a * b, ...comps).values.reduce((a, b) => a + b, 0);
  }
  mult(...comps) {
    let last = this.opp((a, b) => a * b);
    this.lastReturnValues = last.values;
    return last;
  }
  multiplyScalar(scalar) {
    let last = new this.getConstructor(this.values.map((a) => a * scalar));
    this.lastReturnValues = last.values;
    return last;
  }
  scalar(scalar) {
    return this.multiplyScalar(scalar);
  }
  length() {
    return Math.sqrt(this.dot(this));
  }
  norm() {
    return this.dot(this);
  }
  normalize() {
    let len = this.length();
    if (len === 0)
      return this;
    return this.multiplyScalar(1 / len);
  }
  snap() {
    return new this.getConstructor(...this.values.map((a) => a > 0.5 ? Math.sign(a) : 0));
  }
  val() {
    if (!!this.lastReturnValues) {
      this.values = this.lastReturnValues;
    }
    return this;
  }
  get(i) {
    return this.values[i];
  }
  clone(vec = this) {
    return new this.getConstructor(...vec.values);
  }
  static clone(vec) {
    return vec.clone();
  }
  updated() {
  }
  get x() {
    return this.values[0];
  }
  get y() {
    return this.values[1];
  }
  get z() {
    return this.values[2];
  }
  get w() {
    return this.values[3];
  }
  set x(x) {
    this.updated();
    this.values[0] = x;
  }
  set y(y) {
    this.updated();
    this.values[1] = y;
  }
  set z(z) {
    this.updated();
    this.values[2] = z;
  }
  set w(w) {
    this.updated();
    this.values[3] = w;
  }
  [Symbol.iterator]() {
    return this.values[Symbol.iterator]();
  }
};
var Vector2D2 = class _Vector2D extends Vector2 {
  constructor(x, y) {
    if (Array.isArray(x) && y !== 0 && !y) {
      y = x[1];
      x = x[0];
    }
    super(x, y);
  }
  cross(vx, vy) {
    if (typeof vx === "object") {
      let vect = vx;
      return new _Vector2D(-this.y * vect.x, this.x * vect.y);
    } else {
      if (!vy && vy !== 0)
        return this;
      return new _Vector2D(-this.y * vx, this.x * vy);
    }
  }
  normalizedDot(vx, vy) {
    if (typeof vx === "object") {
      let vect = vx;
      return (-this.y * vect.x + this.x * vect.y) / (vx.dot(vx) * this.dot(this));
    } else {
      if (!vy && vy !== 0)
        return 0;
      return (-this.y * vx + this.x * vy) / (vx * vx + vy * vy + this.dot(this));
    }
  }
  clone() {
    return super.clone();
  }
  get arguments() {
    return [];
  }
  static createArray(...vs) {
    let v2arr = [];
    for (let i = 0; i < vs.length - 1; i += 2) {
      v2arr.push(new _Vector2D(vs[i], vs[i + 1]));
    }
    return v2arr;
  }
  static fromRadiusAndAngle(r, ang) {
    return new _Vector2D(r * Math.cos(ang), r * Math.sin(ang));
  }
  getRadiusAndAngle() {
    return [Math.hypot(this.x, this.y), Math.atan2(this.y, this.x)];
  }
  [Symbol.hasInstance]() {
    return true;
  }
};
Vector2D2.Identity = new Vector2D2(1, 1);
Vector2D2.Zero = new Vector2D2(0, 0);
Vector2D2.XAxis = new Vector2D2(1, 0);
Vector2D2.YAxis = new Vector2D2(0, 1);
var Vector3D2 = class _Vector3D extends Vector2 {
  constructor(x, y, z) {
    if (Array.isArray(x) && (y !== 0 && !y || z !== 0 && !z)) {
      z = x[2];
      y = x[1];
      x = x[0];
    }
    super(x, y, z);
  }
  static From(arr) {
    return new _Vector3D(arr[0], arr[1], arr[2]);
  }
  isZero() {
    return this.x == 0 && this.y == 0 && this.z == 0;
  }
  cross(vx, vy, vz) {
    if (typeof vx === "object") {
      let vect = vx;
      const resultX = this.y * vect.z - this.z * vect.y;
      const resultY = this.z * vect.x - this.x * vect.z;
      const resultZ = this.x * vect.y - this.y * vect.x;
      return new _Vector3D(resultX, resultY, resultZ);
    } else if (typeof vx === "number" && typeof vy === "number" && typeof vz === "number") {
      const resultX = this.y * vz - this.z * vy;
      const resultY = this.z * vx - this.x * vz;
      const resultZ = this.x * vy - this.y * vx;
      return new _Vector3D(resultX, resultY, resultZ);
    } else {
      return this;
    }
  }
  toQuaternion(w = 0) {
    return new Quaternion2(this.x, this.y, this.z, w);
  }
  clone() {
    return super.clone();
  }
};
Vector3D2.Identity = new Vector3D2(1, 1, 1);
Vector3D2.Zero = new Vector3D2(0, 0, 0);
Vector3D2.UP = new Vector3D2(0, 1, 0);
Vector3D2.DOWN = new Vector3D2(0, -1, 0);
Vector3D2.LEFT = new Vector3D2(-1, 0, 0);
Vector3D2.RIGHT = new Vector3D2(1, 0, 0);
Vector3D2.FRONT = new Vector3D2(0, 0, 1);
Vector3D2.BACK = new Vector3D2(0, 0, -1);
var Quaternion2 = class _Quaternion extends Vector2 {
  constructor(x, y, z, w) {
    super(x, y, z, w);
  }
  multiply(q) {
    let w1 = this.w;
    let x1 = this.x;
    let y1 = this.y;
    let z1 = this.z;
    let w2 = q.w;
    let x2 = q.x;
    let y2 = q.y;
    let z2 = q.z;
    let w = w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2;
    let x = w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2;
    let y = w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2;
    let z = w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2;
    return new _Quaternion(x, y, z, w);
  }
  toVector3D() {
    return new Vector3D2(this.x, this.y, this.z);
  }
  toVector() {
    return new Vector3D2(this.x, this.y, this.z);
  }
  getScalar() {
    return this.w;
  }
  add(q) {
    return new _Quaternion(this.x + q.x, this.y + q.y, this.z + q.z, this.w + q.w);
  }
  substract(q) {
    return new _Quaternion(this.x - q.x, this.y - q.y, this.z - q.z, this.w - q.w);
  }
  conjugate() {
    return new _Quaternion(-this.x, -this.y, -this.z, this.w);
  }
  dot(q) {
    return this.w * q.w + this.x * q.x + this.y * q.y + this.z * q.z;
  }
  normalize() {
    return super.normalize();
  }
  static rotateVector(point, rot = this, angle) {
    let p = point.toQuaternion();
    let rotation = rot;
    let sin = Math.sin(angle / 2);
    let cos = Math.cos(angle / 2);
    var r = new _Quaternion((rotation.x || 0) * sin, (rotation.y || 0) * sin, (rotation.z || 0) * sin, cos);
    r = r.normalize();
    let rCon = r.conjugate();
    let resultP = r.multiply(p).multiply(rCon);
    return resultP.toVector3D();
  }
  static getRotQuaternion(rot = this, angle) {
    let rotation = rot;
    let sin = Math.sin(angle / 2);
    let cos = Math.cos(angle / 2);
    var r = new _Quaternion((rotation.x || 0) * sin, (rotation.y || 0) * sin, (rotation.z || 0) * sin, cos);
    r = r.normalize();
    return r;
  }
  getPositivePolarForm() {
    if (this.w < 0) {
      let unitQ = this.normalize();
      return new _Quaternion(-unitQ.x, -unitQ.y, -unitQ.z, -unitQ.w);
    } else {
      return this.normalize();
    }
  }
  toEuler() {
    const [x, y, z, w] = [this.x, this.y, this.z, this.w];
    const sinr_cosp = 2 * (w * x + y * z);
    const cosr_cosp = 1 - 2 * (x * x + y * y);
    const roll = Math.atan2(sinr_cosp, cosr_cosp);
    const sinp = 2 * (w * y - z * x);
    let pitch;
    if (Math.abs(sinp) >= 1) {
      pitch = Math.sign(sinp) * (Math.PI / 2);
    } else {
      pitch = Math.asin(sinp);
    }
    const siny_cosp = 2 * (w * z + x * y);
    const cosy_cosp = 1 - 2 * (y * y + z * z);
    const yaw = Math.atan2(siny_cosp, cosy_cosp);
    return [roll, pitch, yaw];
  }
  static fromEuler(euler) {
    const [roll, pitch, yaw] = euler;
    const cy = Math.cos(yaw * 0.5);
    const sy = Math.sin(yaw * 0.5);
    const cp = Math.cos(pitch * 0.5);
    const sp = Math.sin(pitch * 0.5);
    const cr = Math.cos(roll * 0.5);
    const sr = Math.sin(roll * 0.5);
    const w = cr * cp * cy + sr * sp * sy;
    const x = sr * cp * cy - cr * sp * sy;
    const y = cr * sp * cy + sr * cp * sy;
    const z = cr * cp * sy - sr * sp * cy;
    return new _Quaternion(x, y, z, w);
  }
};
Quaternion2.Identity = new Quaternion2(1, 0, 0, 0);
var MatrixNM2 = class _MatrixNM {
  constructor(vs) {
    let maxn = 0;
    this.m = vs.length;
    this.vecs = vs || [];
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i];
      if (v.dim() > maxn) {
        maxn = v.dim();
      }
    }
    this.n = maxn;
  }
  static Zeros(n, m) {
    let vecs = [];
    for (let col = 0; col < m; col++) {
      vecs.push(Vector2.Zeros(n));
    }
    return new _MatrixNM(vecs);
  }
  dim() {
    return [this.n, this.m];
  }
  submatrix(matrix, rows, cols) {
    const subVectors = [];
    for (let i = 0; i < matrix.m; i++) {
      const tmpCol = matrix.vecs[i];
      if (cols.indexOf(i) != -1) {
        let subValues = [];
        for (let j = 0; j < matrix.n; j++) {
          if (rows.indexOf(j) != -1) {
            subValues.push(tmpCol.values[j] || 0);
          }
        }
        subVectors.push(new Vector2(subValues));
      }
    }
    return new this.getConstructor(subVectors);
  }
  getInnerSquareMatrices(matrix) {
    const innerMatrices = [];
    const maxSize = Math.max(matrix.n, matrix.m);
    const minSize = Math.min(matrix.n, matrix.m);
    const nMatrices = maxSize - minSize + 1;
    let rows, cols;
    let maxSlice = new Array(minSize).fill(1).map((v, ti) => {
      return ti;
    });
    for (let i = 0; i < nMatrices; i++) {
      let nslice = new Array(minSize).fill(1).map((v, ti) => {
        return ti + i;
      });
      if (minSize == matrix.n) {
        rows = maxSlice;
        cols = nslice;
      } else {
        cols = maxSlice;
        rows = nslice;
      }
      const innerMatrix = this.submatrix(this, rows, cols);
      innerMatrices.push(innerMatrix);
    }
    return innerMatrices;
  }
  set(i, j, val) {
    this.vecs[j].values[i] = val;
    return this;
  }
  trace() {
    let minN = Math.min(this.n, this.m);
    let sum = 0;
    for (let i = 0; i < minN; i++) {
      sum += this.get(i, i);
    }
    return sum;
  }
  mulTrace() {
    let minN = Math.min(this.n, this.m);
    let mul = 1;
    for (let i = 0; i < minN; i++) {
      mul *= this.get(i, i);
    }
    return mul;
  }
  get(i, j) {
    return this.vecs[j].values[i];
  }
  luDecomposition() {
    const rows = this.n;
    const cols = this.m;
    const L = _MatrixNM.Zeros(rows, cols);
    const U = _MatrixNM.Zeros(rows, cols);
    for (let i = 0; i < rows; i++) {
      L.set(i, i, 1);
      for (let j = i; j < cols; j++) {
        let sum = 0;
        for (let k = 0; k < i; k++) {
          sum += L.get(i, k) * U.get(k, j);
        }
        U.set(i, j, this.get(i, j) - sum);
      }
      for (let j = i + 1; j < rows; j++) {
        let sum = 0;
        for (let k = 0; k < i; k++) {
          sum += L.get(j, k) * U.get(k, i);
        }
        L.set(j, i, (this.get(j, i) - sum) / U.get(i, i));
      }
    }
    L.det = L.mulTrace;
    U.det = U.mulTrace;
    return { L, U };
  }
  determinant() {
    if (this.n != this.m) {
      console.log("rect");
      const innerMatrices = this.getInnerSquareMatrices(this);
      const determinants = [];
      for (const innerMatrix of innerMatrices) {
        determinants.push(innerMatrix.determinant());
      }
      return determinants;
    }
    if (this.n === 1) {
      return this.vecs[0].values[0];
    }
    if (this.n === 2) {
      return this.vecs[0].values[0] * this.vecs[1].values[1] - this.vecs[0].values[1] * this.vecs[1].values[0];
    }
    const { L, U } = this.luDecomposition();
    return L.det() * U.det();
  }
  det() {
    return this.determinant();
  }
  toString() {
    let str = "";
    for (let i = 0; i < this.vecs.length; i++) {
      str += this.vecs[i] + "";
      if (i !== this.vecs.length - 1) {
        str += "\\\\ ";
      }
    }
    return str;
  }
  static toLaTex(mat, pre = "", end = "", brtype = 0) {
    var _a2, _b2, _c2, _d;
    let wtxt = pre;
    for (let i = 0; i < mat.vecs.length; i++) {
      wtxt += "c";
    }
    let brs = ["(", ")"];
    switch (brtype) {
      case 1:
        brs = ["[", "]"];
        break;
      case 0:
      default:
        brs = ["(", ")"];
        break;
    }
    let txt = "\\left" + brs[0] + " \\begin{array}{" + wtxt + "} ";
    for (let i = 0; i < ((_b2 = (_a2 = mat.vecs) === null || _a2 === void 0 ? void 0 : _a2[0]) === null || _b2 === void 0 ? void 0 : _b2.values.length) || 0; i++) {
      for (let j = 0; j < mat.vecs.length; j++) {
        txt += mat.vecs[j].values[i] + "";
        if (j !== mat.vecs.length - 1) {
          txt += " & ";
        }
      }
      if (i !== ((_d = (_c2 = mat.vecs) === null || _c2 === void 0 ? void 0 : _c2[0]) === null || _d === void 0 ? void 0 : _d.values.length) - 1) {
        txt += " \\\\ ";
      }
    }
    txt += " \\end{array} \\right" + brs[1] + " " + end;
    return txt;
  }
  rows() {
    const rows = [];
    for (let row = 0; row < this.n; row++) {
      const rowData = [];
      for (let col = 0; col < this.m; col++) {
        const vector = this.vecs[col];
        rowData.push(vector.values[row]);
      }
      rows.push(new Vector2(...rowData));
    }
    return rows;
  }
  get getConstructor() {
    return Object.getPrototypeOf(this).constructor;
  }
  mult(mat) {
    let rows = mat.rows();
    let cols = this.vecs;
    let newCols = [];
    let minN = Math.min(this.n, mat.m);
    let minM = Math.min(this.m, mat.n);
    for (let nCol = 0; nCol < minM; nCol++) {
      let newColValues = [];
      for (let nRow = 0; nRow < minN; nRow++) {
        newColValues[nRow] = rows[nRow].dot(cols[nCol]);
      }
      newCols.push(new Vector2(newColValues));
    }
    return new this.getConstructor(...newCols);
  }
  multVector(vec) {
    let rows = this.rows();
    let newColValues = [];
    let minN = Math.min(vec.dim(), this.n);
    for (let nRow = 0; nRow < minN; nRow++) {
      newColValues[nRow] = rows[nRow].dot(vec);
    }
    return new vec.getConstructor(...newColValues);
  }
  static fromValues(nums, n, m) {
    if (nums && nums[0] && Array.isArray(nums[0])) {
      m = nums.length;
      n = nums[0].length;
      nums = nums.flat();
    }
    if (!m && n) {
      let l = nums.length;
      m = Math.floor(l / n);
    }
    if (!n && m) {
      let l = nums.length;
      n = Math.floor(l / m);
    }
    if (!m && !n) {
      let l = nums.length;
      n = m = Math.floor(Math.sqrt(l));
    }
    return this.fromValuesFlat(nums, n, m);
  }
  static fromValuesFlat(nums, n, m) {
    nums = nums.flat();
    let vs = [];
    for (let i = 0; i < m; i++) {
      let nnums = [];
      for (let j = 0; j < n; j++) {
        nnums.push(nums[i * m + j]);
      }
      vs[i] = new Vector2(...nnums);
    }
    return new _MatrixNM(vs);
  }
  scale(n) {
    n = Math.sqrt(n);
    for (let i = 0; i < this.vecs.length; i++) {
      this.vecs[i]._ = this.vecs[i].multiplyScalar(n);
    }
    return this;
  }
  toArray() {
    return this.vecs.map((v) => v.vals).flat();
  }
  toFloat32() {
    return new Float32Array(this.toArray());
  }
  [Symbol.iterator]() {
    return this.vecs.map((a) => a.toString())[Symbol.iterator]();
  }
};
var MatrixNN2 = class _MatrixNN extends MatrixNM2 {
  constructor(vs) {
    super(vs);
    let minN = Math.min(this.n, this.m);
    this.n = this.m = minN;
  }
  static Zeros(n) {
    return super.Zeros(n, n);
  }
  getRows() {
    let rowVecs = [];
    for (let i = 0; i < this.n; i++) {
      let tRow = [];
      for (let j = 0; j < this.m; j++) {
        const element = this.m[j];
      }
      rowVecs.push(new Vector2(tRow));
    }
    return rowVecs;
  }
  dim() {
    return this.n;
  }
  static fromValues(nums, n) {
    nums = nums.flat();
    let vs = [];
    for (let i = 0; i < n; i++) {
      let nnums = [];
      for (let j = 0; j < n; j++) {
        nnums.push(nums[i * n + j]);
      }
      vs[i] = new Vector2(...nnums);
    }
    return new _MatrixNN(vs);
  }
  transpose() {
    let vecs = new Array(this.n);
    for (let i = 0; i < this.n; i++) {
      vecs[i] = new Vector2(new Array(this.n));
      for (let j = 0; j < this.n; j++) {
        vecs[i].vals[j] = this.get(j, i);
      }
    }
    return new this.getConstructor(...vecs);
  }
};
var Matrix2D2 = class _Matrix2D extends MatrixNN2 {
  constructor(v1 = new Vector2D2(1, 0), v2 = new Vector2D2(0, 1)) {
    super([v1, v2]);
    this.vecs = [];
    this.vecs = [v1, v2];
  }
  determinant() {
    return this.vecs[0].x * this.vecs[1].y - this.vecs[0].y * this.vecs[1].x;
  }
  det() {
    return this.determinant();
  }
  set(v1, v2 = Vector2D2.Zero) {
    if (v1 instanceof _Matrix2D) {
      this.vecs = [v1.vecs[0], v1.vecs[1]];
    } else {
      this.vecs = [v1.clone(), v2.clone()];
    }
    return this;
  }
  rows() {
    return [new Vector2D2(this.vecs[0].x, this.vecs[1].x), new Vector2D2(this.vecs[0].y, this.vecs[1].y)];
  }
  mult(mat) {
    let rows = mat.rows();
    let cols = this.vecs;
    return new _Matrix2D(new Vector2D2(cols[0].dot(rows[0]), cols[0].dot(rows[1])), new Vector2D2(cols[1].dot(rows[0]), cols[1].dot(rows[1])));
  }
  rotate(angle) {
    return this.set(this.mult(_Matrix2D.fromRotation(angle)));
  }
  inverse() {
    let det = this.det();
    if (det == 0)
      det = Number.EPSILON;
    return _Matrix2D.fromValues([this.vecs[1].y / det, -this.vecs[0].y / det, -this.vecs[1].x / det, this.vecs[0].x / det]);
  }
  transpose() {
    return _Matrix2D.fromValues([this.vecs[0].x, this.vecs[1].x, this.vecs[0].y, this.vecs[1].y]);
  }
  adjugate() {
    return _Matrix2D.fromValues([this.vecs[1].y, -this.vecs[1].x, -this.vecs[0].y, this.vecs[0].x]);
  }
  static fromRotation(angle, scale = 1) {
    return new _Matrix2D(new Vector2D2(Math.cos(angle) * scale, Math.sin(angle) * scale), new Vector2D2(-Math.sin(angle) * scale, Math.cos(angle)));
  }
  toString() {
    return `${this.vecs[0].x}, ${this.vecs[0].y} \\\\ ${this.vecs[1].x}, ${this.vecs[1].y}`;
  }
  toArrayString() {
    return `[${this.vecs[0].x}, ${this.vecs[0].y}, ${this.vecs[1].x}, ${this.vecs[1].y}]`;
  }
  equals(m) {
    var _a2, _b2;
    return this.vecs[0].equals((_a2 = m === null || m === void 0 ? void 0 : m.vecs) === null || _a2 === void 0 ? void 0 : _a2[0]) && this.vecs[1].equals((_b2 = m === null || m === void 0 ? void 0 : m.vecs) === null || _b2 === void 0 ? void 0 : _b2[1]);
  }
  static fromValues(nums) {
    nums = nums.flat();
    let vs = [];
    for (let i = 0; i < 2; i++) {
      let nnums = [];
      for (let j = 0; j < 2; j++) {
        nnums.push(nums[i * 2 + j]);
      }
      vs[i] = new Vector2D2(...nnums);
    }
    return new _Matrix2D(vs[0], vs[1]);
  }
  static rotMatrix(ang) {
    return _Matrix2D.fromValues([
      [Math.cos(ang), Math.sin(ang)],
      [Math.sin(-ang), Math.cos(ang)]
    ]);
  }
  static rotMatrixDeg(deg) {
    return _Matrix2D.rotMatrix(deg / 180 * Math.PI);
  }
  [Symbol.iterator]() {
    return this.vecs.map((a) => a.toString())[Symbol.iterator]();
  }
};
Matrix2D2.Identity = new Matrix2D2();
var Matrix3D2 = class _Matrix3D extends MatrixNN2 {
  constructor(v1 = new Vector3D2(1, 0, 0), v2 = new Vector3D2(0, 1, 0), v3 = new Vector3D2(0, 0, 1)) {
    super([v1, v2, v3]);
    this.vecs = [];
    this.vecs = [v1, v2, v3];
  }
  set(v1, v2 = Vector3D2.Zero, v3 = Vector3D2.Zero) {
    if (v1 instanceof _Matrix3D) {
      this.vecs = [v1.vecs[0], v1.vecs[1], v1.vecs[2]];
    } else {
      this.vecs = [v1.clone(), v2.clone(), v3.clone()];
    }
    return this;
  }
  mult(mat) {
    return super.mult(mat);
  }
  rotate(phi, theta, psi) {
    return this.mult(_Matrix3D.fromRotation(phi, theta, psi));
  }
  static fromRotation(phi, theta, psi, scale = 1) {
    const phiRad = phi * Math.PI / 180;
    const thetaRad = theta * Math.PI / 180;
    const psiRad = psi * Math.PI / 180;
    const cosPhi = Math.cos(phiRad);
    const sinPhi = Math.sin(phiRad);
    const cosTheta = Math.cos(thetaRad);
    const sinTheta = Math.sin(thetaRad);
    const cosPsi = Math.cos(psiRad);
    const sinPsi = Math.sin(psiRad);
    const rotationMatrix = [
      new Vector3D2(cosTheta * cosPsi * scale, cosPhi * sinPsi + sinPhi * sinTheta * cosPsi * scale, sinPhi * sinPsi - cosPhi * sinTheta * cosPsi),
      new Vector3D2(-cosTheta * sinPsi * scale, cosPhi * cosPsi - sinPhi * sinTheta * sinPsi * scale, sinPhi * cosPsi + cosPhi * sinTheta * sinPsi),
      new Vector3D2(sinTheta * scale, -sinPhi * cosTheta * scale, cosPhi * cosTheta)
    ];
    if (scale !== 1) {
      for (let i = 0; i < 9; i++) {
        rotationMatrix[i];
      }
    }
    return new _Matrix3D(...rotationMatrix);
  }
  static fromValues(nums) {
    nums = nums.flat();
    let vs = [];
    for (let i = 0; i < 3; i++) {
      let nnums = [];
      for (let j = 0; j < 3; j++) {
        nnums.push(nums[i * 3 + j]);
      }
      vs[i] = new Vector3D2(...nnums);
    }
    return new _Matrix3D(vs[0], vs[1], vs[2]);
  }
};
Matrix3D2.Identity = new Matrix3D2();
var Matrix4D2 = class _Matrix4D extends MatrixNN2 {
  constructor(v1 = new Quaternion2(1, 0, 0, 0), v2 = new Quaternion2(0, 1, 0, 0), v3 = new Quaternion2(0, 0, 1, 0), v4 = new Quaternion2(0, 0, 0, 1)) {
    super([v1, v2, v3, v4]);
    this.vecs = [];
    this.vecs = [v1, v2, v3, v4];
  }
  static createViewMatrix(cameraX, cameraY, cameraZ) {
    return new _Matrix4D(new Quaternion2(1, 0, 0, 0), new Quaternion2(0, 1, 0, 0), new Quaternion2(0, 0, 1, 0), new Quaternion2(-cameraX, -cameraY, -cameraZ, 1));
  }
  static createProjectionMatrix(fov, aspectRatio, near, far) {
    const f = 1 / Math.tan(fov / 2 * Math.PI / 360);
    const rangeInv = 1 / (near - far);
    return new _Matrix4D(new Quaternion2(f / aspectRatio, 0, 0, 0), new Quaternion2(0, f, 0, 0), new Quaternion2(0, 0, (far + near) * rangeInv, -1), new Quaternion2(0, 0, 2 * far * near * rangeInv, 0));
  }
  static createRotationMatrix(direction, angle) {
    const [dx, dy, dz] = direction;
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (length === 0)
      throw new Error("Direction vector cannot be zero.");
    const x = dx / length, y = dy / length, z = dz / length;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const t = 1 - c;
    return new _Matrix4D(new Quaternion2(t * x * x + c, t * x * y - s * z, t * x * z + s * y, 0), new Quaternion2(t * x * y + s * z, t * y * y + c, t * y * z - s * x, 0), new Quaternion2(t * x * z - s * y, t * y * z + s * x, t * z * z + c, 0), new Quaternion2(0, 0, 0, 1));
  }
  static createLookAtMatrix(cameraPosition, target, upDirection = [0, 1, 0]) {
    const [cx, cy, cz] = cameraPosition;
    const [tx, ty, tz] = target;
    const [ux, uy, uz] = upDirection;
    let fx = tx - cx, fy = ty - cy, fz = tz - cz;
    const fLength = Math.sqrt(fx * fx + fy * fy + fz * fz);
    fx /= fLength;
    fy /= fLength;
    fz /= fLength;
    let rx = fy * uz - fz * uy, ry = fz * ux - fx * uz, rz = fx * uy - fy * ux;
    const rLength = Math.sqrt(rx * rx + ry * ry + rz * rz);
    rx /= rLength;
    ry /= rLength;
    rz /= rLength;
    const uxAdjusted = ry * fz - rz * fy;
    const uyAdjusted = rz * fx - rx * fz;
    const uzAdjusted = rx * fy - ry * fx;
    return new _Matrix4D(new Quaternion2(rx, ry, rz, 0), new Quaternion2(uxAdjusted, uyAdjusted, uzAdjusted, 0), new Quaternion2(-fx, -fy, -fz, 0), new Quaternion2(-cx, -cy, -cz, 1));
  }
  static createRotationMatrixFromDirection(cameraDir, upDirection = new Vector3D2(0, 1, 0)) {
    const cameraDirNormalized = cameraDir;
    const upDirNormalized = upDirection;
    const right = cameraDirNormalized.cross(upDirNormalized);
    const up = right.cross(cameraDirNormalized);
    return new _Matrix4D(new Quaternion2(right.x, right.y, right.z, 0), new Quaternion2(up.x, up.y, up.z, 0), new Quaternion2(-cameraDirNormalized.x, -cameraDirNormalized.y, -cameraDirNormalized.z, 0), new Quaternion2(0, 0, 0, 1));
  }
  static createCameraViewMatrix(cameraPosition, cameraDir, upDirection = new Vector3D2(0, 1, 0)) {
    const [cx, cy, cz] = cameraPosition;
    let rotMatrix = _Matrix4D.createRotationMatrixFromDirection(cameraDir, upDirection);
    let translationMatrix = new _Matrix4D(new Quaternion2(1, 0, 0, 0), new Quaternion2(0, 1, 0, 0), new Quaternion2(0, 0, 1, 0), new Quaternion2(cx, cy, cz, 0));
    let inverseTranslationMatrix = new _Matrix4D(new Quaternion2(1, 0, 0, 0), new Quaternion2(0, 1, 0, 0), new Quaternion2(0, 0, 1, 0), new Quaternion2(-cx, -cy, -cz, 0));
    let viewMatrix = translationMatrix.mult(rotMatrix).mult(inverseTranslationMatrix);
    return viewMatrix.transpose();
  }
  static createLookAtMatrixFromDirection(cameraPosition, cameraDir, upDirection = [0, 1, 0]) {
    const [cx, cy, cz] = cameraPosition;
    let [fx, fy, fz] = cameraDir;
    let [ux, uy, uz] = upDirection;
    const fLen = Math.hypot(fx, fy, fz);
    fx /= fLen;
    fy /= fLen;
    fz /= fLen;
    let rx = fy * uz - fz * uy;
    let ry = fz * ux - fx * uz;
    let rz = fx * uy - fy * ux;
    const rLen = Math.hypot(rx, ry, rz);
    rx /= rLen;
    ry /= rLen;
    rz /= rLen;
    const uxAdj = ry * fz - rz * fy;
    const uyAdj = rz * fx - rx * fz;
    const uzAdj = rx * fy - ry * fx;
    return new _Matrix4D(new Quaternion2(rx, uxAdj, -fx, 0), new Quaternion2(ry, uyAdj, -fy, 0), new Quaternion2(rz, uzAdj, -fz, 0), new Quaternion2(-(rx * cx + ry * cy + rz * cz), -(uxAdj * cx + uyAdj * cy + uzAdj * cz), fx * cx + fy * cy + fz * cz, 1));
  }
  static createSnapLookAtMatrixFromDirection(cameraPosition, cameraDir, upDirection = [0, 1, 0]) {
    const EPS = 1e-6;
    const pos = Vector3D2.From([...cameraPosition]);
    const dirToCenter = Vector3D2.Zero.substract(pos).normalize();
    let camF = Vector3D2.From([...cameraDir]).normalize();
    if (isNaN(camF.x) || Math.abs(camF.x) < EPS && Math.abs(camF.y) < EPS && Math.abs(camF.z) < EPS) {
      camF = dirToCenter.clone();
    }
    const camUpOrig = Vector3D2.From([...upDirection]).normalize();
    const worldUp = new Vector3D2(0, 1, 0);
    let projWorldUp = worldUp.substract(camF.multiplyScalar(worldUp.dot(camF)));
    if (projWorldUp.length() < EPS) {
      projWorldUp = new Vector3D2(0, 0, 1).substract(camF.multiplyScalar(new Vector3D2(0, 0, 1).dot(camF)));
    }
    projWorldUp = projWorldUp.normalize();
    let projCamUp = camUpOrig.substract(camF.multiplyScalar(camUpOrig.dot(camF)));
    if (projCamUp.length() < EPS) {
      projCamUp = projWorldUp.clone();
    }
    projCamUp = projCamUp.normalize();
    const sinRoll = camF.dot(projWorldUp.cross(projCamUp));
    const cosRoll = Math.max(-1, Math.min(1, projWorldUp.dot(projCamUp)));
    const rollCurrent = Math.atan2(sinRoll, cosRoll);
    const quarter = Math.PI / 2;
    const rollSnapped = Math.round(rollCurrent / quarter) * quarter;
    const deltaRoll = rollSnapped - rollCurrent;
    function rotateAroundAxis(v, axis, angle) {
      const k = axis.normalize();
      const cosA = Math.cos(angle), sinA = Math.sin(angle);
      const term1 = v.multiplyScalar(cosA);
      const term2 = k.cross(v).multiplyScalar(sinA);
      const term3 = k.multiplyScalar(k.dot(v) * (1 - cosA));
      return term1.add(term2).add(term3);
    }
    const adjustedUp = rotateAroundAxis(camUpOrig, camF, deltaRoll).normalize();
    const candidates = [
      new Vector3D2(1, 0, 0),
      new Vector3D2(-1, 0, 0),
      new Vector3D2(0, 1, 0),
      new Vector3D2(0, -1, 0),
      new Vector3D2(0, 0, 1),
      new Vector3D2(0, 0, -1)
    ];
    function snapToAxis(v) {
      const ax = Math.abs(v.x), ay = Math.abs(v.y), az = Math.abs(v.z);
      if (ax >= ay && ax >= az)
        return new Vector3D2(Math.sign(v.x), 0, 0);
      if (ay >= ax && ay >= az)
        return new Vector3D2(0, Math.sign(v.y), 0);
      return new Vector3D2(0, 0, Math.sign(v.z));
    }
    const snappedForward = snapToAxis(dirToCenter);
    let projectedUp = adjustedUp.substract(snappedForward.multiplyScalar(adjustedUp.dot(snappedForward)));
    if (projectedUp.length() < EPS) {
      if (Math.abs(snappedForward.x) === 1)
        projectedUp = new Vector3D2(0, 1, 0);
      else if (Math.abs(snappedForward.y) === 1)
        projectedUp = new Vector3D2(0, 0, 1);
      else
        projectedUp = new Vector3D2(0, 1, 0);
    }
    projectedUp = projectedUp.normalize();
    const snappedRight = projectedUp.cross(snappedForward).normalize();
    const snappedUp = snappedForward.cross(snappedRight).normalize();
    const m00 = snappedRight.x, m01 = snappedRight.y, m02 = snappedRight.z;
    const m10 = snappedUp.x, m11 = snappedUp.y, m12 = snappedUp.z;
    const m20 = snappedForward.x, m21 = snappedForward.y, m22 = snappedForward.z;
    const tx = -snappedRight.dot(pos);
    const ty = -snappedUp.dot(pos);
    const tz = -snappedForward.dot(pos);
    const lookAt = _Matrix4D.From([
      m00,
      m10,
      m20,
      0,
      m01,
      m11,
      m21,
      0,
      m02,
      m12,
      m22,
      0,
      0,
      0,
      0,
      1
    ]);
    return lookAt;
  }
  static createLookAt(eye, center, up) {
    const f = center.add(eye.multiplyScalar(-1)).normalize();
    const s = f.cross(up).normalize();
    const u = s.cross(f);
    return new _Matrix4D(new Quaternion2(s.x, u.x, -f.x, 0), new Quaternion2(s.y, u.y, -f.y, 0), new Quaternion2(s.z, u.z, -f.z, 0), new Quaternion2(-s.dot(eye), -u.dot(eye), f.dot(eye), 1));
  }
  multVector3d(v) {
    return Vector3D2.From(super.multVector(new Quaternion2(v.x, v.y, v.z, 1)).vals);
  }
  static From(arr) {
    return new _Matrix4D(new Quaternion2(arr[0], arr[1], arr[2], arr[3]), new Quaternion2(arr[4], arr[5], arr[6], arr[7]), new Quaternion2(arr[8], arr[9], arr[10], arr[11]), new Quaternion2(arr[12], arr[13], arr[14], arr[15]));
  }
};
Matrix4D2.Identity = new Matrix4D2();

// src/dependencies/Code/Start/start.js
var __awaiter2 = function(thisArg, _arguments, P, generator) {
  function adopt(value) {
    return value instanceof P ? value : new P(function(resolve) {
      resolve(value);
    });
  }
  return new (P || (P = Promise))(function(resolve, reject) {
    function fulfilled(value) {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    }
    function rejected(value) {
      try {
        step(generator["throw"](value));
      } catch (e) {
        reject(e);
      }
    }
    function step(result) {
      result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
    }
    step((generator = generator.apply(thisArg, _arguments || [])).next());
  });
};
var man;
var stopped = true;
var generators = [];
var lastTick = performance.now();
var funs = [];
var start = (fun) => {
  if (fun)
    funs.push(fun);
  if (!stopped)
    return;
  stopped = false;
  man = () => {
    var now = performance.now();
    var dt = (now - lastTick) / 1e3;
    dt = Math.min(dt, 1.5);
    lastTick = now;
    for (let i = 0; i < generators.length; i++) {
      generators[i].tick(dt);
    }
    if (!stopped) {
      for (let i = 0; i < funs.length; i++) {
        funs[i](dt);
      }
      requestAnimationFrame(man);
    }
  };
  man();
};
var startAsync = (fun) => __awaiter2(void 0, void 0, void 0, function* () {
  if (fun)
    funs.push(fun);
  if (!stopped)
    return;
  stopped = false;
  man = () => __awaiter2(void 0, void 0, void 0, function* () {
    var now = performance.now();
    var dt = (now - lastTick) / 1e3;
    dt = Math.min(dt, 1.5);
    lastTick = now;
    for (let i = 0; i < generators.length; i++) {
      yield generators[i].tick(dt);
    }
    if (!stopped) {
      for (let i = 0; i < funs.length; i++) {
        yield funs[i](dt);
      }
      requestAnimationFrame(man);
    }
  });
  yield man();
});
var addFunc = (fun) => {
  funs.push(fun);
};

// src/dependencies/Code/WebGL/parser/registryModules/capsules.ts
var capsules_exports = {};
__export(capsules_exports, {
  Axis3DGroup: () => Axis3DGroup,
  AxisConesProgram: () => AxisConesProgram,
  AxisGridProgram: () => AxisGridProgram,
  AxisLinesProgram: () => AxisLinesProgram,
  DynamicSolidMeshRenderingProgram: () => DynamicSolidMeshRenderingProgram,
  MeshFillerProgram: () => MeshFillerProgram,
  MeshRenderingProgram: () => MeshRenderingProgram,
  SolidMeshRenderingProgram: () => SolidMeshRenderingProgram,
  detectUse: () => detectUse6,
  id: () => id,
  register: () => register
});

// src/dependencies/Code/opengl/opengl.js
var __awaiter3 = function(thisArg, _arguments, P, generator) {
  function adopt(value) {
    return value instanceof P ? value : new P(function(resolve) {
      resolve(value);
    });
  }
  return new (P || (P = Promise))(function(resolve, reject) {
    function fulfilled(value) {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    }
    function rejected(value) {
      try {
        step(generator["throw"](value));
      } catch (e) {
        reject(e);
      }
    }
    function step(result) {
      result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
    }
    step((generator = generator.apply(thisArg, _arguments || [])).next());
  });
};
function loadShaderSource(url) {
  return __awaiter3(this, void 0, void 0, function* () {
    const response = yield fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to load shader file: ${url}`);
    }
    return response.text();
  });
}
function loadShaders(gl, vertexPath, fragmentPath, vertexFilter = (a) => a, fragmentFilter = (a) => a) {
  return __awaiter3(this, void 0, void 0, function* () {
    const [vertexSource, fragmentSource] = yield Promise.all([
      loadShaderSource(vertexPath),
      loadShaderSource(fragmentPath)
    ]);
    return loadShadersFromString(gl, vertexSource, fragmentSource, vertexFilter, fragmentFilter);
  });
}
function loadShadersFromString(gl, vertexSource, fragmentSource, vertexFilter = (a) => a, fragmentFilter = (a) => a) {
  return __awaiter3(this, void 0, void 0, function* () {
    const filteredVertexSource = vertexFilter(vertexSource);
    const filteredFragmentSource = fragmentFilter(fragmentSource);
    const vertexShader = createShader(gl, gl.VERTEX_SHADER, filteredVertexSource);
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, filteredFragmentSource);
    const program = createProgram(gl, vertexShader, fragmentShader);
    return [program, vertexShader, fragmentShader];
  });
}
function createShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(`Error compiling shader: ${gl.getShaderInfoLog(shader)}`);
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}
function createProgram(gl, vertexShader, fragmentShader) {
  const program = gl.createProgram();
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(`Error linking program: ${gl.getProgramInfoLog(program)}`);
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

// src/dependencies/Code/Utils/utils.js
function HSLtoRGB(h, s, l, trs = 1) {
  s /= 100;
  l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `rgba(${255 * f(0)},${255 * f(8)},${255 * f(4)},${trs})`;
}

// src/dependencies/Code/WebGL/webglMan.js
var __awaiter4 = function(thisArg, _arguments, P, generator) {
  function adopt(value) {
    return value instanceof P ? value : new P(function(resolve) {
      resolve(value);
    });
  }
  return new (P || (P = Promise))(function(resolve, reject) {
    function fulfilled(value) {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    }
    function rejected(value) {
      try {
        step(generator["throw"](value));
      } catch (e) {
        reject(e);
      }
    }
    function step(result) {
      result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
    }
    step((generator = generator.apply(thisArg, _arguments || [])).next());
  });
};
var WebGLMan = class _WebGLMan {
  constructor(gl = _WebGLMan === null || _WebGLMan === void 0 ? void 0 : _WebGLMan.gl, dirPath) {
    var _a2;
    this.gl = gl;
    this.dirPath = dirPath;
    this.programs = [];
    if (!this.dirPath) {
      this.dirPath = "/glsl";
      let stdir = window.dntiDir || window.blogDirName;
      if (!!window && !!stdir) {
        this.dirPath = stdir + this.dirPath;
      }
      console.log("webgl main path:", this.dirPath);
    }
    if (_WebGLMan.stWebGLMan)
      (_a2 = _WebGLMan.stWebGLMan).gl || (_a2.gl = gl);
  }
  static setGL(gl, path = _WebGLMan.stWebGLMan.dirPath) {
    var _a2;
    _WebGLMan.stWebGLMan.dirPath = path;
    (_a2 = _WebGLMan.stWebGLMan).gl || (_a2.gl = gl);
    return this;
  }
  static get gl() {
    var _a2;
    return (_a2 = _WebGLMan === null || _WebGLMan === void 0 ? void 0 : _WebGLMan.stWebGLMan) === null || _a2 === void 0 ? void 0 : _a2.gl;
  }
  static get programs() {
    return this.stWebGLMan.programs;
  }
  static get dirPath() {
    return this.stWebGLMan.dirPath;
  }
  static set gl(gl) {
    this.stWebGLMan.gl = gl;
  }
  static set programs(programs) {
    this.stWebGLMan.programs = programs;
  }
  static set dirPath(dirPath) {
    this.stWebGLMan.dirPath = dirPath;
  }
  static program(ID = _WebGLMan.stWebGLMan.programs.length, vertPath = "", fragPath = "") {
    return _WebGLMan.stWebGLMan.program(ID, vertPath, fragPath);
  }
  program(ID = this.programs.length, vertPath = "", fragPath = "") {
    if (ID < 0)
      ID = this.programs.length;
    if (!!vertPath.trim() && !fragPath.trim()) {
      fragPath = vertPath + ".frag";
      vertPath = vertPath + ".vert";
    }
    let p = new WebProgram(this.gl, this.dirPath + "/" + vertPath, this.dirPath + "/" + fragPath);
    this.programs[ID] = p;
    p.ID = ID;
    return p;
  }
  static includeExternalProgram(p) {
    var _a2;
    let ID = (_a2 = p.ID) !== null && _a2 !== void 0 ? _a2 : -1;
    if (ID < 0 || this.programs[ID] != p)
      ID = _WebGLMan.stWebGLMan.programs.length;
    _WebGLMan.programs[ID] = p;
    p.ID = ID;
    return p;
  }
  static getProgramByID(ID) {
    return _WebGLMan.stWebGLMan.programs[ID];
  }
  getProgramByID(ID) {
    return this.programs[ID];
  }
};
WebGLMan.stWebGLMan = new WebGLMan();
var WebProgram = class _WebProgram {
  constructor(gl, vertPath = "", fragPath = "") {
    this.gl = gl;
    this.vertPath = vertPath;
    this.fragPath = fragPath;
    this.nUsedTextures = 0;
    this.standardTEXW = 1080;
    this.standardTEXH = 720;
    this.viewportW = 1080;
    this.viewportH = 720;
    this.uniforms = /* @__PURE__ */ new Map();
    this.textures = [];
    this.VAOs = [];
    this.currentVAO = -1;
    this.isDepthTest = true;
    this.depthFunction = "LESS";
  }
  loadProgram(vp = this.vertPath, fp = this.fragPath, vertexFilter = (a) => a, fragmentFilter = (a) => a) {
    return __awaiter4(this, void 0, void 0, function* () {
      [this.program, this.vert, this.frag] = yield loadShaders(this.gl, vp, fp, vertexFilter, fragmentFilter);
      return this;
    });
  }
  use() {
    this.gl.useProgram(this.program);
    return this;
  }
  isWebProgram() {
    return true;
  }
  includeInWebManList() {
    WebGLMan.includeExternalProgram(this);
    return this;
  }
  get VAO() {
    return this.VAOs[this.currentVAO];
  }
  createVAO() {
    let vao = new VAO(this.gl, this.program);
    this.VAOs.push(vao);
    if (this.currentVAO < 0)
      this.currentVAO = 0;
    return vao;
  }
  bindVAO(number = this.currentVAO) {
    this.currentVAO = number;
    this.VAO.bind();
    return this;
  }
  unbindVAO() {
    this.gl.bindVertexArray(null);
    return this;
  }
  createTexture2D(name, size = [this.standardTEXW, this.standardTEXH], format = TexExamples.RGBAFloat, data = null, FILTER_WRAP = ["NEAREST", "NEAREST", "CLAMP", "CLAMP"], texUnit, LODlevel = 0) {
    let tex = this.gl.createTexture();
    texUnit = parseTexUnitType(texUnit);
    let nTexture = texUnit || this.nUsedTextures;
    if ((FILTER_WRAP[0] == "LINEAR" || FILTER_WRAP[1] == "LINEAR") && format[2] == this.gl.FLOAT)
      console.error("%cTexture error: Float textures dont accept LINEAR LOD FILTERING", "color:red;font-weight:bold;");
    this.gl.activeTexture(this.gl.TEXTURE0 + nTexture);
    this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
    FILTER_WRAP = FILTER_WRAP.map((a) => {
      if (a == "NEAREST")
        return WebGL2RenderingContext.NEAREST;
      if (a == "LINEAR")
        return WebGL2RenderingContext.LINEAR;
      if (a == "CLAMP")
        return WebGL2RenderingContext.CLAMP_TO_EDGE;
      if (a == "REPEAT")
        return WebGL2RenderingContext.REPEAT;
      if (a == "MIRROR")
        return WebGL2RenderingContext.MIRRORED_REPEAT;
      return a;
    });
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, FILTER_WRAP[0]);
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, FILTER_WRAP[1]);
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, FILTER_WRAP[2]);
    this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_T, FILTER_WRAP[3]);
    this.gl.texImage2D(this.gl.TEXTURE_2D, LODlevel, format[1] || this.gl.RGBA32F, size[0], size[1], 0, format[0] || this.gl.RGBA, format[2] || this.gl.FLOAT, data || null);
    if (!!name && !!name.trim()) {
      this.gl.uniform1i(this.gl.getUniformLocation(this.program, name), nTexture);
    }
    this.nUsedTextures++;
    tex.fill = (arr, x = 0, y = 0, w = size[0], h = size[1], LOD = LODlevel) => {
      if (tex.unit !== void 0)
        this.gl.activeTexture(this.gl.TEXTURE0 + tex.unit);
      this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
      this.gl.texSubImage2D(this.gl.TEXTURE_2D, LOD, x, y, w, h, format[0], format[2], arr);
      return tex;
    };
    tex.unit = nTexture;
    tex.bind = (textureUnit = tex.unit) => {
      textureUnit = parseTexUnitType(textureUnit);
      if (textureUnit != -1) {
        this.gl.activeTexture(this.gl.TEXTURE0 + textureUnit);
      }
      tex.unit = textureUnit;
      this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
      return tex;
    };
    tex.unbind = (textureUnit = tex.unit) => {
      textureUnit = parseTexUnitType(textureUnit);
      if (textureUnit != -1) {
        this.gl.activeTexture(this.gl.TEXTURE0 + textureUnit);
      }
      this.gl.bindTexture(this.gl.TEXTURE_2D, null);
      return tex;
    };
    tex.w = size[0];
    tex.h = size[1];
    tex.xoff = 0;
    tex.yoff = 0;
    tex.format = format;
    _WebProgram.Textures[parseTexUnitType(tex.unit)] = tex;
    this.textures[parseTexUnitType(tex.unit)] = tex;
    return tex;
  }
  texture2D(params = {
    size: [this.standardTEXW, this.standardTEXH],
    format: TexExamples.RGBAFloat,
    data: null,
    FILTER_WRAP: ["NEAREST", "NEAREST", "CLAMP", "CLAMP"],
    LODlevel: 0
  }) {
    return this.createTexture2D(params.name, params.size, params.format, params.data, params.FILTER_WRAP, params.texUnit, params.LODlevel);
  }
  loadLongArray2GPUTextures(array, basename, startTextureUnit, format = TexExamples.RFloat, FILTER_WRAP) {
    startTextureUnit = parseTexUnitType(startTextureUnit);
    let arrLength = array.length;
    let maxLength = this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE);
    let lastTexureUnit = Math.floor(arrLength / maxLength) + startTextureUnit;
    let remainder = arrLength % maxLength;
    if (lastTexureUnit > 31) {
      console.error("loadLongArray2GPUTextures couldnt load into textureUnits, array too big ( last textureUnit used" + lastTexureUnit + ", max is 31 ), using 31 maximum");
      lastTexureUnit = 31;
    }
    for (let i = startTextureUnit; i <= lastTexureUnit; i++) {
      let diffi = i - startTextureUnit;
      this.texture2D({
        name: basename + (!diffi ? "" : diffi),
        texUnit: i,
        data: array.subarray(diffi * maxLength, (diffi + 1) * maxLength),
        size: [i == lastTexureUnit ? remainder : maxLength, 1],
        format,
        FILTER_WRAP
      });
    }
    let returnObj = {
      startTextureUnit,
      lastTexureUnit,
      maxLength,
      nextTexureUnit: lastTexureUnit + 1,
      setLengthUniforms: () => {
        this.uInt(basename + "Length").set(maxLength);
        return returnObj;
      }
    };
    return returnObj;
  }
  texture2DFromImage(img, name, format = TexExamples.RGBAFloat, FILTER_WRAP = ["NEAREST", "NEAREST", "CLAMP", "CLAMP"], texUnit, LODlevel = 0) {
    return this.createTexture2D(name, [img.width, img.height], format, img, FILTER_WRAP, texUnit, LODlevel);
  }
  bindTextureUnit2Uniform(texUnit = this.nUsedTextures, name) {
    if (texUnit == this.nUsedTextures) {
      this.nUsedTextures++;
    }
    if (!!name && !!name.trim()) {
      this.gl.uniform1i(this.gl.getUniformLocation(this.program, name), texUnit);
    }
    return this;
  }
  getTextureFromUnit(texUnit) {
    this.gl.activeTexture(this.gl.TEXTURE0 + parseTexUnitType(texUnit));
    const texture = this.gl.getParameter(this.gl.TEXTURE_BINDING_2D) || this.gl.getParameter(this.gl.TEXTURE_BINDING_2D_ARRAY) || this.gl.getParameter(this.gl.TEXTURE_BINDING_3D);
    return texture;
  }
  uTexUnit(texUnit = this.nUsedTextures, name) {
    this.bindTextureUnit2Uniform(texUnit, name);
    return this;
  }
  bindNewTexture(tex, name) {
    var _a2, _b2;
    let nTexture = this.nUsedTextures;
    this.nUsedTextures++;
    this.gl.activeTexture(this.gl.TEXTURE0 + nTexture);
    this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
    if (!!name && !!name.trim()) {
      this.gl.uniform1i(this.gl.getUniformLocation(this.program, name), nTexture);
    }
    _WebProgram.Textures[(_a2 = parseTexUnitType(nTexture)) !== null && _a2 !== void 0 ? _a2 : tex.unit] = tex;
    this.textures[(_b2 = parseTexUnitType(nTexture)) !== null && _b2 !== void 0 ? _b2 : tex.unit] = tex;
    return nTexture;
  }
  bindTexture(tex, name, nTexture = 0) {
    var _a2, _b2, _c2;
    nTexture = (_a2 = parseTexUnitType(nTexture)) !== null && _a2 !== void 0 ? _a2 : tex.unit;
    this.gl.activeTexture(this.gl.TEXTURE0 + nTexture);
    this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
    if (!!name && !!name.trim()) {
      this.gl.uniform1i(this.gl.getUniformLocation(this.program, name), nTexture);
    }
    _WebProgram.Textures[(_b2 = parseTexUnitType(nTexture)) !== null && _b2 !== void 0 ? _b2 : tex.unit] = tex;
    this.textures[(_c2 = parseTexUnitType(nTexture)) !== null && _c2 !== void 0 ? _c2 : tex.unit] = tex;
    return nTexture;
  }
  getTextureByUnit(texUnit) {
    const n = parseTexUnitType(texUnit);
    return this.textures[n] || _WebProgram.Textures[n];
  }
  bindTexName2TexUnit(name, nTexture = 0) {
    nTexture = parseTexUnitType(nTexture);
    if (!!name && !!name.trim()) {
      this.gl.uniform1i(this.gl.getUniformLocation(this.program, name), nTexture);
    }
    return this;
  }
  createTexture2DArray(name, size = [this.standardTEXW, this.standardTEXH, 1], format = TexExamples.RGBAFloat, data = null, FILTER_WRAP = ["NEAREST", "NEAREST", "CLAMP", "CLAMP"], texUnit, MIPlevel = 0) {
    const gl = this.gl;
    const tex = gl.createTexture();
    texUnit = parseTexUnitType(texUnit);
    const nTexture = texUnit !== null && texUnit !== void 0 ? texUnit : this.nUsedTextures;
    if ((FILTER_WRAP[0] === "LINEAR" || FILTER_WRAP[1] === "LINEAR") && format[2] === gl.FLOAT)
      console.error("%cTexture error: Float textures don\u2019t accept LINEAR filtering", "color:red;font-weight:bold;");
    gl.activeTexture(gl.TEXTURE0 + nTexture);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    FILTER_WRAP = FILTER_WRAP.map((a) => {
      if (a === "NEAREST")
        return gl.NEAREST;
      if (a === "LINEAR")
        return gl.LINEAR;
      if (a === "CLAMP")
        return gl.CLAMP_TO_EDGE;
      if (a === "REPEAT")
        return gl.REPEAT;
      if (a === "MIRROR")
        return gl.MIRRORED_REPEAT;
      return a;
    });
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, FILTER_WRAP[0]);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, FILTER_WRAP[1]);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, FILTER_WRAP[2]);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, FILTER_WRAP[3]);
    if (!size[2] || size[2] <= 0) {
      if (!!data && data.length) {
        size[2] = ~~(data.length / size[1] / size[0]);
      } else {
        size[2] = 1;
      }
    }
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, MIPlevel, format[1], size[0], size[1], size[2], 0, format[0], format[2], data);
    if (name === null || name === void 0 ? void 0 : name.trim()) {
      gl.uniform1i(gl.getUniformLocation(this.program, name), nTexture);
    }
    this.nUsedTextures++;
    tex.fill = (arr, x = 0, y = 0, z = 0, w = size[0], h = size[1], d = size[2], LOD = MIPlevel) => {
      if (tex.unit !== void 0)
        gl.activeTexture(gl.TEXTURE0 + tex.unit);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, LOD, x, y, z, w, h, d, format[0], format[2], arr);
      return tex;
    };
    tex.unit = nTexture;
    tex.bind = (textureUnit = tex.unit) => {
      textureUnit = parseTexUnitType(textureUnit);
      if (textureUnit !== -1)
        gl.activeTexture(gl.TEXTURE0 + textureUnit);
      tex.unit = textureUnit;
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
      return tex;
    };
    tex.unbind = (textureUnit = tex.unit) => {
      textureUnit = parseTexUnitType(textureUnit);
      if (textureUnit !== -1)
        gl.activeTexture(gl.TEXTURE0 + textureUnit);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
      return tex;
    };
    tex.w = size[0];
    tex.h = size[1];
    tex.nLayers = size[2];
    tex.format = format;
    tex.setLengthUniforms = () => {
      this.uInt(name + "Length").set(tex.w * tex.h);
      return tex;
    };
    return tex;
  }
  texture2DArray(params = {
    size: [this.standardTEXW, this.standardTEXH, 1],
    format: TexExamples.RGBAFloat,
    data: null,
    FILTER_WRAP: ["NEAREST", "NEAREST", "CLAMP", "CLAMP"],
    MIPlevel: 0
  }) {
    var _a2, _b2, _c2, _d, _e;
    return this.createTexture2DArray(params.name, (_a2 = params.size) !== null && _a2 !== void 0 ? _a2 : [this.standardTEXW, this.standardTEXH, void 0], (_b2 = params.format) !== null && _b2 !== void 0 ? _b2 : TexExamples.RGBAFloat, (_c2 = params.data) !== null && _c2 !== void 0 ? _c2 : null, (_d = params.FILTER_WRAP) !== null && _d !== void 0 ? _d : ["NEAREST", "NEAREST", "CLAMP", "CLAMP"], params.texUnit, (_e = params.MIPlevel) !== null && _e !== void 0 ? _e : 0);
  }
  uMat4(name) {
    const uniform = this.gl.getUniformLocation(this.program, name);
    if (!uniform) {
      console.error("uniform", name, "was undefined");
      let undef = { set: () => undef };
      return undef;
    }
    uniform.set = (mat, transpose = false, offset, len) => {
      if (mat instanceof Matrix4D2 || typeof mat.toFloat32 == "function") {
        this.gl.uniformMatrix4fv(uniform, transpose, mat.toFloat32(), offset, len);
      } else if (mat instanceof Float32Array) {
        this.gl.uniformMatrix4fv(uniform, transpose, mat, offset, len);
      } else {
        this.gl.uniformMatrix4fv(uniform, transpose, new Float32Array(mat), offset, len);
      }
      return uniform;
    };
    this.uniforms[name] = uniform;
    return uniform;
  }
  uMat3(name) {
    const uniform = this.gl.getUniformLocation(this.program, name);
    if (!uniform) {
      console.error("uniform", name, "was undefined");
      let undef = { set: () => undef };
      return undef;
    }
    uniform.set = (mat, transpose = false, offset, len) => {
      if (mat instanceof Matrix3D2 || typeof mat.toFloat32 == "function") {
        this.gl.uniformMatrix3fv(uniform, transpose, mat.toFloat32(), offset, len);
      } else if (mat instanceof Float32Array) {
        this.gl.uniformMatrix3fv(uniform, transpose, mat, offset, len);
      } else {
        this.gl.uniformMatrix3fv(uniform, transpose, new Float32Array(mat), offset, len);
      }
      return uniform;
    };
    this.uniforms[name] = uniform;
    return uniform;
  }
  uMat2(name) {
    const uniform = this.gl.getUniformLocation(this.program, name);
    if (!uniform) {
      console.error("uniform", name, "was undefined");
      let undef = { set: () => undef };
      return undef;
    }
    uniform.set = (mat, transpose = false, offset, len) => {
      if (mat instanceof Matrix2D2 || typeof mat.toFloat32 == "function") {
        this.gl.uniformMatrix2fv(uniform, transpose, mat.toFloat32(), offset, len);
      } else if (mat instanceof Float32Array) {
        this.gl.uniformMatrix2fv(uniform, transpose, mat, offset, len);
      } else {
        this.gl.uniformMatrix2fv(uniform, transpose, new Float32Array(mat), offset, len);
      }
      return uniform;
    };
    this.uniforms[name] = uniform;
    return uniform;
  }
  uVec(name, dimension = 3, isFloat = true, isUnsignedInt = false) {
    const uniform = this.gl.getUniformLocation(this.program, name);
    if (!uniform) {
      console.error("uniform", name, "was undefined");
      let undef = { set: () => undef };
      return undef;
    }
    let func = this.gl[`uniform${Math.min(~~dimension, 4)}${isFloat ? "f" : isUnsignedInt ? "ui" : "i"}v`];
    uniform.set = (vec, offset, len) => {
      let vcoords;
      let length = 0;
      if (vec === null || vec === void 0 ? void 0 : vec.coords) {
        vcoords = vec.coords;
      } else {
        vcoords = vec;
      }
      if (vcoords.length != dimension) {
        let xs = [];
        for (let i = 0; i < dimension; i++) {
          if (i == 3) {
            xs = vcoords[i] || 1;
          } else
            xs = vcoords[i] || 0;
        }
        func.call(this.gl, uniform, xs, offset, len);
        return uniform;
      }
      func.call(this.gl, uniform, vcoords, offset, len);
      return uniform;
    };
    this.uniforms[name] = uniform;
    return uniform;
  }
  uNum(name, isFloat = true, isUnsignedInt = false) {
    const uniform = this.gl.getUniformLocation(this.program, name);
    if (!uniform) {
      console.error("uniform", name, "was undefined");
      let undef = { set: () => undef };
      return undef;
    }
    let func = this.gl[`uniform1${isFloat ? "f" : isUnsignedInt ? "ui" : "i"}`];
    uniform.set = (num) => {
      func.call(this.gl, uniform, num);
      return uniform;
    };
    this.uniforms[name] = uniform;
    return uniform;
  }
  uFloat(name) {
    return this.uNum(name, true, false);
  }
  uInt(name) {
    return this.uNum(name, false, false);
  }
  cFrameBuffer() {
    return new FrameBuffer(this.gl, this);
  }
  unbindFrameBuffer() {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
    return this;
  }
  unbindFBO() {
    this.unbindFrameBuffer();
    return this;
  }
  setViewport(xoff = 0, yoff = 0, w = this.viewportW, h = this.viewportH) {
    this.viewportW = w;
    this.viewportH = h;
    this.gl.viewport(xoff, yoff, w, h);
    return this;
  }
  clearBuffer(type) {
    this.gl.clear(this.gl[type + "_BUFFER_BIT"]);
    return this;
  }
  clear(type) {
    this.clearBuffer(type);
    return this;
  }
  clearMask(type) {
    this.clearBuffer(type);
    return this;
  }
  clearColor(color = [0.2, 0.2, 0.2, 1]) {
    if (typeof color == "string") {
      let [r, g, b, a] = [0, 0, 0, 1];
      if (color.startsWith("hsl")) {
        color = HSLtoRGB(...color.replaceAll(/hsl\(?/gm, "").replaceAll(")", "").split(",").map((a2) => parseFloat(a2)));
      }
      if (color.startsWith("rgba")) {
        [r, g, b, a] = color.replaceAll(/rgba\(?/gm, "").replaceAll(")", "").split(",").map((a2) => parseFloat(a2));
      } else if (color.startsWith("rgb")) {
        [r, g, b] = color.replaceAll(/rgba?\(?/gm, "").replaceAll(")", "").split(",").map((a2) => parseFloat(a2));
      }
      if (r > 1 || g > 1 || b > 1 || a > 1) {
        r /= 255;
        g /= 255;
        b /= 255;
        a /= 255;
      }
      this.gl.clearColor(r || 0, g || 0, b || 0, a || 0);
    } else {
      this.gl.clearColor(color[0] || 0, color[1] || 0, color[2] || 0, color[3] || 0);
    }
    return this;
  }
  clearDepth(depthValue = 1) {
    this.gl.clearDepth(depthValue);
    return this;
  }
  clearStencil(stencilValue = 1) {
    this.gl.clearStencil(stencilValue);
    return this;
  }
  initDepthBefDraw() {
    if (this.isDepthTest)
      this.gl.enable(this.gl.DEPTH_TEST);
    else
      this.gl.disable(this.gl.DEPTH_TEST);
    this.gl.depthFunc(this.gl[this.depthFunction]);
  }
  drawArrays(mode, vaoOff = 0, vertexCount, instanceCount = 1) {
    var _a2;
    if (vertexCount == void 0)
      vertexCount = ((_a2 = this.VAO) === null || _a2 === void 0 ? void 0 : _a2.vaoLength) || 0;
    this.initDepthBefDraw();
    if (instanceCount <= 1)
      this.gl.drawArrays(this.gl[mode], vaoOff, vertexCount);
    else
      this.gl.drawArraysInstanced(this.gl[mode], vaoOff, vertexCount, instanceCount);
    return this;
  }
  drawElements(mode, elementCount = this.VAO.eboLength, type = "UNSIGNED_SHORT", eboOff = 0, instanceCount = 0) {
    this.initDepthBefDraw();
    if (instanceCount <= 0)
      this.gl.drawElements(this.gl[mode], elementCount, this.gl[type], eboOff);
    else
      this.gl.drawElementsInstanced(this.gl[mode], elementCount, this.gl[type], eboOff, instanceCount);
    return this;
  }
  blendEquation(mode = "ADD") {
    if (mode == "MIN" || mode == "MAX")
      this.gl.blendEquation(this.gl[mode]);
    else
      this.gl.blendEquation(this.gl["FUNC_" + mode]);
  }
  blendFunc(sfactor = "ONE", dfactor = "ZERO") {
    this.gl.blendFunc(this.gl[sfactor], this.gl[dfactor]);
  }
  blendColor(r, g, b, a) {
    this.gl.blendColor(r, g, b, a);
  }
  finish() {
    this.gl.finish();
    return this;
  }
};
WebProgram.Textures = [];
function parseTexUnitType(texUnit) {
  if (!texUnit)
    return texUnit;
  if (typeof texUnit == "number")
    return texUnit;
  return parseInt(texUnit.substring(7));
}
function parseColAtchType(colAttachment) {
  if (!colAttachment)
    return colAttachment;
  if (typeof colAttachment == "number")
    return colAttachment;
  return parseInt(colAttachment.substring(7));
}
var FrameBuffer = class {
  constructor(gl, program) {
    this.gl = gl;
    this.program = program;
    this.colorBuffersUsed = new Array(15).fill(false);
    this.fbo = this.gl.createFramebuffer();
  }
  bind(colorATTACHMENTS) {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.fbo);
    if (colorATTACHMENTS)
      this.drawBuffers(colorATTACHMENTS);
    return this;
  }
  unbind() {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
    return this;
  }
  drawBuffers(unitArr = this.colorBuffersUsed.map((a, i) => [a, i]).filter((a) => a[0]).map((a) => a[1])) {
    this.gl.drawBuffers(unitArr.map((unit) => this.gl.COLOR_ATTACHMENT0 + parseColAtchType(unit)));
    return this;
  }
  bindColorBuffer(texture, colorUnit, LODlevel = 0) {
    colorUnit = parseColAtchType(colorUnit);
    if (colorUnit === void 0) {
      if (texture.unit !== void 0)
        colorUnit = texture.unit;
      else
        colorUnit = 0;
    }
    texture.colorUnit = colorUnit;
    this.colorBuffersUsed[colorUnit] = true;
    this.gl.framebufferTexture2D(this.gl.FRAMEBUFFER, this.gl.COLOR_ATTACHMENT0 + colorUnit, this.gl.TEXTURE_2D, texture, LODlevel);
    return this;
  }
  unbindBuffer(colorUnit) {
    colorUnit = parseColAtchType(colorUnit);
    this.gl.framebufferTexture2D(this.gl.FRAMEBUFFER, this.gl.COLOR_ATTACHMENT0 + colorUnit, this.gl.TEXTURE_2D, null, 0);
  }
  readColorAttachment(n, x = 0, y = 0, w = this.program.standardTEXW, h = this.program.standardTEXH, format, dimension = 4) {
    let buffer = new Float32Array(w * h * dimension);
    this.gl.bindFramebuffer(this.gl.READ_FRAMEBUFFER, this.fbo);
    this.gl.readBuffer(this.gl.COLOR_ATTACHMENT0 + parseColAtchType(n));
    this.gl.readPixels(x, y, w, h, format[0], format[2], buffer);
    return buffer;
  }
  readColAttchTexture(tex, dimension = 4, x, y, w, h, format, colUnit) {
    var _a2;
    let n = (_a2 = colUnit !== null && colUnit !== void 0 ? colUnit : tex.colorUnit) !== null && _a2 !== void 0 ? _a2 : tex.unit;
    x !== null && x !== void 0 ? x : x = tex.offx;
    y !== null && y !== void 0 ? y : y = tex.offy;
    w !== null && w !== void 0 ? w : w = tex.w || this.program.standardTEXW;
    h !== null && h !== void 0 ? h : h = tex.h || this.program.standardTEXH;
    format !== null && format !== void 0 ? format : format = tex.format || TexExamples.RGBA;
    let buffer = new Float32Array(w * h * dimension);
    this.gl.bindFramebuffer(this.gl.READ_FRAMEBUFFER, this.fbo);
    this.gl.readBuffer(this.gl.COLOR_ATTACHMENT0 + parseColAtchType(n));
    this.gl.readPixels(x, y, w, h, format[0], format[2], buffer);
    return buffer;
  }
  colorMask(r = true, g = true, b = true, a = true) {
    this.gl.colorMask(r, g, b, a);
    return this;
  }
  bindTextureDepthBuffer(texture, LODlevel = 0) {
    this.gl.framebufferTexture2D(this.gl.FRAMEBUFFER, this.gl.DEPTH_ATTACHMENT, this.gl.TEXTURE_2D, texture, LODlevel);
    return this;
  }
  depthMask(depth) {
    this.gl.depthMask(depth);
    return this;
  }
  cRenderBuffer(type = "DEPTH", quality = "low", w = 256, h = 256, colorUnit = 0) {
    colorUnit = parseColAtchType(colorUnit);
    let attachment = this.gl.COLOR_ATTACHMENT0;
    let ifs = [];
    switch (type) {
      case "STENCIL_INDEX8":
        attachment = this.gl.STENCIL_INDEX8;
        break;
      case "DEPTH_STENCIL":
        ifs = [this.gl.DEPTH_STENCIL, this.gl.DEPTH24_STENCIL8, this.gl.DEPTH32F_STENCIL8];
        attachment = this.gl.DEPTH_STENCIL_ATTACHMENT;
        break;
      case "DEPTH":
        ifs = [this.gl.DEPTH_COMPONENT16, this.gl.DEPTH_COMPONENT24, this.gl.DEPTH_COMPONENT32F];
        attachment = this.gl.DEPTH_ATTACHMENT;
        break;
      case "COLOR":
      default:
        ifs = [this.gl.RGBA4, this.gl.RGB565, this.gl.RGBA8];
        attachment = this.gl.COLOR_ATTACHMENT0 + colorUnit;
        this.colorBuffersUsed[colorUnit] = true;
        break;
    }
    let qidx = quality == "low" ? 0 : quality == "medium" ? 1 : 2;
    let internalFormat = ifs[qidx] || ifs[0];
    const rbo = this.gl.createRenderbuffer();
    this.gl.bindRenderbuffer(this.gl.RENDERBUFFER, rbo);
    this.gl.renderbufferStorage(this.gl.RENDERBUFFER, internalFormat, w, h);
    this.gl.framebufferRenderbuffer(this.gl.FRAMEBUFFER, attachment, this.gl.RENDERBUFFER, rbo);
    return rbo;
  }
  stencilMask(maskNum) {
    this.gl.stencilMask(maskNum);
    return this;
  }
  get _() {
    return this.fbo;
  }
};
var TexExamples = {
  "RFloat": [WebGL2RenderingContext.RED, WebGL2RenderingContext.R32F, WebGL2RenderingContext.FLOAT],
  "RGFloat": [WebGL2RenderingContext.RG, WebGL2RenderingContext.RG32F, WebGL2RenderingContext.FLOAT],
  "RGBFloat": [WebGL2RenderingContext.RGB, WebGL2RenderingContext.RGB32F, WebGL2RenderingContext.FLOAT],
  "RGBAFloat": [WebGL2RenderingContext.RGBA, WebGL2RenderingContext.RGBA32F, WebGL2RenderingContext.FLOAT],
  "RFloat16": [WebGL2RenderingContext.RED, WebGL2RenderingContext.R16F, WebGL2RenderingContext.FLOAT],
  "RGFloat16": [WebGL2RenderingContext.RG, WebGL2RenderingContext.RG16F, WebGL2RenderingContext.FLOAT],
  "RGBFloat16": [WebGL2RenderingContext.RGB, WebGL2RenderingContext.RGB16F, WebGL2RenderingContext.FLOAT],
  "RGBAFloat16": [WebGL2RenderingContext.RGBA, WebGL2RenderingContext.RGBA16F, WebGL2RenderingContext.FLOAT],
  "R": [WebGL2RenderingContext.RED, WebGL2RenderingContext.R8, WebGL2RenderingContext.UNSIGNED_BYTE],
  "RG": [WebGL2RenderingContext.RG, WebGL2RenderingContext.RG8, WebGL2RenderingContext.UNSIGNED_BYTE],
  "RGB": [WebGL2RenderingContext.RGB, WebGL2RenderingContext.RGB8, WebGL2RenderingContext.UNSIGNED_BYTE],
  "RGBA": [WebGL2RenderingContext.RGBA, WebGL2RenderingContext.RGBA8, WebGL2RenderingContext.UNSIGNED_BYTE],
  "RInt": [WebGL2RenderingContext.RED_INTEGER, WebGL2RenderingContext.R32I, WebGL2RenderingContext.INT],
  "RGInt": [WebGL2RenderingContext.RG_INTEGER, WebGL2RenderingContext.RG32I, WebGL2RenderingContext.INT],
  "RGBInt": [WebGL2RenderingContext.RGB_INTEGER, WebGL2RenderingContext.RGB32I, WebGL2RenderingContext.INT],
  "RGBAInt": [WebGL2RenderingContext.RGBA_INTEGER, WebGL2RenderingContext.RGBA32I, WebGL2RenderingContext.INT],
  "RInt16": [WebGL2RenderingContext.RED_INTEGER, WebGL2RenderingContext.R16I, WebGL2RenderingContext.INT],
  "RGInt16": [WebGL2RenderingContext.RG_INTEGER, WebGL2RenderingContext.RG16I, WebGL2RenderingContext.INT],
  "RGBInt16": [WebGL2RenderingContext.RGB_INTEGER, WebGL2RenderingContext.RGB16I, WebGL2RenderingContext.INT],
  "RGBAInt16": [WebGL2RenderingContext.RGBA_INTEGER, WebGL2RenderingContext.RGBA16I, WebGL2RenderingContext.INT],
  "RInt8": [WebGL2RenderingContext.RED_INTEGER, WebGL2RenderingContext.R8I, WebGL2RenderingContext.INT],
  "RGInt8": [WebGL2RenderingContext.RG_INTEGER, WebGL2RenderingContext.RG8I, WebGL2RenderingContext.INT],
  "RGBInt8": [WebGL2RenderingContext.RGB_INTEGER, WebGL2RenderingContext.RGB8I, WebGL2RenderingContext.INT],
  "RGBAInt8": [WebGL2RenderingContext.RGBA_INTEGER, WebGL2RenderingContext.RGBA8I, WebGL2RenderingContext.INT],
  "RUInt": [WebGL2RenderingContext.RED_INTEGER, WebGL2RenderingContext.R32UI, WebGL2RenderingContext.UNSIGNED_INT],
  "RGUInt": [WebGL2RenderingContext.RG_INTEGER, WebGL2RenderingContext.RG32UI, WebGL2RenderingContext.UNSIGNED_INT],
  "RGBUInt": [WebGL2RenderingContext.RGB_INTEGER, WebGL2RenderingContext.RGB32UI, WebGL2RenderingContext.UNSIGNED_INT],
  "RGBAUInt": [WebGL2RenderingContext.RGBA_INTEGER, WebGL2RenderingContext.RGBA32UI, WebGL2RenderingContext.UNSIGNED_INT],
  "RUInt16": [WebGL2RenderingContext.RED_INTEGER, WebGL2RenderingContext.R16UI, WebGL2RenderingContext.UNSIGNED_INT],
  "RGUInt16": [WebGL2RenderingContext.RG_INTEGER, WebGL2RenderingContext.RG16UI, WebGL2RenderingContext.UNSIGNED_INT],
  "RGBUInt16": [WebGL2RenderingContext.RGB_INTEGER, WebGL2RenderingContext.RGB16UI, WebGL2RenderingContext.UNSIGNED_INT],
  "RGBAUInt16": [WebGL2RenderingContext.RGBA_INTEGER, WebGL2RenderingContext.RGBA16UI, WebGL2RenderingContext.UNSIGNED_INT],
  "RUInt8": [WebGL2RenderingContext.RED_INTEGER, WebGL2RenderingContext.R8UI, WebGL2RenderingContext.UNSIGNED_INT],
  "RGUInt8": [WebGL2RenderingContext.RG_INTEGER, WebGL2RenderingContext.RG8UI, WebGL2RenderingContext.UNSIGNED_INT],
  "RGBUInt8": [WebGL2RenderingContext.RGB_INTEGER, WebGL2RenderingContext.RGB8UI, WebGL2RenderingContext.UNSIGNED_INT],
  "RGBAUInt8": [WebGL2RenderingContext.RGBA_INTEGER, WebGL2RenderingContext.RGBA8UI, WebGL2RenderingContext.UNSIGNED_INT],
  "RUBYTE8": [WebGL2RenderingContext.RED_INTEGER, WebGL2RenderingContext.R8UI, WebGL2RenderingContext.UNSIGNED_BYTE],
  "RGUBYTE8": [WebGL2RenderingContext.RG_INTEGER, WebGL2RenderingContext.RG8UI, WebGL2RenderingContext.UNSIGNED_BYTE],
  "RGBUBYTE8": [WebGL2RenderingContext.RGB_INTEGER, WebGL2RenderingContext.RGB8UI, WebGL2RenderingContext.UNSIGNED_BYTE],
  "RGBAUBYTE8": [WebGL2RenderingContext.RGBA_INTEGER, WebGL2RenderingContext.RGBA8UI, WebGL2RenderingContext.UNSIGNED_BYTE]
};
var VAO = class {
  constructor(gl, program) {
    this.gl = gl;
    this.program = program;
    this.vaoLength = 0;
    this.eboLength = 0;
    this.vao = gl.createVertexArray();
  }
  bind() {
    this.gl.bindVertexArray(this._);
    return this;
  }
  cVBO(name, data, dimension = 3, type = "FLOAT", stride = 0, offset = 0, normalized = false) {
    const posBuf = this.gl.createBuffer();
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, posBuf);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, data, this.gl.STATIC_DRAW);
    if (data instanceof Float32Array || data.length) {
      this.vaoLength = ~~(data.length / dimension);
    }
    const posLoc = this.gl.getAttribLocation(this.program, name);
    this.gl.enableVertexAttribArray(posLoc);
    this.gl.vertexAttribPointer(posLoc, dimension, this.gl[type], normalized, stride, offset);
    return posBuf;
  }
  attribute(name, data, dimension = 3, type = "FLOAT", stride = 0, offset = 0, normalized = false) {
    if (!(data instanceof Float32Array))
      data = new Float32Array(data);
    return this.cVBO(name, data, dimension, type, stride, offset, normalized);
  }
  cEBO(indices) {
    const ibo = this.gl.createBuffer();
    this.gl.bindBuffer(this.gl.ELEMENT_ARRAY_BUFFER, ibo);
    this.gl.bufferData(this.gl.ELEMENT_ARRAY_BUFFER, indices, this.gl.STATIC_DRAW);
    this.eboLength = indices.length;
    return [ibo, () => {
    }];
  }
  copyBufferFromGPU(src, dst = this.gl.createBuffer(), nBytes, rdOff = 0, wrOff = 0) {
    this.gl.bindBuffer(this.gl.COPY_READ_BUFFER, src);
    this.gl.bindBuffer(this.gl.COPY_WRITE_BUFFER, dst);
    this.gl.bufferData(this.gl.COPY_WRITE_BUFFER, nBytes, this.gl.STATIC_DRAW);
    this.gl.copyBufferSubData(this.gl.COPY_READ_BUFFER, this.gl.COPY_WRITE_BUFFER, rdOff, wrOff, nBytes);
    return dst;
  }
  get _() {
    return this.vao;
  }
};

// src/dependencies/Code/WebGL/parser/StableMeshLOD.ts
function createStableLODAxis(options) {
  const { center, size, radius, fullResolution, falloff, budget, priority } = options;
  const reach = Math.ceil(size * radius);
  const start2 = center - reach;
  const end = center + reach;
  const cap = options.maxLOD > 0 ? options.maxLOD : Math.max(1, 2 * reach / Math.max(1, budget - 2 * fullResolution - 1));
  const coarse = Math.pow(2, (options.maxLOD > 0 ? Math.floor : Math.ceil)(Math.log2(Math.max(1, cap))));
  const required = /* @__PURE__ */ new Set([start2, end]);
  for (let coordinate = center - fullResolution; coordinate <= center + fullResolution; coordinate++) {
    required.add(coordinate);
  }
  for (const coordinate of priority) {
    if (coordinate >= start2 && coordinate <= end) required.add(coordinate);
  }
  for (let attempt = 0; attempt < 24; attempt++) {
    const points = new Set(required);
    const transition = attempt === 23 ? 0 : Math.max(1, fullResolution) * Math.max(0.125, falloff) / Math.pow(2, attempt);
    const visit = (left, spacing) => {
      if (left > end || left + spacing < start2) return;
      const distance = Math.max(
        0,
        left - center - fullResolution,
        center - fullResolution - (left + spacing)
      );
      const target = distance === 0 ? 1 : transition === 0 ? coarse : Math.min(coarse, Math.pow(2, Math.floor(Math.log2(1 + distance / transition))));
      if (spacing > target) {
        visit(left, spacing / 2);
        visit(left + spacing / 2, spacing / 2);
      } else {
        if (left >= start2 && left <= end) points.add(left);
        if (left + spacing >= start2 && left + spacing <= end) points.add(left + spacing);
      }
    };
    for (let left = Math.floor(start2 / coarse) * coarse; left < end; left += coarse) visit(left, coarse);
    if (points.size <= budget) return Float32Array.from([...points].sort((a, b) => a - b));
  }
  throw new Error("Maximum LOD needs more vertices; reduce repeat radius or full-resolution radius, raise max LOD, or increase grid radius");
}

// src/dependencies/Code/WebGL/parser/registryModules/capsules.ts
var MeshRenderingProgram = class extends WebProgram {
  constructor(gl, valsTexUnit = "TexUnit20", w = 1024, h = 1024, dx = 0.015, dy = 0.015) {
    super(gl, "", "");
    this.valsTexUnit = valsTexUnit;
    this.w = w;
    this.h = h;
    this.dx = dx;
    this.dy = dy;
    this.smoothColorEnabled = true;
    this.repeatEnabled = false;
    this.repeatTexture = null;
    this.repeatTextureState = null;
  }
  async loadProgram(vs, fs) {
    [this.program, this.vert, this.frag] = await loadShadersFromString(
      this.gl,
      //? vertex shader
      `#version 300 es
            precision highp float;

            uniform sampler2D values;
            uniform int msdLength;   
            uniform int msdCount;    
            uniform float dx;
            uniform float dy;
            uniform float xPer;
            uniform float yPer;
            uniform float yScale;
            uniform bool repeatMesh;
            uniform vec3 offPos;
            ${this.vertexExtraUniforms()}

            uniform mat4 u_viewMatrix;
            uniform mat4 u_projectionMatrix;

            out vec3 outPos;
            flat out vec3 outFlatPos;

            vec4 getPoint(int x, int yTexel) {
                // Ahora la textura tiene un \xFAnico canal (RED)
                float val = repeatMesh
                    ? texture(values, (vec2(float(x), float(yTexel)) + 0.5) / vec2(textureSize(values, 0))).r
                    : texelFetch(values, ivec2(x, yTexel), 0).r;

                float px = dx * float(x) - dx * float(msdLength) * (1.0 - xPer);
                float py = val * yScale;
                float pz = dy * float(yTexel) - dy * float(msdCount) * (1.0 - yPer);

                return vec4(px, py, -pz, 1.0) + vec4(offPos, 0.0);
            }

            void main() {
                ${this.vertexPositionCode()}

                outPos = pos.xyz;
                outFlatPos = pos.xyz;
                gl_Position = u_projectionMatrix * (u_viewMatrix * pos);
            }`,
      //? fragment shader
      `#version 300 es
            precision highp float;

            in vec3 outPos;
            flat in vec3 outFlatPos;
            out vec4 outColor;
            uniform float colorHueScale;
            uniform bool smoothColor;

            float hue2rgb(float p, float q, float t){
                if(t < 0.0) t += 1.0;
                if(t > 1.0) t -= 1.0;
                if(t < 1.0/6.0) return p + (q - p) * 6.0 * t;
                if(t < 1.0/2.0) return q;
                if(t < 2.0/3.0) return p + (q - p) * (2.0/3.0 - t) * 6.0;
                return p;
            }

            vec3 hsl2rgb(float h, float s, float l){
                float q = l < 0.5 ? l * (1.0 + s) : (l + s - l*s);
                float p = 2.0 * l - q;
                return vec3(
                    hue2rgb(p, q, h + 1.0/3.0),
                    hue2rgb(p, q, h),
                    hue2rgb(p, q, h - 1.0/3.0)
                );
            }

            void main(){
                // Normalizamos la altura a hue (suponiendo alturas entre -1.5 y +1.5)
                float h = (outPos.y * colorHueScale / 1.5); // ahora est\xE1 entre -1 y 1
                h = (smoothColor ? outPos.y : outFlatPos.y) * colorHueScale / 1.5;
                h = (mod(-h,1.5) * 0.5) + 0.5;        // lo llevamos a 0..1

                float s = 0.6;
                float l = 0.5;

                vec3 rgb = hsl2rgb(h, s, l);

                outColor = vec4(rgb, 1.0);
            }
            `
    );
    return this;
  }
  vertexPositionCode() {
    return `int horizCount = (msdLength - 1) * msdCount;
                int segment = gl_VertexID / 2;
                bool first = (gl_VertexID % 2) == 0;
                int x, y;
                vec4 pos;
                if (segment < horizCount) {
                    int base = segment;
                    y = base / (msdLength - 1);
                    x = base % (msdLength - 1);
                    pos = getPoint(first ? x : x + 1, y);
                } else {
                    int base = segment - horizCount;
                    x = base / (msdCount - 1);
                    y = base % (msdCount - 1);
                    pos = getPoint(x, first ? y : y + 1);
                }`;
  }
  vertexExtraUniforms() {
    return "";
  }
  setSize(w = this.w, h = this.h) {
    this.w = w;
    this.h = h;
    let totalY = h;
    let horizSegments = (w - 1) * totalY;
    let vertSegments = w * (totalY - 1);
    this.totalSegments = horizSegments + vertSegments;
    this.uInt("msdLength").set(this.w);
    this.uInt("msdCount").set(this.h);
    return this;
  }
  setOffset(x, y, z) {
    this.uVec("offPos", 3).set([x, y, z]);
    return this;
  }
  setDXDY(dx, dy) {
    this.uFloat("dx").set(dx);
    this.uFloat("dy").set(dy);
    return this;
  }
  /**
   * Offsets depending on the total mesh size
   * 0.5,0.5 = centered on 0,0
   */
  setPerXPerY(px = 0.5, py = 0.5) {
    this.uFloat("xPer").set(px);
    this.uFloat("yPer").set(py);
    return this;
  }
  setColorHueScale(scale = 1) {
    this.uFloat("colorHueScale").set(scale);
    return this;
  }
  smoothColor(is = true) {
    this.smoothColorEnabled = is;
    this.uInt("smoothColor").set(is ? 1 : 0);
    return this;
  }
  setRepeat(repeat = true) {
    this.repeatEnabled = repeat;
    if (this.program) {
      this.use();
      this.uInt("repeatMesh").set(repeat ? 1 : 0);
    }
    const texture = this.getTextureByUnit(this.valsTexUnit);
    if (!texture || this.repeatTexture === texture && this.repeatTextureState === repeat) return this;
    const gl = this.gl;
    const previousUnit = gl.getParameter(gl.ACTIVE_TEXTURE);
    gl.activeTexture(gl.TEXTURE0 + parseTexUnitType(this.valsTexUnit));
    const previousTexture = gl.getParameter(gl.TEXTURE_BINDING_2D);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.bindTexture(gl.TEXTURE_2D, previousTexture);
    gl.activeTexture(previousUnit);
    this.repeatTexture = texture;
    this.repeatTextureState = repeat;
    return this;
  }
  setYScale(scale = 0.5) {
    this.uFloat("yScale").set(scale);
    return this;
  }
  initUniforms() {
    this.setSize(this.w, this.h).setOffset(0, 0, 0).setDXDY(this.dx, this.dy).setPerXPerY().setColorHueScale().setYScale();
    this.smoothColor(this.smoothColorEnabled);
    this.setRepeat(this.repeatEnabled);
    return this;
  }
  /**
   * Remember to check the texUnit texture must be active (use texture.bind(texUnit?))
   */
  draw(x = 0, y = 0, w = 1080, h = 720, camera, mode = "LINES") {
    this.initDepthBefDraw();
    if (this.repeatTexture !== this.getTextureByUnit(this.valsTexUnit)) this.setRepeat(this.repeatEnabled);
    this.bindTexName2TexUnit("values", this.valsTexUnit);
    if (camera) {
      camera.calculateMatrices().setUniformsProgram(this);
    }
    this.setViewport(x, y, w, h);
    this.clearColor();
    this.drawArrays(mode, 0, this.totalSegments * 2);
    return this;
  }
  /** Allocates the height texture; MeshFillerProgram evaluates its function on the GPU. */
  createIdealTexture(texUnit = this.valsTexUnit, w = this.w, h = this.h) {
    const texture = this.texture2D({
      format: TexExamples.RFloat,
      size: [w, h],
      texUnit
    });
    if (parseTexUnitType(texUnit) === parseTexUnitType(this.valsTexUnit)) this.setRepeat(this.repeatEnabled);
    return texture;
  }
  fillMeshTexture(texture2D, data, w = this.w, h = this.h) {
    let arrdata;
    if (typeof data == "function" && typeof data(0, 0) == "number") {
      arrdata = new Float32Array(w * h);
      for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
          arrdata[j * w + i] = data(i, j) || 0;
        }
      }
    }
    texture2D.fill(arrdata, 0, 0, w, h);
    return this;
  }
};
var SolidMeshRenderingProgram = class extends MeshRenderingProgram {
  constructor() {
    super(...arguments);
    this.smoothColorEnabled = true;
  }
  vertexPositionCode() {
    return `int rowStride = msdLength * 2 + 2;
                int row = gl_VertexID / rowStride;
                int inRow = gl_VertexID % rowStride;
                int x = min(inRow / 2, msdLength - 1);
                int y = row + (inRow % 2);
                if (inRow == msdLength * 2) {
                    y = row + 1;
                } else if (inRow == msdLength * 2 + 1) {
                    x = 0;
                    y = row + 1;
                }
                vec4 pos = getPoint(x, y);`;
  }
  setSize(w = this.w, h = this.h) {
    super.setSize(w, h);
    this.totalSegments = w > 1 && h > 1 ? w * (h - 1) + (h - 2) : 0;
    return this;
  }
  draw(x = 0, y = 0, w = 1080, h = 720, camera, _mode = "TRIANGLE_STRIP") {
    super.draw(x, y, w, h, camera, "TRIANGLE_STRIP");
    return this;
  }
};
var DynamicSolidMeshRenderingProgram = class extends SolidMeshRenderingProgram {
  constructor(gl, valsTexUnit = "TexUnit20", w = 1024, h = 1024) {
    super(gl, valsTexUnit, w, h);
    this.gridRadius = 128;
    this.repeatRadius = 100;
    this.fullResolutionCells = 48;
    this.falloff = 2;
    this.maxLOD = 0;
    this.lodOriginXZ = [0, 0];
    this.priorityWorldPoints = [];
    this.priorityTexels = [];
    this.originPerX = 0.5;
    this.originPerY = 0.5;
    this.axisCoordinates = [];
    this.axisTexture = null;
    this.axisTextureWidth = 0;
    this.axisPixels = new Float32Array(0);
    this.axisTextureUnit = -1;
    this.axesDirty = true;
    this.snappedCenter = null;
    this.repeatEnabled = true;
  }
  vertexExtraUniforms() {
    return "uniform sampler2D lodAxes; uniform ivec2 lodAxisCounts;";
  }
  vertexPositionCode() {
    return `int rowStride = lodAxisCounts.x * 2 + 2;
                int row = gl_VertexID / rowStride;
                int inRow = gl_VertexID % rowStride;
                int ix = min(inRow / 2, lodAxisCounts.x - 1);
                int iz = row + (inRow % 2);
                if (inRow == lodAxisCounts.x * 2) {
                    iz = row + 1;
                } else if (inRow == lodAxisCounts.x * 2 + 1) {
                    ix = 0;
                    iz = row + 1;
                }
                vec2 worldTexel = vec2(texelFetch(lodAxes, ivec2(ix, 0), 0).r,
                                       texelFetch(lodAxes, ivec2(iz, 1), 0).r);
                vec2 worldXZ = worldTexel * max(abs(vec2(dx, dy)), vec2(0.000001));
                ivec2 texel = ivec2(round(vec2(
                    worldTexel.x + float(msdLength) * (1.0 - xPer),
                    -worldTexel.y + float(msdCount) * (1.0 - yPer))));
                ivec2 textureSizeXY = ivec2(msdLength, msdCount);
                ivec2 wrapped = repeatMesh ? (texel % textureSizeXY + textureSizeXY) % textureSizeXY :
                    clamp(texel, ivec2(0), textureSizeXY - 1);
                float height = texelFetch(values, wrapped, 0).r;
                vec4 pos = vec4(worldXZ.x, height * yScale, worldXZ.y, 1.0) + vec4(offPos, 0.0);`;
  }
  setSize(w = this.w, h = this.h) {
    super.setSize(w, h);
    return this.updatePriorityPoints();
  }
  /** Bounds axis vertices; geometry is generated only when its spatial window changes. */
  setGridRadius(radius) {
    this.gridRadius = Math.max(8, Math.min(512, Math.floor(radius)));
    this.fullResolutionCells = Math.min(this.fullResolutionCells, this.gridRadius - 1);
    return this.updatePriorityPoints();
  }
  setRepeatRadius(radius) {
    this.repeatRadius = Math.max(1, Math.min(1e4, radius));
    return this.updatePriorityPoints();
  }
  /** Native-resolution radius in texels around the camera's snapped spatial window. */
  setFullResolutionCells(cells) {
    this.fullResolutionCells = Math.max(0, Math.min(this.gridRadius - 1, Math.floor(cells)));
    return this.updatePriorityPoints();
  }
  /** Requests wider transition bands when the vertex budget allows them. */
  setFalloff(amount) {
    this.falloff = Math.max(0, Math.min(64, amount));
    return this.updatePriorityPoints();
  }
  /** Maximum outer spacing in texels; hierarchy uses powers of two below this limit. */
  setMaxLOD(texelsPerCell) {
    if (!Number.isFinite(texelsPerCell) || texelsPerCell < 0 || texelsPerCell > 0 && texelsPerCell < 1) {
      throw new Error("Maximum LOD must be zero or at least one texel per cell");
    }
    const previous = this.maxLOD;
    this.maxLOD = texelsPerCell;
    try {
      return this.updatePriorityPoints();
    } catch (error) {
      this.maxLOD = previous;
      throw error;
    }
  }
  setLODOrigin(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) throw new Error("LOD origin must be finite");
    this.lodOriginXZ = [x, z];
    return this.updatePriorityPoints();
  }
  /** Camera motion within one window does not rebuild geometry or change sampled texels. */
  setCameraPosition(position) {
    const snap = this.cameraSnap();
    const cellX = Math.max(Math.abs(this.dx), 1e-6);
    const cellZ = Math.max(Math.abs(this.dy), 1e-6);
    this.lodOriginXZ = [position.x, position.z];
    if (this.snappedCenter && Math.abs(position.x / cellX - this.snappedCenter[0]) <= snap * 0.75 && Math.abs(position.z / cellZ - this.snappedCenter[1]) <= snap * 0.75) return this;
    const center = [
      Math.round(position.x / cellX / snap) * snap,
      Math.round(position.z / cellZ / snap) * snap
    ];
    if (this.snappedCenter && center[0] === this.snappedCenter[0] && center[1] === this.snappedCenter[1]) return this;
    return this.updatePriorityPoints();
  }
  setDXDY(dx, dy) {
    this.dx = dx;
    this.dy = dy;
    super.setDXDY(dx, dy);
    return this.updatePriorityPoints();
  }
  setPerXPerY(px = 0.5, py = 0.5) {
    this.originPerX = px;
    this.originPerY = py;
    super.setPerXPerY(px, py);
    return this.updatePriorityPoints();
  }
  setPriorityPoints(points) {
    if (points.length > 16) throw new Error("DynamicSolidMeshProgram supports at most 16 priority points");
    if (points.some((point) => point.some((value) => !Number.isFinite(value)))) {
      throw new Error("Priority coordinates must be finite");
    }
    this.priorityWorldPoints = points.map(([x, z]) => [x, z]);
    this.priorityTexels = [];
    return this.updatePriorityPoints();
  }
  /** Insert these exact samples in every repeated tile, without displacing neighboring samples. */
  setPriorityTexels(points) {
    if (points.length > 16) throw new Error("DynamicSolidMeshProgram supports at most 16 priority points");
    if (points.some(([u, v]) => !Number.isInteger(u) || !Number.isInteger(v) || u < 0 || u >= this.w || v < 0 || v >= this.h)) {
      throw new Error("Priority texels must lie inside the height texture");
    }
    this.priorityTexels = points.map(([x, y]) => [x, y]);
    this.priorityWorldPoints = [];
    return this.updatePriorityPoints();
  }
  cameraSnap() {
    return Math.pow(2, Math.floor(Math.log2(Math.max(1, this.fullResolutionCells / 4))));
  }
  /** CPU work only selects coordinates; height generation and sampling stay on the GPU. */
  updatePriorityPoints() {
    const snap = this.cameraSnap();
    const coordinates = [];
    const centers = [0, 0];
    for (let axis = 0; axis < 2; axis++) {
      const cell = Math.max(Math.abs(axis === 0 ? this.dx : this.dy), 1e-6);
      const size = axis === 0 ? this.w : this.h;
      const center = Math.round(this.lodOriginXZ[axis] / cell / snap) * snap;
      centers[axis] = center;
      const reach = size * this.repeatRadius;
      const priority = this.priorityWorldPoints.map((point) => point[axis] / cell);
      for (const point of this.priorityTexels) {
        const phase = axis === 0 ? point[0] - this.w * (1 - this.originPerX) : -(point[1] - this.h * (1 - this.originPerY));
        const first = Math.ceil((center - reach - phase) / size);
        const last = Math.floor((center + reach - phase) / size);
        for (let tile = first; tile <= last; tile++) priority.push(phase + tile * size);
      }
      coordinates.push(createStableLODAxis({
        center,
        size,
        radius: this.repeatRadius,
        fullResolution: this.fullResolutionCells,
        falloff: this.falloff,
        maxLOD: this.maxLOD,
        budget: this.gridRadius * 2 + 1,
        priority
      }));
    }
    this.snappedCenter = centers;
    this.axisCoordinates = coordinates;
    this.totalSegments = coordinates[0].length * (coordinates[1].length - 1) + coordinates[1].length - 2;
    this.axesDirty = true;
    return this;
  }
  /** Reuse one small R32F coordinate texture instead of allocating a full vertex buffer. */
  uploadAxes() {
    const gl = this.gl;
    if (!this.axisCoordinates.length) this.updatePriorityPoints();
    if (!this.axisTexture) throw new Error("LOD coordinate texture is not allocated");
    const width = Math.max(this.axisCoordinates[0].length, this.axisCoordinates[1].length);
    const resize = width !== this.axisTextureWidth;
    if (resize) this.axisPixels = new Float32Array(width * 2);
    this.axisPixels.fill(0);
    this.axisPixels.set(this.axisCoordinates[0], 0);
    this.axisPixels.set(this.axisCoordinates[1], width);
    if (resize) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, width, 2, 0, gl.RED, gl.FLOAT, this.axisPixels);
    else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, 2, gl.RED, gl.FLOAT, this.axisPixels);
    this.axisTextureWidth = width;
    this.axesDirty = false;
  }
  initUniforms() {
    super.initUniforms();
    return this.updatePriorityPoints();
  }
  draw(x = 0, y = 0, w = 1080, h = 720, camera) {
    this.use();
    const gl = this.gl;
    if (this.axisTextureUnit < 0) {
      this.axisTextureUnit = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) - 1;
      if (this.axisTextureUnit === parseTexUnitType(this.valsTexUnit)) this.axisTextureUnit--;
    }
    const previousUnit = gl.getParameter(gl.ACTIVE_TEXTURE);
    gl.activeTexture(gl.TEXTURE0 + this.axisTextureUnit);
    const previousTexture = gl.getParameter(gl.TEXTURE_BINDING_2D);
    const newTexture = !this.axisTexture;
    if (newTexture) this.axisTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.axisTexture);
    try {
      if (this.axesDirty) this.uploadAxes();
      if (newTexture) {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
      this.uInt("lodAxes").set(this.axisTextureUnit);
      this.uVec("lodAxisCounts", 2, false).set(this.axisCoordinates.map((axis) => axis.length));
      return super.draw(x, y, w, h, camera);
    } finally {
      gl.activeTexture(gl.TEXTURE0 + this.axisTextureUnit);
      gl.bindTexture(gl.TEXTURE_2D, previousTexture);
      gl.activeTexture(previousUnit);
    }
  }
};
function transpileMeshCallback(callback, parser) {
  const names = /* @__PURE__ */ new Set();
  for (const match of callback.matchAll(/\{\s*([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*(?:,\s*(?:float|int|uint|vec[2-4]|mat[2-4]))?\s*\}/g)) {
    names.add(match[1]);
  }
  const context = [...names].map((name) => `${JSON.stringify(name)}: ${parser.transpileExpr(name)}`).join(", ");
  return `__prepareMathFunction(${JSON.stringify(callback)}, {${context}})`;
}
function transpileCreateIdealMesh(line, declaredVars, parser) {
  const m = line.match(/^(?:([a-zA-Z_]\w*)\s*=\s*)?createIdealMesh\s+([\s\S]+)$/);
  if (!m) return null;
  const alias = m[1]?.trim();
  let rest = (m[2] || "").trim().replace(/;$/, "");
  const tokens = parser.splitByWhitespaceTopLevel(rest);
  if (!tokens.length) return null;
  const texToken = tokens[0];
  rest = rest.slice(rest.indexOf(texToken) + texToken.length).trim();
  let callbackRaw = rest;
  let chainRaw = "";
  const chainMatch = rest.match(/^(.*?)(\s*(?:\.[A-Za-z_]\w*\([^)]*\)\s*)+)$/);
  if (chainMatch) {
    callbackRaw = chainMatch[1].trim();
    chainRaw = chainMatch[2].trim();
  }
  const texExpr = parser.normalizeTexUnitToken(texToken);
  const targetName = alias ? alias : "__meshTexTmp";
  const out = [];
  if (alias && !declaredVars.has(alias)) {
    declaredVars.add(alias);
    out.push(`var ${alias};`);
  }
  out.push(`(()=>{`);
  out.push(`    // createIdealMesh${alias ? ` ${alias}` : ""}`);
  const createExpr = `lastUsedProgram?.createIdealTexture?.(${texExpr})`;
  if (alias) out.push(`    ${alias} = ${createExpr};`);
  else out.push(`    let ${targetName} = ${createExpr};`);
  out.push(`    if (${targetName}) {`);
  out.push(`        ${targetName}.lastPreparedFunc = ${JSON.stringify(callbackRaw)};`);
  const contextNames = parser.extractContextNamesFromCallback(callbackRaw).filter((name) => name !== "x" && name !== "y");
  if (contextNames.length) {
    out.push(`        ${targetName}.meshContext = {`);
    for (const name of contextNames) out.push(`            get ${name}(){ return (typeof ${name} !== "undefined") ? ${name} : (globalThis as any).${name}; },`);
    out.push(`        };`);
  }
  out.push(`    }`);
  if (chainRaw) {
    const chainCalls = chainRaw.match(/\.[A-Za-z_]\w*\([^)]*\)/g) || [];
    for (const call of chainCalls) {
      const cm = call.match(/^\.([A-Za-z_]\w*)\(([\s\S]*)\)$/);
      if (!cm) continue;
      const method = cm[1];
      const args = cm[2].trim();
      const transpiledArgs = args ? parser.transpileExpr(args) : "";
      out.push(`    ${targetName}?.${method}?.(${transpiledArgs});`);
    }
  }
  out.push(`})();`);
  return out;
}
function transpileCapsuleObject(line, declaredVars, parser) {
  const { leftAliases, rightAliases, core } = parser.extractAliasesAndCore(line);
  const kind = core.match(/^(MeshProgram|SolidMeshProgram|DynamicSolidMeshProgram|MeshFillerProgram|Axis3DGroup)(?:\s+|$)/)?.[1];
  if (!kind) return null;
  const names = [...parser.ensureAliasesForClass(leftAliases, kind, declaredVars), ...rightAliases];
  rightAliases.forEach((name) => declaredVars.add(name));
  if (!names.length) return null;
  const first = names[0];
  const paramsStr = core.slice(kind.length).trim();
  const split = parser.splitParamsAndChainTokens(paramsStr);
  const out = [];
  if (kind === "MeshProgram" || kind === "SolidMeshProgram" || kind === "DynamicSolidMeshProgram") {
    const params = /* @__PURE__ */ new Map();
    const positional = [];
    for (const token of split.params) {
      const match = token.match(/^([a-zA-Z_]\w*)=(.+)$/);
      if (match) params.set(match[1], parser.transpileExpr(match[2]));
      else positional.push(parser.transpileExpr(token));
    }
    const input = params.get("input") ?? positional[0] ?? "undefined";
    const size = positional[0] && params.has("input") ? positional[0] : positional[1] ?? "undefined";
    const dimensions = size.includes("x") ? parser.transpileSizeToken(size) : size.startsWith("[") ? size : parser.transpileExpr(size);
    const programClass = kind === "DynamicSolidMeshProgram" ? "DynamicSolidMeshRenderingProgram" : kind === "SolidMeshProgram" ? "SolidMeshRenderingProgram" : "MeshRenderingProgram";
    out.push(`var ${first} = new ${programClass}(gl, ${input}, (${dimensions})[0], (${dimensions})[1]).includeInWebManList();`);
    out.push(`lastUsedProgram = ${first};`);
  } else if (kind === "Axis3DGroup") {
    const params = /* @__PURE__ */ new Map();
    for (const token of split.params) {
      const match = token.match(/^([a-zA-Z_]\w*)=(.+)$/);
      if (match) params.set(match[1], parser.transpileExpr(match[2]));
    }
    out.push(`var ${first} = new Axis3DGroup(gl, ${params.get("axisLength") ?? "undefined"}, ${params.get("drawArrows") ?? "undefined"}, ${params.get("heights") ?? "undefined"}, ${params.get("radii") ?? "undefined"}, ${params.get("planes") ?? "undefined"}).includeInWebManList();`);
  } else {
    const texUnit = split.params[0] ? parser.normalizeTexUnitToken(split.params[0]) : "undefined";
    const body = split.params[1];
    let callback = body || "";
    if (callback.startsWith('"') && callback.endsWith('"') || callback.startsWith("'") && callback.endsWith("'")) callback = callback.slice(1, -1);
    callback = callback.replace(/\\(["'\\])/g, "$1");
    const contextNames = parser.extractContextNamesFromCallback(callback).filter((name) => name !== "x" && name !== "y");
    out.push(`var ${first} = new MeshFillerProgram(gl, ${texUnit}).includeInWebManList();`);
    if (body !== void 0) {
      if (contextNames.length) {
        const context = `__ctx_${first}`;
        out.push(`var ${context} = {`);
        for (const name of contextNames) out.push(`    get ${name}(){ return (typeof ${name} !== "undefined") ? ${name} : (globalThis as any).${name}; },`);
        out.push(`};`);
        out.push(`${first}.generateProgram(${body}, ${context}, globalThis as any);`);
      } else {
        out.push(`${first}.generateProgram(${body}, globalThis as any);`);
      }
      out.push(`await ${first}.loadProgram?.();`);
    } else {
      out.push(`await ${first}.loadFromTexture();`);
    }
  }
  for (const chain of split.chains) out.push(`${first}${chain};`);
  if (kind === "MeshFillerProgram") out.push(`lastFillerProgram = ${first};`);
  for (const alias of names.slice(1)) out.push(`var ${alias} = ${first};`);
  return out;
}
function buildHandlers(parser) {
  return {
    objects: {
      //@dnti-createsInternalTexture
      MeshProgram: (params, gl) => {
        const [width, height] = params.get(0) || [1024, 1024];
        const program = new MeshRenderingProgram(gl, params.get("input"), width, height).includeInWebManList();
        parser.lastUsedProgram = program;
        return program;
      },
      //@dnti-createsInternalTexture
      SolidMeshProgram: (params, gl) => {
        const [width, height] = params.get(0) || [1024, 1024];
        const program = new SolidMeshRenderingProgram(gl, params.get("input"), width, height).includeInWebManList();
        parser.lastUsedProgram = program;
        return program;
      },
      //@dnti-createsInternalTexture
      DynamicSolidMeshProgram: (params, gl) => {
        const [width, height] = params.get(0) || [1024, 1024];
        const program = new DynamicSolidMeshRenderingProgram(gl, params.get("input"), width, height).includeInWebManList();
        parser.lastUsedProgram = program;
        return program;
      },
      MeshFillerProgram: async (params, gl) => {
        const program = new MeshFillerProgram(gl, params.get(0)).includeInWebManList();
        if (params.get(1)) {
          program.generateProgram(params.get(1), parser.ctx.vars, parser.GlobalContext);
          await program.loadProgram();
        } else {
          await program.loadFromTexture(parser.ctx.vars, parser.GlobalContext);
        }
        if (!parser.lastFillerProgram) parser.lastFillerProgram = program;
        return program;
      },
      Axis3DGroup: (params, gl) => new Axis3DGroup(
        gl,
        params.get("axisLength"),
        params.get("drawArrows"),
        params.get("heights"),
        params.get("radii"),
        params.get("planes")
      ).includeInWebManList()
    },
    functions: {
      createIdealMesh: (params) => {
        const callback = [...params.entries()].filter(([key]) => typeof key === "number" && key > 0).sort(([a], [b]) => Number(a) - Number(b)).map(([, value]) => value).join(" ").trim().replace(/;$/, "");
        const program = parser.lastUsedProgram;
        if (!program) return;
        const texture = program.createIdealTexture(params.get(0));
        const unit = String(params.get(0)).match(/\d+/)?.[0] || "";
        texture.lastPreparedFunc = callback;
        parser.ctx.vars.set(`texture${unit}`, texture);
        return texture;
      },
      fillMeshTexture: (params) => {
        const texture = parser.getVar(params.get(0));
        const program = parser.lastUsedProgram;
        if (!texture || !program) return;
        const callback = [...params.entries()].filter(([key]) => typeof key === "number" && key > 0).sort(([a], [b]) => Number(a) - Number(b)).map(([, value]) => value).join(" ").trim().replace(/;$/, "");
        if (texture.lastPreparedFunc !== callback) {
          texture.func = parser.prepareMathFunction(callback);
          texture.lastPreparedFunc = callback;
        }
        return program.fillMeshTexture(texture, texture.func);
      }
    },
    transpile: [(line, declaredVars) => {
      const object = transpileCapsuleObject(line, declaredVars, parser);
      if (object) return object;
      if (/^(?:[A-Za-z_]\w*\s*=\s*)?createIdealMesh\s+/.test(line)) {
        return transpileCreateIdealMesh(line, declaredVars, parser);
      }
      const match = /^fillMeshTexture\s+(\S+)\s+([\s\S]+)$/.exec(line);
      if (!match) return null;
      const texture = parser.transpileExpr(match[1]);
      const callback = match[2].trim().replace(/;$/, "");
      return [`lastUsedProgram?.fillMeshTexture?.(${texture}, ${transpileMeshCallback(callback, parser)});`];
    }]
  };
}
var AxisLinesProgram = class extends WebProgram {
  constructor(gl, axisLengths = new Vector3D2(1, 1, 1)) {
    super(gl, "", "");
    this.axisLengths = axisLengths;
  }
  async loadProgram() {
    [this.program, this.vert, this.frag] = await loadShadersFromString(
      this.gl,
      `#version 300 es
            precision highp float;

            const vec3 AXIS_COLORS[3] = vec3[3](
                vec3(1.0, 0.0, 0.0),  // X
                vec3(0.0, 1.0, 0.0),  // Y
                vec3(0.0, 0.0, 1.0)   // Z
            );

            uniform vec3 axisLengths;
            uniform mat4 u_viewMatrix;
            uniform mat4 u_projectionMatrix;
            out vec3 vColor;

            void main() {
                int axis = gl_VertexID / 2;
                bool start = (gl_VertexID % 2) == 0;

                vec3 pos = vec3(0.0);
                if (!start) {
                    if (axis == 0) pos.x = axisLengths.x;
                    else if (axis == 1) pos.y = axisLengths.y;
                    else pos.z = axisLengths.z;
                }

                gl_Position = u_projectionMatrix * u_viewMatrix * vec4(pos, 1.0);
                vColor = AXIS_COLORS[axis];
            }`,
      `#version 300 es
            precision highp float;
            in vec3 vColor;
            out vec4 outColor;
            void main() { outColor = vec4(vColor, 1.0); }`
    );
    return this;
  }
  initUniforms() {
    this.uVec("axisLengths", 3).set(this.axisLengths);
    return this;
  }
  setAxisLengths(x, y, z) {
    this.axisLengths = new Vector3D2(x, y, z);
    this.uVec("axisLengths", 3).set(this.axisLengths);
    return this;
  }
  draw(camera) {
    if (camera) camera.calculateMatrices().setUniformsProgram(this);
    this.drawArrays("LINES", 0, 6);
    return this;
  }
};
var AxisConesProgram = class extends WebProgram {
  constructor(gl, arrowHeights = new Vector3D2(0.1, 0.1, 0.1), arrowRadii = new Vector3D2(0.03, 0.03, 0.03), axisLengths = new Vector3D2(1, 1, 1)) {
    super(gl, "", "");
    this.arrowHeights = arrowHeights;
    this.arrowRadii = arrowRadii;
    this.axisLengths = axisLengths;
  }
  async loadProgram() {
    [this.program, this.vert, this.frag] = await loadShadersFromString(
      this.gl,
      // VS
      `#version 300 es
            precision highp float;
            layout(location=0) in vec3 aPos;
            layout(location=1) in vec3 aColor;

            uniform mat4 u_viewMatrix;
            uniform mat4 u_projectionMatrix;
            out vec3 vColor;

            void main(){
                gl_Position = u_projectionMatrix * u_viewMatrix * vec4(aPos,1.0);
                vColor = aColor;
            }`,
      // FS
      `#version 300 es
            precision highp float;
            in vec3 vColor;
            out vec4 outColor;
            void main(){ outColor = vec4(vColor, 1.0); }`
    );
    return this;
  }
  /** Crea un simple VAO de conos para las puntas */
  initVAO() {
    const steps = 16;
    const vertices = [];
    const colors = [];
    const addCone = (dir, length, height, radius, color) => {
      for (let i = 0; i < steps; i++) {
        const a1 = i / steps * Math.PI * 2;
        const a2 = (i + 1) / steps * Math.PI * 2;
        const base1 = new Vector3D2(
          dir.x * length + radius * Math.cos(a1),
          dir.y * length + radius * Math.sin(a1),
          dir.z * length
        );
        const base2 = new Vector3D2(
          dir.x * length + radius * Math.cos(a2),
          dir.y * length + radius * Math.sin(a2),
          dir.z * length
        );
        const tip = new Vector3D2(dir.x * (length + height), dir.y * (length + height), dir.z * (length + height));
        vertices.push(
          base1.x,
          base1.y,
          base1.z,
          base2.x,
          base2.y,
          base2.z,
          tip.x,
          tip.y,
          tip.z
        );
        colors.push(...color, ...color, ...color);
      }
    };
    addCone(new Vector3D2(1, 0, 0), this.axisLengths.x, this.arrowHeights.x, this.arrowRadii.x, [1, 0, 0]);
    addCone(new Vector3D2(0, 1, 0), this.axisLengths.y, this.arrowHeights.y, this.arrowRadii.y, [0, 1, 0]);
    addCone(new Vector3D2(0, 0, 1), this.axisLengths.z, this.arrowHeights.z, this.arrowRadii.z, [0, 0, 1]);
    let vao = this.createVAO().bind();
    vao.attribute("aPos", vertices, 3);
    vao.attribute("aColor", colors, 3);
    return vao;
  }
  initUniforms() {
    this.uVec("axisLengths", 3).set(this.axisLengths);
    this.uVec("arrowHeights", 3).set(this.arrowHeights);
    this.uVec("arrowRadii", 3).set(this.arrowRadii);
    return this;
  }
  draw(camera) {
    if (camera) camera.calculateMatrices().setUniformsProgram(this);
    this.bindVAO();
    this.drawArrays("TRIANGLES", 0, 3 * 16 * 3);
    return this;
  }
};
var AxisGridProgram = class extends WebProgram {
  // tamaño del lado del cuadrado (calculado automáticamente)
  constructor(gl, planes = ["XY"], axisLengths = new Vector3D2(1, 1, 1), divisions = 10) {
    super(gl, "", "");
    this.planes = planes;
    this.axisLengths = axisLengths;
    this.vertexCount = 0;
    this.divisions = 10;
    // nº de divisiones por eje
    this.cellSize = 0.1;
    this.setDivisions(divisions);
  }
  async loadProgram() {
    [this.program, this.vert, this.frag] = await loadShadersFromString(
      this.gl,
      `#version 300 es
            precision highp float;
            layout(location=0) in vec3 aPos;
            uniform mat4 u_viewMatrix;
            uniform mat4 u_projectionMatrix;
            out vec3 vColor;
            void main(){
                gl_Position = u_projectionMatrix * u_viewMatrix * vec4(aPos,1.0);
                vColor = vec3(0.3);
            }`,
      `#version 300 es
            precision highp float;
            in vec3 vColor;
            out vec4 outColor;
            void main(){ outColor = vec4(vColor,1.0); }`
    );
    return this;
  }
  /** Inicializa uniforms comunes (axis lengths, matrices, etc.) */
  initUniforms(axisLengths) {
    if (axisLengths) this.axisLengths = axisLengths;
    else if (!this.axisLengths) this.axisLengths = new Vector3D2(1, 1, 1);
    return this;
  }
  /** Genera el VAO de la cuadrícula en función de cellSize o divisions */
  initVAO() {
    const vertices = [];
    for (const plane of this.planes) this.addGrid(plane, vertices);
    this.vertexCount = vertices.length / 3;
    if (!this.VAO) this.createVAO();
    this.VAO.bind().attribute("aPos", vertices, 3);
    return this;
  }
  addGrid(plane, vertices) {
    const sizeX = this.axisLengths?.x ?? 1;
    const sizeY = this.axisLengths?.y ?? 1;
    const sizeZ = this.axisLengths?.z ?? 1;
    const stepX = sizeX / this.divisions;
    const stepY = sizeY / this.divisions;
    const stepZ = sizeZ / this.divisions;
    if (plane === "XY") {
      for (let i = 0; i <= this.divisions; i++) {
        const x = i * stepX;
        vertices.push(x, 0, 0, x, sizeY, 0);
      }
      for (let i = 0; i <= this.divisions; i++) {
        const y = i * stepY;
        vertices.push(0, y, 0, sizeX, y, 0);
      }
    } else if (plane === "XZ") {
      for (let i = 0; i <= this.divisions; i++) {
        const x = i * stepX;
        vertices.push(x, 0, 0, x, 0, sizeZ);
      }
      for (let i = 0; i <= this.divisions; i++) {
        const z = i * stepZ;
        vertices.push(0, 0, z, sizeX, 0, z);
      }
    } else if (plane === "YZ") {
      for (let i = 0; i <= this.divisions; i++) {
        const y = i * stepY;
        vertices.push(0, y, 0, 0, y, sizeZ);
      }
      for (let i = 0; i <= this.divisions; i++) {
        const z = i * stepZ;
        vertices.push(0, 0, z, 0, sizeY, z);
      }
    }
    return this;
  }
  draw(camera) {
    if (camera) camera.calculateMatrices().setUniformsProgram(this);
    this.bindVAO();
    if (this.vertexCount)
      this.drawArrays("LINES", 0, this.vertexCount);
    return this;
  }
  // ----------------------------
  // 🔧 Nuevas funciones añadidas
  // ----------------------------
  /** Fija el número de divisiones (por eje) y calcula automáticamente el tamaño de cada celda */
  setDivisions(divisions) {
    this.divisions = Math.max(1, divisions);
    const avgAxis = (this.axisLengths.x + this.axisLengths.y + this.axisLengths.z) / 3;
    this.cellSize = avgAxis / this.divisions;
    return this;
  }
  /** Fija el tamaño del lado de las celdas y calcula el nº de divisiones */
  setCellSize(size) {
    this.cellSize = Math.max(1e-3, size);
    const avgAxis = (this.axisLengths.x + this.axisLengths.y + this.axisLengths.z) / 3;
    this.divisions = Math.floor(avgAxis / this.cellSize);
    return this;
  }
};
var Axis3DGroup = class {
  constructor(gl, axisLengths = new Vector3D2(1, 1, 1), drawArrows = false, arrowHeights = new Vector3D2(0.1, 0.1, 0.1), arrowRadii = new Vector3D2(0.03, 0.03, 0.03), planes = []) {
    this.gl = gl;
    this.axisLengths = axisLengths;
    this.drawArrows = drawArrows;
    this.arrowHeights = arrowHeights;
    this.arrowRadii = arrowRadii;
    this.planes = planes;
    this.gridDivisions = 10;
    this.lines = new AxisLinesProgram(gl, axisLengths);
    if (drawArrows) this.cones = new AxisConesProgram(gl, this.arrowHeights, this.arrowRadii, axisLengths);
    if (planes && planes.length > 0) this.grid = new AxisGridProgram(gl, planes, this.axisLengths);
  }
  /**
   * Inicializa uniforms y crea VAOs necesarios para cada subprograma.
   * Llamar a esta función después de loadAll() y antes del primer draw().
   */
  initUniforms() {
    this.lines.use();
    this.lines.initUniforms?.();
    this.lines.setAxisLengths(this.axisLengths.x, this.axisLengths.y, this.axisLengths.z);
    if (this.cones) {
      this.cones.axisLengths = this.axisLengths;
      this.cones.arrowHeights = this.arrowHeights;
      this.cones.arrowRadii = this.arrowRadii;
      this.cones.use();
      this.cones.initUniforms();
      this.cones.initVAO();
    }
    if (this.grid) {
      this.grid.use();
      this.grid.planes = this.planes;
      this.grid.axisLengths = this.axisLengths;
      this.grid.setDivisions(this.gridDivisions);
      this.grid.initVAO();
      this.grid.initUniforms();
    }
    return this;
  }
  /** Dibuja los tres elementos (usa VAOs creados en initUniforms) */
  draw(camera) {
    if (this.lines) {
      this.lines.use();
      this.lines.uVec("axisLengths", 3).set([this.axisLengths.x, this.axisLengths.y, this.axisLengths.z]);
      this.lines.draw(camera);
    }
    if (this.grid) {
      this.grid.use();
      if (!this.grid.VAO) this.grid.initVAO();
      this.grid.draw(camera);
    }
    if (this.cones) {
      this.cones.use();
      this.cones.axisLengths = this.axisLengths;
      this.cones.arrowHeights = this.arrowHeights;
      this.cones.arrowRadii = this.arrowRadii;
      if (!this.cones.VAO) this.cones.initVAO();
      this.cones.draw(camera);
    }
    return this;
  }
  /** helpers para actualizar parámetros en caliente */
  setAxisLengths(x, y, z) {
    this.axisLengths = new Vector3D2(x, y, z);
    this.lines.setAxisLengths(x, y, z);
    if (this.cones) this.cones.axisLengths = this.axisLengths;
    if (this.grid)
      this.grid.axisLengths = this.axisLengths;
    return this;
  }
  setArrowParams(heights, radii) {
    this.arrowHeights = heights;
    this.arrowRadii = radii;
    if (this.cones) {
      this.cones.arrowHeights = heights;
      this.cones.arrowRadii = radii;
      this.cones.initVAO();
    }
    return this;
  }
  setPlanes(planes) {
    this.planes = planes;
    if (this.grid) {
      this.grid.planes = planes;
      this.grid.initVAO();
    } else {
      this.grid = new AxisGridProgram(this.gl, planes, this.axisLengths);
    }
    return this;
  }
  /** Fija el número de divisiones (por eje) y calcula automáticamente el tamaño de cada celda */
  setDivisions(divisions) {
    this.gridDivisions = divisions;
    if (this.grid)
      this.grid.setDivisions(divisions);
    return this;
  }
  /** Fija el tamaño del lado de las celdas y calcula el nº de divisiones */
  setCellSize(size) {
    if (this.grid)
      this.grid.setCellSize(size);
    return this;
  }
  includeInWebManList() {
    if (this.lines)
      this.lines.includeInWebManList();
    if (this.grid)
      this.grid.includeInWebManList();
    if (this.cones)
      this.cones.includeInWebManList();
    return this;
  }
  async loadProgram() {
    if (this.lines)
      await this.lines.loadProgram();
    if (this.grid)
      await this.grid.loadProgram();
    if (this.cones)
      await this.cones.loadProgram();
    return this;
  }
  use() {
    return this;
  }
};
var MeshFillerProgram = class extends WebProgram {
  constructor(gl, valsTexUnit = "TexUnit20", w = 1024, h = 1024, callBackString, varsContext = {}) {
    super(gl, "", "");
    this.valsTexUnit = valsTexUnit;
    this.w = w;
    this.h = h;
    // Cambiamos la estructura para almacenar el objeto uniform devuelto por tus funciones
    this.uniformsToUpdate = [];
    if (callBackString)
      this.generateProgram(callBackString, varsContext);
    const ext = gl.getExtension("EXT_color_buffer_float");
    if (!ext) {
      console.error("Este navegador/GPU no permite renderizar en RFloat.");
    }
  }
  /** Reuses the function attached by createIdealMesh to the texture on this unit. */
  async loadFromTexture(...varsContexts) {
    const texture = this.getTextureByUnit(parseTexUnitType(this.valsTexUnit));
    if (!texture?.lastPreparedFunc) {
      throw new Error(`MeshFillerProgram ${this.valsTexUnit} needs a function or a preceding createIdealMesh on the same TexUnit`);
    }
    if (/\b(?:switch|try|catch|throw|class|function|new)\b/.test(texture.lastPreparedFunc)) {
      throw new Error("MeshFillerProgram cannot translate this callback to GLSL; use numeric expressions, if, for, or while");
    }
    this.generateProgram(texture.lastPreparedFunc, globalThis, ...varsContexts, texture.meshContext ?? {});
    await this.loadProgram();
    return this;
  }
  async loadProgram(vs = this.vertPath, fs = this.fragPath) {
    [this.program, this.vert, this.frag] = await loadShadersFromString(this.gl, vs, fs);
    this.use();
    this.uniformsToUpdate.forEach((u) => {
      u.setterObj = this.uFloat(u.name);
    });
    return this;
  }
  /**
   * Se ejecuta en cada frame del loop de renderizado (tick).
   * Obtiene los valores actuales del contexto y los sube a la GPU.
   */
  tick() {
    if (!this.program) return this;
    this.use();
    this.uniformsToUpdate.forEach((u) => {
      const currentVal = u.getter();
      if (u.setterObj && typeof u.setterObj.set === "function") {
        u.setterObj.set(currentVal);
      }
    });
    return this;
  }
  /**
   * 
   * @param callbackString (x,y) => { cos(-(y/100-({u_time||0, float}*3))) }
   * @param varsContext DetailedParser.ctx.vars, DetailedParser.GlobalContext
   */
  generateProgram(callbackString, ...varsContexts) {
    this.uniformsToUpdate = [];
    let uniformDecls = "";
    const arrowMatch = callbackString.match(/=>\s*([\s\S]*)$/);
    let body = arrowMatch ? arrowMatch[1].trim() : callbackString;
    if (body.startsWith("{") && body.endsWith("}")) {
      body = body.substring(1, body.length - 1).trim();
    }
    let glslBody = body.replace(/{([^{}]+)}/g, (whole, content) => {
      if (/[;{}]/.test(content) || /\b(?:return|let|const|var|if|else|for|while|switch|throw)\b/.test(content)) return whole;
      let path = content;
      let glslType = "float";
      const lastComma = content.lastIndexOf(",");
      if (lastComma !== -1) {
        const possibleType = content.substring(lastComma + 1).trim();
        if (/^(float|int|vec[2-4]|mat[2-4]|uint)$/.test(possibleType)) {
          path = content.substring(0, lastComma).trim();
          glslType = possibleType;
        }
      }
      const safeName = "u_ctx_" + path.replace(/[^a-zA-Z0-9]/g, "_").replace(/__/g, "_").replace(/^_|_$/g, "");
      if (!uniformDecls.includes(safeName)) {
        uniformDecls += `uniform ${glslType} ${safeName};
`;
        this.uniformsToUpdate.push({
          name: safeName,
          setterObj: null,
          getter: () => {
            try {
              const scope = new Proxy({}, {
                has(target, prop) {
                  if (typeof prop === "symbol") return false;
                  return varsContexts.some(
                    (ctx) => ctx instanceof Map ? ctx.has(prop) : prop in ctx
                  );
                },
                get(target, prop) {
                  if (prop === Symbol.unscopables) return void 0;
                  for (let i = varsContexts.length - 1; i >= 0; i--) {
                    const ctx = varsContexts[i];
                    if (ctx instanceof Map) {
                      if (ctx.has(prop)) return ctx.get(prop);
                    } else {
                      if (prop in ctx) return ctx[prop];
                    }
                  }
                  return void 0;
                }
              });
              const evalFunc = new Function("scope", `with(scope) { return ${path}; }`);
              let res = evalFunc(scope);
              return res;
            } catch (e) {
              return 0;
            }
          }
        });
      }
      return safeName;
    });
    const transpileMath = (str) => {
      str = str.replace(/Math\./g, "");
      str = str.replace(/(?<![\w\.])(\d+)(?![\w\.])/g, "$1.0");
      while (str.includes("**")) {
        let opIdx = str.indexOf("**");
        let left = opIdx - 1, base = "";
        if (str[left] === ")") {
          let count = 0, i = left;
          for (; i >= 0; i--) {
            if (str[i] === ")") count++;
            if (str[i] === "(") count--;
            if (count === 0) {
              i--;
              break;
            }
          }
          base = str.substring(i + 1, left + 1);
        } else {
          let match = str.substring(0, opIdx).match(/([\w\.\$]+)$/);
          base = match ? match[1] : "";
        }
        let right = opIdx + 2, exponent = "";
        if (str[right] === "(") {
          let count = 0, i = right;
          for (; i < str.length; i++) {
            if (str[i] === "(") count++;
            if (str[i] === ")") count--;
            if (count === 0) break;
          }
          exponent = str.substring(right, i + 1);
        } else {
          let match = str.substring(right).match(/^([\w\.\$]+)/);
          exponent = match ? match[1] : "";
        }
        str = str.replace(base + "**" + exponent, `pow(${base}, ${exponent})`);
      }
      return str;
    };
    glslBody = transpileMath(glslBody);
    glslBody = glslBody.replace(/\b(?:let|const|var)\s+([A-Za-z_]\w*)\s*=/g, "float $1 =").replace(/===/g, "==").replace(/!==/g, "!=");
    if (/\b(?:return|if|for|while|float)\b/.test(glslBody)) {
      glslBody = glslBody.replace(/\breturn\s+([^;]+);?/g, "{ outRed = $1; return; }");
    } else {
      glslBody = `outRed = ${glslBody.replace(/;$/, "")};`;
    }
    this.vertPath = `#version 300 es
            const vec2 quad[6] = vec2[](
                vec2(-1,-1), vec2(1,-1), vec2(-1,1),
                vec2(-1,1), vec2(1,-1), vec2(1,1)
            );
            void main() { gl_Position = vec4(quad[gl_VertexID], 0.0, 1.0); }`;
    this.fragPath = `#version 300 es
            precision highp float;
            ${uniformDecls}
            layout(location = 0) out float outRed; 
            void main() {
                float x = gl_FragCoord.x;
                float y = gl_FragCoord.y;
                outRed = 0.0;
                ${glslBody}
            }`;
    return this;
  }
  draw() {
    if (!this.program) return this;
    const gl = this.gl;
    this.use();
    const tex = this.getTextureByUnit(parseTexUnitType(this.valsTexUnit));
    if (!tex) return this;
    const tw = tex.w ?? this.w;
    const th = tex.h ?? this.h;
    let fbo = this.cFrameBuffer().bind([0]);
    fbo.bindColorBuffer(tex, "ColAtch0");
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      console.error("FBO status:", status, "tex:", tex, "texWH:", tw, th, "progWH:", this.w, this.h);
      this.unbindFBO();
      return this;
    }
    gl.viewport(0, 0, this.w, this.h);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    this.unbindFBO();
    return this;
  }
};
var id = "MeshCapsule";
function detectUse6(source) {
  return /\b(?:MeshProgram|SolidMeshProgram|DynamicSolidMeshProgram|MeshFillerProgram|Axis3DGroup|createIdealMesh|fillMeshTexture)\b/.test(source) ? true : "Toggled";
}
function register(parser) {
  return { id, ...buildHandlers(parser) };
}

// src/dependencies/Code/Game3D/Game3D.js
var Camera3D = class {
  constructor(position = new Vector3D(0, 0, 10), fov = 90, aspectRatio = 1080 / 720, near = 1e-3, far = 1e4, walkspeed = 10) {
    this.position = position;
    this.fov = fov;
    this.aspectRatio = aspectRatio;
    this.near = near;
    this.far = far;
    this.walkspeed = walkspeed;
    this.viewMatrix = Matrix4D.Identity;
    this.projectionMatrix = Matrix4D.Identity;
    this.direction = new Vector3D(0, 0, -1);
    this.UP = new Vector3D(0, 1, 0);
    this.followPosition = new Vector3D(0, 0, 1);
    this.following = false;
    this.getFollowPos = () => Vector3D.Zero;
    this.lastMousePos = { x: 0, y: 0 };
    this.invertX = false;
    this.invertY = false;
    this.invertXwhenFollowing = false;
    this.invertYwhenFollowing = true;
    this.keys = {
      "a": "a",
      "w": "w",
      "s": "s",
      "d": "d",
      "q": "q",
      "e": "e",
      "left": "left",
      "right": "right",
      "up": "up",
      "down": "down",
      "shift": "shift",
      "r": "r",
      rotMouse: true
    };
    this.uniforms = [];
  }
  setPos(pos) {
    this.position._ = pos;
    return this;
  }
  setFollowPos(pos) {
    this.followPosition._ = pos;
    return this;
  }
  calculateMatrices() {
    this.viewMatrix = Matrix4D.createLookAtMatrixFromDirection(this.position, this.direction, this.UP);
    this.projectionMatrix = Matrix4D.createProjectionMatrix(this.fov, this.aspectRatio, this.near, this.far);
    return this;
  }
  tick(dt, keypress2, mousepos2, mouseclick2) {
    let dmousex = mousepos2.x - this.lastMousePos.x;
    let dmousey = mousepos2.y - this.lastMousePos.y;
    let dmov = 6.5;
    let noMouse = false;
    if (this.right(keypress2))
      noMouse = true, dmousex = dmov;
    if (this.left(keypress2))
      noMouse = true, dmousex = -dmov;
    if (this.up(keypress2))
      noMouse = true, dmousey = -dmov;
    if (this.down(keypress2))
      noMouse = true, dmousey = dmov;
    if (this.r(keypress2))
      noMouse = true;
    dmousex *= this.fov / 60;
    dmousey *= this.fov / 60;
    if (!this.keys.rotMouse) {
      dmousex = 0;
      dmousey = 0;
    }
    if ((mouseclick2[0] || noMouse) && Math.abs(dmousex) < 100 && Math.abs(dmousey) < 100) {
      let invertY = !!this.invertX ? -1 : 1;
      let invertX = !!this.invertY ? -1 : 1;
      if (this.following) {
        if (this.invertXwhenFollowing !== void 0)
          invertX = !!this.invertXwhenFollowing ? -1 : 1;
        if (this.invertYwhenFollowing !== void 0)
          invertY = !!this.invertYwhenFollowing ? -1 : 1;
      }
      this.direction = Quaternion.rotateVector(this.direction, this.UP, -dmousex / 1e3 * Math.PI * 1.2 * invertX);
      this.direction = Quaternion.rotateVector(this.direction, this.UP.cross(this.direction), dmousey / 1e3 * Math.PI * 1.2 * invertY);
      this.UP = Quaternion.rotateVector(this.UP, this.UP.cross(this.direction), dmousey / 1e3 * Math.PI * 1.2 * invertY);
      if (this.r(keypress2)) {
        let rotdir = Math.PI * 0.7 * (this.shift(keypress2) ? -1 : 1) / 100;
        this.UP = Quaternion.rotateVector(this.UP, this.direction, rotdir);
      }
      if (this.following) {
        this.followPosition = Quaternion.rotateVector(this.followPosition, this.UP, -dmousex / 1e3 * Math.PI * 1.2 * invertX);
        this.followPosition = Quaternion.rotateVector(this.followPosition, this.UP.cross(this.direction), dmousey / 1e3 * Math.PI * 1.2 * invertY);
      }
    }
    if (this.following) {
      let centerVector = this.getFollowPos();
      this.followPosition = this.followPosition.add(this.direction.cross(this.UP).scalar(this.Hor(keypress2) * this.walkspeed * dt)).add(this.UP.scalar(this.Depth(keypress2) * this.walkspeed * dt)).add(this.direction.scalar(-this.Ver(keypress2) * this.walkspeed * dt));
      this.position = centerVector.add(this.followPosition);
    } else {
      this.position = this.position.add(this.direction.cross(this.UP).scalar(this.Hor(keypress2) * this.walkspeed * dt)).add(this.UP.scalar(this.Depth(keypress2) * this.walkspeed * dt)).add(this.direction.scalar(-this.Ver(keypress2) * this.walkspeed * dt));
    }
    this.lastMousePos = Object.assign({}, mousepos2);
  }
  Hor(keypress2) {
    return keypress2[this.keys["a"]] ? -1 : keypress2[this.keys["d"]] ? 1 : 0;
  }
  Ver(keypress2) {
    return keypress2[this.keys["w"]] ? -1 : keypress2[this.keys["s"]] ? 1 : 0;
  }
  Depth(keypress2) {
    return keypress2[this.keys["q"]] ? -1 : keypress2[this.keys["e"]] ? 1 : 0;
  }
  right(keypress2) {
    return keypress2[this.keys["right"]];
  }
  left(keypress2) {
    return keypress2[this.keys["left"]];
  }
  down(keypress2) {
    return keypress2[this.keys["down"]];
  }
  up(keypress2) {
    return keypress2[this.keys["up"]];
  }
  shift(keypress2) {
    return keypress2[this.keys["shift"]];
  }
  r(keypress2) {
    return keypress2[this.keys["r"]];
  }
  setMoveControlsAt(key = "unbind") {
    if (key == "s") {
      this.keys["a"] = "a";
      this.keys["w"] = "w";
      this.keys["s"] = "s";
      this.keys["d"] = "d";
      this.keys["r"] = "r";
      this.keys["q"] = "q";
      this.keys["e"] = "e";
    }
    if (key == "g") {
      this.keys["a"] = "f";
      this.keys["w"] = "t";
      this.keys["s"] = "g";
      this.keys["d"] = "h";
      this.keys["r"] = "u";
      this.keys["q"] = "r";
      this.keys["e"] = "y";
    }
    if (key == "k") {
      this.keys["a"] = "j";
      this.keys["w"] = "i";
      this.keys["s"] = "k";
      this.keys["d"] = "l";
      this.keys["r"] = "p";
      this.keys["q"] = "u";
      this.keys["e"] = "o";
    }
    if (key == "unbind") {
      this.keys["a"] = "none";
      this.keys["w"] = "none";
      this.keys["s"] = "none";
      this.keys["d"] = "none";
      this.keys["r"] = "none";
      this.keys["q"] = "none";
      this.keys["e"] = "none";
    }
    return this;
  }
  bindRKey(key = "none") {
    this.keys["r"] = key;
    return this;
  }
  setCamControlsAt(key = "unbind") {
    if (key == "down") {
      this.keys["right"] = "right";
      this.keys["left"] = "left";
      this.keys["down"] = "down";
      this.keys["up"] = "up";
    }
    if (key == "g") {
      this.keys["right"] = "f";
      this.keys["left"] = "t";
      this.keys["down"] = "g";
      this.keys["up"] = "h";
    }
    if (key == "k") {
      this.keys["right"] = "j";
      this.keys["left"] = "i";
      this.keys["down"] = "k";
      this.keys["up"] = "l";
    }
    if (key == "unbind") {
      this.keys["right"] = "none";
      this.keys["left"] = "none";
      this.keys["down"] = "none";
      this.keys["up"] = "none";
    }
    return this;
  }
  setMouseControls(key = "unbind") {
    if (key == "mouse") {
      this.keys.rotMouse = true;
    }
    if (key == "unbind") {
      this.keys.rotMouse = false;
    }
  }
  setUniforms(u_viewMatrix, u_projectionMatrix, u_cameraPosition) {
    var _a2, _b2, _c2;
    (_a2 = u_viewMatrix === null || u_viewMatrix === void 0 ? void 0 : u_viewMatrix.set) === null || _a2 === void 0 ? void 0 : _a2.call(u_viewMatrix, this.viewMatrix);
    (_b2 = u_projectionMatrix === null || u_projectionMatrix === void 0 ? void 0 : u_projectionMatrix.set) === null || _b2 === void 0 ? void 0 : _b2.call(u_projectionMatrix, this.projectionMatrix);
    (_c2 = u_cameraPosition === null || u_cameraPosition === void 0 ? void 0 : u_cameraPosition.set) === null || _c2 === void 0 ? void 0 : _c2.call(u_cameraPosition, this.position);
  }
  setUniformsProgram(program) {
    if (!this.uniforms[program.ID]) {
      this.uniforms[program.ID] = [program.uMat4("u_viewMatrix"), program.uMat4("u_projectionMatrix"), program.uVec("cameraPos", 3)];
    }
    this.setUniforms(...this.uniforms[program.ID]);
  }
};

// src/dependencies/Code/WebGL/parser/webglParser.ts
var DetailedParser = class _DetailedParser {
  static {
    // Runtime features require an explicit entry here; registry entries are build-discovered.
    this.runtimeFeatures = [
      { id: "backup", detectUse, load: async () => (await Promise.resolve().then(() => (init_BackupRuntime(), BackupRuntime_exports))).runtimeFeature },
      { id: "runtimeLet", detectUse: detectUse2, load: async () => (await Promise.resolve().then(() => (init_RuntimeLetSource(), RuntimeLetSource_exports))).runtimeFeature },
      { id: "shaderFilters", detectUse: detectUse3, load: async () => (await Promise.resolve().then(() => (init_ShaderFilterSet(), ShaderFilterSet_exports))).runtimeFeature },
      { id: "compute", detectUse: detectUse5, load: async () => (await Promise.resolve().then(() => (init_ComputeRuntime(), ComputeRuntime_exports))).runtimeFeature },
      { id: "html", detectUse: detectUse4, load: async () => (await Promise.resolve().then(() => (init_HtmlControls(), HtmlControls_exports))).runtimeFeature }
    ];
  }
  static {
    this.DRAW_BLOCK_MODES = {
      drawPoints: "POINTS",
      drawLineStrip: "LINE_STRIP",
      drawLineLoop: "LINE_LOOP",
      drawLines: "LINES",
      drawTriangleStrip: "TRIANGLE_STRIP",
      drawTriangleFan: "TRIANGLE_FAN",
      drawTriangles: "TRIANGLES"
    };
  }
  static {
    this.GLSL_TYPE_HINTS = /* @__PURE__ */ new Set([
      "float",
      "int",
      "uint",
      "vec2",
      "vec3",
      "vec4",
      "mat2",
      "mat3",
      "mat4"
    ]);
  }
  static {
    this.RESERVED_CONTEXT_NAMES = /* @__PURE__ */ new Set([
      "Math",
      "sin",
      "cos",
      "tan",
      "exp",
      "floor",
      "ceil",
      "min",
      "max",
      "round",
      "random",
      "abs",
      "pow",
      "sqrt",
      "atan2",
      "log",
      "PI",
      "true",
      "false",
      "null",
      "undefined",
      "float",
      "int",
      "uint",
      "vec2",
      "vec3",
      "vec4",
      "mat2",
      "mat3",
      "mat4"
    ]);
  }
  static {
    this.shaderFilters = [];
  }
  static {
    this.transpileShaderFilters = [];
  }
  static {
    this.transpileTexAliasToUniform = /* @__PURE__ */ new Map();
  }
  static {
    this.transpileTexAliasToTextureVar = /* @__PURE__ */ new Map();
  }
  static {
    this.transpileTexDeclaredNames = /* @__PURE__ */ new Set();
  }
  static {
    this.transpileProgramOutAliases = /* @__PURE__ */ new Map();
  }
  static {
    this.transpileTemplateBlocks = /* @__PURE__ */ new Map();
  }
  static {
    this.temporaryRebindSerial = 0;
  }
  static {
    this.transpileFunctionBlocks = /* @__PURE__ */ new Map();
  }
  static {
    this.transpileLastUsedProgramExpr = "lastUsedProgram";
  }
  static extractRootIdentifiersFromExpr(expr) {
    const out = [];
    const re = /(?<![\w$.])([A-Za-z_$]\w*)/g;
    let m;
    while ((m = re.exec(expr)) !== null) out.push(m[1]);
    return [...new Set(out)];
  }
  static extractContextNamesFromCallback(callbackString) {
    const names = /* @__PURE__ */ new Set();
    const callbackBody = (callbackString || "").replace(/=>\s*\{([\s\S]*)\}\s*$/, "=>$1");
    callbackBody.replace(/{([^{}]+)}/g, (_, raw) => {
      let expr = (raw || "").trim();
      if (/[;{}]/.test(expr) || /\b(?:return|let|const|var|if|else|for|while|switch|throw)\b/.test(expr)) return "";
      const lastComma = expr.lastIndexOf(",");
      if (lastComma !== -1) {
        const maybeType = expr.substring(lastComma + 1).trim();
        if (_DetailedParser.GLSL_TYPE_HINTS.has(maybeType)) {
          expr = expr.substring(0, lastComma).trim();
        }
      }
      for (const id2 of _DetailedParser.extractRootIdentifiersFromExpr(expr)) {
        if (!_DetailedParser.RESERVED_CONTEXT_NAMES.has(id2)) names.add(id2);
      }
      return "";
    });
    return [...names];
  }
  static {
    // 1. Definimos el contexto estático global de forma limpia
    this.GlobalContext = {
      // Clases del usuario (de tus imports)
      MeshRenderingProgram,
      SolidMeshRenderingProgram,
      DynamicSolidMeshRenderingProgram,
      MeshFillerProgram,
      Axis3DGroup,
      Camera3D,
      Vector3D: Vector3D2,
      KeyManager,
      openFullscreen,
      addFunc,
      W,
      H,
      gl: null,
      keypress,
      mousepos,
      mouseclick,
      cam: void 0,
      WebProgram,
      WebGLMan,
      TexExamples
    };
  }
  static {
    // 2. Usamos el nombre completo de la clase para acceder a GlobalContext
    this.ObjectRegistry = {};
  }
  static {
    this.NamedParamsOnlyObjects = /* @__PURE__ */ new Set();
  }
  static {
    // --- Utilidad interna para procesar el cuerpo de las funciones matemáticas ---
    this.prepareMathFunction = (callbackString) => {
      const contextVarSet = /* @__PURE__ */ new Set();
      let bodyPrepared = (callbackString || "").replace(/{([^{}]+)}/g, (_, rawContent) => {
        let expr = (rawContent || "").trim();
        const lastComma = expr.lastIndexOf(",");
        if (lastComma !== -1) {
          const maybeType = expr.substring(lastComma + 1).trim();
          if (_DetailedParser.GLSL_TYPE_HINTS.has(maybeType)) {
            expr = expr.substring(0, lastComma).trim();
          }
        }
        for (const id2 of _DetailedParser.extractRootIdentifiersFromExpr(expr)) {
          if (!_DetailedParser.RESERVED_CONTEXT_NAMES.has(id2)) contextVarSet.add(id2);
        }
        return `(${expr})`;
      });
      const arrowMatch = bodyPrepared.match(/^(?:\(([^)]*)\)|([^=\s]+))\s*=>\s*([\s\S]*)$/);
      let userArgs = ["x", "y"], body = bodyPrepared;
      if (arrowMatch) {
        const argsStr = arrowMatch[1] || arrowMatch[2] || "";
        userArgs = argsStr ? argsStr.split(",").map((a) => a.trim()) : [];
        body = arrowMatch[3].trim();
        if (body.startsWith("{") && body.endsWith("}")) {
          body = body.substring(1, body.length - 1).trim();
        }
      }
      function replacePowers(str) {
        while (str.indexOf("**") !== -1) {
          let index = str.indexOf("**");
          let left = index - 1, base = "", pCount = 0;
          if (str[left] === ")") {
            let j = left;
            for (; j >= 0; j--) {
              if (str[j] === ")") pCount++;
              if (str[j] === "(") pCount--;
              if (pCount === 0) break;
            }
            base = str.substring(j, left + 1);
          } else {
            let match = str.substring(0, index).match(/([\w\.\$\?]+)$/);
            base = match ? match[0] : "";
          }
          let right = index + 2, exponent = "", epCount = 0;
          if (str[right] === "(") {
            let j = right;
            for (; j < str.length; j++) {
              if (str[j] === "(") epCount++;
              if (str[j] === ")") epCount--;
              if (epCount === 0) break;
            }
            exponent = str.substring(right, j + 1);
          } else {
            let match = str.substring(right).match(/^([\w\.\$\?]+)/);
            exponent = match ? match[0] : "";
          }
          str = str.replace(base + "**" + exponent, `Math.pow(${base},${exponent})`);
        }
        return str;
      }
      let cleanBody = replacePowers(body);
      cleanBody = cleanBody.replace(/(?<!\.)\b(sin|cos|tan|exp|floor|ceil|min|max|round|random|abs|pow|sqrt|atan2|log|PI)\b/g, "Math.$1");
      try {
        const contextVars = [...contextVarSet].filter((v) => !userArgs.includes(v));
        const finalArgs = [...userArgs, ...contextVars];
        const hasLogic = cleanBody.includes("return") || cleanBody.includes("if") || cleanBody.includes(";");
        const finalBody = hasLogic ? cleanBody : `return ${cleanBody}`;
        const compiledFunc = new Function(...finalArgs, finalBody);
        return (...callArgs) => {
          const currentContextValues = contextVars.map(
            (varName) => _DetailedParser.getVar(varName) ?? _DetailedParser.gctx[varName] ?? _DetailedParser.ctx.thiscontext?.[varName]
          );
          return compiledFunc(...callArgs, ...currentContextValues);
        };
      } catch (e) {
        throw new Error(`Error sint\xE1ctico en funci\xF3n matem\xE1tica: ${e.message} -> ${cleanBody}`);
      }
    };
  }
  static {
    this.FunctionRegistry = {};
  }
  static {
    this.activeRegistryModules = [];
  }
  static {
    this.RegistryTranspilers = [];
  }
  static {
    this.registryDefinitions = [];
  }
  static get registryModuleNames() {
    return this.registryDefinitions.map((module2) => module2.id);
  }
  static activateRegistries(source, configured = [], external = []) {
    const objects = {};
    const functions = {};
    const transpilers = [];
    const active = [];
    const namedParamsOnly = /* @__PURE__ */ new Set();
    for (const definition of [..._DetailedParser.registryDefinitions, ...external]) {
      const detected = definition.detectUse?.(source);
      const selected = configured.includes(definition.id) || detected === "Toggled" && external.includes(definition);
      if (detected !== void 0 && detected !== true && !selected) continue;
      const module2 = definition.register(_DetailedParser, { WebGLMan, start, startAsync });
      const names = [...Object.keys(module2.objects || {}), ...Object.keys(module2.functions || {})];
      if (detected === void 0 && !selected && !names.some((name) => new RegExp(`\\b${name}\\b`).test(source))) continue;
      active.push(module2);
      for (const name of module2.namedParamsOnly || []) namedParamsOnly.add(name);
      Object.assign(objects, module2.objects);
      Object.assign(functions, module2.functions);
      transpilers.push(...module2.transpile || []);
    }
    _DetailedParser.ObjectRegistry = objects;
    _DetailedParser.NamedParamsOnlyObjects = namedParamsOnly;
    _DetailedParser.FunctionRegistry = functions;
    _DetailedParser.RegistryTranspilers = transpilers;
    _DetailedParser.activeRegistryModules = active;
  }
  static get lastUsedProgram() {
    return _DetailedParser.context.lastUsedProgram;
  }
  static set lastUsedProgram(p) {
    _DetailedParser.context.lastUsedProgram = p;
  }
  static get lastFillerProgram() {
    return _DetailedParser.context.lastFillerProgram;
  }
  static set lastFillerProgram(p) {
    _DetailedParser.context.lastFillerProgram = p;
  }
  static getVar(name) {
    return _DetailedParser.context.vars.get(name);
  }
  /**
   * Une las líneas si la sangría aumenta Y la línea actual no parece un comando independiente.
   * @param lines Array de líneas ya limpias (sin comentarios/tabs expandidos).
   * @returns Array de líneas donde las continuaciones están unidas por un espacio.
   */
  static joinIndentedLines(lines) {
    if (lines.length <= 1) return lines;
    const result = [];
    let previousLine = lines[0];
    for (let i = 1; i < lines.length; i++) {
      const currentLine = lines[i];
      const previousIndentMatch = previousLine.match(/^(\s*)/);
      const currentIndentMatch = currentLine.match(/^(\s*)/);
      const previousIndent = previousIndentMatch ? previousIndentMatch[1].length : 0;
      const currentIndent = currentIndentMatch ? currentIndentMatch[1].length : 0;
      const currentTrim = currentLine.trim();
      const looksLikeOwnCommand = /^(?:let|var|use|lduse|uniforms|rebind|framebuffer|viewport|drawTriangles|draw|log|if|else|while|resource|program|depthTest|start|startAsync)\b/.test(currentTrim);
      if (currentIndent > previousIndent && currentLine.trim().length > 0 && !(previousLine.trim().endsWith("{") || previousLine.trim().endsWith("}")) && !looksLikeOwnCommand) {
        previousLine += " " + currentLine;
      } else {
        result.push(previousLine);
        previousLine = currentLine;
      }
    }
    result.push(previousLine);
    return result;
  }
  static parseBlockParams(raw) {
    if (!raw) return null;
    return raw.split(",").map((p) => p.trim()).map((p) => {
      const rangeMatch = p.match(/^(\w+)\s*=\s*(.+?):(.+)$/);
      if (rangeMatch) {
        return {
          name: rangeMatch[1],
          start: rangeMatch[2],
          end: rangeMatch[3],
          type: "range"
        };
      }
      const simpleMatch = p.match(/^(\w+)\s*=\s*(.+)$/);
      if (simpleMatch) {
        return {
          name: simpleMatch[1],
          value: simpleMatch[2],
          type: "list"
        };
      }
      return null;
    }).filter(Boolean);
  }
  static {
    this.currentBlockContent = [];
  }
  // Acumulador de líneas del bloque actual
  static parseBlockHeader(line) {
    const m = line.match(/^(?:(async)\s+)?(\w+)\s*(.*?)\s*\{$/);
    if (!m) return null;
    const isAsync = m[1] === "async";
    const name = m[2];
    if (["use", "lduse", "uniforms", "rebind", "framebuffer", "viewport"].includes(name) || Object.prototype.hasOwnProperty.call(_DetailedParser.DRAW_BLOCK_MODES, name)) {
      return null;
    }
    let tail = (m[3] || "").trim();
    let priority;
    const prioMatch = tail.match(/\(([-+]?\d+(?:\.\d+)?)\)\s*$/);
    if (prioMatch) {
      const p = Number(prioMatch[1]);
      if (Number.isFinite(p)) priority = p;
      tail = tail.slice(0, prioMatch.index).trim();
    }
    let rawParams;
    if (tail) {
      if (tail.startsWith("(") && tail.endsWith(")")) {
        rawParams = tail.slice(1, -1).trim();
      } else {
        rawParams = tail;
      }
    }
    return { isAsync, name, rawParams, priority };
  }
  static stripInlineComment(line) {
    if (/^\s*(vert|frag|both)\s+/.test(line)) {
      return line;
    }
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < line.length - 1; i++) {
      const ch = line[i];
      const next = line[i + 1];
      if ((inSingle || inDouble) && ch === "\\") {
        i++;
        continue;
      }
      if (ch === "'" && !inDouble) inSingle = !inSingle;
      if (ch === '"' && !inSingle) inDouble = !inDouble;
      if (!inSingle && !inDouble && ch === "/" && next === "/") {
        return line.slice(0, i);
      }
    }
    return line;
  }
  /**
   *"texA, texB->ColAtch1, texC" se divide en ["texA", "texB->ColAtch1", "texC"]
   */
  static splitTopLevelByChar(input, separator = ",") {
    const out = [];
    let current = "";
    let depthRound = 0;
    let depthSquare = 0;
    let depthCurly = 0;
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      if (ch === "'" && !inDouble) {
        inSingle = !inSingle;
        current += ch;
        continue;
      }
      if (ch === '"' && !inSingle) {
        inDouble = !inDouble;
        current += ch;
        continue;
      }
      if (!inSingle && !inDouble) {
        if (ch === "(") depthRound++;
        if (ch === ")") depthRound--;
        if (ch === "[") depthSquare++;
        if (ch === "]") depthSquare--;
        if (ch === "{") depthCurly++;
        if (ch === "}") depthCurly--;
        if (ch === separator && depthRound === 0 && depthSquare === 0 && depthCurly === 0) {
          out.push(current.trim());
          current = "";
          continue;
        }
      }
      current += ch;
    }
    if (current.trim().length > 0) out.push(current.trim());
    return out;
  }
  static splitTopLevelArrow(input) {
    let depthRound = 0;
    let depthSquare = 0;
    let depthCurly = 0;
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < input.length - 1; i++) {
      const ch = input[i];
      const next = input[i + 1];
      if (ch === "'" && !inDouble) {
        inSingle = !inSingle;
        continue;
      }
      if (ch === '"' && !inSingle) {
        inDouble = !inDouble;
        continue;
      }
      if (inSingle || inDouble) continue;
      if (ch === "(") depthRound++;
      else if (ch === ")") depthRound--;
      else if (ch === "[") depthSquare++;
      else if (ch === "]") depthSquare--;
      else if (ch === "{") depthCurly++;
      else if (ch === "}") depthCurly--;
      else if (ch === "-" && next === ">" && depthRound === 0 && depthSquare === 0 && depthCurly === 0) {
        return [input.slice(0, i).trim(), input.slice(i + 2).trim()];
      }
    }
    return null;
  }
  static stripInlineDslTags(line) {
    if (!line) return line;
    let out = line;
    out = out.replace(/^\s*-\s*(?:opti-)?[A-Za-z0-9_][A-Za-z0-9_-]*\s*-\s*[\s\S]*?-\s*(?=[A-Za-z_]|if\b|while\b|for\b|use\b|draw\b|program\b|uniforms\b|rebind\b|framebuffer\b)/i, "");
    out = out.replace(/\s+-\s*(?:opti-)?[A-Za-z0-9_][A-Za-z0-9_-]*\s*-\s*[\s\S]*?-\s*(?=\{)/ig, " ");
    return out.trimEnd();
  }
  static splitTopLevelAssignLE(input) {
    let depthRound = 0;
    let depthSquare = 0;
    let depthCurly = 0;
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < input.length - 1; i++) {
      const ch = input[i];
      const next = input[i + 1];
      if (ch === "'" && !inDouble) {
        inSingle = !inSingle;
        continue;
      }
      if (ch === '"' && !inSingle) {
        inDouble = !inDouble;
        continue;
      }
      if (inSingle || inDouble) continue;
      if (ch === "(") depthRound++;
      else if (ch === ")") depthRound--;
      else if (ch === "[") depthSquare++;
      else if (ch === "]") depthSquare--;
      else if (ch === "{") depthCurly++;
      else if (ch === "}") depthCurly--;
      if (depthRound === 0 && depthSquare === 0 && depthCurly === 0 && ch === "<" && next === "=") {
        const left = input.slice(0, i).trim();
        const right = input.slice(i + 2).trim();
        if (left && right) return [left, right];
      }
    }
    return null;
  }
  static parseShaderFilterTokenValue(token) {
    const trimmed = (token || "").trim();
    if (!trimmed) return "";
    if (trimmed === "*") return "*";
    if (/^\/(?:\\.|[^\/])+\/[gimsuy]*$/.test(trimmed)) {
      const lastSlash = trimmed.lastIndexOf("/");
      return new RegExp(trimmed.slice(1, lastSlash), trimmed.slice(lastSlash + 1));
    }
    if (trimmed.startsWith('"') && trimmed.endsWith('"') || trimmed.startsWith("'") && trimmed.endsWith("'") || trimmed.startsWith("{") && trimmed.endsWith("}")) {
      return _DetailedParser.parseValue(trimmed);
    }
    return trimmed;
  }
  static transpileShaderFilterToken(token) {
    const trimmed = (token || "").trim();
    if (!trimmed) return '""';
    if (trimmed === "*") return '"*"';
    if (/^\/(?:\\.|[^\/])+\/[gimsuy]*$/.test(trimmed)) {
      const lastSlash = trimmed.lastIndexOf("/");
      const source = trimmed.slice(1, lastSlash);
      const flags = trimmed.slice(lastSlash + 1);
      return `new RegExp(${JSON.stringify(source)}, ${JSON.stringify(flags)})`;
    }
    if (trimmed.startsWith('"') && trimmed.endsWith('"') || trimmed.startsWith("'") && trimmed.endsWith("'")) return trimmed;
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) return _DetailedParser.transpileExpr(trimmed);
    return JSON.stringify(trimmed);
  }
  static parseShaderFilterSpec(line) {
    const arrow = _DetailedParser.splitTopLevelArrow(line);
    if (!arrow) return null;
    const [left, rawReplacement] = arrow;
    const tokens = _DetailedParser.splitByWhitespaceTopLevel(left);
    if (tokens.length < 3) return null;
    const stage = (tokens[0] || "both").trim();
    if (!["vert", "frag", "both"].includes(stage)) return null;
    return {
      stage,
      filePattern: _DetailedParser.parseShaderFilterTokenValue(tokens[1]),
      searchPattern: _DetailedParser.parseShaderFilterTokenValue(tokens[2]),
      replacement: _DetailedParser.parseShaderFilterTokenValue(rawReplacement)
    };
  }
  static loadShaderFiltersFromLines(lines) {
    _DetailedParser.shaderFilters = [];
    for (const line of lines || []) {
      const rule = _DetailedParser.parseShaderFilterSpec(line);
      if (rule) _DetailedParser.shaderFilters.push(rule);
    }
  }
  static loadTranspileShaderFiltersFromLines(lines) {
    _DetailedParser.transpileShaderFilters = [];
    for (const line of lines || []) {
      const arrow = _DetailedParser.splitTopLevelArrow(line);
      if (!arrow) continue;
      const [left, rawReplacement] = arrow;
      const tokens = _DetailedParser.splitByWhitespaceTopLevel(left);
      if (tokens.length < 3) continue;
      const stage = (tokens[0] || "both").trim();
      if (!["vert", "frag", "both"].includes(stage)) continue;
      _DetailedParser.transpileShaderFilters.push({
        stage,
        filePatternExpr: _DetailedParser.transpileShaderFilterToken(tokens[1]),
        searchPatternExpr: _DetailedParser.transpileShaderFilterToken(tokens[2]),
        replacementExpr: _DetailedParser.transpileShaderFilterToken(rawReplacement)
      });
    }
  }
  static shaderFilePatternMatches(filePattern, filePath) {
    const pathText = String(filePath || "");
    if (filePattern === void 0 || filePattern === null || filePattern === "*") return true;
    if (filePattern instanceof RegExp) {
      filePattern.lastIndex = 0;
      return filePattern.test(pathText);
    }
    return pathText.includes(String(filePattern));
  }
  static applyShaderFilterMatch(source, searchPattern, replacement) {
    const search = searchPattern instanceof RegExp ? new RegExp(searchPattern.source, searchPattern.flags) : searchPattern;
    const repl = String(replacement ?? "");
    if (search instanceof RegExp) return source.replace(search, repl);
    return source.split(String(search ?? "")).join(repl);
  }
  static buildShaderFilter(stage, filePath) {
    return (source) => {
      let out = source;
      for (const rule of _DetailedParser.shaderFilters || []) {
        if (!rule) continue;
        if (rule.stage !== "both" && rule.stage !== stage) continue;
        if (!_DetailedParser.shaderFilePatternMatches(rule.filePattern, filePath)) continue;
        out = _DetailedParser.applyShaderFilterMatch(out, rule.searchPattern, rule.replacement);
      }
      return out;
    };
  }
  static extractShaderFilterLines(lines) {
    const kept = [];
    const filterLines = [];
    let inShaderFilters = false;
    for (const rawLine of lines || []) {
      const trimmed = (rawLine || "").trim();
      if (!inShaderFilters && /^glslFilters\s*\{$/.test(trimmed)) {
        inShaderFilters = true;
        continue;
      }
      if (inShaderFilters) {
        if (trimmed === "}") {
          inShaderFilters = false;
          continue;
        }
        if (trimmed) filterLines.push(trimmed);
        continue;
      }
      kept.push(rawLine);
    }
    return { lines: kept, filterLines };
  }
  static createShaderFromSource(gl, type, source, label = "") {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader);
      console.error(`Error compiling shader${label ? ` (${label})` : ""}: ${info}`);
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }
  static createProgramFromSources(gl, vertexSource, fragmentSource, vertexLabel = "", fragmentLabel = "") {
    const vert = _DetailedParser.createShaderFromSource(gl, gl.VERTEX_SHADER, vertexSource, vertexLabel);
    const frag = _DetailedParser.createShaderFromSource(gl, gl.FRAGMENT_SHADER, fragmentSource, fragmentLabel);
    if (!vert || !frag) return null;
    const program = gl.createProgram();
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(program);
      console.error(`Error linking program${vertexLabel || fragmentLabel ? ` (${vertexLabel || fragmentLabel})` : ""}: ${info}`);
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      return null;
    }
    return { program, vert, frag };
  }
  static async loadProgramWithShaderFilters(obj, gl) {
    const vertexPath = obj?.vertPath;
    const fragmentPath = obj?.fragPath;
    if (!obj || typeof obj.loadProgram !== "function") return obj;
    if (!vertexPath || !fragmentPath) {
      await obj.loadProgram();
      return obj;
    }
    const vertexFilter = _DetailedParser.buildShaderFilter("vert", vertexPath);
    const fragmentFilter = _DetailedParser.buildShaderFilter("frag", fragmentPath);
    await obj.loadProgram(vertexPath, fragmentPath, vertexFilter, fragmentFilter);
    return obj;
  }
  static transpileShaderFilterFactory(stage, filePathExpr) {
    if (!(_DetailedParser.transpileShaderFilters || []).length) return `(source => source)`;
    return `shaderFilters.make(${JSON.stringify(stage)}, ${filePathExpr})`;
  }
  static buildTranspiledShaderFilterRulesSource() {
    return (_DetailedParser.transpileShaderFilters || []).map((rule) => `{ stage: ${JSON.stringify(rule.stage)}, filePattern: () => (${rule.filePatternExpr}), searchPattern: () => (${rule.searchPatternExpr}), replacement: () => (${rule.replacementExpr}) }`).join(", ");
  }
  static splitByWhitespaceTopLevel(input) {
    const out = [];
    let current = "";
    let depthRound = 0;
    let depthSquare = 0;
    let depthCurly = 0;
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      if (ch === "'" && !inDouble) {
        inSingle = !inSingle;
        current += ch;
        continue;
      }
      if (ch === '"' && !inSingle) {
        inDouble = !inDouble;
        current += ch;
        continue;
      }
      if (!inSingle && !inDouble) {
        if (ch === "(") depthRound++;
        if (ch === ")") depthRound--;
        if (ch === "[") depthSquare++;
        if (ch === "]") depthSquare--;
        if (ch === "{") depthCurly++;
        if (ch === "}") depthCurly--;
        if (/\s/.test(ch) && depthRound === 0 && depthSquare === 0 && depthCurly === 0) {
          if (current.trim()) out.push(current.trim());
          current = "";
          continue;
        }
      }
      current += ch;
    }
    if (current.trim()) out.push(current.trim());
    return out;
  }
  static splitParamsAndChainTokens(input) {
    const params = [];
    const chains = [];
    for (const token of _DetailedParser.splitByWhitespaceTopLevel(input || "")) {
      if (token.trim().startsWith(".")) {
        chains.push(token.trim());
      } else {
        params.push(token.trim());
      }
    }
    return { params, chains };
  }
  static transpileExpr(rawExpr) {
    let expr = (rawExpr ?? "").trim();
    if (!expr) return expr;
    let prev = "";
    while (prev !== expr) {
      prev = expr;
      expr = expr.replace(/\{([^{}]+)\}/g, "($1)");
    }
    expr = expr.replace(/\bvec3\s*\(/g, "new Vector3D(");
    expr = expr.replace(/new Vector3D\(\s*([^,()]+)\s*\)/g, "new Vector3D($1,$1,$1)");
    expr = expr.replace(/(?<!["'])\b[Tt]exUnit(\d+)\b(?!["'])/g, '"TexUnit$1"');
    expr = expr.replace(/(?<!["'])\b[Cc]olAtch(\d+)\b(?!["'])/g, '"ColAtch$1"');
    return expr.trim();
  }
  static normalizeTexUnitToken(token) {
    const m = token?.trim()?.match(/^texunit(\d+)$/i);
    if (m) return `"TexUnit${m[1]}"`;
    const m2 = token?.trim()?.match(/^TexUnit(\d+)$/);
    if (m2) return `"TexUnit${m2[1]}"`;
    return _DetailedParser.transpileExpr(token);
  }
  static transpileSizeToken(sizeToken, formatExpr) {
    const token = sizeToken.trim();
    const byteSized = /\]b$/.test(token);
    const body = token.replace(/\]b$/, "]").replace(/^\[|\]$/g, "");
    let sizeParts = _DetailedParser.splitTopLevelByChar(body, ",").map((p) => p.trim()).filter(Boolean);
    if (sizeParts.length < 2) sizeParts = _DetailedParser.splitTopLevelByChar(body, "x").map((p) => p.trim()).filter(Boolean);
    const values = sizeParts.map((p) => _DetailedParser.transpileExpr(p));
    if (byteSized) {
      if (!formatExpr || values.length !== 2) throw new Error(`[w,h]b requires a texture format: ${sizeToken}`);
      const channelCount = `((__fmt:any) => [gl.RED, gl.RED_INTEGER].includes(__fmt[0]) ? 1 : [gl.RG, gl.RG_INTEGER].includes(__fmt[0]) ? 2 : [gl.RGB, gl.RGB_INTEGER].includes(__fmt[0]) ? 3 : 4)(${formatExpr})`;
      values[1] = `Math.ceil((${values[1]}) / (${channelCount}))`;
    }
    return `[${values.join(", ")}]`;
  }
  static transpileTextureFormatToken(rawToken) {
    const token = (rawToken || "").trim().replace(/,$/, "");
    if (!token) return "(TexExamples as any).RGBAFloat";
    if (token.startsWith("[") || token.startsWith("{") || token.startsWith("(")) {
      return _DetailedParser.transpileExpr(token);
    }
    if (/^TexExamples\./.test(token)) {
      return _DetailedParser.transpileExpr(token);
    }
    const lower = token.toLowerCase();
    const aliases = {
      "r32": "RFloat",
      "rg32": "RGFloat",
      "rgb32": "RGBFloat",
      "rgba32": "RGBAFloat",
      "r32f": "RFloat",
      "rg32f": "RGFloat",
      "rgb32f": "RGBFloat",
      "rgba32f": "RGBAFloat",
      "r16": "RFloat16",
      "rg16": "RGFloat16",
      "rgb16": "RGBFloat16",
      "rgba16": "RGBAFloat16",
      "r16f": "RFloat16",
      "rg16f": "RGFloat16",
      "rgb16f": "RGBFloat16",
      "rgba16f": "RGBAFloat16",
      "rfloat": "RFloat",
      "rgfloat": "RGFloat",
      "rgbfloat": "RGBFloat",
      "rgbafloat": "RGBAFloat",
      "rfloat16": "RFloat16",
      "rgfloat16": "RGFloat16",
      "rgbfloat16": "RGBFloat16",
      "rgbafloat16": "RGBAFloat16"
    };
    const resolved = aliases[lower] || token;
    if (/^[A-Za-z_]\w*$/.test(resolved)) {
      return `(TexExamples as any).${resolved}`;
    }
    return _DetailedParser.transpileExpr(token);
  }
  static normalizeTextureEnumToken(rawToken, kind) {
    const token = (rawToken || "").trim().replace(/,$/, "").replace(/^["']|["']$/g, "");
    if (!token) return kind === "filter" ? "NEAREST" : "CLAMP";
    const upper = token.toUpperCase();
    if (kind === "filter") {
      if (upper === "NEAREST" || upper === "LINEAR") return upper;
    } else {
      if (upper === "CLAMP" || upper === "REPEAT" || upper === "MIRROR") return upper;
    }
    return token;
  }
  static collectCommaSeparatedEntries(lines) {
    const out = [];
    for (const rawLine of lines) {
      const trimmed = rawLine.trim().replace(/,$/, "");
      if (!trimmed) continue;
      const parts = _DetailedParser.splitTopLevelByChar(trimmed, ",").map((part) => part.trim()).filter(Boolean);
      out.push(...parts);
    }
    return out;
  }
  static parseUniformSnapshotEntry(line) {
    const shortMatch = line.match(/^\{([a-zA-Z_]\w*)\}([iuf])\s*$/);
    if (shortMatch) {
      const [, shortName] = shortMatch;
      return { name: shortName, expr: _DetailedParser.transpileExpr(`{${shortName}}`) };
    }
    const m = line.match(/^(\w+)\s*=\s*(.+?)([iuf])?\s*$/);
    if (!m) return null;
    const [, name, rawValue2] = m;
    return { name, expr: _DetailedParser.transpileExpr(rawValue2) };
  }
  static transpileGroupedLetBlock(sourceToken, lines, declaredVars, declKeyword = "let") {
    const entries = _DetailedParser.collectCommaSeparatedEntries(lines);
    const parsedEntries = entries.map((entry) => {
      const m = entry.match(/^([A-Za-z_]\w*)(?:\s*=\s*([\s\S]+))?$/);
      if (!m) return null;
      return { name: m[1], defaultExpr: m[2]?.trim() };
    }).filter(Boolean);
    if (!sourceToken) {
      const out2 = [];
      for (const entry of parsedEntries) {
        if (declaredVars.has(entry.name)) {
          out2.push(entry.defaultExpr === void 0 ? `${entry.name} = undefined;` : `${entry.name} = ${_DetailedParser.transpileExpr(entry.defaultExpr)};`);
          continue;
        }
        declaredVars.add(entry.name);
        out2.push(entry.defaultExpr === void 0 ? `${declKeyword} ${entry.name};` : `${declKeyword} ${entry.name} = ${_DetailedParser.transpileExpr(entry.defaultExpr)};`);
      }
      return out2;
    }
    const out = [];
    const sourceExpr = /^[./]|^[A-Za-z]:[\\/]|\.json(?:$|\?)/i.test(sourceToken.trim()) ? JSON.stringify(sourceToken.trim()) : _DetailedParser.transpileExpr(sourceToken.trim());
    const tempName = `__letSource_${Math.random().toString(36).slice(2, 10)}`;
    out.push(`const ${tempName} = await runtimeLetSource.load(${sourceExpr});`);
    out.push(`Object.assign(globalThis as any, ${tempName} || {});`);
    const allowArrayFallback = parsedEntries.length === 1;
    for (const entry of parsedEntries) {
      const baseExpr = `${tempName}[${JSON.stringify(entry.name)}]${allowArrayFallback ? ` ?? ${tempName}.__array` : ""}`;
      const fullExpr = entry.defaultExpr ? `(${baseExpr} ?? ${_DetailedParser.transpileExpr(entry.defaultExpr)})` : baseExpr;
      if (declaredVars.has(entry.name)) out.push(`${entry.name} = ${fullExpr};`);
      else {
        declaredVars.add(entry.name);
        out.push(`${declKeyword} ${entry.name} = ${fullExpr};`);
      }
    }
    return out;
  }
  static transpileResourceBlock(name, lines, declaredVars) {
    const entries = _DetailedParser.collectCommaSeparatedEntries(lines);
    let formatExpr = "(TexExamples as any).RGBAFloat";
    let filterMin = "NEAREST";
    let filterMag = "NEAREST";
    let wrapS = "CLAMP";
    let wrapT = "CLAMP";
    const extras = [];
    for (const entry of entries) {
      const m = entry.match(/^([A-Za-z_]\w*)\s*[:=]\s*([\s\S]+)$/);
      if (!m) continue;
      const key = m[1].trim();
      const lowerKey = key.toLowerCase();
      const rawValue2 = m[2].trim();
      if (lowerKey === "format") {
        formatExpr = _DetailedParser.transpileTextureFormatToken(rawValue2);
        continue;
      }
      if (lowerKey === "filter") {
        filterMin = _DetailedParser.normalizeTextureEnumToken(rawValue2, "filter");
        filterMag = filterMin;
        continue;
      }
      if (lowerKey === "filter_min" || lowerKey === "minfilter") {
        filterMin = _DetailedParser.normalizeTextureEnumToken(rawValue2, "filter");
        continue;
      }
      if (lowerKey === "filter_max" || lowerKey === "filter_mag" || lowerKey === "magfilter") {
        filterMag = _DetailedParser.normalizeTextureEnumToken(rawValue2, "filter");
        continue;
      }
      if (lowerKey === "wrap") {
        wrapS = _DetailedParser.normalizeTextureEnumToken(rawValue2, "wrap");
        wrapT = wrapS;
        continue;
      }
      if (lowerKey === "wrap_s" || lowerKey === "wraps") {
        wrapS = _DetailedParser.normalizeTextureEnumToken(rawValue2, "wrap");
        continue;
      }
      if (lowerKey === "wrap_t" || lowerKey === "wrapt") {
        wrapT = _DetailedParser.normalizeTextureEnumToken(rawValue2, "wrap");
        continue;
      }
      extras.push(`    ${key}: ${_DetailedParser.transpileExpr(rawValue2)}`);
    }
    const out = [
      `${declaredVars.has(name) ? name : `var ${name}`} = {`,
      `    format: ${formatExpr},`,
      `    filter_min: "${filterMin}",`,
      `    filter_mag: "${filterMag}",`,
      `    wrap_S: "${wrapS}",`,
      `    wrap_T: "${wrapT}"${extras.length ? "," : ""}`,
      ...extras,
      `};`
    ];
    declaredVars.add(name);
    return out;
  }
  static transpileTex2DResourceLine(programRef, line, declaredVars) {
    const initSplit = _DetailedParser.splitTopLevelAssignLE(line);
    const lineNoInit = initSplit ? initSplit[0] : line;
    const initExpr = initSplit ? _DetailedParser.transpileExpr(initSplit[1]) : "null";
    const is3D = /^\s*(?:new-|in-)?(?:tex3D|tex3DArray|texture3DArray)\b/.test(lineNoInit);
    const normalizedLineNoInit = lineNoInit.replace(/^\s*(?:new-|in-)?(?:tex2D|tex3D|tex3DArray|texture3DArray)\b/, "tex2D");
    const byteSized = /\]\s*b(?=\s|$)/.test(normalizedLineNoInit);
    const normalizedSizeLine = normalizedLineNoInit.replace(/\]\s*b(?=\s|$)/, "]");
    let namesPart = "";
    let sizeBody = "";
    let resourceToken = "";
    let maybeFilterToken;
    let texUnitToken;
    const modern = normalizedSizeLine.match(/^tex2D\s+(.+?)\s+RES\s*\[([\s\S]+?)\]\s+TYPE\s+([^\s]+)(?:\s+FILTER\s+(\[[\s\S]+\]))?\s*->\s*([^\s]+)\s*$/);
    if (modern) {
      namesPart = modern[1].trim();
      sizeBody = modern[2].trim();
      resourceToken = modern[3].trim();
      maybeFilterToken = modern[4]?.trim();
      texUnitToken = modern[5]?.trim();
    } else {
      const modernNoType = normalizedSizeLine.match(/^tex2D\s+(.+?)\s+RES\s*\[([\s\S]+?)\]\s+([\s\S]+)$/);
      if (modernNoType) {
        namesPart = modernNoType[1].trim();
        sizeBody = modernNoType[2].trim();
        const tailTokens = _DetailedParser.splitByWhitespaceTopLevel(modernNoType[3]).map((x) => x.trim()).filter(Boolean);
        if (!tailTokens.length) return null;
        let k = 0;
        if (tailTokens[k]?.toUpperCase() === "TYPE") k++;
        resourceToken = tailTokens[k] || "";
        k++;
        if (!resourceToken) return null;
        if (tailTokens[k]?.toUpperCase() === "FILTER") {
          maybeFilterToken = tailTokens[k + 1];
          texUnitToken = tailTokens[k + 2];
        } else if (tailTokens[k]?.startsWith("[")) {
          maybeFilterToken = tailTokens[k];
          texUnitToken = tailTokens[k + 1];
        } else {
          texUnitToken = tailTokens[k];
        }
      } else {
        const legacy = normalizedSizeLine.match(/^tex2D\s+([A-Za-z_]\w*(?:[\|~][A-Za-z_]\w*)*)\s*\[([\s\S]+)\]\s+([\s\S]+)$/);
        if (!legacy) return null;
        namesPart = legacy[1].trim();
        sizeBody = legacy[2].trim();
        const tokens = _DetailedParser.splitByWhitespaceTopLevel(legacy[3]);
        if (!tokens.length) return null;
        resourceToken = tokens[0];
        maybeFilterToken = tokens[1]?.trim().startsWith("[") ? tokens[1] : void 0;
        texUnitToken = maybeFilterToken ? tokens[2] : tokens[1];
      }
    }
    const names = namesPart.split(/[|~]/).map((x) => x.trim()).filter(Boolean);
    if (!names.length) return null;
    const uniformName = names[0];
    const firstAlias = names[1] || names[0];
    const extraAliases = names.slice(2);
    const allAliases = [uniformName, firstAlias, ...extraAliases];
    for (const alias of allAliases) {
      if (_DetailedParser.transpileTexAliasToUniform.has(alias)) {
        throw new Error(`tex2D duplicada: '${alias}' ya fue definida.`);
      }
    }
    for (const alias of allAliases) {
      _DetailedParser.transpileTexAliasToUniform.set(alias, uniformName);
      _DetailedParser.transpileTexAliasToTextureVar.set(alias, firstAlias);
      _DetailedParser.transpileTexDeclaredNames.add(alias);
    }
    _DetailedParser.transpileTexDeclaredNames.add(uniformName);
    let sizeParts = _DetailedParser.splitTopLevelByChar(sizeBody, ",").map((x) => x.trim()).filter(Boolean);
    if (sizeParts.length <= 1) {
      sizeParts = sizeBody.split(/\s+x\s+/i).map((x) => x.trim()).filter(Boolean);
    }
    if (sizeParts.length < (is3D ? 3 : 2)) return null;
    const texUnitExpr = texUnitToken ? _DetailedParser.normalizeTexUnitToken(texUnitToken) : "undefined";
    let formatExpr = _DetailedParser.transpileTextureFormatToken(resourceToken);
    let filterMinExpr = `"NEAREST"`;
    let filterMagExpr = `"NEAREST"`;
    let wrapSExpr = `"CLAMP"`;
    let wrapTExpr = `"CLAMP"`;
    if (/^[A-Za-z_]\w*$/.test(resourceToken) && declaredVars.has(resourceToken)) {
      formatExpr = `(${resourceToken}?.format ?? (TexExamples as any).RGBAFloat)`;
      filterMinExpr = `(${resourceToken}?.filter_min ?? ${resourceToken}?.filter ?? ${resourceToken}?.minFilter ?? "NEAREST")`;
      filterMagExpr = `(${resourceToken}?.filter_mag ?? ${resourceToken}?.filter ?? ${resourceToken}?.magFilter ?? "NEAREST")`;
      wrapSExpr = `(${resourceToken}?.wrap_S ?? ${resourceToken}?.wrap ?? ${resourceToken}?.wrapS ?? "CLAMP")`;
      wrapTExpr = `(${resourceToken}?.wrap_T ?? ${resourceToken}?.wrap ?? ${resourceToken}?.wrapT ?? "CLAMP")`;
    }
    const sizeExpr = _DetailedParser.transpileSizeToken(`[${sizeParts.join(",")}]${byteSized ? "b" : ""}`, formatExpr);
    if (maybeFilterToken) {
      const fw = _DetailedParser.splitTopLevelByChar(maybeFilterToken.slice(1, -1), ",").map((x, idx) => _DetailedParser.normalizeTextureEnumToken(x, idx < 2 ? "filter" : "wrap"));
      filterMinExpr = JSON.stringify(fw[0] || "NEAREST");
      filterMagExpr = JSON.stringify(fw[1] || fw[0] || "NEAREST");
      wrapSExpr = JSON.stringify(fw[2] || "CLAMP");
      wrapTExpr = JSON.stringify(fw[3] || fw[2] || "CLAMP");
    }
    const out = [];
    const decl = declaredVars.has(firstAlias) ? firstAlias : `var ${firstAlias}`;
    declaredVars.add(firstAlias);
    out.push(`${decl} = ${programRef}.${is3D ? "createTexture3D" : "createTexture2D"}(${JSON.stringify(uniformName)}, ${sizeExpr}, ${formatExpr}, ${initExpr}, [${filterMinExpr}, ${filterMagExpr}, ${wrapSExpr}, ${wrapTExpr}], ${texUnitExpr});`);
    out.push(`(${firstAlias} as any).__backupVarName = ${JSON.stringify(firstAlias)};`);
    out.push(`(${firstAlias} as any).__backupUniformName = ${JSON.stringify(uniformName)};`);
    out.push(`(${firstAlias} as any).__backupProgram = (${programRef} as any)?.ID ?? (${programRef} as any)?.fragPath ?? ${JSON.stringify(programRef)};`);
    for (const alias of extraAliases) {
      if (!declaredVars.has(alias)) {
        declaredVars.add(alias);
        out.push(`var ${alias} = ${firstAlias};`);
      } else out.push(`${alias} = ${firstAlias};`);
    }
    return out;
  }
  static transpileProgramBlock(header, lines, declaredVars) {
    const m = header.match(/^([A-Za-z_]\w*(?:\s*(?:\|=|\|)\s*[A-Za-z_]\w*)*)\s+([\s\S]+)$/);
    if (!m) return [`// TODO(program): ${header}`];
    const aliases = m[1].split(/(?:\|=|\|)/).map((x) => x.trim()).filter(Boolean);
    const firstAlias = aliases[0];
    const pathToken = m[2].trim();
    const pathExpr = /^["']/.test(pathToken) ? pathToken : JSON.stringify(pathToken);
    const vertFilter = _DetailedParser.transpileShaderFilterFactory("vert", `${firstAlias}.vertPath`);
    const fragFilter = _DetailedParser.transpileShaderFilterFactory("frag", `${firstAlias}.fragPath`);
    const out = [
      `if(!WebGLMan.stWebGLMan.gl) WebGLMan.setGL(gl);`,
      `${declaredVars.has(firstAlias) ? firstAlias : `var ${firstAlias}`} = WebGLMan.program(-1, ${pathExpr});`
    ];
    declaredVars.add(firstAlias);
    for (const alias of aliases.slice(1)) {
      if (!declaredVars.has(alias)) {
        declaredVars.add(alias);
        out.push(`var ${alias} = ${firstAlias};`);
      } else out.push(`${alias} = ${firstAlias};`);
    }
    out.push(`await ${firstAlias}.loadProgram(${firstAlias}.vertPath, ${firstAlias}.fragPath, ${vertFilter}, ${fragFilter});`);
    out.push(`await ${firstAlias}.use?.();`);
    out.push(`lastUsedProgram = ${firstAlias};`);
    _DetailedParser.transpileLastUsedProgramExpr = firstAlias;
    out.push(`${firstAlias}.createVAO().bind();`);
    _DetailedParser.transpileProgramOutAliases.set(firstAlias, /* @__PURE__ */ new Map());
    for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
      const rawLine = lines[lineIndex];
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      const outAliasesMatch = trimmed.match(/^out-aliases\s+([A-Za-z_]\w*)\s*:\s*\[(.*)$/);
      if (outAliasesMatch) {
        const aliasName = outAliasesMatch[1];
        const values = [];
        const initialTail = (outAliasesMatch[2] || "").trim();
        if (initialTail && initialTail !== "]") {
          values.push(..._DetailedParser.splitByWhitespaceTopLevel(initialTail.replace(/\]$/, "")).filter(Boolean));
        }
        while (!/\]\s*$/.test(lines[lineIndex] || "")) {
          lineIndex++;
          if (lineIndex >= lines.length) break;
          const aliasLine = lines[lineIndex].trim();
          if (!aliasLine || aliasLine === "]") continue;
          values.push(..._DetailedParser.splitByWhitespaceTopLevel(aliasLine.replace(/\]$/, "")).filter(Boolean));
        }
        _DetailedParser.transpileProgramOutAliases.get(firstAlias)?.set(aliasName, values);
        continue;
      }
      const texLines = _DetailedParser.transpileTex2DResourceLine(firstAlias, trimmed, declaredVars);
      if (texLines) {
        out.push(...texLines);
        continue;
      }
      out.push(..._DetailedParser.transpileSimpleStatement(trimmed, declaredVars));
    }
    return out;
  }
  static transpileRebindBlock(targetExprRaw, lines) {
    const targetRaw = (targetExprRaw || "").trim();
    const targetExpr = !targetRaw || /^-\w[\w-]*-$/.test(targetRaw) ? "lastUsedProgram" : _DetailedParser.transpileExpr(targetRaw);
    const out = [];
    if (targetRaw && targetExpr !== "lastUsedProgram" && !/^-\w[\w-]*-$/.test(targetRaw)) {
      out.push(`${targetExpr}.use?.();`);
    }
    const clauses = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      const parts = _DetailedParser.splitTopLevelByChar(line, ";").map((x) => x.trim()).filter(Boolean);
      clauses.push(...parts);
    }
    for (const clause of clauses) {
      const m = clause.match(/^([\s\S]+?)\s*->\s*([\s\S]+)$/);
      if (!m) continue;
      const leftItems = _DetailedParser.splitTopLevelByChar(m[1], ",").map((x) => x.trim()).filter(Boolean);
      const rightItems = _DetailedParser.splitTopLevelByChar(m[2], ",").map((x) => x.trim()).filter(Boolean);
      if (leftItems.length === 0 || rightItems.length === 0) continue;
      if (leftItems.length !== rightItems.length) {
        out.push(`// TODO(rebind-mismatch): ${clause}`);
        continue;
      }
      for (let i = 0; i < leftItems.length; i++) {
        const refName = leftItems[i];
        const uniformName = _DetailedParser.transpileTexAliasToUniform.get(refName) || refName;
        const texVarName = _DetailedParser.transpileTexAliasToTextureVar.get(refName) || _DetailedParser.transpileTexAliasToTextureVar.get(uniformName);
        const texUnitExpr = _DetailedParser.normalizeTexUnitToken(rightItems[i]);
        if (texVarName && /^[A-Za-z_]\w*$/.test(texVarName)) {
          out.push(`if(typeof ${texVarName} !== "undefined" && ${texVarName}?.bind) ${texVarName}.bind(${texUnitExpr});`);
        }
        out.push(`${targetExpr}.bindTexName2TexUnit(${JSON.stringify(uniformName)}, ${texUnitExpr});`);
      }
    }
    return out;
  }
  static transpileTemporaryRebind(lines) {
    const before = [];
    const after = [];
    const serial = _DetailedParser.temporaryRebindSerial++;
    const clauses = lines.flatMap((line) => _DetailedParser.splitTopLevelByChar(line.trim(), ";")).filter(Boolean);
    for (const clause of clauses) {
      const match = clause.match(/^(.+?)\s*->\s*(.+)$/);
      if (!match) continue;
      const names = _DetailedParser.splitTopLevelByChar(match[1], ",").map((x) => x.trim());
      const units = _DetailedParser.splitTopLevelByChar(match[2], ",").map((x) => x.trim());
      if (names.length !== units.length) throw new Error(`rebind temporal invalido: ${clause}`);
      for (let i = 0; i < names.length; i++) {
        const id2 = `__tempRebind_${serial}_${after.length}`;
        const unit = _DetailedParser.normalizeTexUnitToken(units[i]);
        const texture = _DetailedParser.transpileTexAliasToTextureVar.get(names[i]);
        const uniform = _DetailedParser.transpileTexAliasToUniform.get(names[i]) || names[i];
        before.push(`const ${id2}Unit = Number(String(${unit}).replace(/^TexUnit/i, ""));`);
        before.push(`const ${id2}Active = gl.getParameter(gl.ACTIVE_TEXTURE);`);
        before.push(`gl.activeTexture(gl.TEXTURE0 + ${id2}Unit);`);
        before.push(`const ${id2}Old = gl.getParameter(gl.TEXTURE_BINDING_2D);`);
        before.push(`const ${id2}Program = lastUsedProgram.textures[${id2}Unit];`);
        before.push(`const ${id2}Global = lastUsedProgram.constructor.Textures[${id2}Unit];`);
        before.push(`gl.activeTexture(${id2}Active);`);
        if (texture) before.push(`const ${id2}TextureUnit = ${texture}.unit;`);
        before.push(..._DetailedParser.transpileRebindBlock("lastUsedProgram", [`${names[i]} -> ${units[i]}`]));
        after.unshift(`gl.activeTexture(${id2}Active);`);
        after.unshift(`lastUsedProgram.constructor.Textures[${id2}Unit] = ${id2}Global;`);
        after.unshift(`lastUsedProgram.textures[${id2}Unit] = ${id2}Program;`);
        if (texture) after.unshift(`${texture}.unit = ${id2}TextureUnit;`);
        after.unshift(`gl.bindTexture(gl.TEXTURE_2D, ${id2}Old);`);
        after.unshift(`gl.activeTexture(gl.TEXTURE0 + ${id2}Unit);`);
      }
    }
    return { before, after };
  }
  static transpileFramebufferBlock(name, lines, declaredVars) {
    const entries = _DetailedParser.collectCommaSeparatedEntries(lines);
    const bindings = [];
    let autoIndex = 0;
    for (const entry of entries) {
      const m = entry.match(/^([\s\S]+?)\s*->\s*([\s\S]+)$/);
      if (m) {
        bindings.push({
          texExpr: _DetailedParser.transpileExpr(m[1].trim()),
          attachmentExpr: _DetailedParser.transpileExpr(m[2].trim())
        });
        continue;
      }
      bindings.push({
        texExpr: _DetailedParser.transpileExpr(entry),
        attachmentExpr: JSON.stringify(`ColAtch${autoIndex++}`)
      });
    }
    const attachments = bindings.map((b) => b.attachmentExpr);
    const decl = declaredVars.has(name) ? name : `var ${name}`;
    declaredVars.add(name);
    const out = [`${decl} = lastUsedProgram.cFrameBuffer().bind([${attachments.join(", ")}]);`];
    bindings.forEach((b) => out.push(`${name}.bindColorBuffer(${b.texExpr}, ${b.attachmentExpr});`));
    return out;
  }
  static transpileFramebufferInline(line, declaredVars) {
    const m = line.match(/^framebuffer\s+([A-Za-z_]\w*)\s*\[([\s\S]*)\]$/);
    if (!m) return null;
    const items = _DetailedParser.splitTopLevelByChar(m[2], ",").map((x) => x.trim()).filter(Boolean);
    return _DetailedParser.transpileFramebufferBlock(m[1], items, declaredVars);
  }
  static transpileAttributeLines(lines, active = /* @__PURE__ */ new Set()) {
    const out = [];
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith("//")) continue;
      const template = _DetailedParser.transpileTemplateBlocks.get(line);
      if (template?.kind === "attributes") {
        if (active.has(line)) throw new Error(`Plantilla attributes circular: ${line}`);
        active.add(line);
        out.push(..._DetailedParser.transpileAttributeLines(template.lines, active));
        active.delete(line);
        continue;
      }
      const match = line.match(/^(?:(["'])([A-Za-z_]\w*)\1\s*->\s*)?\{([^{}]+)\}\s*(f|float|i|int|ui|uint|vec[234]|ivec[234]|uvec[234]|mat[234])$/);
      if (!match) throw new Error(`Declaracion de attribute invalida: ${line}`);
      const name = match[2] || match[3].trim();
      if (!/^[A-Za-z_]\w*$/.test(name)) throw new Error(`Nombre de attribute invalido: ${name}`);
      const hint = match[4];
      const type = /^(?:i|int|ivec)/.test(hint) ? "INT" : /^(?:ui|uint|uvec)/.test(hint) ? "UNSIGNED_INT" : "FLOAT";
      const dimension = Number(/[234]$/.exec(hint)?.[0] || "1");
      const columns = hint.startsWith("mat") ? dimension : 1;
      out.push(`lastUsedProgram.VAO.attribute(${JSON.stringify(name)}, ${_DetailedParser.transpileExpr(match[3])}, ${dimension}, ${JSON.stringify(type)}, 0, 0, false, ${columns});`);
    }
    return out;
  }
  static transpileDrawCallBlock(headerRaw, lines, declaredVars) {
    const header = headerRaw.trim();
    const m = header.match(/^((?:drawPoints|drawLineStrip|drawLineLoop|drawLines|drawTriangleStrip|drawTriangleFan|drawTriangles))\s*([\s\S]*?)\s*(?:->\s*\[([\s\S]*?)\])?(?:\s+size\s+(\[[\s\S]*\]b?))?\s*$/i);
    if (!m) return [`// TODO(draw-block): ${header}`];
    const drawFn = m[1];
    const canonicalDrawFn = Object.keys(_DetailedParser.DRAW_BLOCK_MODES).find((key) => key.toLowerCase() === drawFn.toLowerCase());
    const drawMode = canonicalDrawFn && _DetailedParser.DRAW_BLOCK_MODES[canonicalDrawFn];
    if (!drawMode) return [`// TODO(draw-block-unsupported): ${header}`];
    const argsRaw = (m[2] || "").trim();
    const outTexRaw = (m[3] || "").trim();
    const sizeRaw = (m[4] || "").trim();
    const headerTokens = _DetailedParser.splitByWhitespaceTopLevel(argsRaw);
    let headerAttribute;
    let headerTexture;
    let explicitCount;
    let firstVertex = "0";
    const headerAttributeToken = /^\{([^{}]+)\}(f|float|i|int|ui|uint|vec[234]|ivec[234]|uvec[234]|mat[234])?$/;
    if (headerTokens.some((token) => headerAttributeToken.test(token))) {
      const name = /^(["'])([A-Za-z_]\w*)\1$/.exec(headerTokens[0]);
      const valueIndex = name ? 1 : 0;
      const attribute = headerAttributeToken.exec(headerTokens[valueIndex] || "");
      if (!attribute) throw new Error(`Atributo de draw invalido: ${header}`);
      const textureVar = _DetailedParser.transpileTexAliasToTextureVar.get(attribute[1]);
      if (textureVar) {
        if (name) throw new Error(`Una textura de draw usa su nombre de uniform, no un atributo: ${header}`);
        headerTexture = {
          name: _DetailedParser.transpileTexAliasToUniform.get(attribute[1]) || attribute[1],
          value: textureVar
        };
      } else {
        headerAttribute = { name: name ? name[2] : "aPos", value: _DetailedParser.transpileExpr(attribute[1]), hint: attribute[2] };
      }
      if (headerTokens[valueIndex + 1]) explicitCount = _DetailedParser.transpileExpr(headerTokens[valueIndex + 1]);
      if (headerTokens.length > valueIndex + 2) throw new Error(`Demasiados argumentos de draw: ${header}`);
    } else if (headerTokens.length) {
      firstVertex = _DetailedParser.transpileExpr(headerTokens[0]);
      explicitCount = headerTokens[1] ? _DetailedParser.transpileExpr(headerTokens[1]) : void 0;
    }
    const runtimeLines = [];
    let framebufferAliases = [];
    let backupPathExpr = "undefined";
    let backupOptionsExpr = "{}";
    const outputRefs = outTexRaw ? _DetailedParser.splitTopLevelByChar(outTexRaw, ",").map((x) => x.trim()).filter(Boolean) : [];
    const uniformSnapshotEntries = [];
    const temporaryRestores = [];
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        runtimeLines.push(rawLine);
        continue;
      }
      const fbMeta = trimmed.match(/^framebuffer\s*:\s*(.+)$/);
      if (fbMeta) {
        framebufferAliases = fbMeta[1].split(/\|=/).map((x) => x.trim()).filter(Boolean);
        continue;
      }
      const backupMeta = trimmed.match(/^backUp\s*:\s*(.+)$/i);
      if (backupMeta) {
        const fields = _DetailedParser.splitTopLevelByChar(backupMeta[1], ",").map((x) => x.trim()).filter(Boolean);
        backupPathExpr = JSON.stringify(fields.shift() || "");
        const options = [];
        for (const field of fields) {
          const option = /^(maxBackUpIterations|priority)\s*:\s*(.+)$/i.exec(field);
          if (!option) throw new Error(`Opcion backUp desconocida: ${field}`);
          const key = option[1].toLowerCase() === "priority" ? "priority" : "maxBackUpIterations";
          const value = key === "priority" && /^(?:first|last|each-\d+)$/i.test(option[2].trim()) ? JSON.stringify(option[2].trim()) : _DetailedParser.transpileExpr(option[2]);
          options.push(`${key}: ${value}`);
        }
        backupOptionsExpr = `{ ${options.join(", ")} }`;
        continue;
      }
      runtimeLines.push(rawLine);
    }
    const out = [];
    out.push(`lastUsedProgram?.use?.();`);
    let hasAttributes = false;
    if (headerAttribute) {
      hasAttributes = true;
      out.push(`lastUsedProgram.bindVAO();`);
      if (headerAttribute.hint) {
        const hint = headerAttribute.hint;
        const type = /^(?:i|int|ivec)/.test(hint) ? "INT" : /^(?:ui|uint|uvec)/.test(hint) ? "UNSIGNED_INT" : "FLOAT";
        const dimension = Number(/[234]$/.exec(hint)?.[0] || "1");
        const columns = hint.startsWith("mat") ? dimension : 1;
        out.push(`lastUsedProgram.VAO.attribute(${JSON.stringify(headerAttribute.name)}, ${headerAttribute.value}, ${dimension}, ${JSON.stringify(type)}, 0, 0, false, ${columns});`);
      } else {
        out.push(`(()=>{ const __data = ${headerAttribute.value}; const __dim = Array.isArray(__data?.[0]) ? __data[0].length : 2; lastUsedProgram.VAO.attribute(${JSON.stringify(headerAttribute.name)}, __data, __dim); })();`);
      }
    }
    if (headerTexture) {
      out.push(`lastUsedProgram.bindVAO();`);
      out.push(`lastUsedProgram.bindTexture(${headerTexture.value}, ${JSON.stringify(headerTexture.name)}, ${headerTexture.value}.unit);`);
    }
    if (sizeRaw) {
      const firstOutput = _DetailedParser.splitTopLevelByChar(outTexRaw, ",").map((x) => x.trim()).find(Boolean);
      const formatExpr = firstOutput ? `(${_DetailedParser.transpileExpr(firstOutput)} as any).format` : void 0;
      const sizeExpr = sizeRaw.endsWith("b") ? _DetailedParser.transpileSizeToken(sizeRaw, formatExpr) : _DetailedParser.transpileExpr(sizeRaw);
      out.push(`(()=>{ const __sz:any = ${sizeExpr}; lastUsedProgram?.setViewport(0,0,__sz[0],__sz[1]); })();`);
    }
    if (outTexRaw) {
      const texRefs = _DetailedParser.splitTopLevelByChar(outTexRaw, ",").map((x) => x.trim()).filter(Boolean);
      const bindings = texRefs.map((ref, i2) => {
        const u = _DetailedParser.transpileTexAliasToUniform.get(ref) || ref;
        if (!_DetailedParser.transpileTexDeclaredNames.has(ref) && !_DetailedParser.transpileTexDeclaredNames.has(u)) {
          throw new Error(`draw-block salida no declarada: '${ref}'`);
        }
        return { texExpr: _DetailedParser.transpileExpr(ref), attachmentExpr: JSON.stringify(`ColAtch${i2}`) };
      });
      const defaultBase = _DetailedParser.transpileLastUsedProgramExpr || "lastUsedProgram";
      const defaultFbo = /^[A-Za-z_]\w*$/.test(defaultBase) ? `${defaultBase}FBO` : `__drawFBO_${Math.random().toString(36).slice(2, 8)}`;
      const aliases = framebufferAliases.length ? framebufferAliases : [defaultFbo];
      const primaryFbo = aliases[0];
      const declareFbo = !declaredVars.has(primaryFbo);
      if (declareFbo) declaredVars.add(primaryFbo);
      const drawBuffersExpr = `[${bindings.map((b) => b.attachmentExpr).join(", ")}]`;
      out.push(`${declareFbo ? "var " : ""}${primaryFbo} = (typeof ${primaryFbo} !== "undefined" && ${primaryFbo}) ? ${primaryFbo}.bind(${drawBuffersExpr}) : lastUsedProgram.cFrameBuffer().bind(${drawBuffersExpr});`);
      bindings.forEach((b) => out.push(`${primaryFbo}.bindColorBuffer(${b.texExpr}, ${b.attachmentExpr});`));
      for (const alias of aliases.slice(1)) {
        if (!/^[A-Za-z_]\w*$/.test(alias)) continue;
        if (!declaredVars.has(alias)) {
          declaredVars.add(alias);
          out.push(`var ${alias} = ${primaryFbo};`);
        } else {
          out.push(`${alias} = ${primaryFbo};`);
        }
      }
    }
    let i = 0;
    while (i < runtimeLines.length) {
      const ln = runtimeLines[i].trim();
      if (!ln) {
        i++;
        continue;
      }
      if (ln === "uniforms {" || /^uniforms\s*\{$/.test(ln)) {
        i++;
        while (i < runtimeLines.length && runtimeLines[i].trim() !== "}") {
          const uniLn = runtimeLines[i].trim();
          const tpl2 = _DetailedParser.transpileTemplateBlocks.get(uniLn.split(/\s+/)[0]);
          if (tpl2?.kind === "uniforms") {
            for (const tplLine of tpl2.lines) {
              out.push(..._DetailedParser.transpileUniformLine("lastUsedProgram", tplLine));
              const snap = _DetailedParser.parseUniformSnapshotEntry(tplLine);
              if (snap) uniformSnapshotEntries.push(`{ kind: "uniform", name: ${JSON.stringify(snap.name)}, value: ${snap.expr} }`);
            }
          } else {
            out.push(..._DetailedParser.transpileUniformLine("lastUsedProgram", uniLn));
            const snap = _DetailedParser.parseUniformSnapshotEntry(uniLn);
            if (snap) uniformSnapshotEntries.push(`{ kind: "uniform", name: ${JSON.stringify(snap.name)}, value: ${snap.expr} }`);
          }
          i++;
        }
        i++;
        continue;
      }
      if (ln === "rebind-temp {" || ln === "rebind {" || /^rebind(?:\s+-\w[\w-]*-)?\s*\{$/.test(ln)) {
        const rb = [];
        const temporary = [];
        const allTemporary = ln === "rebind-temp {";
        i++;
        while (i < runtimeLines.length && runtimeLines[i].trim() !== "}") {
          if (runtimeLines[i].trim() === "temp {") {
            i++;
            while (i < runtimeLines.length && runtimeLines[i].trim() !== "}") {
              temporary.push(runtimeLines[i]);
              i++;
            }
          } else if (allTemporary) temporary.push(runtimeLines[i]);
          else rb.push(runtimeLines[i]);
          i++;
        }
        out.push(..._DetailedParser.transpileRebindBlock("lastUsedProgram", rb));
        if (temporary.length) {
          const compiled = _DetailedParser.transpileTemporaryRebind(temporary);
          out.push(...compiled.before);
          temporaryRestores.push(compiled.after);
        }
        i++;
        continue;
      }
      if (/^attributes\s*\{$/.test(ln)) {
        const attrs = [];
        i++;
        while (i < runtimeLines.length && runtimeLines[i].trim() !== "}") {
          attrs.push(runtimeLines[i]);
          i++;
        }
        if (!hasAttributes) out.push(`lastUsedProgram.bindVAO();`);
        hasAttributes = true;
        out.push(..._DetailedParser.transpileAttributeLines(attrs));
        i++;
        continue;
      }
      const tpl = _DetailedParser.transpileTemplateBlocks.get(ln.split(/\s+/)[0]);
      if (tpl) {
        if (tpl.kind === "uniforms") {
          for (const tplLine of tpl.lines) {
            out.push(..._DetailedParser.transpileUniformLine("lastUsedProgram", tplLine));
            const snap = _DetailedParser.parseUniformSnapshotEntry(tplLine);
            if (snap) uniformSnapshotEntries.push(`{ kind: "uniform", name: ${JSON.stringify(snap.name)}, value: ${snap.expr} }`);
          }
        } else if (tpl.kind === "rebind") {
          out.push(..._DetailedParser.transpileRebindBlock("lastUsedProgram", tpl.lines));
        } else if (tpl.kind === "framebuffer") {
          out.push(..._DetailedParser.transpileFramebufferBlock(`__fbo_${Math.random().toString(36).slice(2, 8)}`, tpl.lines, declaredVars));
        } else if (tpl.kind === "attributes") {
          if (!hasAttributes) out.push(`lastUsedProgram.bindVAO();`);
          hasAttributes = true;
          out.push(..._DetailedParser.transpileAttributeLines(tpl.lines));
        }
        i++;
        continue;
      }
      out.push(..._DetailedParser.transpileSimpleStatement(ln, declaredVars));
      i++;
    }
    if (hasAttributes) out.push(`lastUsedProgram.bindVAO();`);
    out.push(`lastUsedProgram?.drawArrays(${JSON.stringify(drawMode)}, ${firstVertex}, ${explicitCount ?? (hasAttributes ? "lastUsedProgram.VAO.vaoLength" : headerTexture ? `${headerTexture.value}.w * ${headerTexture.value}.h` : "6")});`);
    for (const restore of temporaryRestores.reverse()) out.push(...restore);
    if (backupPathExpr !== "undefined") {
      const outputEntriesExpr = outputRefs.length ? `[${outputRefs.map((ref) => `{ name: ${JSON.stringify(ref)}, tex: ${_DetailedParser.transpileExpr(ref)} }`).join(", ")}]` : `[]`;
      const uniformEntriesExpr = `[${uniformSnapshotEntries.join(", ")}]`;
      out.push(`void backupRuntime.storeDrawBlock(${JSON.stringify(drawFn)}, ${backupPathExpr}, ${outputEntriesExpr}, ${uniformEntriesExpr}, lastUsedProgram, ${backupOptionsExpr});`);
    }
    return out;
  }
  static transpileUnbindFBOBlock(lines) {
    return _DetailedParser.collectCommaSeparatedEntries(lines).map((entry) => `${_DetailedParser.transpileExpr(entry)}.unbindFBO();`);
  }
  static appendSemicolon(line) {
    const t = line.trim();
    if (!t) return t;
    if (t.endsWith(";") || t.endsWith("{") || t.endsWith("}") || t.endsWith(");")) return t;
    return t + ";";
  }
  static isBackupPathReplaceDirective(line) {
    return /^\s*backUpPathReplace\s+\/((?:\\.|[^/])+)\/([dgimsuvy]*)\s*->\s*(.+?)\s*$/.test(line);
  }
  static inferBackupDefaultScope(str, outPath, backupScopeHint) {
    const hinted = String(backupScopeHint || "").trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
    if (hinted) return hinted;
    if (/parseTextC23\.shaderdsl\.ts/i.test(str || "")) return "parseTextC23";
    const m = String(outPath || "").match(/generatedParser([^\\/]+)\.ts$/i);
    if (!m) return "backups";
    const suffix = m[1] || "";
    return `parseText${suffix || ""}`;
  }
  static getNodeRequire() {
    try {
      const g = globalThis;
      if (typeof g.require === "function") return g.require;
      return (0, eval)("require");
    } catch {
      return null;
    }
  }
  /** Compile a numeric TS function in Node, returning WGSL and its lexical capture list. */
  static compileComputeFunction(callback) {
    const req = typeof require === "function" ? require : _DetailedParser.getNodeRequire();
    if (!req) throw new Error("Compute function translation requires the Node.js parser");
    return new ComputeFunctionCompiler(req("typescript")).compile(callback);
  }
  /** Describe the HTML template and native control replacements for package generation. */
  static htmlDocument(source, prefabs = []) {
    const req = typeof require === "function" ? require : _DetailedParser.getNodeRequire();
    if (!req) throw new Error("HTML document generation requires the Node.js parser");
    const ts = req("typescript");
    const visible = _DetailedParser.verbatimSource(source);
    const original = SourceProjection.originalView(visible);
    const expanded = /\bprefab\b/.test(original) ? _DetailedParser.prefabEngine(prefabs).expand(original) : original;
    const document2 = HtmlBlock.document(InlineWgsl.normalize(expanded), ts);
    for (const region of VerbatimTypeScript.regions(visible, ts)) {
      for (const control of VerbatimTypeScript.inspect(region.code, ts).controls) {
        const parsed = HtmlBlock.control(`${control.name} = ${control.kind} ${JSON.stringify(control.id)} ${["Slider", "NumberSelect"].includes(control.kind) ? "0:100" : control.kind === "Select" ? "[]" : ""}`, ts);
        if (!parsed) continue;
        const old = document2.controls.findIndex((item) => item?.name === control.name);
        if (old >= 0) document2.controls[old] = parsed;
        else document2.controls.push(parsed);
      }
    }
    return document2;
  }
  static {
    this.supportsVerbatimTypeScript = true;
  }
  /** Decode protected blocks without substituting their saved higher-level source. */
  static verbatimSource(source) {
    return source.split("\n").map((line) => {
      const code = VerbatimTypeScript.decodeLine(line);
      return code === void 0 ? line : `typescript {
${code}
}`;
    }).join("\n");
  }
  /** Restore source only for dependencies/metadata; execution always uses the visible raw TypeScript. */
  static dependencySource(source) {
    return SourceProjection.originalView(_DetailedParser.verbatimSource(source));
  }
  /** Provide the same prefab catalogue to package consumers and the editor. */
  static prefabEngine(definitions = []) {
    const req = typeof require === "function" ? require : _DetailedParser.getNodeRequire();
    if (!req) throw new Error("Prefab expansion requires the Node.js parser");
    return new PrefabEngine(req("typescript"), definitions);
  }
  static async readFileSafe(filePath) {
    try {
      const req = _DetailedParser.getNodeRequire();
      if (req) {
        const fs2 = req("fs");
        return await fs2.promises.readFile(filePath, "utf8");
      }
      const fs = await import("node:fs/promises");
      return await fs.readFile(filePath, "utf8");
    } catch {
      return null;
    }
  }
  static async writeFileSafe(filePath, content) {
    const req = _DetailedParser.getNodeRequire();
    if (req) {
      const fs2 = req("fs");
      const path2 = req("path");
      await fs2.promises.mkdir(path2.dirname(filePath), { recursive: true });
      await fs2.promises.writeFile(filePath, content, "utf8");
      return;
    }
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, content, "utf8");
  }
  static normalizeToggleLines(source) {
    if (/\btypescript\s*\{/.test(source)) {
      const req = typeof require === "function" ? require : _DetailedParser.getNodeRequire();
      if (!req) throw new Error("Verbatim TypeScript requires the Node.js parser");
      source = VerbatimTypeScript.protect(source, req("typescript"));
    }
    return analyzeToggleLines(InlineWgsl.normalize(source)).output;
  }
  static async resolveParseTextImports(source, baseDir, seen = /* @__PURE__ */ new Set()) {
    const req = _DetailedParser.getNodeRequire();
    const pathMod = req ? req("path") : await import("node:path");
    const cwd = (() => {
      try {
        return req ? req("process").cwd() : process.cwd();
      } catch {
        return ".";
      }
    })();
    const rootDir = baseDir || cwd;
    const lines = _DetailedParser.normalizeToggleLines(source).split(/\r?\n/);
    const out = [];
    for (const line of lines) {
      const m = line.match(/^\s*import\s+<([A-Za-z_][\w-]*)>\s+from\s+["']?(.+?\.txt)["']?\s*$/);
      if (!m) {
        out.push(line);
        continue;
      }
      const markerName = m[1];
      const rawPath = m[2].trim();
      const resolved = pathMod.resolve(rootDir, rawPath);
      if (seen.has(resolved)) {
        throw new Error(`Cyclic parseText import detected for <${markerName}> from ${resolved}`);
      }
      const imported = await _DetailedParser.readFileSafe(resolved);
      if (imported == null) {
        throw new Error(`Could not read parseText import <${markerName}> from ${resolved}`);
      }
      seen.add(resolved);
      const nested = await _DetailedParser.resolveParseTextImports(imported, pathMod.dirname(resolved), seen);
      seen.delete(resolved);
      out.push(`//<import:${markerName}:${rawPath}>`);
      out.push(nested);
      out.push(`//</import:${markerName}:${rawPath}>`);
    }
    return out.join("\n");
  }
  static extractPreservedSections(source) {
    const map = /* @__PURE__ */ new Map();
    const lines = source.split(/\r?\n/);
    let current = null;
    let bucket = [];
    for (const line of lines) {
      const open = line.trim().match(/^\/\/<([A-Za-z_][\w-]*)>\s*$/);
      if (open) {
        current = open[1];
        bucket = [];
        continue;
      }
      const close = line.trim().match(/^\/\/<\/([A-Za-z_][\w-]*)>\s*$/);
      if (close && current === close[1]) {
        map.set(current, [...bucket]);
        current = null;
        bucket = [];
        continue;
      }
      if (current) bucket.push(line);
    }
    return map;
  }
  static async extractImportsFromMain(mainTsPath) {
    if (!mainTsPath) return [];
    const source = await _DetailedParser.readFileSafe(mainTsPath);
    if (!source) return [];
    const lines = source.split(/\r?\n/);
    const imports = [];
    let current = [];
    let readingImport = false;
    for (const line of lines) {
      const trimmed = line.trim();
      if (!readingImport && trimmed.startsWith("import ")) {
        readingImport = true;
        current = [line];
        if (trimmed.endsWith(";")) {
          imports.push(current.join("\n"));
          current = [];
          readingImport = false;
        }
        continue;
      }
      if (readingImport) {
        current.push(line);
        if (trimmed.endsWith(";")) {
          imports.push(current.join("\n"));
          current = [];
          readingImport = false;
        }
        continue;
      }
      if (imports.length && trimmed.length && !trimmed.startsWith("import ")) {
        break;
      }
    }
    return _DetailedParser.ensureOpenGLHelpersImport(_DetailedParser.ensureMeshCapsuleImport(imports));
  }
  static ensureMeshCapsuleImport(imports) {
    const idx = imports.findIndex((i) => /from\s+["'][^"']*(?:webglCapsules|parser\/registryModules\/capsules)\.js["']/.test(i));
    if (idx < 0) return imports;
    const imp = imports[idx];
    const m = imp.match(/import\s*{([\s\S]*?)}\s*from\s*["'][^"']*(?:webglCapsules|parser\/registryModules\/capsules)\.js["'];?/);
    if (!m) return imports;
    const names = m[1].split(",").map((s) => s.trim()).filter(Boolean);
    if (!names.includes("MeshFillerProgram")) names.push("MeshFillerProgram");
    if (!names.includes("SolidMeshRenderingProgram")) names.push("SolidMeshRenderingProgram");
    if (!names.includes("DynamicSolidMeshRenderingProgram")) names.push("DynamicSolidMeshRenderingProgram");
    imports[idx] = `import { ${[...new Set(names)].join(", ")} } from "/Code/WebGL/parser/registryModules/capsules.js";`;
    return imports;
  }
  static ensureOpenGLHelpersImport(imports) {
    const helperNames = ["__prepareMathFunction", "__mountGlobalBlocks"];
    const idx = imports.findIndex((i) => /from\s+["'][^"']*opengl\.js["']/.test(i));
    if (idx < 0) {
      imports.push(`import { ${helperNames.join(", ")} } from "/Code/opengl/opengl.js";`);
      return imports;
    }
    const imp = imports[idx];
    const m = imp.match(/import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["']/);
    if (!m) return imports;
    const names = m[1].split(",").map((s) => s.trim()).filter(Boolean);
    helperNames.forEach((h) => {
      if (!names.includes(h)) names.push(h);
    });
    imports[idx] = `import { ${[...new Set(names)].join(", ")} } from "${m[2]}";`;
    return imports;
  }
  static extractAliasesAndCore(rawLine) {
    let aliases = [];
    let leftAliases = [];
    let rightAliases = [];
    let core = rawLine.trim().replace(/;\s*$/, "");
    const leftMatch = core.match(/^\s*([a-zA-Z_]\w*(?:\s*\|=\s*[a-zA-Z_]\w*)*)\s*=/);
    if (leftMatch) {
      leftAliases = leftMatch[1].split(/\|=/).map((s) => s.trim()).filter(Boolean);
      aliases.push(...leftAliases);
      core = core.slice(leftMatch[0].length).trim();
    }
    const rightMatch = core.match(/\|=\s*([a-zA-Z_]\w*(?:\s*[,|]\s*[a-zA-Z_]\w*)*)\s*$/);
    if (rightMatch) {
      rightAliases = rightMatch[1].split(/[,|]/).map((s) => s.trim()).filter(Boolean);
      aliases.push(...rightAliases);
      core = core.slice(0, rightMatch.index).trim();
    }
    aliases = [...new Set(aliases)];
    return { aliases, core, leftAliases, rightAliases };
  }
  static normalizeObjectName(line) {
    const match = line.match(/^\s*([A-Z][A-Za-z0-9_]*)\s+([A-Za-z_]\w*(?:\s*\|\s*[A-Za-z_]\w*)*)\s+(.+)$/);
    if (!match || !_DetailedParser.ObjectRegistry[match[1]]) return line;
    if (!_DetailedParser.NamedParamsOnlyObjects.has(match[1]) && !match[2].startsWith("_")) return line;
    if (_DetailedParser.NamedParamsOnlyObjects.has(match[1]) && !/^[A-Za-z_]\w*\s*=/.test(match[3])) return line;
    return `${match[2].split(/\s*\|\s*/).join(" |= ")} = ${match[1]} ${match[3]}`;
  }
  static transpileUniformLine(programRef, line) {
    const shortMatch = line.match(/^\{([a-zA-Z_]\w*)\}([iuf])\s*$/);
    if (shortMatch) {
      const [, shortName, shortSuffix] = shortMatch;
      const expr2 = _DetailedParser.transpileExpr(`{${shortName}}`);
      return [`${programRef}.uNum("${shortName}", ${shortSuffix === "f"}, ${shortSuffix === "u"}).set(${expr2});`];
    }
    const vectorMatch = line.match(/^(\w+)\s*=\s*(.+?)(?:(i|u|f)?v([2-4]))\s*$/);
    if (vectorMatch) {
      const [, name2, rawValue3, rawScalarSuffix, rawDim] = vectorMatch;
      const dim = Number.parseInt(rawDim, 10);
      const scalarSuffix = rawScalarSuffix || "f";
      return [
        `${programRef}.uVec("${name2}", ${dim}, ${scalarSuffix === "f"}, ${scalarSuffix === "u"}).set(${_DetailedParser.transpileUniformVectorExpr(rawValue3, dim)});`
      ];
    }
    const m = line.match(/^(\w+)\s*=\s*(.+?)([iuf])?\s*$/);
    if (!m) return [`// TODO(uniform): ${line}`];
    const [, name, rawValue2, rawSuffix] = m;
    const suffix = rawSuffix || "f";
    const isFloat = suffix === "f";
    const isUnsigned = suffix === "u";
    const value = rawValue2.trim();
    if (value.startsWith("vec3(") && value.endsWith(")")) {
      const inside = value.slice(5, -1);
      const comps = _DetailedParser.splitTopLevelByChar(inside, ",").map((x) => _DetailedParser.transpileExpr(x));
      return [
        `${programRef}.uVec("${name}", 3, ${isFloat}, ${isUnsigned}).set([${comps.join(", ")}]);`
      ];
    }
    const expr = _DetailedParser.transpileExpr(rawValue2);
    return [`${programRef}.uNum("${name}", ${isFloat}, ${isUnsigned}).set(${expr});`];
  }
  static transpileUniformVectorExpr(rawValue2, dimension) {
    const expr = _DetailedParser.transpileExpr(rawValue2);
    const dim = Math.max(2, Math.min(4, ~~dimension));
    return `(()=>{ const __src:any = ${expr}; const __arr:any[] = Array.isArray(__src) ? [...__src] : [__src]; if(__arr.length === 1){ return Array(${dim}).fill(__arr[0]); } const __out:any[] = []; for(let __i = 0; __i < ${dim}; __i++){ __out.push(__i < __arr.length ? __arr[__i] : 0); } return __out; })()`;
  }
  static transpileProgramObject(aliases, core) {
    const m = core.match(/^Program(?:\s+(.+))?$/);
    if (!m || aliases.length === 0) return null;
    const firstAlias = aliases[0];
    let argRaw = (m[1] || "").trim();
    if (!argRaw) argRaw = firstAlias;
    let argJs = "";
    if (/^["']/.test(argRaw)) argJs = argRaw;
    else if (argRaw.startsWith("{") && argRaw.endsWith("}")) argJs = _DetailedParser.transpileExpr(argRaw);
    else argJs = JSON.stringify(argRaw);
    const out = [
      `if(!WebGLMan.stWebGLMan.gl) WebGLMan.setGL(gl);`,
      `var ${firstAlias} = WebGLMan.program(-1, ${argJs});`,
      `lastUsedProgram = ${firstAlias};`
    ];
    for (const alias of aliases.slice(1)) {
      out.push(`var ${alias} = ${firstAlias};`);
    }
    return out;
  }
  static ensureAliasesForClass(aliases, className, declaredVars) {
    const out = aliases.filter(Boolean);
    if (out.length === 0) {
      const base = className.charAt(0).toLowerCase() + className.slice(1);
      let candidate = base;
      let counter = 2;
      while (declaredVars.has(candidate)) {
        candidate = `${base}${counter++}`;
      }
      out.push(candidate);
    }
    out.forEach((a) => declaredVars.add(a));
    return out;
  }
  static transpileCamera3DObject(aliases, core) {
    const m = core.match(/^Camera3D(?:\s+(.+))?$/);
    if (!m || aliases.length === 0) return null;
    const firstAlias = aliases[0];
    const paramsStr = (m[1] || "").trim();
    const split = _DetailedParser.splitParamsAndChainTokens(paramsStr);
    const params = /* @__PURE__ */ new Map();
    if (split.params.length) {
      for (const token of split.params) {
        const pm = token.match(/^([a-zA-Z_]\w*)=(.+)$/);
        if (!pm) continue;
        params.set(pm[1], _DetailedParser.transpileExpr(pm[2]));
      }
    }
    const ordered = [
      params.get("pos"),
      params.get("fov"),
      params.get("aspectRatio") ?? params.get("ratio"),
      params.get("near"),
      params.get("far"),
      params.get("walkspeed") ?? params.get("speed")
    ];
    while (ordered.length && ordered[ordered.length - 1] === void 0) ordered.pop();
    const ctorArgs = ordered.map((v) => v === void 0 ? "undefined" : v).join(", ");
    const out = [`var ${firstAlias} = new Camera3D(${ctorArgs});`];
    for (const chain of split.chains) out.push(`${firstAlias}${chain};`);
    for (const alias of aliases.slice(1)) {
      out.push(`var ${alias} = ${firstAlias};`);
    }
    return out;
  }
  static transpileTexture2DArrayObject(aliases, core) {
    const m = core.match(/^(texture2DArray|texture3DArray|tex3DArray|tex3D)\s+([\s\S]+)$/);
    if (!m || aliases.length === 0) return null;
    const tokens = _DetailedParser.splitByWhitespaceTopLevel(m[2]);
    if (tokens.length < 5) return null;
    const firstAlias = aliases[0];
    const format = tokens[0];
    const dataExpr = _DetailedParser.transpileExpr(tokens[1]);
    const nameArg = tokens[2].startsWith('"') || tokens[2].startsWith("'") ? tokens[2] : JSON.stringify(tokens[2]);
    const texUnit = _DetailedParser.normalizeTexUnitToken(tokens[3]);
    const sizeToken = tokens.slice(4).join(" ");
    const sizeExpr = _DetailedParser.transpileSizeToken(sizeToken);
    const out = [
      `var ${firstAlias} = lastUsedProgram?.${m[1] === "texture2DArray" ? "texture2DArray" : "texture3DArray"}?.({`,
      `    format: (TexExamples as any).${format},`,
      `    data: ${dataExpr},`,
      `    name: ${nameArg},`,
      `    texUnit: ${texUnit},`,
      `    size: ${sizeExpr}`,
      `});`
    ];
    for (const alias of aliases.slice(1)) {
      out.push(`var ${alias} = ${firstAlias};`);
    }
    return out;
  }
  static transpileEscapedDestructuring(line, declaredVars) {
    const m = line.match(/^\[\s*([^\]]+)\s*\]\s*=\s*\$(\w+)\$\(([\s\S]*)\)$/);
    if (!m) return null;
    const vars = m[1].split(",").map((v) => v.trim()).filter(Boolean);
    const funcName = m[2].trim();
    const argsRaw = m[3].trim();
    const out = [];
    const undeclared = vars.filter((v) => !declaredVars.has(v));
    if (undeclared.length > 0) {
      out.push(`var ${undeclared.join(", ")};`);
      undeclared.forEach((v) => declaredVars.add(v));
    }
    const args = argsRaw ? _DetailedParser.splitTopLevelByChar(argsRaw, ",").map((a) => _DetailedParser.transpileExpr(a)).join(", ") : "";
    const tuple = `[${vars.join(", ")}]`;
    out.push(`${tuple} = ${funcName}(${args});`);
    return out;
  }
  static transpileSimpleStatement(line, declaredVars) {
    const out = [];
    line = _DetailedParser.normalizeObjectName(line);
    const swap = /^swap\s*\{([^{}]+)\}$/.exec(line.trim());
    if (swap) {
      const names = _DetailedParser.splitTopLevelByChar(swap[1], ",").map((x) => x.trim());
      if (names.length < 2 || names.some((name) => !/^[A-Za-z_]\w*$/.test(name))) throw new Error(`swap invalido: ${line}`);
      return [`[${names.join(", ")}] = [${[...names.slice(1), names[0]].join(", ")}];`];
    }
    const swapPair = /^([A-Za-z_]\w*)\s*<=>\s*([A-Za-z_]\w*)$/.exec(line.trim());
    if (swapPair) return [`[${swapPair[1]}, ${swapPair[2]}] = [${swapPair[2]}, ${swapPair[1]}];`];
    for (const transpile of _DetailedParser.RegistryTranspilers) {
      const result = transpile(line, declaredVars);
      if (result) return result;
    }
    const unbindFBO = /^unbindFBO\s+([A-Za-z_]\w*)$/.exec(line.trim());
    if (unbindFBO) return [`${unbindFBO[1]}.unbindFBO();`];
    const transfer = /^([A-Za-z_]\w*)\s*<=\s*([A-Za-z_]\w*)$/.exec(line.trim());
    if (transfer) {
      const [, left, right] = transfer;
      const leftTexture = _DetailedParser.transpileTexAliasToTextureVar.get(left);
      const rightTexture = _DetailedParser.transpileTexAliasToTextureVar.get(right);
      if (leftTexture && !rightTexture) {
        return [`${leftTexture}.fill(${right});`];
      }
      if (!leftTexture && rightTexture) {
        return [
          `(()=>{ const __target:any = ${left}; const __values = ${rightTexture}.read();`,
          `if (!Array.isArray(__target)) throw new Error("Texture read target must be a resizable array: ${left}");`,
          `__target.length = 0; for (const __value of __values) __target.push(__value); })();`
        ];
      }
      throw new Error(`Transferencia <= ambigua: ${line}`);
    }
    const escaped = _DetailedParser.transpileEscapedDestructuring(line, declaredVars);
    if (escaped) return escaped;
    const singleLineIfMatch = line.match(/^if\s*\(([\s\S]+)\)\s+(.+)$/);
    if (singleLineIfMatch && !singleLineIfMatch[2].trim().startsWith("{")) {
      const [, condRaw, stmtRaw] = singleLineIfMatch;
      const inner = _DetailedParser.transpileSimpleStatement(stmtRaw.trim(), declaredVars);
      if (!inner.length) return [];
      if (inner.length === 1) return [`if(${_DetailedParser.transpileExpr(condRaw)}) ${inner[0]}`];
      return [
        `if(${_DetailedParser.transpileExpr(condRaw)}){`,
        ...inner.map((x) => `    ${x}`),
        `}`
      ];
    }
    const letMatch = line.match(/^(?:[A-Za-z_]\w*-\s*)?(let|var)\s+(?:derived\s+)?([a-zA-Z_]\w*)(?:\s*=\s*([\s\S]+))?$/);
    if (letMatch) {
      const [, declKw, name, valueRaw] = letMatch;
      if (declaredVars.has(name)) {
        if (valueRaw === void 0) return [`${name} = undefined;`];
        return [`${name} = ${_DetailedParser.transpileExpr(valueRaw)};`];
      }
      declaredVars.add(name);
      if (valueRaw === void 0) return [`${declKw} ${name};`];
      return [`${declKw} ${name} = ${_DetailedParser.transpileExpr(valueRaw)};`];
    }
    const framebufferInline = _DetailedParser.transpileFramebufferInline(line, declaredVars);
    if (framebufferInline) return framebufferInline;
    const useMatch = line.match(/^(lduse|use)\s+(.+)$/);
    if (useMatch) {
      const kind = useMatch[1];
      const obj = _DetailedParser.transpileExpr(useMatch[2]);
      if (kind === "lduse") {
        _DetailedParser.transpileLastUsedProgramExpr = obj;
        const vertFilter = _DetailedParser.transpileShaderFilterFactory("vert", `${obj}.vertPath`);
        const fragFilter = _DetailedParser.transpileShaderFilterFactory("frag", `${obj}.fragPath`);
        return [
          `await ${obj}.loadProgram(${obj}.vertPath, ${obj}.fragPath, ${vertFilter}, ${fragFilter});`,
          `await ${obj}.use?.();`,
          `lastUsedProgram = ${obj};`
        ];
      }
      _DetailedParser.transpileLastUsedProgramExpr = obj;
      return [
        `await ${obj}.use?.();`,
        `lastUsedProgram = ${obj};`
      ];
    }
    const viewportSimpleMatch = line.match(/^viewport\s+(\[[\s\S]+\])$/);
    if (viewportSimpleMatch) {
      const viewExpr = _DetailedParser.transpileExpr(viewportSimpleMatch[1]);
      return [
        `lastUsedProgram?.use?.();`,
        `lastUsedProgram?.setViewport(...${viewExpr});`
      ];
    }
    const viewportMatch = line.match(/^viewport\s+([^\s]+)\s+(.+)$/);
    if (viewportMatch) {
      if (viewportMatch[1].startsWith("[")) {
        const viewExpr2 = _DetailedParser.transpileExpr(`${viewportMatch[1]} ${viewportMatch[2]}`.trim());
        return [
          `lastUsedProgram?.use?.();`,
          `lastUsedProgram?.setViewport(...${viewExpr2});`
        ];
      }
      const prog = _DetailedParser.transpileExpr(viewportMatch[1]);
      const viewExpr = _DetailedParser.transpileExpr(viewportMatch[2]);
      return [
        `${prog}.use?.();`,
        `${prog}.setViewport(...${viewExpr});`
      ];
    }
    const drawTrianglesSimpleMatch = line.match(/^drawTriangles\s*$/);
    if (drawTrianglesSimpleMatch) {
      return [`lastUsedProgram?.drawArrays("TRIANGLES", 0, 6);`];
    }
    const drawTrianglesMatch = line.match(/^drawTriangles\s+([\s\S]+?)\s+([\s\S]+)$/);
    if (drawTrianglesMatch) {
      return [`lastUsedProgram?.drawArrays("TRIANGLES", ${_DetailedParser.transpileExpr(drawTrianglesMatch[1])}, ${_DetailedParser.transpileExpr(drawTrianglesMatch[2])});`];
    }
    const logFBOMatch = line.match(/^logFBO\s+([A-Za-z_]\w*)\s+([^\s]+)\s+(\[[^\]]+\])\s+([^\s]+)(?:\s+dim\s*=\s*([^\s]+))?(?:\s+(.+))?$/);
    if (logFBOMatch) {
      const [, fboRef, attachmentRaw, rectRaw, formatRaw, dimRaw, labelRaw] = logFBOMatch;
      const rectItems = _DetailedParser.splitTopLevelByChar(rectRaw.slice(1, -1), ",").map((x2) => _DetailedParser.transpileExpr(x2.trim()));
      const [x = "0", y = "0", w = "1", h = "1"] = rectItems;
      const dimExpr = dimRaw ? _DetailedParser.transpileExpr(dimRaw) : "4";
      const formatExpr = _DetailedParser.transpileTextureFormatToken(formatRaw);
      const labelExpr = labelRaw ? _DetailedParser.transpileExpr(labelRaw) : JSON.stringify(`${fboRef} ${attachmentRaw} ${rectRaw}`);
      return [
        `console.log(Array.from(${fboRef}.readColorAttachment(${_DetailedParser.transpileExpr(attachmentRaw)}, ${x}, ${y}, ${w}, ${h}, ${formatExpr}, ${dimExpr})), ${labelExpr});`
      ];
    }
    const backupStoreMatch = line.match(/^backUp\s+store\s+([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\s*(?:\/([\s\S]*))?$/i);
    if (backupStoreMatch) {
      const [, valueRaw, pathRaw] = backupStoreMatch;
      const pathExpr = pathRaw !== void 0 ? JSON.stringify(pathRaw.trim()) : "undefined";
      return [`void backupRuntime.store(${_DetailedParser.transpileExpr(valueRaw)}, ${JSON.stringify(valueRaw)}, ${pathExpr});`];
    }
    const backupRestoreMatch = line.match(/^backUp\s+restore\s+([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\s+\/([\s\S]+)$/i);
    if (backupRestoreMatch) {
      const [, targetRaw, pathRaw] = backupRestoreMatch;
      const targetExpr = _DetailedParser.transpileExpr(targetRaw);
      return [`${targetExpr} = await backupRuntime.restoreInto(${targetExpr}, ${JSON.stringify(pathRaw.trim())});`];
    }
    const backupLogMatch = line.match(/^backUp\s+log\s+\/?([\s\S]+)$/i);
    if (backupLogMatch) {
      return [`await backupRuntime.log(${JSON.stringify(backupLogMatch[1].trim())});`];
    }
    const depthTestMatch = line.match(/^depthTest\s+(.+)$/);
    if (depthTestMatch) {
      return [`if(lastUsedProgram) lastUsedProgram.isDepthTest = ${_DetailedParser.transpileExpr(depthTestMatch[1])};`];
    }
    if (line.trim() === "start") return ['if (typeof __mountGlobalBlocks === "function") __mountGlobalBlocks(__globalBlocks, addFunc);', "start();"];
    if (line.trim() === "startAsync") return ['if (typeof __mountGlobalBlocks === "function") __mountGlobalBlocks(__globalBlocks, addFunc);', "await startAsync();"];
    const logMatch = line.match(/^log\s+(.+)$/);
    if (logMatch) {
      const args = _DetailedParser.splitByWhitespaceTopLevel(logMatch[1]).map((t) => _DetailedParser.transpileExpr(t));
      return [`console.log(${args.join(", ")});`];
    }
    const { aliases, core, leftAliases, rightAliases } = _DetailedParser.extractAliasesAndCore(line);
    const inferredClass = core.match(/^([A-Z][A-Za-z0-9_]*)\b/)?.[1];
    const objectAliases = inferredClass ? [..._DetailedParser.ensureAliasesForClass(leftAliases, inferredClass, declaredVars), ...rightAliases] : aliases;
    rightAliases.forEach((alias) => declaredVars.add(alias));
    if (objectAliases.length > 0) {
      const asProgram = _DetailedParser.transpileProgramObject(objectAliases, core);
      if (asProgram) return asProgram;
      const asCamera = _DetailedParser.transpileCamera3DObject(objectAliases, core);
      if (asCamera) return asCamera;
      const asTexArray = _DetailedParser.transpileTexture2DArrayObject(objectAliases, core);
      if (asTexArray) return asTexArray;
    }
    const assignMatch = line.match(/^([a-zA-Z_]\w*)\s*([+\-*/]?=)\s*([\s\S]+)$/);
    if (assignMatch && !line.includes("==")) {
      const [, name, op, value] = assignMatch;
      return [`${name} ${op} ${_DetailedParser.transpileExpr(value)};`];
    }
    out.push(_DetailedParser.appendSemicolon(_DetailedParser.transpileExpr(line)));
    return out;
  }
  static async transpileToFile(str, outPath, mainImportsPath, backupScopeHint, preserveGeneratedSections = true, runtimeFeatureFlags = {}, registryModules = [], externalRegistryModules = [], compileOptions = {}) {
    const req = _DetailedParser.getNodeRequire();
    const pathMod = req ? req("path") : await import("node:path");
    const parseBaseDir = outPath ? pathMod.dirname(outPath) : void 0;
    str = await _DetailedParser.resolveParseTextImports(str, parseBaseDir);
    if (/\bprefab\b/.test(str)) str = InlineWgsl.normalize(_DetailedParser.prefabEngine(compileOptions.prefabs).expand(str));
    const dependencySource = _DetailedParser.dependencySource(str);
    const visibleSource = _DetailedParser.verbatimSource(str);
    _DetailedParser.activateRegistries(dependencySource + "\n" + visibleSource, registryModules, externalRegistryModules);
    let resolvedMainPath = mainImportsPath;
    if (!resolvedMainPath) {
      try {
        const path = req?.("path");
        resolvedMainPath = path ? path.join(path.dirname(outPath), "main.ts") : void 0;
      } catch {
        resolvedMainPath = void 0;
      }
    }
    const imports = await _DetailedParser.extractImportsFromMain(resolvedMainPath);
    const previousSource = preserveGeneratedSections ? await _DetailedParser.readFileSafe(outPath) : null;
    const preserved = previousSource ? _DetailedParser.extractPreservedSections(previousSource) : /* @__PURE__ */ new Map();
    const processed = str.replaceAll("	", "    ");
    let lines = processed.split("\n").map((l) => _DetailedParser.stripInlineComment(l).replace(/\r/g, ""));
    const extractedShaderFilters = _DetailedParser.extractShaderFilterLines(lines);
    const dependencyFilters = _DetailedParser.extractShaderFilterLines(InlineWgsl.normalize(dependencySource).split("\n")).filterLines;
    _DetailedParser.loadTranspileShaderFiltersFromLines(dependencyFilters);
    const featureContext = {
      source: lines.join("\n") + "\n" + dependencySource + "\n" + visibleSource,
      backupScope: _DetailedParser.inferBackupDefaultScope(str, outPath, backupScopeHint),
      shaderFilterRules: _DetailedParser.buildTranspiledShaderFilterRulesSource()
    };
    const enabledFeatures = [];
    for (const feature of _DetailedParser.runtimeFeatures) {
      const configured = runtimeFeatureFlags[feature.id];
      const detected = feature.detectUse(featureContext);
      if (configured === false && detected === true) {
        throw new Error(`Runtime feature '${feature.id}' is required by this DSL but disabled in shaderdsl.config.json`);
      }
      if (configured === true || configured === void 0 && detected === true) {
        enabledFeatures.push(await feature.load());
      }
    }
    lines = extractedShaderFilters.lines;
    lines = _DetailedParser.joinIndentedLines(lines);
    const computeEnabled = enabledFeatures.some((feature) => feature.imports.some((line) => line.includes("ComputeRuntime")));
    const htmlEnabled = enabledFeatures.some((feature) => feature.imports.some((line) => line.includes("HtmlUI")));
    const htmlControls = /* @__PURE__ */ new Set();
    const htmlSteps = /* @__PURE__ */ new Set();
    const mathPrograms = /* @__PURE__ */ new Set();
    let activeMathProgram;
    const body = [];
    const declaredVars = /* @__PURE__ */ new Set();
    _DetailedParser.transpileTexAliasToUniform = /* @__PURE__ */ new Map();
    _DetailedParser.transpileTexAliasToTextureVar = /* @__PURE__ */ new Map();
    _DetailedParser.transpileTexDeclaredNames = /* @__PURE__ */ new Set();
    _DetailedParser.transpileProgramOutAliases = /* @__PURE__ */ new Map();
    _DetailedParser.transpileTemplateBlocks = /* @__PURE__ */ new Map();
    _DetailedParser.transpileFunctionBlocks = /* @__PURE__ */ new Map();
    let indent = 0;
    const ind = () => "    ".repeat(indent);
    let scaffoldInserted = false;
    const blockStack = [];
    const usedMarkers = /* @__PURE__ */ new Set();
    let globalBlockSerial = 0;
    const insertScaffold = () => {
      if (scaffoldInserted) return;
      body.push(`var lastUsedProgram: any = null;`);
      body.push(`var lastFillerProgram: any = null;`);
      body.push(`void lastFillerProgram;`);
      body.push(`var __globalBlocks: Array<{priority:number, order:number, fn:(dt:any)=>any}> = [];`);
      for (const module2 of _DetailedParser.activeRegistryModules) body.push(...module2.browserSetup || []);
      for (const feature of enabledFeatures) body.push(...feature.setup(featureContext));
      scaffoldInserted = true;
    };
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const line = _DetailedParser.stripInlineDslTags(raw.trim());
      if (!line) continue;
      if (htmlEnabled && /^html\s+["']/.test(line)) continue;
      if (_DetailedParser.isBackupPathReplaceDirective(line)) continue;
      const marker = line.match(/^<(?:\/)?([A-Za-z_][\w-]*)(?:\/)?>$/);
      if (marker) {
        const name = marker[1];
        if (/^__ProjectionStart_\d+$/.test(name)) insertScaffold();
        usedMarkers.add(name);
        body.push(`${ind()}//<${name}>`);
        const kept = preserved.get(name) || [];
        kept.forEach((k) => body.push(k));
        body.push(`${ind()}//</${name}>`);
        continue;
      }
      insertScaffold();
      const currentBlock = blockStack[blockStack.length - 1];
      const verbatim = VerbatimTypeScript.decodeLine(line);
      if (verbatim !== void 0 && !currentBlock?.buffer) {
        const nodeRequire = typeof require === "function" ? require : _DetailedParser.getNodeRequire();
        if (!nodeRequire) throw new Error("Verbatim TypeScript requires the Node.js parser");
        const info = VerbatimTypeScript.inspect(verbatim, nodeRequire("typescript"));
        info.declared.forEach((name) => declaredVars.add(name));
        info.controls.forEach((control) => htmlControls.add(control.name));
        info.steps.forEach((name) => htmlSteps.add(name));
        info.kernels.forEach((name) => {
          mathPrograms.add(name);
          activeMathProgram = name;
        });
        body.push(verbatim);
        continue;
      }
      if (computeEnabled && !currentBlock?.buffer) {
        const shaderDeclaration = /^(?:(let|const|var)\s+)?([A-Za-z_]\w*)\s*=\s*wgsl\s*\(/.exec(line);
        if (shaderDeclaration) {
          const [, keyword, name] = shaderDeclaration;
          const code = line.replace(/^(?:(?:let|const|var)\s+)?[A-Za-z_]\w*\s*=/, `${declaredVars.has(name) ? name : `${keyword ?? "var"} ${name}`} =`);
          body.push(`${ind()}${_DetailedParser.appendSemicolon(code)}`);
          declaredVars.add(name);
          continue;
        }
      }
      if (htmlEnabled && !currentBlock?.buffer) {
        const nodeRequire = typeof require === "function" ? require : _DetailedParser.getNodeRequire();
        if (!nodeRequire) throw new Error("HTML DSL requires the Node parser");
        const ts = nodeRequire("typescript");
        if (/^html\s+["']/.test(line)) continue;
        const control = HtmlBlock.control(line, ts);
        if (control) {
          if (declaredVars.has(control.name)) throw new Error(`Control variable already declared: ${control.name}`);
          body.push(`${ind()}var ${control.name} = htmlUI.control(${JSON.stringify(control.kind)}, ${JSON.stringify(control.id)}, { ${control.options} });`);
          declaredVars.add(control.name);
          htmlControls.add(control.name);
          continue;
        }
        const callback = HtmlBlock.callback(line);
        if (callback) {
          if (!callback.step && !htmlControls.has(callback.name)) throw new Error(`Event control not declared: ${callback.name}`);
          if (callback.step && declaredVars.has(callback.name)) throw new Error(`Step already declared: ${callback.name}`);
          const contents = ComputeBlock.take(lines, i, ts);
          lines.splice(i + 1, contents.end - i, ...HtmlBlock.statements(contents.body, ts), "}");
          body.push(`${ind()}${callback.header}`);
          indent++;
          blockStack.push({ kind: "htmlCallback", name: callback.name, ifDepth: 0, loopCount: 0 });
          if (callback.step) {
            declaredVars.add(callback.name);
            htmlSteps.add(callback.name);
          }
          continue;
        }
        const stepCall = /^([A-Za-z_]\w*)\(\s*\)\s*;?$/.exec(line);
        if (stepCall && htmlSteps.has(stepCall[1])) {
          body.push(`${ind()}await ${stepCall[1]}();`);
          continue;
        }
        const transfer = HtmlBlock.transfer(line, htmlControls, ts);
        if (transfer) {
          body.push(`${ind()}${transfer}`);
          continue;
        }
        const configure = /^([A-Za-z_]\w*)\.(?:configure|choices)\s*\(/.exec(line);
        if (configure && htmlControls.has(configure[1])) {
          body.push(`${ind()}${line.replace(/;?$/, ";")}`);
          continue;
        }
      }
      if (computeEnabled && !currentBlock?.buffer) {
        const nodeRequire = typeof require === "function" ? require : _DetailedParser.getNodeRequire();
        if (!nodeRequire) throw new Error("compute requires the Node.js parser");
        const ts = nodeRequire("typescript");
        if (/^program\s+/.test(line) && line.endsWith("{")) {
          const candidate = ComputeBlock.take(lines, i, ts);
          if (MathProgramBlock.definition(candidate.body, ts) !== void 0) {
            const program = MathProgramBlock.program(line, candidate.body, declaredVars, ts);
            program.code.forEach((code) => body.push(`${ind()}${code}`));
            mathPrograms.add(program.name);
            activeMathProgram = program.name;
            i = candidate.end;
            continue;
          }
        }
        const useMath = /^use\s+([A-Za-z_]\w*)\s*;?$/.exec(line);
        if (useMath) {
          if (mathPrograms.has(useMath[1])) {
            activeMathProgram = useMath[1];
            body.push(`${ind()}computeRuntime.use(${useMath[1]});`);
            continue;
          }
          activeMathProgram = void 0;
        }
        if (activeMathProgram && /^uniforms\s*\{/.test(line)) {
          const selection = ComputeBlock.take(lines, i, ts);
          body.push(`${ind()}${activeMathProgram}.uniforms(() => (${MathProgramBlock.overrides(selection.body.replace(/\n/g, ","), ts)}));`);
          i = selection.end;
          continue;
        }
        const mathAssignment = MathProgramBlock.assignment(line, declaredVars, ts, String(i));
        if (mathAssignment) {
          mathAssignment.forEach((code) => body.push(`${ind()}${code}`));
          continue;
        }
        const callback = ComputeBlock.callbackCall(lines, i, ts);
        if (callback) {
          body.push(`${ind()}${callback.code}`);
          i = callback.end;
          continue;
        }
        if (/^(?:compute|renderGPU)(?:\s+[A-Za-z_]\w*)?\s*\{$/.test(line) || /^gpuStruct\s+[A-Za-z_]\w*\s*\{$/.test(line)) {
          const ts2 = nodeRequire("typescript");
          const compute = ComputeBlock.take(lines, i, ts2);
          const emitted = line.startsWith("gpuStruct") ? ComputeBlock.structure(line, compute.body, declaredVars, ts2) : ComputeBlock.transpile(line, compute.body, lines.join("\n"), declaredVars, ts2);
          emitted.forEach((code) => body.push(`${ind()}${code}`));
          i = compute.end;
          continue;
        }
        if (/^gpuStruct\s+[A-Za-z_]\w*\s+from\s+/.test(line)) {
          ComputeBlock.structure(line, void 0, declaredVars, nodeRequire("typescript")).forEach((code) => body.push(`${ind()}${code}`));
          continue;
        }
        if (/^(?:let|var|const)\s+[A-Za-z_]\w*\s*=/.test(line)) {
          const fn = ComputeBlock.functionDeclaration(lines, i, nodeRequire("typescript"));
          if (fn) {
            body.push(`${ind()}${fn.code}`);
            declaredVars.add(fn.name);
            i = fn.end;
            continue;
          }
        }
      }
      if (currentBlock?.kind === "uniforms") {
        if (line === "}") {
          blockStack.pop();
          continue;
        }
        const tplCall = line.match(/^([A-Za-z_]\w*)(?:\s+(.+))?$/);
        if (tplCall) {
          const tpl = _DetailedParser.transpileTemplateBlocks.get(tplCall[1]);
          if (tpl?.kind === "uniforms") {
            const programsForTpl = tplCall[2] ? tplCall[2].split(",").map((s) => _DetailedParser.transpileExpr(s.trim())).filter(Boolean) : currentBlock.uniformPrograms && currentBlock.uniformPrograms.length ? currentBlock.uniformPrograms : ["lastUsedProgram"];
            const tplHasExplicitProgram = !!tplCall[2]?.trim();
            for (const p of programsForTpl) {
              if (tplHasExplicitProgram) body.push(`${ind()}${p}.use?.();`);
              for (const uniLine of tpl.lines) {
                const uniLines = _DetailedParser.transpileUniformLine(p, uniLine);
                uniLines.forEach((l) => body.push(`${ind()}${l}`));
              }
            }
            continue;
          }
        }
        const programs = currentBlock.uniformPrograms && currentBlock.uniformPrograms.length ? currentBlock.uniformPrograms : ["lastUsedProgram"];
        for (const p of programs) {
          const uniLines = _DetailedParser.transpileUniformLine(p, line);
          uniLines.forEach((l) => body.push(`${ind()}${l}`));
        }
        continue;
      }
      if (currentBlock && ["groupedLet", "resource", "programBlock", "rebind", "framebufferBlock", "unbindFBOBlock", "templateBlock", "functionBlock", "drawCallBlock"].includes(currentBlock.kind)) {
        if (currentBlock.kind === "drawCallBlock") {
          if (line === "}") {
            if ((currentBlock.nestedDepth || 0) > 0) {
              currentBlock.nestedDepth = (currentBlock.nestedDepth || 0) - 1;
              (currentBlock.buffer ||= []).push(line);
              continue;
            }
          } else {
            if (/\{\s*$/.test(line)) currentBlock.nestedDepth = (currentBlock.nestedDepth || 0) + 1;
            (currentBlock.buffer ||= []).push(line);
            continue;
          }
        }
        if (line === "}") {
          const closing = blockStack.pop();
          const buffered = closing.buffer || [];
          let emitted = [];
          if (closing.kind === "groupedLet") {
            emitted = _DetailedParser.transpileGroupedLetBlock(closing.sourceToken, buffered, declaredVars, closing.groupedDecl || "let");
          } else if (closing.kind === "resource") {
            emitted = _DetailedParser.transpileResourceBlock(closing.name, buffered, declaredVars);
          } else if (closing.kind === "programBlock") {
            emitted = _DetailedParser.transpileProgramBlock(closing.name, buffered, declaredVars);
          } else if (closing.kind === "rebind") {
            emitted = _DetailedParser.transpileRebindBlock(closing.name, buffered);
          } else if (closing.kind === "framebufferBlock") {
            emitted = _DetailedParser.transpileFramebufferBlock(closing.name, buffered, declaredVars);
          } else if (closing.kind === "unbindFBOBlock") {
            emitted = _DetailedParser.transpileUnbindFBOBlock(buffered);
          } else if (closing.kind === "templateBlock") {
            _DetailedParser.transpileTemplateBlocks.set(closing.name, {
              kind: closing.templateKind || "uniforms",
              lines: buffered.slice()
            });
          } else if (closing.kind === "functionBlock") {
            _DetailedParser.transpileFunctionBlocks.set(closing.name, {
              params: (closing.functionParams || []).slice(),
              lines: buffered.slice()
            });
          } else if (closing.kind === "drawCallBlock") {
            emitted = _DetailedParser.transpileDrawCallBlock(closing.name, buffered, declaredVars);
          }
          emitted.forEach((l) => body.push(`${ind()}${l}`));
          continue;
        }
        (currentBlock.buffer ||= []).push(line);
        continue;
      }
      const groupedLetStart = line.match(/^(let|var)(?:\s+([^={][^{}]*?))?\s*\{$/);
      if (groupedLetStart) {
        blockStack.push({
          kind: "groupedLet",
          name: groupedLetStart[1],
          ifDepth: 0,
          loopCount: 0,
          sourceToken: groupedLetStart[2]?.trim(),
          groupedDecl: groupedLetStart[1],
          buffer: []
        });
        continue;
      }
      const templateStart = line.match(/^([A-Za-z_]\w*)\s*=\s*(uniforms|rebind|framebuffer|attributes)\s*\{$/);
      if (templateStart) {
        blockStack.push({
          kind: "templateBlock",
          name: templateStart[1],
          templateKind: templateStart[2],
          ifDepth: 0,
          loopCount: 0,
          buffer: []
        });
        continue;
      }
      if (/^pingpong\b/.test(line)) {
        const pairsRaw = line.match(/^pingpong\s+((?:\(\s*[A-Za-z_]\w*\s*,\s*[A-Za-z_]\w*\s*\)\s*)+)\{$/);
        if (!pairsRaw) throw new Error(`pingpong invalido: ${line}`);
        const pairs = [...pairsRaw[1].matchAll(/\(\s*([A-Za-z_]\w*)\s*,\s*([A-Za-z_]\w*)\s*\)/g)];
        const names = pairs.flatMap((pair) => [pair[1], pair[2]]);
        if (new Set(names).size !== names.length) throw new Error(`pingpong reutiliza variables: ${line}`);
        blockStack.push({ kind: "pingpong", name: "pingpong", ifDepth: 0, loopCount: 0, swapNames: names });
        continue;
      }
      const functionStart = line.match(/^([A-Za-z_]\w*)\s*\(([^{}]*)\)\s*\{$/);
      if (functionStart && !/^(if|for|while|switch)$/.test(functionStart[1])) {
        const paramsRaw = functionStart[2].trim();
        const paramTokens = paramsRaw ? _DetailedParser.splitTopLevelByChar(paramsRaw, ",").map((x) => x.trim()).filter(Boolean) : [];
        const params = paramTokens.map((x) => x.split(":")[0].trim());
        const looksLikeParamizedFunction = params.length > 0 && paramTokens.every((tok) => /^[A-Za-z_]\w*(?:\s*:\s*.+)?$/.test(tok));
        if (looksLikeParamizedFunction) {
          blockStack.push({
            kind: "functionBlock",
            name: functionStart[1],
            functionParams: params,
            ifDepth: 0,
            loopCount: 0,
            buffer: []
          });
          continue;
        }
      }
      const drawCallStart = line.match(/^((?:drawPoints|drawLineStrip|drawLineLoop|drawLines|drawTriangleStrip|drawTriangleFan|drawTriangles)(?:[\s\S]*?))\{$/i);
      if (drawCallStart) {
        blockStack.push({
          kind: "drawCallBlock",
          name: drawCallStart[1].trim(),
          ifDepth: 0,
          loopCount: 0,
          nestedDepth: 0,
          buffer: []
        });
        continue;
      }
      const resourceStart = line.match(/^resource\s+([A-Za-z_]\w*)\s*\{$/);
      if (resourceStart) {
        blockStack.push({
          kind: "resource",
          name: resourceStart[1],
          ifDepth: 0,
          loopCount: 0,
          buffer: []
        });
        continue;
      }
      const programStart = line.match(/^program\s+(.+?)\s*\{$/);
      if (programStart) {
        blockStack.push({
          kind: "programBlock",
          name: programStart[1].trim(),
          ifDepth: 0,
          loopCount: 0,
          buffer: []
        });
        continue;
      }
      const rebindStart = line.match(/^rebind(?:\s+(.+?))?\s*\{$/);
      if (rebindStart) {
        const rebindTarget = (rebindStart[1] || "").trim() || "lastUsedProgram";
        blockStack.push({
          kind: "rebind",
          name: rebindTarget,
          ifDepth: 0,
          loopCount: 0,
          buffer: []
        });
        continue;
      }
      const framebufferStart = line.match(/^framebuffer\s+([A-Za-z_]\w*)\s*\{$/);
      if (framebufferStart) {
        blockStack.push({
          kind: "framebufferBlock",
          name: framebufferStart[1],
          ifDepth: 0,
          loopCount: 0,
          buffer: []
        });
        continue;
      }
      const unbindFBOStart = line.match(/^unbindFBO\s*\{$/);
      if (unbindFBOStart) {
        blockStack.push({
          kind: "unbindFBOBlock",
          name: "unbindFBO",
          ifDepth: 0,
          loopCount: 0,
          buffer: []
        });
        continue;
      }
      const ifMatch = line.match(/^if\s*\(([\s\S]+)\)\s*\{$/);
      if (ifMatch) {
        body.push(`${ind()}if(${_DetailedParser.transpileExpr(ifMatch[1])}){`);
        if (currentBlock) currentBlock.ifDepth++;
        continue;
      }
      const elseIfMatch = line.match(/^else\s+if\s*\(([\s\S]+)\)\s*\{$/);
      if (elseIfMatch) {
        body.push(`${ind()}else if(${_DetailedParser.transpileExpr(elseIfMatch[1])}){`);
        continue;
      }
      const elseMatch = line.match(/^(?:\}\s*)?else\s*\{$/);
      if (elseMatch) {
        if (/^\}/.test(line)) {
          body.push(`${ind()}} else {`);
        } else {
          body.push(`${ind()}else{`);
        }
        continue;
      }
      const whileMatch = line.match(/^while\s*\(([\s\S]+)\)\s*\{$/);
      if (whileMatch) {
        body.push(`${ind()}while(${_DetailedParser.transpileExpr(whileMatch[1])}){`);
        blockStack.push({
          kind: "while",
          name: "while",
          ifDepth: 0,
          loopCount: 0
        });
        indent++;
        continue;
      }
      const uniformsStart = line.match(/^uniforms(?:\s+(.+?))?\s*\{$/);
      if (uniformsStart) {
        const explicitPrograms = !!uniformsStart[1]?.trim();
        const programs = uniformsStart[1] ? uniformsStart[1].split(",").map((s) => s.trim()).filter(Boolean).map((s) => _DetailedParser.transpileExpr(s)) : ["lastUsedProgram"];
        if (explicitPrograms) {
          programs.forEach((p) => body.push(`${ind()}${p}.use?.();`));
        }
        blockStack.push({
          kind: "uniforms",
          name: "uniforms",
          ifDepth: 0,
          loopCount: 0,
          uniformPrograms: programs,
          uniformProgramsExplicit: explicitPrograms
        });
        continue;
      }
      const templateCall = line.match(/^([A-Za-z_]\w*)(?:\s+(.+))?$/);
      if (templateCall) {
        const tpl = _DetailedParser.transpileTemplateBlocks.get(templateCall[1]);
        if (tpl) {
          if (tpl.kind === "uniforms") {
            const programs = templateCall[2] ? templateCall[2].split(",").map((s) => _DetailedParser.transpileExpr(s.trim())).filter(Boolean) : ["lastUsedProgram"];
            const hasExplicitProgram = !!templateCall[2]?.trim();
            for (const p of programs) {
              if (hasExplicitProgram) body.push(`${ind()}${p}.use?.();`);
              for (const uniLine of tpl.lines) {
                const uniLines = _DetailedParser.transpileUniformLine(p, uniLine);
                uniLines.forEach((l) => body.push(`${ind()}${l}`));
              }
            }
          } else if (tpl.kind === "rebind") {
            const target = templateCall[2] ? _DetailedParser.transpileExpr(templateCall[2].trim()) : "lastUsedProgram";
            const rbLines = _DetailedParser.transpileRebindBlock(target, tpl.lines);
            rbLines.forEach((l) => body.push(`${ind()}${l}`));
          } else if (tpl.kind === "framebuffer") {
            const fboName = templateCall[2]?.trim() || `__tplFBO_${Math.random().toString(36).slice(2, 8)}`;
            const fbLines = _DetailedParser.transpileFramebufferBlock(fboName, tpl.lines, declaredVars);
            fbLines.forEach((l) => body.push(`${ind()}${l}`));
          }
          continue;
        }
      }
      const functionCall = line.match(/^([A-Za-z_]\w*)\s*\(([\s\S]*)\)\s*$/);
      if (functionCall) {
        const def = _DetailedParser.transpileFunctionBlocks.get(functionCall[1]);
        if (def) {
          const args = functionCall[2].trim() ? _DetailedParser.splitTopLevelByChar(functionCall[2], ",").map((x) => x.trim()) : [];
          const argMap = /* @__PURE__ */ new Map();
          def.params.forEach((p, idx) => argMap.set(p, args[idx] ?? "undefined"));
          for (const rawFnLine of def.lines) {
            let expanded = rawFnLine;
            for (const [p, a] of argMap.entries()) {
              const re = new RegExp(`\\b${p.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&")}\\b`, "g");
              expanded = expanded.replace(re, a);
            }
            const emitted = _DetailedParser.transpileSimpleStatement(expanded.trim(), declaredVars);
            emitted.forEach((l) => body.push(`${ind()}${l}`));
          }
          continue;
        }
      }
      const blockHeader = _DetailedParser.parseBlockHeader(line);
      if (blockHeader) {
        const isAsync = blockHeader.isAsync;
        const blockName = blockHeader.name;
        const rawParams = blockHeader.rawParams;
        const blockPriority = blockHeader.priority;
        const isKeyBlock = blockName === "OnKey" || blockName === "OnKeyPress" || blockName === "OnKeyRelease";
        if (isKeyBlock) {
          const keyExpr = rawParams ? _DetailedParser.transpileExpr(rawParams.trim()) : '""';
          if (blockName === "OnKeyRelease") {
            body.push(`${ind()}window.addEventListener("keyup", async (e)=>{ // ${blockName}`);
            indent++;
            body.push(`${ind()}if(((e as any)?.key||"").toLowerCase()===String(${keyExpr}).toLowerCase()){`);
            indent++;
            blockStack.push({
              kind: "keyRelease",
              name: blockName,
              ifDepth: 0,
              loopCount: 0
            });
          } else {
            const method = blockName === "OnKeyPress" ? "OnPress" : "OnKey";
            body.push(`${ind()}KeyManager.${method}(${keyExpr}, async (e)=>{ // ${blockName}`);
            body.push(`${ind()}if((e as any)?.repeat) return;`);
            indent++;
            blockStack.push({
              kind: "key",
              name: blockName,
              ifDepth: 0,
              loopCount: 0
            });
          }
          continue;
        }
        const isSpecial = blockName === "tick" || blockName === "draw";
        const isGlobalBlock = blockStack.length === 0;
        const priority = blockPriority ?? 10;
        if (isGlobalBlock) {
          const fnVarName = `__globalBlockFn_${globalBlockSerial}`;
          const globalOrder = globalBlockSerial;
          globalBlockSerial++;
          body.push(`${ind()}var ${fnVarName} = async (dt)=>{ // ${blockName}`);
          blockStack.push({
            kind: isSpecial ? "special" : "named",
            name: blockName,
            ifDepth: 0,
            loopCount: 0,
            priority,
            isGlobal: true,
            fnVarName,
            globalOrder
          });
        } else {
          body.push(`${ind()}addFunc(async (dt)=>{ // ${blockName}`);
          blockStack.push({
            kind: isSpecial ? "special" : "named",
            name: blockName,
            ifDepth: 0,
            loopCount: 0,
            priority,
            isGlobal: false
          });
        }
        indent++;
        const taggedHeader = raw.match(/-\s*([A-Za-z0-9_]+)\s*-(.*)-\s*\{$/);
        if (taggedHeader && enabledFeatures.some((feature) => feature.imports.some((line2) => line2.includes("BackupRuntime")))) {
          for (const variable of taggedHeader[2].matchAll(/\{([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\}/g)) {
            body.push(`${ind()}void backupRuntime.captureTaggedValue(${JSON.stringify(blockName)}, ${JSON.stringify(taggedHeader[1])}, ${JSON.stringify(variable[1])}, ${_DetailedParser.transpileExpr(variable[1])});`);
          }
        }
        let loopCount = 0;
        if (!isSpecial && rawParams) {
          const parsed = _DetailedParser.parseBlockParams(rawParams) || [];
          body.push(`${ind()}// <block ${blockName}>`);
          for (const p of parsed) {
            if (p.type === "range") {
              declaredVars.add(p.name);
              body.push(
                `${ind()}for (let ${p.name} = ${_DetailedParser.transpileExpr(p.start)}; ${p.name} <= ${_DetailedParser.transpileExpr(p.end)}; ${p.name}++) {`
              );
              indent++;
              loopCount++;
              continue;
            }
            if (p.type === "list") {
              declaredVars.add(p.name);
              body.push(
                `${ind()}for (const ${p.name} of ${_DetailedParser.transpileExpr(p.value)}) {`
              );
              indent++;
              loopCount++;
              continue;
            }
          }
        }
        const lastBlock = blockStack[blockStack.length - 1];
        lastBlock.loopCount = loopCount;
        continue;
      }
      if (line === "}" && currentBlock) {
        if (currentBlock.ifDepth > 0) {
          currentBlock.ifDepth--;
          body.push(`${ind()}}`);
          continue;
        }
        const closing = blockStack.pop();
        if (closing.kind === "htmlCallback") {
          indent--;
          body.push(`${ind()}});`);
          continue;
        }
        if (closing.kind === "pingpong") {
          const names = closing.swapNames || [];
          const reversed = names.flatMap((_, index) => index % 2 === 0 ? [] : [names[index], names[index - 1]]);
          body.push(`${ind()}[${names.join(", ")}] = [${reversed.join(", ")}];`);
          continue;
        }
        if (closing.kind === "key") {
          indent--;
          body.push(`${ind()}});`);
          continue;
        }
        if (closing.kind === "keyRelease") {
          indent--;
          body.push(`${ind()}}`);
          indent--;
          body.push(`${ind()});`);
          continue;
        }
        if (closing.kind === "while") {
          indent--;
          body.push(`${ind()}}`);
          continue;
        }
        if (closing.kind === "special" || closing.kind === "named") {
          for (let j = 0; j < closing.loopCount; j++) {
            indent--;
            body.push(`${ind()}}`);
          }
          if (closing.kind === "named") {
            body.push(`${ind()}// </block ${closing.name}>`);
          }
          indent--;
          if (closing.isGlobal) {
            body.push(`${ind()}};`);
            body.push(`${ind()}__globalBlocks.push({ priority: ${closing.priority ?? 10}, order: ${closing.globalOrder ?? 0}, fn: ${closing.fnVarName} });`);
          } else {
            body.push(`${ind()}});`);
          }
          continue;
        }
      }
      const transpiled = _DetailedParser.transpileSimpleStatement(line, declaredVars);
      transpiled.forEach((l) => body.push(`${ind()}${l}`));
    }
    if (!scaffoldInserted) {
      insertScaffold();
    }
    for (const [name, kept] of preserved.entries()) {
      if (usedMarkers.has(name)) continue;
      body.push(`${ind()}//<${name}>`);
      kept.forEach((k) => body.push(k));
      body.push(`${ind()}//</${name}>`);
    }
    const fileLines = [
      "// @ts-nocheck",
      ""
    ];
    for (const feature of enabledFeatures) fileLines.push(...feature.imports);
    for (const module2 of _DetailedParser.activeRegistryModules) fileLines.push(...module2.browserImports || []);
    if (enabledFeatures.length) fileLines.push("");
    if (imports.length) {
      fileLines.push(...imports, "");
    }
    fileLines.push(...body);
    fileLines.push("");
    const result = fileLines.join("\n");
    if (!compileOptions.emitOnly) await _DetailedParser.writeFileSafe(outPath, result);
    return result;
  }
  /**
   * Método principal para parsear y ejecutar la configuración del script.
   */
  static async parse(str, gl, thiscontext, outPath, mainImportsPath, backupScopeHint, preserveGeneratedSections = true, runtimeFeatureFlags = {}, registryModules = [], externalRegistryModules = [], compileOptions = {}) {
    if (outPath) {
      return await _DetailedParser.transpileToFile(str, outPath, mainImportsPath, backupScopeHint, preserveGeneratedSections, runtimeFeatureFlags, registryModules, externalRegistryModules, compileOptions);
    }
    str = await _DetailedParser.resolveParseTextImports(str);
    _DetailedParser.activateRegistries(str, thiscontext?.registryModules, externalRegistryModules);
    _DetailedParser.gctx.gl = gl;
    _DetailedParser.context = {
      vars: /* @__PURE__ */ new Map(),
      lookUpNames: [],
      blockName: [],
      isBlockAsync: false,
      blockParams: [],
      lastUsedProgram: null,
      thiscontext
    };
    let processedStr = str.replaceAll("	", "    ");
    let lines = processedStr.split("\n").map((l) => _DetailedParser.stripInlineComment(l).replace(/\r/g, ""));
    const extractedShaderFilters = _DetailedParser.extractShaderFilterLines(lines);
    _DetailedParser.loadShaderFiltersFromLines(extractedShaderFilters.filterLines);
    lines = extractedShaderFilters.lines;
    lines = _DetailedParser.joinIndentedLines(lines);
    let inEvalBlock = false;
    let evalBlockContent = "";
    let tickActions = [];
    let blockRawParamsStack = [];
    let ifStack = [];
    const currentIfConditions = () => ifStack.map(
      (f) => f.negate ? `!(${f.condition})` : `(${f.condition})`
    );
    let inUniforms = false;
    let uniformsPrograms = [];
    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const line = rawLine.trim();
      if (!line) continue;
      const currentBlock = _DetailedParser.ctx.blockName.at(-1);
      if (line.startsWith("<<")) {
        inEvalBlock = true;
        evalBlockContent = "";
        continue;
      }
      if (line.endsWith(">>") && inEvalBlock) {
        inEvalBlock = false;
        const content = evalBlockContent.trim();
        _DetailedParser.executeEvalBlock(content);
        continue;
      }
      if (inEvalBlock) {
        evalBlockContent += rawLine + "\n";
        continue;
      }
      const uniMatch = line.match(/^uniforms(?:\s+(.+?))?\s*\{$/);
      if (uniMatch) {
        inUniforms = true;
        const programNames = uniMatch[1] ? uniMatch[1].split(",").map((s) => s.trim()).filter(Boolean) : [];
        uniformsPrograms = programNames.length ? programNames.map((n) => _DetailedParser.ctx.vars.get(n)).filter(Boolean) : [_DetailedParser.ctx.lastUsedProgram];
        continue;
      }
      if (line === "}" && inUniforms) {
        inUniforms = false;
        uniformsPrograms = [];
        continue;
      }
      if (inUniforms) {
        const vectorMatch = line.match(/^(\w+)\s*=\s*(.+?)(?:(i|u|f)?v([2-4]))\s*$/);
        const scalarMatch = line.match(/^(\w+)\s*=\s*(.+?)([iuf]?)$/);
        if (!vectorMatch && !scalarMatch) continue;
        let name = "";
        let value = void 0;
        let suffix = "f";
        let vectorDim = 0;
        if (vectorMatch) {
          name = vectorMatch[1];
          value = _DetailedParser.parseValue(vectorMatch[2]);
          suffix = vectorMatch[3] || "f";
          vectorDim = Number.parseInt(vectorMatch[4], 10);
          const arr = Array.isArray(value) ? [...value] : [value];
          if (arr.length === 1) {
            value = Array(Math.max(2, Math.min(4, vectorDim))).fill(arr[0]);
          } else {
            value = Array.from({ length: Math.max(2, Math.min(4, vectorDim)) }, (_, i2) => i2 < arr.length ? arr[i2] : 0);
          }
        } else {
          [, name, rawValue, suffix] = scalarMatch;
          value = _DetailedParser.parseValue(rawValue);
          suffix ||= "f";
        }
        for (const uniformsProgram of uniformsPrograms) {
          if (!uniformsProgram) continue;
          uniformsProgram.use?.();
          if (Array.isArray(value)) {
            uniformsProgram.uVec(name, vectorDim || value.length, suffix === "f", suffix === "u").set(value);
          } else {
            uniformsProgram.uNum(
              name,
              suffix === "f",
              suffix === "u"
            ).set(value);
          }
        }
        continue;
      }
      const ifMatch = line.match(/^if\s*\((.+)\)\s*\{$/);
      if (ifMatch) {
        ifStack.push({ condition: ifMatch[1] });
        continue;
      }
      const elseIfMatch = line.match(/^else\s+if\s*\((.+)\)\s*\{$/);
      if (elseIfMatch) {
        ifStack.pop();
        ifStack.push({ condition: elseIfMatch[1] });
        continue;
      }
      const elseMatch = line.match(/^(?:\}\s*)?else\s*\{$/);
      if (elseMatch) {
        const last = ifStack.pop();
        if (last) {
          ifStack.push({ condition: last.condition, negate: true });
        }
        continue;
      }
      const blockHeader = _DetailedParser.parseBlockHeader(line);
      if (blockHeader) {
        const isAsync = blockHeader.isAsync;
        const blockName = blockHeader.name;
        const rawParams = blockHeader.rawParams;
        _DetailedParser.ctx.blockName.push(blockName);
        blockRawParamsStack.push(rawParams);
        _DetailedParser.ctx.isBlockAsync = isAsync;
        if (blockName === "OnKey" || blockName === "OnKeyPress" || blockName === "OnKeyRelease") {
          _DetailedParser.ctx.blockParams = null;
        } else {
          _DetailedParser.ctx.blockParams = _DetailedParser.parseBlockParams(rawParams);
        }
        ifStack = [];
        tickActions = [];
        continue;
      }
      if (line === "}" && currentBlock) {
        if (ifStack.length > 0) {
          ifStack.pop();
          continue;
        }
        const closed = _DetailedParser.ctx.blockName.pop();
        const closedRawParams = blockRawParamsStack.pop();
        if (closed === "tick" || closed === "draw") {
          const captured = [...tickActions];
          let time = 0;
          const executeActions = async (dt) => {
            if (closed === "tick") {
              time += dt;
              _DetailedParser.ctx.vars.set("u_time", time);
            }
            _DetailedParser.ctx.vars.set("dt", dt);
            if (_DetailedParser.ctx.isBlockAsync) {
              for (const a of captured) await a();
            } else {
              for (const a of captured) a();
            }
          };
          _DetailedParser.gctx.addFunc(async (dt) => {
            await executeActions(dt);
          });
        }
        if (closed === "OnKey" || closed === "OnKeyPress" || closed === "OnKeyRelease") {
          const actions = [...tickActions];
          const key = closedRawParams ? _DetailedParser.parseValue(closedRawParams.trim()) : "";
          const runActions = async () => {
            if (_DetailedParser.ctx.isBlockAsync) {
              for (const a of actions) await a();
            } else {
              actions.forEach((a) => a());
            }
          };
          if (closed === "OnKeyRelease") {
            window?.addEventListener?.("keyup", (e) => {
              if (((e?.key || "") + "").toLowerCase() === ((key || "") + "").toLowerCase()) {
                void runActions();
              }
            });
          } else if (closed === "OnKeyPress") {
            _DetailedParser.gctx.KeyManager?.OnPress?.(key, (e) => {
              if (e?.repeat) return;
              void runActions();
            });
          } else {
            _DetailedParser.gctx.KeyManager?.OnKey?.(key, (e) => {
              if (e?.repeat) return;
              void runActions();
            });
          }
          _DetailedParser.ctx.isBlockAsync = false;
          _DetailedParser.ctx.blockParams = null;
          continue;
        }
        if (closed !== "tick" && closed !== "draw") {
          const actions = [...tickActions];
          const params = _DetailedParser.ctx.blockParams;
          _DetailedParser.gctx.addFunc(async (dt) => {
            if (!params) {
              if (_DetailedParser.ctx.isBlockAsync) {
                for (const a of actions) await a();
              } else {
                actions.forEach((a) => a());
              }
              return;
            }
            const recurse = async (idx) => {
              if (idx === params.length) {
                if (_DetailedParser.ctx.isBlockAsync) {
                  for (const a of actions) await a();
                } else {
                  actions.forEach((a) => a());
                }
                return;
              }
              const p = params[idx];
              if (p.type === "range") {
                const start2 = _DetailedParser.parseValue(p.start);
                const end = _DetailedParser.parseValue(p.end);
                for (let v = start2; v <= end; v++) {
                  _DetailedParser.ctx.vars.set(p.name, v);
                  _DetailedParser.ctx.isBlockAsync ? await recurse(idx + 1) : recurse(idx + 1);
                }
              }
              if (p.type === "list") {
                const list = _DetailedParser.parseValue(p.value);
                if (!Array.isArray(list)) return;
                for (const v of list) {
                  _DetailedParser.ctx.vars.set(p.name, v);
                  _DetailedParser.ctx.isBlockAsync ? await recurse(idx + 1) : recurse(idx + 1);
                }
              }
            };
            await recurse(0);
          });
          _DetailedParser.ctx.isBlockAsync = false;
          _DetailedParser.ctx.blockParams = null;
        }
        continue;
      }
      if (currentBlock) {
        const action = await _DetailedParser.compileJsBlock(
          rawLine.trimStart(),
          currentIfConditions()
        );
        if (action) tickActions.push(action);
        continue;
      }
      if (await _DetailedParser.parseObjectDef(line)) continue;
      if (_DetailedParser.parseFncCall(line)) continue;
    }
  }
  static prepareAction(line) {
    if (line.includes(".") && /^([a-z_]\w*)\./.test(line)) {
      return _DetailedParser.prepareChainAction(line);
    }
    const simpleMatch = line.match(/^([a-z_]\w*)\s+(.*)$/);
    if (simpleMatch) {
      const cmdName = simpleMatch[1];
      const paramsString = simpleMatch[2];
      const reg = _DetailedParser.ObjectRegistry[cmdName] || _DetailedParser.FunctionRegistry[cmdName];
      if (reg) {
        return async () => {
          const params = /* @__PURE__ */ new Map();
          const tokenRegex = /"([^"]*)"|'([^']*)'|([^\s'"]+)/g;
          let tokenMatch;
          let index = 0;
          let matchIndex = 0;
          while ((tokenMatch = tokenRegex.exec(paramsString)) !== null) {
            const token = tokenMatch[1] ?? tokenMatch[2] ?? tokenMatch[3];
            const raw = tokenMatch[0];
            const paramMatch = raw.match(/^([a-zA-Z_]\w*)=([\s\S]+)$/);
            if (paramMatch) {
              const key = paramMatch[1];
              const valRaw = paramMatch[2].replace(/^["']|["']$/g, "");
              const val = _DetailedParser.parseValue(valRaw);
              params.set(key, val);
              params.set("match" + matchIndex++, key);
            } else {
              const val = _DetailedParser.parseValue(token);
              params.set(index++, val);
            }
          }
          await reg(params, _DetailedParser.gctx.gl);
        };
      }
    }
    return null;
  }
  static createSimpleAction(cmd, args) {
    return async () => {
      const params = /* @__PURE__ */ new Map();
      args.forEach((arg, idx) => params.set(idx, _DetailedParser.parseValue(arg)));
      if (_DetailedParser.ObjectRegistry[cmd]) {
        await _DetailedParser.ObjectRegistry[cmd](params, _DetailedParser.gctx.gl);
      } else if (_DetailedParser.FunctionRegistry[cmd]) {
        await _DetailedParser.FunctionRegistry[cmd](params, _DetailedParser.gctx.gl);
      }
    };
  }
  static createCallAction(line) {
    const frozenLine = line;
    return async () => {
      _DetailedParser.parseFncCall(frozenLine);
    };
  }
  static async chooseActionForLine(code) {
    const line = code.trim().replace(/;$/, "");
    if (await _DetailedParser.parseObjectDef(line)) {
      return null;
    }
    const firstWordMatch = line.match(/^([a-zA-Z_]\w*)/);
    const firstWord = firstWordMatch?.[1];
    if (firstWord && // !line.includes("(") &&
    (_DetailedParser.ObjectRegistry[firstWord] || _DetailedParser.FunctionRegistry[firstWord])) {
      return _DetailedParser.prepareAction(line);
    }
    if (/^[a-zA-Z_]\w*\./.test(line)) {
      const chain = _DetailedParser.prepareChainAction(line);
      if (chain) return chain;
    }
    return _DetailedParser.createCallAction(line);
  }
  static async compileJsBlock(code, ifConditions = []) {
    const action = await _DetailedParser.chooseActionForLine(code);
    const conditionFn = new Function(
      "gctx",
      "vars",
      "thiscontext",
      `
            with(thiscontext) {
                with(gctx){
                    with(vars) {
                        return ${ifConditions.length ? ifConditions.map((c) => `(${c})`).join("&&") : "true"};
                    }
                }
            }
            `
    );
    return async () => {
      let ok = false;
      try {
        ok = conditionFn(
          _DetailedParser.gctx,
          Object.fromEntries(_DetailedParser.ctx.vars),
          _DetailedParser.ctx.thiscontext || {}
        );
      } catch (e) {
        console.error("[CompileJS] condici\xF3n inv\xE1lida", ifConditions, e);
        return;
      }
      if (!ok) return;
      if (action) await action();
    };
  }
  static executeEvalBlock(code) {
    const scope = {
      ..._DetailedParser.ctx.thiscontext,
      ..._DetailedParser.gctx,
      ...Object.fromEntries(_DetailedParser.ctx.vars),
      Math
    };
    try {
      new Function(
        "gctx",
        "scope",
        "thiscontext",
        `with(gctx){ with(scope){ with(thiscontext){ ${code} } } }`
      )(
        _DetailedParser.gctx,
        scope,
        _DetailedParser.ctx.thiscontext || {}
      );
    } catch (e) {
      console.error("Error en eval inmediato:", e);
    }
  }
  static get ctx() {
    return _DetailedParser.context;
  }
  static get gctx() {
    return _DetailedParser.GlobalContext;
  }
  /**
  * Función auxiliar para parsear valores (vec3(), {W}, [], "string", 1024x1024)
  * Convierte la representación en cadena del DSL a un valor de JavaScript real.
  */
  static parseValue(valueString) {
    valueString = (valueString + "").trimStart();
    if (valueString.startsWith("[") && valueString.endsWith("]")) {
      valueString = "{" + valueString + "}";
    }
    const parts = [];
    let current = "";
    let depthBraces = 0;
    for (let i = 0; i < valueString.length; i++) {
      const ch = valueString[i];
      const prev = valueString[i - 1];
      if (ch === "{") depthBraces++;
      if (ch === "}") depthBraces--;
      const isSplitX = ch === "x" && depthBraces === 0 && (/[0-9]/.test(prev) || prev === "}");
      if (isSplitX) {
        parts.push(current.trim());
        current = "";
        continue;
      }
      current += ch;
    }
    if (current.trim() !== "") {
      parts.push(current.trim());
    }
    if (parts.length >= 2) {
      const allValid = parts.every(
        (p) => !isNaN(Number(p)) || p.startsWith("{") && p.endsWith("}")
      );
      if (allValid) {
        const res = parts.map((p) => _DetailedParser.parseValue(p));
        return res;
      }
    }
    if (valueString.startsWith("{") && valueString.endsWith("}")) {
      const expression = valueString.slice(1, -1);
      try {
        let scope = {
          ..._DetailedParser.ctx.thiscontext,
          ..._DetailedParser.gctx,
          ...Object.fromEntries(_DetailedParser.ctx.vars),
          Math
        };
        const fn = new Function(
          "scope",
          `
                    with(scope) {
                        return ${expression};
                    }
                `
        );
        const res = fn(scope);
        return res;
      } catch (e) {
        return void 0;
      }
    }
    if (valueString.startsWith("vec3(") && valueString.endsWith(")")) {
      const inner = valueString.slice(5, -1).trim();
      const components = inner.split(",").map((c) => c.trim()).filter(Boolean).map((c) => _DetailedParser.parseValue(c));
      let x, y, z;
      if (components.length === 1) {
        x = y = z = Number(components[0]);
      } else if (components.length === 2) {
        x = Number(components[0]);
        y = z = Number(components[1]);
      } else {
        x = Number(components[0]);
        y = Number(components[1]);
        z = Number(components[2]);
      }
      const v = new _DetailedParser.gctx.Vector3D(x, y, z);
      return v;
    }
    if (valueString.startsWith('"') && valueString.endsWith('"')) {
      return valueString.slice(1, -1);
    }
    if (!isNaN(Number(valueString)) && valueString !== "") {
      return Number(valueString);
    }
    if (valueString === "true") return true;
    if (valueString === "false") return false;
    return valueString;
  }
  /**
   * Parsea líneas de definición de objetos o variables:
   * MeshProgram input=TexUnit20 1024x1024
   * a=createIdealMesh ...
   */
  static async parseObjectDef(line) {
    line = _DetailedParser.normalizeObjectName(line);
    const IDENT2 = /^[a-zA-Z_]\w*$/;
    let isEscapedFunction = false;
    const extractAliasesAndCore = (rawLine) => {
      let aliases2 = [];
      let leftAliases2 = [];
      let core2 = rawLine.trim().replace(/;\s*$/, "");
      const leftMatch = core2.match(
        /^\s*([a-zA-Z_]\w*(?:\s*\|=\s*[a-zA-Z_]\w*)*)\s*=/
      );
      if (leftMatch) {
        leftAliases2 = leftMatch[1].split(/\|=/).map((s) => s.trim());
        aliases2.push(...leftAliases2);
        core2 = core2.slice(leftMatch[0].length).trim();
      }
      const rightMatch = core2.match(/\|=\s*([a-zA-Z_]\w*(?:\s*[,|]\s*[a-zA-Z_]\w*)*)\s*$/);
      if (rightMatch) {
        const rightAliases = rightMatch[1].split(/[,|]/).map((s) => s.trim());
        aliases2.push(...rightAliases);
        core2 = core2.slice(0, rightMatch.index).trim();
      }
      aliases2 = [...new Set(aliases2)];
      return { aliases: aliases2, core: core2, leftAliases: leftAliases2 };
    };
    const { aliases, core, leftAliases } = extractAliasesAndCore(line);
    if (!core) {
      return false;
    }
    let destructuredVars = null;
    const destructMatch = core.match(/^\[\s*([^\]]+)\s*\]\s*=/);
    let workingCore = core;
    if (destructMatch) {
      destructuredVars = destructMatch[1].split(",").map((v) => v.trim()).filter((v) => IDENT2.test(v));
      workingCore = core.slice(destructMatch[0].length).trim();
    }
    const trimmed = workingCore.trim();
    if (!trimmed) {
      return false;
    }
    let identifier = "";
    let paramsString = "";
    let hasEqualsSign = false;
    if (trimmed.startsWith("$")) {
      const secondDollar = trimmed.indexOf("$", 1);
      isEscapedFunction = true;
      if (secondDollar > 1 && trimmed[secondDollar + 1] === "(") {
        identifier = trimmed.slice(1, secondDollar);
        paramsString = trimmed.slice(secondDollar + 1).trim();
      } else {
        return false;
      }
    } else {
      let i = 0;
      while (i < trimmed.length && trimmed[i] !== " " && trimmed[i] !== "=") {
        i++;
      }
      identifier = trimmed.slice(0, i);
      let rest = trimmed.slice(i).trim();
      if (rest.startsWith("=")) {
        hasEqualsSign = true;
        rest = rest.slice(1).trim();
      }
      paramsString = rest;
    }
    if (isEscapedFunction) {
      const funcName = identifier;
      const globalFunc = _DetailedParser.gctx[funcName] || _DetailedParser.ctx.thiscontext[funcName];
      if (typeof globalFunc !== "function") {
        return false;
      }
      let argsRaw = paramsString.trim();
      if (argsRaw.startsWith("(") && argsRaw.endsWith(")")) {
        argsRaw = argsRaw.slice(1, -1).trim();
      }
      const rawArgs = argsRaw.length === 0 ? [] : argsRaw.split(/,(?![^{]*})(?![^(]*\))/);
      const args = rawArgs.map((arg) => {
        const cleaned = arg.trim();
        return this.parseValue(cleaned);
      });
      const result2 = await globalFunc(...args);
      if (destructuredVars && Array.isArray(result2)) {
        destructuredVars.forEach((v, i) => {
          this.ctx.vars.set(v, result2[i]);
        });
      } else {
        for (const name of aliases) {
          this.ctx.vars.set(name, result2);
        }
      }
      return true;
    }
    let classNameOrFunc = identifier;
    const params = /* @__PURE__ */ new Map();
    let funcsToCallInObj = [];
    if (hasEqualsSign) {
      const funcNameMatch = paramsString.match(/^([A-Z_a-z]\w*)/);
      if (funcNameMatch) {
        classNameOrFunc = funcNameMatch[1];
        paramsString = paramsString.slice(classNameOrFunc.length).trim();
      }
    }
    params.set("aliases", aliases);
    params.set("firstAlias", aliases[0]);
    const tokenRegex = /"([^"]*)"|'([^']*)'|([^\s'"]+)/g;
    let tokenMatch;
    let index = 0;
    let matchindex = 0;
    while ((tokenMatch = tokenRegex.exec(paramsString)) !== null) {
      const token = tokenMatch[1] ?? tokenMatch[2] ?? tokenMatch[3];
      const raw = tokenMatch[0];
      if (raw.startsWith(".")) {
        funcsToCallInObj.push(raw);
        continue;
      }
      const paramMatch = raw.match(/^([a-zA-Z_]\w*)=(.+)$/);
      if (paramMatch) {
        const val = this.parseValue(
          paramMatch[2].replace(/^["']|["']$/g, "")
        );
        params.set(paramMatch[1], val);
        params.set("match" + matchindex++, paramMatch[1]);
      } else {
        const val = this.parseValue(token);
        params.set(index++, val);
      }
    }
    const objReg = _DetailedParser.ObjectRegistry[classNameOrFunc];
    const objFunc = _DetailedParser.FunctionRegistry[classNameOrFunc];
    if (!objReg && !objFunc) {
      return false;
    }
    let result = await (objReg ? objReg(params, _DetailedParser.gctx.gl) : objFunc(params, _DetailedParser.gctx.gl));
    const isClassInstanciation = /^[A-Z]/.test(identifier);
    let varName;
    if (hasEqualsSign) {
      varName = identifier;
      const funcNameMatch = paramsString.match(/^([A-Z_a-z]\w*)/);
      if (funcNameMatch) {
        classNameOrFunc = funcNameMatch[1];
        paramsString = paramsString.substring(classNameOrFunc.length).trim();
        params.set("altName", varName);
      }
    } else if (isClassInstanciation && leftAliases.length === 0) {
      varName = identifier.charAt(0).toLowerCase() + identifier.slice(1);
      if (this.ctx.vars.has(varName)) {
        let counter = 2;
        while (this.ctx.vars.has(varName + counter)) {
          counter++;
        }
        varName = varName + counter;
      }
    }
    if (varName) aliases.push(varName);
    for (const call of funcsToCallInObj) {
      const m = call.match(/^\.(\w+)\((.*)\)$/);
      if (m && typeof result?.[m[1]] === "function") {
        const args = m[2].split(/,(?![^{]*})/).map((a) => this.parseValue(a.trim()));
        result[m[1]](...args);
      }
    }
    if (destructuredVars && Array.isArray(result)) {
      destructuredVars.forEach((v, i) => {
        this.ctx.vars.set(v, result[i]);
      });
    } else {
      for (const name of aliases) {
        if (name === void 0) return;
        this.ctx.vars.set(name, result);
      }
    }
    return true;
  }
  static async executeChain(baseObj, chainParts) {
    let currentObj = baseObj;
    for (let part of chainParts) {
      if (currentObj == null) return void 0;
      part = part.trim();
      const callMatch = part.match(/^(\w+)\s*\(([\s\S]*)\)$/);
      if (callMatch) {
        const [, name, argsRaw] = callMatch;
        const target = currentObj[name];
        if (typeof target !== "function") {
          console.error(`[Chain] ${name} no es funci\xF3n`, currentObj);
          return void 0;
        }
        const args = [];
        if (argsRaw.trim()) {
          let currentArg = "";
          let depth = 0;
          for (let i = 0; i < argsRaw.length; i++) {
            const char = argsRaw[i];
            if (char === "(" || char === "[" || char === "{") depth++;
            if (char === ")" || char === "]" || char === "}") depth--;
            if (char === "," && depth === 0) {
              args.push(_DetailedParser.parseValue(currentArg.trim()));
              currentArg = "";
            } else {
              currentArg += char;
            }
          }
          if (currentArg.trim()) {
            args.push(_DetailedParser.parseValue(currentArg.trim()));
          }
        }
        const result = target.apply(currentObj, args);
        currentObj = result && typeof result.then === "function" ? await result : result;
      } else {
        if (!(part in currentObj)) {
          return void 0;
        }
        currentObj = currentObj[part];
      }
    }
    return currentObj;
  }
  static splitChain(methodsString) {
    return methodsString.split(/\.(?![^\[\(\{]*[\]\)\}])/).map((p) => p.trim()).filter(Boolean);
  }
  /**
   * Parsea llamadas a funciones o métodos encadenados:
   * meshProgram.initUniforms().setPerXPerY(1,0)
   */
  static parseFncCall(line) {
    const cleanLine = line.trim().replace(/;$/, "").replace("\n", "");
    const callRegex = /^([a-z_]\w*)(?:\.[a-zA-Z_]\w*(?:\s*\([\s\S]*?\))?)+$/i;
    const match = cleanLine.match(callRegex);
    if (!match) return false;
    const objectName = match[1];
    const baseObj = this.getVar(objectName);
    if (!baseObj) return false;
    const chainString = cleanLine.slice(objectName.length + 1);
    const chainParts = this.splitChain(chainString);
    void this.executeChain(baseObj, chainParts);
    return true;
  }
  static prepareChainAction(line) {
    const cleanLine = line.trim().replace(/;$/, "");
    const match = cleanLine.match(/^([a-z_]\w*)\.(.+)$/);
    if (!match) return null;
    const [, objectName, chainString] = match;
    const chainParts = this.splitChain(chainString);
    return async () => {
      const baseObj = _DetailedParser.getVar(objectName) ?? _DetailedParser.gctx[objectName] ?? _DetailedParser.ctx.thiscontext[objectName];
      if (!baseObj) {
        console.warn(`[Chain] Objeto base no encontrado: ${objectName}`);
        return;
      }
      await _DetailedParser.executeChain(baseObj, chainParts);
    };
  }
};

// src/dependencies/Code/WebGL/parser/objects/camera.ts
var register2 = (parser) => ({
  id: "camera",
  namedParamsOnly: ["Camera3D"],
  objects: {
    //@dnti-namedParamsOnly
    Camera3D: (params) => {
      const camera = new parser.gctx.Camera3D(
        params.get("pos"),
        params.get("fov"),
        params.get("aspectRatio") || params.get("ratio"),
        params.get("near"),
        params.get("far"),
        params.get("walkspeed") || params.get("speed")
      );
      if (!parser.gctx.cam) parser.gctx.cam = camera;
      return camera;
    }
  }
});

// src/dependencies/Code/WebGL/parser/objects/program.ts
var register3 = (parser, { WebGLMan: WebGLMan3 }) => ({
  id: "program",
  objects: {
    Program: (params, gl) => {
      if (!WebGLMan3.stWebGLMan.gl) WebGLMan3.setGL(gl);
      const program = parser.gctx.WebGLMan.program(-1, params.get(0) || params.get("firstAlias"));
      parser.lastUsedProgram = program;
      return program;
    }
  }
});

// src/dependencies/Code/WebGL/parser/functions/framebuffer.ts
var register4 = (parser) => ({
  id: "framebuffer",
  functions: {
    cFrameBuffer: () => parser.lastUsedProgram?.cFrameBuffer(),
    unbindFrameBuffer: () => parser.lastUsedProgram?.unbindFrameBuffer(),
    unbindFBO: () => parser.lastUsedProgram?.unbindFBO()
  }
});

// src/dependencies/Code/WebGL/parser/functions/lifecycle.ts
var register5 = (parser, { start: start2, startAsync: startAsync2 }) => ({
  id: "lifecycle",
  functions: {
    start: () => start2(),
    startAsync: async () => startAsync2(),
    log: () => {
    },
    let: (params) => {
      const name = params.get("match0");
      const value = params.get(name);
      parser.ctx.vars.set(value === void 0 ? name : name.trim(), value === void 0 ? null : value);
    },
    lduse: async (params, gl) => {
      const program = parser.getVar(params.get(0));
      if (program && typeof program.use === "function" && typeof program.loadProgram === "function") {
        await parser.loadProgramWithShaderFilters(program, gl);
        program.use();
        parser.lastUsedProgram = program;
        return program;
      }
    },
    use: async (params) => {
      const program = parser.getVar(params.get(0));
      if (program && typeof program.use === "function") {
        program.use();
        parser.lastUsedProgram = program;
        return program;
      }
    }
  }
});

// src/dependencies/Code/WebGL/parser/functions/rendering.ts
var register6 = (parser) => ({
  id: "rendering",
  functions: {
    draw: (params) => {
      const obj = parser.getVar(params.get(0));
      if (obj && parser.getVar("camera3D")) {
        parser.lastUsedProgram.use();
        parser.getVar("camera3D").calculateMatrices();
        parser.lastUsedProgram.draw(0, 0, params.get(1), params.get(2), params.get(3));
      }
    },
    viewport: (params) => {
      let program = parser.lastUsedProgram;
      let viewport;
      let raw = params.get(0);
      if (!raw.startsWith("{")) raw = "{" + raw + "}";
      const value = parser.parseValue(raw);
      const next = params.get(1);
      if (value?.isWebProgram?.()) {
        program = value;
        if (Array.isArray(next)) viewport = next;
      } else if (Array.isArray(value)) {
        viewport = params.get(0);
      }
      if (!viewport) return;
      program.use();
      program.setViewport(...viewport);
    },
    depthTest: (params) => {
      if (parser.lastUsedProgram) parser.lastUsedProgram.isDepthTest = params.get(0);
    },
    drawArrays: (params, gl) => {
      const program = parser.lastUsedProgram;
      if (!program) return;
      const mode = gl[String(params.get(0) || "TRIANGLES").toUpperCase()] || gl.TRIANGLES;
      const offset = params.get("off") ?? params.get(1) ?? 0;
      const count = params.get("vCount") ?? params.get("length") ?? params.get("vertexCount") ?? params.get(2);
      const instances = params.get("instances") ?? params.get("instanceCount") ?? params.get(3) ?? 1;
      return program.drawArrays(mode, offset, count, instances);
    },
    drawElements: (params, gl) => {
      const program = parser.lastUsedProgram;
      if (!program) return;
      const mode = gl[String(params.get(0) || "TRIANGLES").toUpperCase()] || gl.TRIANGLES;
      const count = params.get("elCount") ?? params.get("elementCount") ?? params.get(1) ?? program.VAO?.eboLength;
      const rawType = params.get("type") ?? params.get(2) ?? "US";
      const type = { UB: "UNSIGNED_BYTE", US: "UNSIGNED_SHORT", UI: "UNSIGNED_INT" }[rawType] || rawType;
      const offset = params.get("off") ?? params.get("eboOff") ?? params.get(3) ?? 0;
      const instances = params.get("instances") ?? params.get("instanceCount") ?? params.get(4) ?? 0;
      return program.drawElements(mode, count, type, offset, instances);
    }
  }
});

// src/dependencies/Code/WebGL/parser/functions/textures.ts
var register7 = (parser) => ({
  id: "textures",
  functions: {
    texture2DArray: (params) => {
      let sx = 0, sy = 0, sz = 0;
      const size = params.get(4);
      if (Array.isArray(size)) {
        if (size[0] !== void 0) sx = size[0];
        if (size[1] !== void 0) sy = size[1];
        if (size[2] !== void 0) sz = size[2];
      }
      let data = params.get(1);
      if (!data.startsWith("{")) data = "{" + data + "}";
      return parser.lastUsedProgram?.texture2DArray?.({
        format: parser.gctx.TexExamples[params.get(0)],
        data: parser.parseValue(data),
        name: params.get(2),
        texUnit: params.get(3),
        size: [sx, sy, sz]
      });
    },
    texture3DArray: (params) => {
      const size = params.get(4);
      const data = params.get(1);
      return parser.lastUsedProgram?.texture3DArray?.({
        format: parser.gctx.TexExamples[params.get(0)],
        data: parser.parseValue(data.startsWith("{") ? data : `{${data}}`),
        name: params.get(2),
        texUnit: params.get(3),
        size: Array.isArray(size) ? size : [1, 1, 1]
      });
    },
    tex3D: (params) => parser.FunctionRegistry.texture3DArray(params),
    tex3DArray: (params) => parser.FunctionRegistry.texture3DArray(params)
  }
});

// src/dependencies/Code/WebGL/parser/functions/uniforms.ts
var register8 = (parser) => ({
  id: "uniforms",
  functions: Object.fromEntries(
    ["uMat4", "uMat3", "uMat2", "uVec", "uNum", "uFloat", "uInt"].map((name) => [name, ((params) => {
      const program = parser.lastUsedProgram;
      if (!program) return;
      const uniformName = params.get(0);
      let args = [uniformName];
      if (name === "uVec") {
        args = [
          uniformName,
          params.get("dim") ?? params.get("dimension"),
          params.get("isFloat") ?? true,
          params.get("isUnsignedInt") ?? false
        ];
      } else if (name === "uNum") {
        args = [uniformName, params.get("isFloat") ?? true, params.get("isUnsignedInt") ?? false];
      }
      const uniform = program[name](...args);
      parser.ctx.vars.set(`u_${uniformName}`, uniform);
      if (params.has(2)) uniform.set(params.get(args.length));
      return uniform;
    })])
  )
});

// src/dependencies/Code/WebGL/parser/registry-entry.ts
DetailedParser.registryDefinitions = [{ id: "objects", register: (parser, services) => {
  const parts = [register2, register3].map((register9) => register9(parser, services));
  return { id: "objects", objects: Object.assign({}, ...parts.map((part) => part.objects || {})), namedParamsOnly: parts.flatMap((part) => part.namedParamsOnly || []) };
} }, { id: "functions", register: (parser, services) => {
  const parts = [register4, register5, register6, register7, register8].map((register9) => register9(parser, services));
  return { id: "functions", functions: Object.assign({}, ...parts.map((part) => part.functions || {})), namedParamsOnly: parts.flatMap((part) => part.namedParamsOnly || []) };
} }, capsules_exports];
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  DetailedParser
});
//! Program Capsules (templates)
