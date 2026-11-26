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

// <stdin>
var stdin_exports = {};
__export(stdin_exports, {
  InlineWgsl: () => InlineWgsl,
  PrefabEngine: () => PrefabEngine,
  PrefabRecognizer: () => PrefabRecognizer,
  SourceProjection: () => SourceProjection,
  VerbatimTypeScript: () => VerbatimTypeScript,
  builtinPrefabs: () => builtinPrefabs,
  createPrefabExamples: () => createPrefabExamples,
  decodeCodeUnits: () => decodeCodeUnits,
  dslTokens: () => dslTokens,
  encodeCodeUnits: () => encodeCodeUnits,
  typescript: () => typescript
});
module.exports = __toCommonJS(stdin_exports);
var ts = __toESM(require("typescript"));

// ../src/dependencies/Code/DSL/prefabs/PrefabEngine.ts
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
  constructor(ts2, definitions = []) {
    this.definitions = /* @__PURE__ */ new Map();
    this.aliases = /* @__PURE__ */ new Map();
    this.ts = ts2.createSourceFile ? ts2 : ts2.default;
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
      let id = candidate.id;
      if (!id) {
        let serial = 1;
        while (reserved.has(`__pf${serial}`)) serial++;
        id = `__pf${serial}`;
        reserved.add(id);
      }
      const level = Math.min(...this.levels(def));
      const rendered = this.render(def, candidate.options, level, id);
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
    let id = item.id;
    if (!id) for (const candidate of candidates) {
      if (candidate.id) continue;
      const allocated = this.allocate(source, reserved);
      reserved.add(allocated);
      if (candidate === item) {
        id = allocated;
        break;
      }
    }
    const generated = this.render(def, item.options, level, id);
    const state = { v: 1, family: item.family, level, id, options: item.options, ...generated };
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
    const ts2 = this.ts;
    const scanner = ts2.createScanner(ts2.ScriptTarget.Latest, false, ts2.LanguageVariant.Standard, source);
    const result = [];
    let previous = "", templateDepth = 0;
    let templateStart = 0;
    const templateBraces = [];
    for (let kind = scanner.scan(); kind !== ts2.SyntaxKind.EndOfFileToken; kind = scanner.scan()) {
      const start = scanner.getTokenPos();
      if (source.startsWith('"""', start) || source.startsWith("'''", start)) {
        const end = source.indexOf(source.slice(start, start + 3), start + 3);
        if (end < 0) throw new Error("Unclosed triple-quoted WGSL string");
        result.push({ text: "<literal>", start, end: end + 3 });
        scanner.setTextPos(end + 3);
        previous = "literal";
        continue;
      }
      if (kind === ts2.SyntaxKind.SingleLineCommentTrivia || kind === ts2.SyntaxKind.MultiLineCommentTrivia) {
        if (!templateDepth) result.push({ text: scanner.getTokenText(), start, end: scanner.getTextPos(), comment: true });
        continue;
      }
      if (kind === ts2.SyntaxKind.TemplateHead) {
        if (!templateDepth) templateStart = start;
        templateDepth++;
        templateBraces.push(0);
        continue;
      }
      if (templateDepth) {
        if (kind === ts2.SyntaxKind.OpenBraceToken) templateBraces[templateBraces.length - 1]++;
        if (kind === ts2.SyntaxKind.CloseBraceToken) {
          if (templateBraces[templateBraces.length - 1] === 0) {
            kind = scanner.reScanTemplateToken(false);
            if (kind === ts2.SyntaxKind.TemplateTail) {
              templateDepth--;
              templateBraces.pop();
              if (!templateDepth) result.push({ text: "<literal>", start: templateStart, end: scanner.getTextPos() });
            }
          } else templateBraces[templateBraces.length - 1]--;
        }
        continue;
      }
      if (kind === ts2.SyntaxKind.SlashToken && (!previous || /^(?:=|\(|\[|\{|,|:|;|return|=>)$/.test(previous))) {
        scanner.reScanSlashToken();
        previous = "literal";
        continue;
      }
      if ([ts2.SyntaxKind.StringLiteral, ts2.SyntaxKind.NoSubstitutionTemplateLiteral].includes(kind)) {
        result.push({ text: "<literal>", start, end: scanner.getTextPos() });
        previous = "literal";
        continue;
      }
      if (kind <= ts2.SyntaxKind.LastTriviaToken) continue;
      const text = scanner.getTokenText();
      result.push({ text, start, end: scanner.getTextPos() });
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
    const start = tokens[index].start;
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
    return { candidate: { start, end, level: def.invocationLevel, family, options }, last: active[i - 1].original };
  }
  split(text) {
    const tokens = this.tokens(text).filter((t) => !t.comment);
    let depth = 0, start = 0;
    const values = [];
    for (const token of tokens) {
      if (["(", "[", "{"].includes(token.text)) depth++;
      if ([")", "]", "}"].includes(token.text)) depth--;
      if (token.text === "," && !depth) {
        values.push(text.slice(start, token.start).trim());
        start = token.end;
      }
    }
    const last = text.slice(start).trim();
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
    const ts2 = this.ts;
    const file = ts2.createSourceFile("prefab-option.ts", `const option = (${text});`, ts2.ScriptTarget.Latest, true, ts2.ScriptKind.TS);
    const diagnostics = file.parseDiagnostics;
    if (diagnostics.length || file.statements.length !== 1) throw new Error(`Invalid prefab option expression: ${text}`);
    let node = file.statements[0].declarationList.declarations[0].initializer;
    while (ts2.isParenthesizedExpression(node)) node = node.expression;
    const allowedCalls = /^(?:Math\.)?(?:sin|cos|tan|asin|acos|atan|atan2|exp|log|log2|sqrt|abs|floor|ceil|round|trunc|min|max|pow|clamp|mix)$/;
    const check = (part) => {
      if (ts2.isCallExpression(part) && !allowedCalls.test(part.expression.getText(file))) throw new Error(`Unsafe prefab expression: ${text}. Use numeric expressions, not executable calls.`);
      if (ts2.isNewExpression(part) || ts2.isArrowFunction(part) || ts2.isFunctionExpression(part) || ts2.isAwaitExpression(part) || ts2.isDeleteExpression(part) || ts2.isTaggedTemplateExpression(part) || ts2.isTemplateExpression(part) || ts2.isPostfixUnaryExpression(part) || ts2.isBinaryExpression(part) && part.operatorToken.kind >= ts2.SyntaxKind.FirstAssignment && part.operatorToken.kind <= ts2.SyntaxKind.LastAssignment || ts2.isPrefixUnaryExpression(part) && [ts2.SyntaxKind.PlusPlusToken, ts2.SyntaxKind.MinusMinusToken].includes(part.operator)) throw new Error(`Unsafe prefab expression: ${text}`);
      ts2.forEachChild(part, check);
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
  render(def, original, level, id) {
    const options = { ...original };
    if (!options.output && def.builtin && def.family !== "render-bars") options.output = `${id}_values`;
    const values = { ...options, id };
    if (level === def.invocationLevel) {
      return { template: `prefab ${def.family} {
${Object.keys(options).map((key) => `  ${key}: ${hole(key)}`).join("\n")}
}`, values };
    }
    if (!def.builtin) return { template: def.levels[String(level)], values };
    if (def.family === "signal-viewer") {
      const normalized = this.compute("normalize", options, level, `${id}_normalize`);
      const bars = this.bars({ ...options, input: options.output, shader: options.renderShader, shaderMode: options.renderShaderMode }, level, `${id}_bars`);
      const barTemplate = bars.template.replace(/\{\{input\}\}/g, hole("output"));
      return {
        template: normalized.template + "\n" + barTemplate,
        values: { ...values, ...normalized.values, ...Object.fromEntries(Object.entries(bars.values).filter(([key]) => key.startsWith("@bars"))) }
      };
    }
    return def.family === "render-bars" ? this.bars(options, level, id, true) : this.compute(def.family, options, level, id);
  }
  compute(family, options, level, id) {
    const values = { ...options, "@program": `${id}_compute`, "@params": `${id}_params` };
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
      values["@value"] = family === "map" ? "value" : `${id.slice(2)}_value`;
      values["@index"] = family === "map" ? "index" : `${id.slice(2)}_index`;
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
    const ts2 = this.ts;
    const file = ts2.createSourceFile("prefab-shader.ts", `const shader = (${text});`, ts2.ScriptTarget.Latest, true);
    if (file.parseDiagnostics.length || file.statements.length !== 1) throw new Error("shader must be a literal WGSL string");
    let node = file.statements[0].declarationList.declarations[0].initializer;
    while (ts2.isParenthesizedExpression(node)) node = node.expression;
    if (ts2.isTaggedTemplateExpression(node) && ts2.isIdentifier(node.tag) && node.tag.text === "wgsl" && ts2.isNoSubstitutionTemplateLiteral(node.template)) return (node.template.rawText ?? node.template.text).replace(/\\`/g, "`").replace(/\\\$\{/g, "${");
    if (ts2.isCallExpression(node) && ts2.isIdentifier(node.expression) && node.expression.text === "wgsl" && node.arguments.length >= 1 && node.arguments.length <= 2 && node.arguments.every((arg) => ts2.isStringLiteral(arg))) return node.arguments[0].text;
    if (ts2.isStringLiteral(node) || ts2.isNoSubstitutionTemplateLiteral(node)) return node.text;
    throw new Error("shader must be a literal WGSL string, wgsl`...`, or normalized wgsl(string, label); interpolation and executable shader loaders are not allowed");
  }
  /** AST-only numeric map translation with no free captures (use scale/combine for data). */
  math(text) {
    const ts2 = this.ts;
    const node = this.expression(text);
    const expression = (part) => {
      if (ts2.isParenthesizedExpression(part)) return `(${expression(part.expression)})`;
      if (ts2.isNumericLiteral(part)) return `${Number(part.text).toExponential()}`;
      if (ts2.isIdentifier(part) && ["value", "index"].includes(part.text)) return part.text;
      if (ts2.isPropertyAccessExpression(part) && part.getText() === "Math.PI") return "3.141592653589793";
      if (ts2.isPrefixUnaryExpression(part) && [ts2.SyntaxKind.PlusToken, ts2.SyntaxKind.MinusToken].includes(part.operator)) return `(${part.operator === ts2.SyntaxKind.MinusToken ? "-" : ""}${expression(part.operand)})`;
      if (ts2.isBinaryExpression(part) && ["+", "-", "*", "/"].includes(part.operatorToken.getText())) return `(${expression(part.left)} ${part.operatorToken.getText()} ${expression(part.right)})`;
      if (ts2.isCallExpression(part)) {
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
  bars(options, level, id, namedOutput = false) {
    const values = { ...options, "@barsProgram": `${id}_render`, "@barsParams": `${id}_view` };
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
function createPrefabExamples(ts2) {
  const engine = new PrefabEngine(ts2);
  const examples = [
    "prefab scale(samples, gain) -> scaled { offset: 1 }",
    "prefab map(samples, Math.sin(value)) -> mapped",
    'prefab combine(samples, other) -> combined { operation: "add" }',
    "prefab render-bars(samples, canvas) -> bars",
    "prefab normalize(samples, -1, 1) -> normalized",
    "prefab signal-viewer(samples, canvas) -> viewed { min: -1 max: 1 }"
  ];
  const result = [];
  for (const invocation of examples) {
    let source = engine.transform(invocation, 0, "backprop").text;
    source = engine.transform(source, 0, "postprop").text;
    for (let level = 3; level >= 0; level--) {
      result.push({ family: engine.inspect(source, 0).family, level, source });
      if (level) source = engine.transform(source, 0, "backprop").text;
    }
  }
  return result;
}

// ../src/dependencies/Code/WebGPU/ComputeFunctionCompiler.ts
var ComputeFunctionCompiler = class {
  /** Receive the compiler API from Node rather than importing it into browser bundles. */
  constructor(ts2) {
    this.ts = ts2;
  }
  /** Translate a function or string expression, preserving its external dependencies. */
  compile(source) {
    const ts2 = this.ts;
    let text = typeof source === "function" ? source.toString() : source.trim();
    let file = ts2.createSourceFile("compute.ts", `const callback = (${text});`, ts2.ScriptTarget.Latest, true, ts2.ScriptKind.TS);
    let expression = file.statements[0]?.declarationList?.declarations[0]?.initializer;
    while (expression && ts2.isParenthesizedExpression(expression)) expression = expression.expression;
    if (expression && (ts2.isStringLiteral(expression) || ts2.isNoSubstitutionTemplateLiteral(expression))) return this.compile(expression.text);
    if (!expression || !(ts2.isArrowFunction(expression) || ts2.isFunctionExpression(expression))) {
      text = `(value, index) => (${text})`;
      file = ts2.createSourceFile("compute.ts", `const callback = ${text};`, ts2.ScriptTarget.Latest, true, ts2.ScriptKind.TS);
      expression = file.statements[0].declarationList.declarations[0].initializer;
    }
    const diagnostics = file.parseDiagnostics;
    if (diagnostics.length) throw new Error(`compute: ${ts2.flattenDiagnosticMessageText(diagnostics[0].messageText, " ")}`);
    if (!expression || !(ts2.isArrowFunction(expression) || ts2.isFunctionExpression(expression))) throw new Error("compute requires a numeric function or expression");
    if (expression.parameters.length > 2 || expression.modifiers?.some((modifier) => modifier.kind === ts2.SyntaxKind.AsyncKeyword) || ts2.isFunctionExpression(expression) && expression.asteriskToken) throw new Error("compute supports synchronous functions with value and optional index parameters");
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
      if (ts2.isIdentifier(node)) return lookup(node.text) ? void 0 : node.text;
      if (ts2.isPropertyAccessExpression(node)) {
        const base = path(node.expression);
        return base ? `${base}.${node.name.text}` : void 0;
      }
      return void 0;
    };
    const number = (value) => value.kind === "bool" ? `select(0.0, 1.0, ${value.code})` : value.code;
    const boolean = (value) => value.kind === "bool" ? value.code : `(${value.code} != 0.0)`;
    const expr = (node) => {
      if (ts2.isParenthesizedExpression(node) || ts2.isAsExpression(node) || ts2.isTypeAssertionExpression(node)) return expr(node.expression);
      if (ts2.isNumericLiteral(node)) return { code: `${Number(node.text).toExponential()}`, kind: "number" };
      if (node.kind === ts2.SyntaxKind.TrueKeyword || node.kind === ts2.SyntaxKind.FalseKeyword) return { code: node.kind === ts2.SyntaxKind.TrueKeyword ? "true" : "false", kind: "bool" };
      if (ts2.isIdentifier(node)) {
        const kind = lookup(node.text);
        if (kind) return { code: node.text, kind };
        if (node.text === "PI") return { code: "3.141592653589793", kind: "number" };
        const item = capture(node.text, "scalar");
        return { code: `f32(kernelParams.${item.name})`, kind: "number" };
      }
      if (ts2.isPropertyAccessExpression(node)) {
        if (node.expression.getText(file) === "Math" && node.name.text === "PI") return { code: "3.141592653589793", kind: "number" };
        if (node.expression.getText(file) === "Math" && node.name.text === "E") return { code: "2.718281828459045", kind: "number" };
        const parent = path(node.expression);
        if (node.name.text === "length" && parent) return { code: `f32(arrayLength(&${capture(parent, "array").name}))`, kind: "number" };
        const name = path(node);
        if (name) return { code: `f32(kernelParams.${capture(name, "scalar").name})`, kind: "number" };
        return fail(node);
      }
      if (ts2.isElementAccessExpression(node)) {
        const name = path(node.expression);
        if (!name || !node.argumentExpression) return fail(node);
        return { code: `f32(${capture(name, "array").name}[u32(${number(expr(node.argumentExpression))})])`, kind: "number" };
      }
      if (ts2.isPrefixUnaryExpression(node)) {
        const operand = expr(node.operand);
        if (node.operator === ts2.SyntaxKind.ExclamationToken) return { code: `!${boolean(operand)}`, kind: "bool" };
        if (node.operator === ts2.SyntaxKind.MinusToken) return { code: `(-${number(operand)})`, kind: "number" };
        if (node.operator === ts2.SyntaxKind.PlusToken) return { code: number(operand), kind: "number" };
        return fail(node);
      }
      if (ts2.isBinaryExpression(node)) {
        const left = expr(node.left), right = expr(node.right);
        const token = node.operatorToken.kind;
        if (token === ts2.SyntaxKind.AsteriskAsteriskToken) {
          const exponent = ts2.isNumericLiteral(node.right) ? Number(node.right.text) : void 0;
          if (exponent !== void 0 && Number.isInteger(exponent) && exponent >= 0 && exponent <= 8) return { code: exponent === 0 ? "1.0" : `(${Array(exponent).fill(number(left)).join(" * ")})`, kind: "number" };
          return { code: `pow(${number(left)}, ${number(right)})`, kind: "number" };
        }
        if (token === ts2.SyntaxKind.AmpersandAmpersandToken || token === ts2.SyntaxKind.BarBarToken) return { code: `(${boolean(left)} ${node.operatorToken.getText(file)} ${boolean(right)})`, kind: "bool" };
        const operator = node.operatorToken.getText(file).replace("===", "==").replace("!==", "!=");
        if (["<", "<=", ">", ">=", "==", "!="].includes(operator)) return { code: `(${number(left)} ${operator} ${number(right)})`, kind: "bool" };
        if (["+", "-", "*", "/", "%"].includes(operator)) return { code: `(${number(left)} ${operator} ${number(right)})`, kind: "number" };
        return fail(node);
      }
      if (ts2.isConditionalExpression(node)) return { code: `select(${number(expr(node.whenFalse))}, ${number(expr(node.whenTrue))}, ${boolean(expr(node.condition))})`, kind: "number" };
      if (ts2.isCallExpression(node)) {
        const name = ts2.isIdentifier(node.expression) ? node.expression.text : ts2.isPropertyAccessExpression(node.expression) && node.expression.expression.getText(file) === "Math" ? node.expression.name.text : "";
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
      if (!ts2.isIdentifier(item.name) || !item.initializer || lookup(item.name.text)) return fail(item);
      const value = expr(item.initializer);
      scopes[scopes.length - 1].set(item.name.text, value.kind);
      return `var ${item.name.text} = ${value.code};`;
    }).join("\n");
    const update = (node) => {
      if ((ts2.isPostfixUnaryExpression(node) || ts2.isPrefixUnaryExpression(node)) && [ts2.SyntaxKind.PlusPlusToken, ts2.SyntaxKind.MinusMinusToken].includes(node.operator)) {
        if (!ts2.isIdentifier(node.operand) || lookup(node.operand.text) !== "number") return fail(node);
        return `${node.operand.text} ${node.operator === ts2.SyntaxKind.PlusPlusToken ? "+=" : "-="} 1.0`;
      }
      if (ts2.isBinaryExpression(node) && ts2.isIdentifier(node.left) && lookup(node.left.text)) {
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
      const code = ts2.isBlock(node) ? node.statements.map(statement).join("\n") : statement(node);
      scopes.pop();
      return `{
${code}
}`;
    };
    const statement = (node) => {
      if (ts2.isBlock(node)) return block(node);
      if (ts2.isVariableStatement(node)) return declaration(node.declarationList);
      if (ts2.isReturnStatement(node) && node.expression) return `return ${number(expr(node.expression))};`;
      if (ts2.isIfStatement(node)) return `if (${boolean(expr(node.expression))}) ${block(node.thenStatement)}${node.elseStatement ? ` else ${block(node.elseStatement)}` : ""}`;
      if (ts2.isWhileStatement(node)) return `while (${boolean(expr(node.expression))}) ${block(node.statement)}`;
      if (ts2.isForStatement(node)) {
        scopes.push(/* @__PURE__ */ new Map());
        const initial = !node.initializer ? "" : ts2.isVariableDeclarationList(node.initializer) ? declaration(node.initializer).replace(/;$/, "") : update(node.initializer);
        if (initial.includes("\n")) return fail(node);
        const code = `for (${initial}; ${node.condition ? boolean(expr(node.condition)) : "true"}; ${node.incrementor ? update(node.incrementor) : ""}) ${block(node.statement)}`;
        scopes.pop();
        return code;
      }
      if (ts2.isExpressionStatement(node)) return `${update(node.expression)};`;
      if (ts2.isBreakStatement(node) && !node.label) return "break;";
      if (ts2.isContinueStatement(node) && !node.label) return "continue;";
      if (ts2.isEmptyStatement(node)) return "";
      return fail(node);
    };
    const parameters = expression.parameters.map((parameter, index) => {
      if (!ts2.isIdentifier(parameter.name) || parameter.initializer || parameter.dotDotDotToken) return fail(parameter);
      scopes[0].set(parameter.name.text, "number");
      return { name: parameter.name.text, argument: index === 0 ? "value" : "index" };
    });
    const body = ts2.isBlock(expression.body) ? expression.body.statements.map(statement).join("\n") : `return ${number(expr(expression.body))};`;
    const argumentsWGSL = parameters.map((parameter) => `${parameter.name}: f32`).join(", ");
    return { wgsl: `fn kernelFunction(${argumentsWGSL}) -> f32 {
${body}
}`, captures, arguments: parameters.map((parameter) => parameter.argument) };
  }
};

// ../src/dependencies/Code/WebGL/parser/ComputeBlock.ts
var ComputeBlock = class {
  /** Remove TS comments while retaining newlines and quoted WGSL/string contents. */
  static uncomment(text, ts2) {
    const characters = text.split("");
    const scanner = ts2.createScanner(ts2.ScriptTarget.Latest, false, ts2.LanguageVariant.Standard, text);
    for (let token = scanner.scan(); token !== ts2.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
      if (token !== ts2.SyntaxKind.SingleLineCommentTrivia && token !== ts2.SyntaxKind.MultiLineCommentTrivia) continue;
      for (let i = scanner.getTokenPos(); i < scanner.getTextPos(); i++) if (characters[i] !== "\n" && characters[i] !== "\r") characters[i] = " ";
    }
    return characters.join("");
  }
  /** Read balanced braces with the TS scanner, ignoring braces inside strings and comments. */
  static take(lines, start, ts2) {
    const text = lines.slice(start).join("\n");
    const scanner = ts2.createScanner(ts2.ScriptTarget.Latest, true, ts2.LanguageVariant.Standard, text);
    let depth = 0, first = -1;
    for (let token = scanner.scan(); token !== ts2.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
      if (token === ts2.SyntaxKind.TemplateHead) throw new Error("compute strings must not contain template interpolation; reference globals in the function instead");
      if (token === ts2.SyntaxKind.OpenBraceToken) {
        if (first < 0) first = scanner.getTextPos();
        depth++;
      }
      if (token === ts2.SyntaxKind.CloseBraceToken && --depth === 0) {
        const close = scanner.getTokenPos();
        const end = start + text.slice(0, scanner.getTextPos()).split("\n").length - 1;
        const suffix = text.slice(scanner.getTextPos()).split("\n")[0].trim();
        if (suffix && suffix !== ";") throw new Error("compute closing brace must end its line");
        return { body: text.slice(first, close), end };
      }
    }
    throw new Error("Unclosed compute block");
  }
  /** Preserve TS callbacks and keyed object literals instead of treating their braces as DSL interpolation. */
  static functionDeclaration(lines, start, ts2) {
    if (!/^\s*(?:let|var|const)\s+[A-Za-z_]\w*\s*=/.test(lines[start])) return;
    const helper = /=\s*new\s+(?:GPUFlow|LiveControls)\b/.test(lines[start]);
    if (!helper && !/=>|=\s*(?:function\b|\{)/.test(lines[start])) return;
    const text = lines.slice(start).join("\n");
    const file = ts2.createSourceFile("function.ts", text, ts2.ScriptTarget.Latest, true, ts2.ScriptKind.TS);
    const statement = file.statements[0];
    if (!statement || !ts2.isVariableStatement(statement) || statement.declarationList.declarations.length !== 1) return;
    const declaration = statement.declarationList.declarations[0];
    if (!ts2.isIdentifier(declaration.name) || !declaration.initializer) return;
    let expression = declaration.initializer;
    while (ts2.isParenthesizedExpression(expression)) expression = expression.expression;
    const object = ts2.isObjectLiteralExpression(expression) && expression.properties.some((property) => ts2.isPropertyAssignment(property));
    if (!helper && !ts2.isArrowFunction(expression) && !ts2.isFunctionExpression(expression) && !object) return;
    return { name: declaration.name.text, code: statement.getText(file), end: start + text.slice(0, statement.end).split("\n").length - 1 };
  }
  /** Preserve ordinary TS calls with inline callbacks rather than treating their bodies as DSL substitutions. */
  static callbackCall(lines, start, ts2) {
    if (!/=>/.test(lines[start])) return;
    const text = lines.slice(start).join("\n").split(/\n\s*<(?:Pre\/?|Pos|Mid)>/)[0];
    const file = ts2.createSourceFile("callback-call.ts", text, ts2.ScriptTarget.Latest, true);
    const statement = file.statements[0];
    if (!statement || !ts2.isExpressionStatement(statement) || !ts2.isCallExpression(statement.expression)) return;
    const code = statement.getText(file);
    const isolated = ts2.createSourceFile("call.ts", code, ts2.ScriptTarget.Latest, true);
    if (isolated.parseDiagnostics.length) return;
    return { code, end: start + text.slice(0, statement.end).split("\n").length - 1 };
  }
  /** Collect multiline options without confusing nested callbacks/objects with block options. */
  static options(body, ts2) {
    const fields = {};
    let key = "", value = [], depth = 0;
    const flush = () => {
      if (key) fields[key] = value.join("\n").trim().replace(/;$/, "");
    };
    for (const line of this.uncomment(body, ts2).split("\n")) {
      const property = depth === 0 ? /^\s*([A-Za-z_]\w*)\s*:\s*(.*)$/.exec(line) : null;
      if (property) {
        flush();
        key = property[1];
        value = [property[2]];
        if (Object.prototype.hasOwnProperty.call(fields, key)) throw new Error(`Duplicate compute option: ${key}`);
      } else if (key) value.push(line);
      else if (line.trim() && !line.trim().startsWith("//")) throw new Error(`Expected a GPU block option: ${line}`);
      const scanner = ts2.createScanner(ts2.ScriptTarget.Latest, true, ts2.LanguageVariant.Standard, property ? property[2] : line);
      for (let token = scanner.scan(); token !== ts2.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
        if ([ts2.SyntaxKind.OpenBraceToken, ts2.SyntaxKind.OpenParenToken, ts2.SyntaxKind.OpenBracketToken].includes(token)) depth++;
        if ([ts2.SyntaxKind.CloseBraceToken, ts2.SyntaxKind.CloseParenToken, ts2.SyntaxKind.CloseBracketToken].includes(token)) depth--;
      }
    }
    flush();
    return fields;
  }
  /** Emit structured uniforms with the same explicit field types used for binary packing and WGSL. */
  static structure(header, body, declared, ts2) {
    const match = /^gpuStruct\s+([A-Za-z_]\w*)\s+(?:from\s+(.+)|\{)$/.exec(this.uncomment(header, ts2).trim());
    if (!match) throw new Error("Expected gpuStruct name { ... } or gpuStruct name from object");
    const name = match[1];
    const values = [], schema = {};
    for (const line of this.uncomment(body ?? "", ts2).split("\n")) {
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
  static transpile(header, body, source, declared, ts2) {
    const fields = this.options(body, ts2);
    if (header.startsWith("renderGPU") || fields.file || fields.wgsl) return this.wgsl(header, fields, declared);
    const allowed = /* @__PURE__ */ new Set(["function", "input", "output", "size", "workgroupSize", "run"]);
    for (const name2 of Object.keys(fields)) if (!allowed.has(name2)) throw new Error(`Unknown compute option: ${name2}`);
    if (!fields.function) throw new Error("compute requires function: a TypeScript function or string expression");
    let callback = fields.function;
    if (/^[A-Za-z_]\w*$/.test(callback)) {
      const pattern = new RegExp(`^\\s*(?:let|var|const)\\s+${callback}\\s*=`, "m");
      const match = pattern.exec(source);
      if (!match) throw new Error(`compute function ${callback} must be defined in the DSL for this proof of concept`);
      const file = ts2.createSourceFile("callback.ts", source.slice(match.index), ts2.ScriptTarget.Latest, true, ts2.ScriptKind.TS);
      const statement = file.statements[0];
      callback = statement.declarationList.declarations[0].initializer.getText(file);
    }
    const compiled = new ComputeFunctionCompiler(ts2).compile(callback);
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

// ../src/dependencies/Code/DSL/VerbatimTypeScript.ts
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
function dslTokens(source, ts2, trivia = false) {
  const scanner = ts2.createScanner(ts2.ScriptTarget.Latest, false, ts2.LanguageVariant.Standard, source);
  const tokens = [];
  let previous = "", expression = true;
  const parens = [];
  for (let kind = scanner.scan(); kind !== ts2.SyntaxKind.EndOfFileToken; kind = scanner.scan()) {
    const start = scanner.getTokenPos();
    if (kind >= ts2.SyntaxKind.FirstTriviaToken && kind <= ts2.SyntaxKind.LastTriviaToken) {
      if (trivia) tokens.push({ kind, start, end: scanner.getTextPos(), text: scanner.getTokenText() });
      continue;
    }
    if (source.startsWith('"""', start)) {
      let end2 = start + 3;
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
      kind = ts2.SyntaxKind.StringLiteral;
    } else if (kind === ts2.SyntaxKind.TemplateHead) {
      const prefix = "const __dsl_value = ";
      const file = ts2.createSourceFile("dsl-template.ts", prefix + source.slice(start), ts2.ScriptTarget.Latest, true);
      const statement = file.statements[0];
      if (statement && ts2.isVariableStatement(statement)) {
        const initializer = statement.declarationList.declarations[0]?.initializer;
        if (initializer && ts2.isTemplateExpression(initializer)) scanner.setTextPos(start + initializer.end - prefix.length);
      }
    } else if ((kind === ts2.SyntaxKind.SlashToken || kind === ts2.SyntaxKind.SlashEqualsToken) && expression) {
      kind = scanner.reScanSlashToken();
    }
    const end = scanner.getTextPos(), text = source.slice(start, end);
    tokens.push({ kind, start, end, text });
    if (text === "(") {
      parens.push(/^(?:if|while|for|with|switch|catch)$/.test(previous));
      expression = true;
    } else if (text === ")") expression = parens.pop() ?? false;
    else expression = !(kind === ts2.SyntaxKind.Identifier || kind === ts2.SyntaxKind.StringLiteral || kind === ts2.SyntaxKind.NumericLiteral || kind === ts2.SyntaxKind.BigIntLiteral || kind === ts2.SyntaxKind.RegularExpressionLiteral || kind === ts2.SyntaxKind.NoSubstitutionTemplateLiteral || kind === ts2.SyntaxKind.TemplateHead || /^(?:\]|\+\+|--|true|false|null|this|super)$/.test(text));
    previous = text;
  }
  return tokens;
}
var VerbatimTypeScript = class {
  static {
    this.marker = "__DSL_VERBATIM_TS_V1_";
  }
  static regions(source, ts2) {
    const tokens = dslTokens(source, ts2);
    const regions = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i], previous = tokens[i - 1];
      if (token.kind !== ts2.SyntaxKind.Identifier || token.text !== "typescript" || tokens[i + 1]?.text !== "{") continue;
      if (previous && !/^(?:;|\{|\})$/.test(previous.text) && !/[\r\n]/.test(source.slice(previous.end, token.start))) continue;
      if (previous?.text === "." || previous?.text === "?.") continue;
      const open = tokens[i + 1].start;
      const file = ts2.createSourceFile("verbatim.ts", source.slice(open), ts2.ScriptTarget.Latest, true, ts2.ScriptKind.TS);
      const block = file.statements[0];
      const children = block && ts2.isBlock(block) ? block.getChildren(file) : [];
      const close = children[children.length - 1];
      if (!close || close.kind !== ts2.SyntaxKind.CloseBraceToken || close.end <= 1) throw new Error(`Unclosed typescript block at UTF-16 offset ${token.start}`);
      const diagnostics = file.parseDiagnostics;
      const invalid = diagnostics.find((diagnostic) => (diagnostic.start ?? 0) < block.end);
      if (invalid) throw new Error(`Invalid typescript block at UTF-16 offset ${token.start}: ${ts2.flattenDiagnosticMessageText(invalid.messageText, " ")}`);
      const contentStart = open + 1, contentEnd = open + close.getStart(file);
      const end = open + block.end;
      regions.push({ start: token.start, end, contentStart, contentEnd, code: source.slice(contentStart, contentEnd) });
      while (tokens[i + 1] && tokens[i + 1].start < end) i++;
    }
    return regions;
  }
  /** Replace each block with a single safe marker plus its original newline sequences. */
  static protect(source, ts2) {
    let result = source;
    for (const region of this.regions(source, ts2).reverse()) {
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
  static inspect(code, ts2) {
    const file = ts2.createSourceFile("verbatim-inspect.ts", code, ts2.ScriptTarget.Latest, true, ts2.ScriptKind.TS);
    const declared = /* @__PURE__ */ new Set(), kernels = /* @__PURE__ */ new Set(), steps = /* @__PURE__ */ new Set();
    const controls = [];
    const binding = (name) => {
      if (ts2.isIdentifier(name)) declared.add(name.text);
      else for (const element of name.elements) if (ts2.isBindingElement(element)) binding(element.name);
    };
    const call = (name, expression) => {
      if (!expression) return;
      while (ts2.isParenthesizedExpression(expression) || ts2.isAwaitExpression(expression)) expression = expression.expression;
      if (!ts2.isCallExpression(expression) || !ts2.isPropertyAccessExpression(expression.expression)) return;
      const access = expression.expression, receiver = access.expression;
      if (!ts2.isIdentifier(receiver)) return;
      if (receiver.text === "htmlUI" && access.name.text === "control") {
        const [kind, id] = expression.arguments;
        if (kind && id && ts2.isStringLiteralLike(kind) && ts2.isStringLiteralLike(id)) controls.push({ name, kind: kind.text, id: id.text });
      }
      if (receiver.text === "htmlUI" && access.name.text === "step") steps.add(name);
      if (receiver.text === "computeRuntime" && access.name.text === "kernel") kernels.add(name);
    };
    const visit = (node, topLevel = false) => {
      if (ts2.isVariableStatement(node)) {
        for (const declaration of node.declarationList.declarations) {
          if (topLevel || !(node.declarationList.flags & ts2.NodeFlags.BlockScoped)) {
            binding(declaration.name);
            if (ts2.isIdentifier(declaration.name)) call(declaration.name.text, declaration.initializer);
          }
        }
      }
      if (ts2.isVariableDeclarationList(node) && !ts2.isVariableStatement(node.parent) && !(node.flags & ts2.NodeFlags.BlockScoped)) {
        for (const declaration of node.declarations) {
          binding(declaration.name);
          if (ts2.isIdentifier(declaration.name)) call(declaration.name.text, declaration.initializer);
        }
      }
      if (topLevel && (ts2.isFunctionDeclaration(node) || ts2.isClassDeclaration(node) || ts2.isEnumDeclaration(node)) && node.name) declared.add(node.name.text);
      if (topLevel && ts2.isExpressionStatement(node) && ts2.isBinaryExpression(node.expression)) {
        const assignment = node.expression;
        if (assignment.operatorToken.kind === ts2.SyntaxKind.EqualsToken && ts2.isIdentifier(assignment.left)) call(assignment.left.text, assignment.right);
      }
      if (ts2.isFunctionLike(node) || ts2.isClassLike(node)) return;
      ts2.forEachChild(node, (child) => visit(child));
    };
    for (const statement of file.statements) visit(statement, true);
    return { declared: [...declared], controls, kernels: [...kernels], steps: [...steps] };
  }
};

// ../src/dependencies/Code/DSL/prefabs/PrefabRecognizer.ts
var PrefabRecognizer = class {
  constructor(ts2, engine) {
    this.ts = ts2;
    this.engine = engine;
  }
  /** Only replace a complete compute whose named program has no other document references. */
  recognize(source, start, end) {
    const ts2 = this.ts, text = source.slice(start, end);
    const header = /^compute(?:\s+([A-Za-z_]\w*))?\s*\{/.exec(text);
    if (!header) return;
    if (header[1] && dslTokens(source, ts2).filter((token) => token.text === header[1]).length !== 1) return;
    const scanner = ts2.createScanner(ts2.ScriptTarget.Latest, false, ts2.LanguageVariant.Standard, text);
    for (let token = scanner.scan(); token !== ts2.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
      if ([ts2.SyntaxKind.SingleLineCommentTrivia, ts2.SyntaxKind.MultiLineCommentTrivia].includes(token)) return;
    }
    try {
      const fields = ComputeBlock.options(text.slice(header[0].length, text.lastIndexOf("}")), ts2);
      if (Object.keys(fields).some((key) => !["function", "input", "output", "workgroupSize"].includes(key))) return;
      if (!fields.function || !fields.input || !/^[A-Za-z_]\w*$/.test(fields.output ?? "")) return;
      const file = ts2.createSourceFile("recognize.ts", `const callback = (${fields.function});`, ts2.ScriptTarget.Latest, true);
      if (file.parseDiagnostics.length) return;
      let fn = file.statements[0].declarationList.declarations[0].initializer;
      while (ts2.isParenthesizedExpression(fn)) fn = fn.expression;
      if (!ts2.isArrowFunction(fn) || fn.modifiers?.length || fn.parameters.length < 1 || fn.parameters.length > 2) return;
      if (fn.parameters.some((param) => !ts2.isIdentifier(param.name) || param.initializer || param.dotDotDotToken)) return;
      const names = fn.parameters.map((param) => param.name.text);
      let body;
      if (ts2.isBlock(fn.body)) {
        if (fn.body.statements.length !== 1 || !ts2.isReturnStatement(fn.body.statements[0]) || !fn.body.statements[0].expression) return;
        body = fn.body.statements[0].expression;
      } else body = fn.body;
      const unwrap = (node) => ts2.isParenthesizedExpression(node) ? unwrap(node.expression) : node;
      const isValue = (node) => ts2.isIdentifier(unwrap(node)) && unwrap(node).text === names[0];
      const closed = (node) => {
        if (ts2.isIdentifier(node) && names.includes(node.text)) return false;
        let result = true;
        ts2.forEachChild(node, (child) => {
          if (!closed(child)) result = false;
        });
        return result;
      };
      const candidate = (family, options, positional, extras = "") => {
        const invocation = `prefab ${family} { input: ${fields.input}
 output: ${fields.output}
 ${options}${fields.workgroupSize ? `
 workgroupSize: ${fields.workgroupSize}` : ""}
}`;
        this.engine.expand(invocation);
        const optional = [extras, fields.workgroupSize ? `workgroupSize: ${fields.workgroupSize}` : ""].filter(Boolean).join(" ");
        return `prefab ${family}(${fields.input}, ${positional}) -> ${fields.output}${optional ? ` { ${optional} }` : ""}`;
      };
      let term = unwrap(body), offset = "0";
      if (ts2.isBinaryExpression(term) && term.operatorToken.kind === ts2.SyntaxKind.PlusToken && closed(term.right)) {
        offset = term.right.getText(file);
        term = unwrap(term.left);
      }
      if (ts2.isBinaryExpression(term) && term.operatorToken.kind === ts2.SyntaxKind.AsteriskToken) {
        const factor = isValue(term.left) ? term.right : isValue(term.right) ? term.left : void 0;
        if (factor && closed(factor)) return candidate("scale", `factor: ${factor.getText(file)}
 offset: ${offset}`, factor.getText(file), `offset: ${offset}`);
      }
      if (isValue(term)) return candidate("scale", `factor: 1
 offset: ${offset}`, "1", `offset: ${offset}`);
      const transformed = ts2.transform(body, [(context) => (root) => {
        const visit = (node) => ts2.isIdentifier(node) && names.includes(node.text) ? context.factory.createIdentifier(node.text === names[0] ? "value" : "index") : ts2.visitEachChild(node, visit, context);
        return ts2.visitNode(root, visit);
      }]);
      try {
        const expression = ts2.createPrinter().printNode(ts2.EmitHint.Expression, transformed.transformed[0], file);
        return candidate("map", `expression: ${expression}`, expression);
      } finally {
        transformed.dispose();
      }
    } catch {
      return;
    }
  }
};

// ../src/dependencies/Code/DSL/SourceProjection.ts
var TypeScript = __toESM(require("typescript"));
var metadataHeader = "/*__DSLProjection_v1\n";
var SourceProjection = class {
  /** Smallest first; omit offset to enumerate all owners. Buffered bodies have no child owners. */
  static candidates(source, offset, ts2 = TypeScript) {
    if (offset !== void 0) this.checkRange(source, { start: offset, end: offset });
    const tokens = dslTokens(source, ts2), raw = VerbatimTypeScript.regions(source, ts2);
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
        const startIndex = i, start = tokens[i].start;
        const rawRegion = rawAt.get(start);
        if (rawRegion) {
          while (i < to && tokens[i].start < rawRegion.end) i++;
          continue;
        }
        const lineEnd = source.indexOf("\n", start);
        const marker = /^<(?:\/)?[A-Za-z_][\w-]*(?:\/)?>\s*(?:\r?$)/.test(source.slice(start, lineEnd < 0 ? source.length : lineEnd));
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
            if (token.text === "{" && isBlock(source.slice(start, token.start).trim())) {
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
        const header = source.slice(start, blockOpen < 0 ? tokens[endIndex].end : tokens[blockOpen].start).trim();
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
        const candidate = { start, end, kind: blockOpen < 0 ? "statement" : "block", label: header.split(/\r?\n/, 1)[0] };
        result.push(candidate);
        if (blockOpen >= 0 && !buffered(header)) for (const segment of segments) collect(segment.open + 1, segment.close);
        i = Math.max(startIndex + 1, endIndex + 1);
      }
    };
    collect(0, tokens.length);
    return result.filter((candidate) => offset === void 0 || this.contains(source, candidate, offset)).sort((left, right) => left.end - left.start - (right.end - right.start) || left.start - right.start);
  }
  static find(source, offset, ts2 = TypeScript) {
    return this.candidates(source, offset, ts2)[0];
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
    const start = /^\s*/.exec(code)[0].length;
    const header = /^\/\*__DSLProjection_v1\r?\n/.exec(code.slice(start));
    if (!header) {
      if (code.slice(start).startsWith("/*__DSLProjection_")) throw new Error("Unsupported or damaged DSL projection metadata");
      return;
    }
    const close = code.indexOf("*/", start + header[0].length);
    const following = close < 0 ? null : /^\r?\n/.exec(code.slice(close + 2));
    if (!following) throw new Error("Damaged DSL projection metadata");
    const encoded = code.slice(start + header[0].length, close).replace(/\r?\n/g, "");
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
  static between(generated, start, end) {
    const comments = dslTokens(generated, TypeScript, true).filter((token) => token.kind === TypeScript.SyntaxKind.SingleLineCommentTrivia);
    const locate = (name, closing) => {
      const exact = `//<${closing ? "/" : ""}${name}>`;
      const matches = comments.filter((token) => token.text.trim() === exact);
      if (matches.length !== 1) throw new Error(`Compiler did not emit one isolated projection anchor ${exact}`);
      return matches[0];
    };
    const startOpen = locate(start, false), startClose = locate(start, true), endOpen = locate(end, false), endClose = locate(end, true);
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

// ../src/dependencies/Code/DSL/InlineWgsl.ts
var InlineWgsl = class {
  /** Skip ordinary JS strings without treating their contents as shader declarations. */
  static quote(text, start, delimiter) {
    for (let i = start + 1; i < text.length; i++) {
      if (text[i] === "\\") {
        i++;
        continue;
      }
      if (text[i] === delimiter) return i + 1;
    }
    return text.length;
  }
  /** Skip ordinary templates, including nested strings/templates inside interpolations. */
  static template(text, start) {
    let depth = 0;
    for (let i = start + 1; i < text.length; i++) {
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

// <stdin>
var typescript = ts;
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  InlineWgsl,
  PrefabEngine,
  PrefabRecognizer,
  SourceProjection,
  VerbatimTypeScript,
  builtinPrefabs,
  createPrefabExamples,
  decodeCodeUnits,
  dslTokens,
  encodeCodeUnits,
  typescript
});
