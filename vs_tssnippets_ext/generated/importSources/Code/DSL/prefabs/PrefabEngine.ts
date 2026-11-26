import type * as TypeScript from "typescript";

export type PrefabOptions = Record<string, string>;
/** JSON-only extensions. Template holes are {{option}}; {{id}} is instance-local. */
export interface PrefabDefinition {
    family: string;
    aliases?: string[];
    positional?: string[];
    defaults?: Record<string, string | number | boolean>;
    required?: string[];
    optionAliases?: Record<string, string>;
    levels: Record<string, string>;
    invocationLevel?: number;
}
export interface PrefabCandidate {
    start: number; end: number; level: number; family: string; options: PrefabOptions;
}
export interface PrefabEdit { start: number; end: number; text: string; level: number; family: string; }
interface Definition extends PrefabDefinition { builtin?: boolean; invocationLevel: number; }
interface Token { text: string; start: number; end: number; comment?: boolean; }
interface Snapshot {
    v: 1; family: string; level: number; id: string; options: PrefabOptions;
    template: string; values: PrefabOptions;
}
interface Candidate extends PrefabCandidate { snapshot?: Snapshot; id?: string; }
const OPEN = "/* @prefab:v1 ";
const CLOSE = "/* @prefab:end */";
const BINDINGS_END = "\n// @prefab runtime bindings end\n";
const IDENT = /^[A-Za-z_]\w*$/;
const hole = (key: string) => `{{${key}}}`;
const escapeRE = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Tools precede use cases. Normalize is known-range normalization, not a reduction. */
export const builtinPrefabs: PrefabDefinition[] = [
    { family: "scale", aliases: ["multiply", "affine"], positional: ["input", "factor"], required: ["input"], defaults: { factor: 1, offset: 0, workgroupSize: 64 }, levels: {} },
    { family: "map", aliases: ["math", "math-function"], positional: ["input", "expression"], required: ["input"], defaults: { expression: "value", workgroupSize: 64 }, levels: {} },
    { family: "combine", aliases: ["zip", "element-wise"], positional: ["input", "other"], required: ["input", "other"], defaults: { operation: '"add"', workgroupSize: 64 }, levels: {} },
    { family: "render-bars", aliases: ["bars"], positional: ["input", "canvas"], required: ["input", "canvas"], defaults: { gain: 1, width: "canvas.width", height: "canvas.height", gap: 0.1 }, levels: {} },
    { family: "normalize", aliases: ["normalize-range"], positional: ["input", "min", "max"], required: ["input"], defaults: { min: 0, max: 1, workgroupSize: 64 }, levels: {} },
    { family: "signal-viewer", aliases: ["exploratory-signal-viewer"], positional: ["input", "canvas"], required: ["input", "canvas"], defaults: { min: 0, max: 1, gain: 1, width: "canvas.width", height: "canvas.height", gap: 0.1, workgroupSize: 64 }, levels: {} },
];

/**
 * Pure compiler/editor engine. It parses expressions, but never evaluates user code.
 * Universal level -1 belongs to the parent's parser-accurate async TypeScript projection;
 * this engine owns catalog levels only and keeps built-ins at levels 0 through 3.
 */
export class PrefabEngine {
    private readonly definitions = new Map<string, Definition>();
    private readonly aliases = new Map<string, string>();
    readonly ts: typeof TypeScript;

    constructor(ts: typeof TypeScript | { default: typeof TypeScript }, definitions: PrefabDefinition[] | { families: PrefabDefinition[] } = []) {
        this.ts = (ts as typeof TypeScript).createSourceFile ? ts as typeof TypeScript : (ts as { default: typeof TypeScript }).default;
        if (!this.ts?.createSourceFile) throw new Error("PrefabEngine requires an injected TypeScript compiler API");
        for (const item of builtinPrefabs) this.register({ ...item, builtin: true, invocationLevel: 3 });
        for (const item of Array.isArray(definitions) ? definitions : definitions.families) {
            const levels = Object.keys(item.levels).map(Number);
            if (!levels.length || levels.some(n => !Number.isSafeInteger(n) || n < 0)) throw new Error("Prefab levels must be nonnegative safe integers; level -1 is reserved for the universal parser projection");
            const invocationLevel = item.invocationLevel ?? Math.max(...levels) + 1;
            if (!Number.isSafeInteger(invocationLevel) || invocationLevel <= Math.max(...levels)) throw new Error("invocationLevel must exceed all template levels");
            this.register({ ...item, invocationLevel });
        }
    }

    private register(definition: Definition): void {
        if (!/^[A-Za-z_][\w-]*$/.test(definition.family) || this.aliases.has(definition.family)) throw new Error(`Duplicate or invalid prefab family: ${definition.family}`);
        // Copy caller-owned JSON so later mutations cannot silently change saved semantics.
        const copy = JSON.parse(JSON.stringify(definition)) as Definition;
        this.definitions.set(copy.family, copy);
        for (const name of [copy.family, ...copy.aliases ?? []]) {
            if (this.aliases.has(name)) throw new Error(`Duplicate prefab alias: ${name}`);
            this.aliases.set(name, copy.family);
        }
    }

    /** Lower every invocation/tracked level to explicit DSL, including event bodies. */
    expand(source: string): string {
        const reserved = new Set([...source.matchAll(/\b(?:__)?(pf\d+)(?:\b|_)/g)].map(match => `__${match[1]}`));
        return this.lower(source, [], reserved);
    }

    private lower(source: string, ancestry: string[], reserved: Set<string>): string {
        const candidates = this.discover(source);
        for (const candidate of candidates.reverse()) {
            const def = this.definitions.get(candidate.family)!;
            if (ancestry.includes(def.family)) throw new Error(`Recursive prefab expansion: ${[...ancestry, def.family].join(" -> ")}`);
            let id = candidate.id;
            if (!id) {
                let serial = 1;
                while (reserved.has(`__pf${serial}`)) serial++;
                id = `__pf${serial}`; reserved.add(id);
            }
            const level = Math.min(...this.levels(def));
            const rendered = this.render(def, candidate.options, level, id);
            const text = this.lower(this.fill(rendered.template, rendered.values), [...ancestry, def.family], reserved);
            source = source.slice(0, candidate.start) + text + source.slice(candidate.end);
        }
        return source;
    }

    /** Discover once, returning independent public candidates in source order. */
    instances(source: string): PrefabCandidate[] {
        return this.discover(source).map(item => ({ start: item.start, end: item.end, level: item.level, family: item.family, options: { ...item.options } }));
    }

    inspect(source: string, offset: number): PrefabCandidate | undefined {
        return this.instances(source).find(item => offset >= item.start && offset < item.end);
    }

    transform(source: string, offset: number, direction: "backprop" | "postprop"): PrefabEdit {
        if (direction !== "backprop" && direction !== "postprop") throw new Error("Expected backprop or postprop");
        const candidates = this.discover(source);
        const item = candidates.find(item => offset >= item.start && offset < item.end);
        if (!item) throw new Error("No prefab at cursor. Raw DSL is not inferred; start with a prefab invocation or a tracked example.");
        const def = this.definitions.get(item.family)!;
        const levels = this.levels(def);
        const index = levels.indexOf(item.level);
        const level = levels[index + (direction === "backprop" ? -1 : 1)];
        if (level === undefined) throw new Error(`Prefab ${item.family} is already at its ${direction === "backprop" ? "most explicit" : "most concise"} level (${item.level})`);
        // Multiple atomic edits planned against the same document must allocate distinct IDs.
        const reserved = new Set<string>();
        let id = item.id;
        if (!id) for (const candidate of candidates) {
            if (candidate.id) continue;
            const allocated = this.allocate(source, reserved);
            reserved.add(allocated);
            if (candidate === item) { id = allocated; break; }
        }
        const generated = this.render(def, item.options, level, id!);
        const state: Snapshot = { v: 1, family: item.family, level, id: id!, options: item.options, ...generated };
        const payload = encodeURIComponent(JSON.stringify(state)).replace(/\*/g, "%2A");
        const chunks = payload.match(/.{1,120}/g)!.join("\n");
        const lineStart = source.lastIndexOf("\n", item.start - 1) + 1;
        const indentation = /^[ \t]*/.exec(source.slice(lineStart, item.start))![0];
        const text = `${OPEN}\n${chunks}\n*/\n${this.fill(generated.template, generated.values)}\n${CLOSE}`;
        return { start: item.start, end: item.end, level, family: item.family, text: this.indent(text, indentation) };
    }

    private levels(def: Definition): number[] {
        return [...(def.builtin ? [0, 1, 2] : Object.keys(def.levels).map(Number)), def.invocationLevel].sort((a, b) => a - b);
    }

    private allocate(source: string, reserved = new Set<string>()): string {
        let serial = 1;
        while (reserved.has(`__pf${serial}`) || new RegExp(`\\b(?:__)?pf${serial}(?:\\b|_)`).test(source)) serial++;
        return `__pf${serial}`;
    }

    /** Ignore line margins/blank padding outside quoted data, including multiline templates. */
    private layout(text: string): string {
        const literals = this.tokens(text).filter(token => token.text === "<literal>");
        let index = 0;
        return text.replace(/^[ \t]*\r?\n|^[ \t]+|[ \t]+(?=\r?$)|\r(?=\n)/gm, (value, offset: number) => {
            while (literals[index] && literals[index].end <= offset) index++;
            return literals[index] && literals[index].start <= offset ? value : "";
        }).replace(/\n+$/, "");
    }

    private indent(text: string, indentation: string): string {
        if (!indentation) return text;
        const literals = this.tokens(text).filter(token => token.text === "<literal>");
        let index = 0;
        return text.replace(/\n/g, (value, offset: number) => {
            while (literals[index] && literals[index].end <= offset) index++;
            return literals[index] && literals[index].start <= offset ? value : value + indentation;
        });
    }

    /** Lexer hides all string forms, regex literals, templates and WGSL triple quotes. */
    private tokens(source: string): Token[] {
        const ts = this.ts;
        const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, source);
        const result: Token[] = [];
        let previous = "", templateDepth = 0;
        let templateStart = 0;
        const templateBraces: number[] = [];
        for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan()) {
            const start = scanner.getTokenPos();
            if (source.startsWith('"""', start) || source.startsWith("'''", start)) {
                const end = source.indexOf(source.slice(start, start + 3), start + 3);
                if (end < 0) throw new Error("Unclosed triple-quoted WGSL string");
                result.push({ text: "<literal>", start, end: end + 3 });
                scanner.setTextPos(end + 3); previous = "literal"; continue;
            }
            if (kind === ts.SyntaxKind.SingleLineCommentTrivia || kind === ts.SyntaxKind.MultiLineCommentTrivia) {
                if (!templateDepth) result.push({ text: scanner.getTokenText(), start, end: scanner.getTextPos(), comment: true });
                continue;
            }
            if (kind === ts.SyntaxKind.TemplateHead) { if (!templateDepth) templateStart = start; templateDepth++; templateBraces.push(0); continue; }
            if (templateDepth) {
                if (kind === ts.SyntaxKind.OpenBraceToken) templateBraces[templateBraces.length - 1]++;
                if (kind === ts.SyntaxKind.CloseBraceToken) {
                    if (templateBraces[templateBraces.length - 1] === 0) {
                        kind = scanner.reScanTemplateToken(false);
                        if (kind === ts.SyntaxKind.TemplateTail) {
                            templateDepth--; templateBraces.pop();
                            if (!templateDepth) result.push({ text: "<literal>", start: templateStart, end: scanner.getTextPos() });
                        }
                    } else templateBraces[templateBraces.length - 1]--;
                }
                continue;
            }
            if (kind === ts.SyntaxKind.SlashToken && (!previous || /^(?:=|\(|\[|\{|,|:|;|return|=>)$/.test(previous))) {
                scanner.reScanSlashToken(); previous = "literal"; continue;
            }
            if ([ts.SyntaxKind.StringLiteral, ts.SyntaxKind.NoSubstitutionTemplateLiteral].includes(kind)) {
                // Opaque token remains useful when slicing invocation argument ranges.
                result.push({ text: "<literal>", start, end: scanner.getTextPos() }); previous = "literal"; continue;
            }
            if (kind <= ts.SyntaxKind.LastTriviaToken) continue;
            const text = scanner.getTokenText();
            result.push({ text, start, end: scanner.getTextPos() }); previous = text;
        }
        return result;
    }

    private discover(source: string): Candidate[] {
        const tokens = this.tokens(source);
        const result: Candidate[] = [];
        const ids = new Set<string>();
        for (let i = 0; i < tokens.length; i++) {
            const token = tokens[i];
            if (token.comment && token.text.startsWith("/* @prefab:v")) {
                if (!token.text.startsWith(OPEN)) throw new Error("Unsupported prefab marker version; use the engine version that created it");
                let state: Snapshot;
                try { state = JSON.parse(decodeURIComponent(token.text.slice(OPEN.length, -2).replace(/\s+/g, ""))); }
                catch { throw new Error("Damaged prefab marker. Restore its comment from undo/version control before transforming."); }
                const endIndex = tokens.findIndex((next, j) => j > i && next.comment && next.text === CLOSE);
                if (endIndex < 0) throw new Error("Missing prefab end marker; restore it before transforming");
                if (tokens.slice(i + 1, endIndex).some(next => next.comment && next.text.startsWith(OPEN))) throw new Error("Nested prefab markers are not supported; restore the original boundaries");
                const def = this.definitions.get(state.family);
                if (state.v !== 1 || !def || !this.levels(def).includes(state.level) || !IDENT.test(state.id) || typeof state.template !== "string" || !state.values || !state.options) throw new Error("Unknown or invalid tracked prefab definition/version; load the original registry");
                if (ids.has(state.id)) throw new Error("Duplicate tracked prefab instance ID (possibly pasted). Detach both markers on the copy, or recreate the copy from its concise invocation.");
                ids.add(state.id);
                const body = source.slice(token.end, tokens[endIndex].start).replace(/^\r?\n/, "").replace(/\r?\n$/, "");
                const options = this.reconcile(state, body);
                result.push({ start: token.start, end: tokens[endIndex].end, level: state.level, family: state.family, options, snapshot: state, id: state.id });
                i = endIndex; continue;
            }
            if (token.comment || token.text !== "prefab") continue;
            if (tokens[i + 1]?.text === ":") continue;
            // Do not interpret property names, identifiers in prose, or a JS member access.
            const prefix = source.slice(source.lastIndexOf("\n", token.start - 1) + 1, token.start).trim();
            if (prefix && !/[{;}]$/.test(prefix)) continue;
            const parsed = this.invocation(source, tokens, i);
            result.push(parsed.candidate); i = parsed.last;
        }
        return result;
    }

    private invocation(source: string, tokens: Token[], index: number): { candidate: Candidate; last: number } {
        const active = tokens.map((token, i) => ({ ...token, original: i })).filter(token => !token.comment);
        let i = active.findIndex(token => token.original === index) + 1;
        const start = tokens[index].start;
        let name = active[i++]?.text ?? "";
        while (active[i]?.text === "-" && active[i + 1]) { name += "-" + active[i + 1].text; i += 2; }
        const family = this.aliases.get(name);
        if (!family) throw new Error(`Unknown prefab family: ${name}`);
        const def = this.definitions.get(family)!;
        const supplied: PrefabOptions = Object.create(null);
        const take = (open: string, close: string) => {
            if (active[i]?.text !== open) throw new Error(`Expected ${open} after prefab ${name}`);
            const begin = active[i++].end; let depth = 1;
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
                args.forEach((value, n) => supplied[def.positional![n]] = value);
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

    private split(text: string): string[] {
        const tokens = this.tokens(text).filter(t => !t.comment);
        let depth = 0, start = 0;
        const values: string[] = [];
        for (const token of tokens) {
            if (["(", "[", "{"].includes(token.text)) depth++;
            if ([")", "]", "}"].includes(token.text)) depth--;
            if (token.text === "," && !depth) { values.push(text.slice(start, token.start).trim()); start = token.end; }
        }
        const last = text.slice(start).trim(); if (last) values.push(last);
        return values;
    }

    private object(text: string): PrefabOptions {
        // Key boundaries are discovered lexically; TS validates each complete value.
        const tokens = this.tokens(text).filter(t => !t.comment);
        const keys: { key: string; start: number; end: number }[] = [];
        let depth = 0;
        for (let i = 0; i < tokens.length; i++) {
            const token = tokens[i];
            if (depth === 0 && IDENT.test(token.text) && tokens[i + 1]?.text === ":") keys.push({ key: token.text, start: token.start, end: tokens[i + 1].end });
            if (["(", "[", "{"].includes(token.text)) depth++;
            if ([")", "]", "}"].includes(token.text)) depth--;
        }
        if (!keys.length && text.trim()) throw new Error("Prefab options require key: expression entries");
        if (keys.length && this.tokens(text.slice(0, keys[0].start)).some(token => !token.comment)) throw new Error("Unexpected text before the first prefab option; expected key: expression");
        const options: PrefabOptions = Object.create(null);
        for (let i = 0; i < keys.length; i++) {
            const key = keys[i];
            if (key.key in options) throw new Error(`Duplicate prefab option: ${key.key}`);
            options[key.key] = text.slice(key.end, keys[i + 1]?.start ?? text.length).trim().replace(/[,;]\s*$/, "").trim();
        }
        return options;
    }

    private expression(text: string): TypeScript.Expression {
        const ts = this.ts;
        const file = ts.createSourceFile("prefab-option.ts", `const option = (${text});`, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
        const diagnostics = (file as TypeScript.SourceFile & { parseDiagnostics: TypeScript.Diagnostic[] }).parseDiagnostics;
        if (diagnostics.length || file.statements.length !== 1) throw new Error(`Invalid prefab option expression: ${text}`);
        let node = (file.statements[0] as TypeScript.VariableStatement).declarationList.declarations[0].initializer!;
        while (ts.isParenthesizedExpression(node)) node = node.expression;
        // Numeric paths/arithmetic and literals only. Calls are numeric compiler intrinsics.
        const allowedCalls = /^(?:Math\.)?(?:sin|cos|tan|asin|acos|atan|atan2|exp|log|log2|sqrt|abs|floor|ceil|round|trunc|min|max|pow|clamp|mix)$/;
        const check = (part: TypeScript.Node): void => {
            if (ts.isCallExpression(part) && !allowedCalls.test(part.expression.getText(file))) throw new Error(`Unsafe prefab expression: ${text}. Use numeric expressions, not executable calls.`);
            if (ts.isNewExpression(part) || ts.isArrowFunction(part) || ts.isFunctionExpression(part) || ts.isAwaitExpression(part) || ts.isDeleteExpression(part) || ts.isTaggedTemplateExpression(part) || ts.isTemplateExpression(part) || ts.isPostfixUnaryExpression(part)
                || ts.isBinaryExpression(part) && part.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && part.operatorToken.kind <= ts.SyntaxKind.LastAssignment
                || ts.isPrefixUnaryExpression(part) && [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(part.operator)) throw new Error(`Unsafe prefab expression: ${text}`);
            ts.forEachChild(part, check);
        };
        check(node); return node;
    }

    private canonical(def: Definition, supplied: PrefabOptions): PrefabOptions {
        const aliases = { data: "input", samples: "input", multiplier: "factor", scale: "factor", result: "output", destination: "output", fn: "expression", ...def.optionAliases };
        const options: PrefabOptions = Object.create(null);
        for (const [key, value] of Object.entries(supplied)) {
            const canonical = aliases[key as keyof typeof aliases] ?? key;
            if (canonical in options) throw new Error(`Duplicate prefab option/alias: ${canonical}`);
            options[canonical] = value;
        }
        const defaults = Object.fromEntries(Object.entries(def.defaults ?? {}).map(([key, value]) => [key, String(value)]));
        if (def.builtin && options.canvas && !supplied.width && defaults.width === "canvas.width") defaults.width = `(${options.canvas}).width`;
        if (def.builtin && options.canvas && !supplied.height && defaults.height === "canvas.height") defaults.height = `(${options.canvas}).height`;
        const complete = { ...defaults, ...options };
        for (const key of def.required ?? []) if (!complete[key]) throw new Error(`Prefab ${def.family} requires option ${key}`);
        const known = new Set([...def.required ?? [], ...def.positional ?? [], ...Object.keys(defaults),
            ...Object.values(def.levels).flatMap(template => [...template.matchAll(/\{\{(\w+)\}\}/g)].map(match => match[1])),
            ...(def.builtin ? ["output", "shader", "shaderMode", "renderShader", "renderShaderMode"] : [])]);
        for (const [key, value] of Object.entries(complete)) {
            if (!known.has(key) || key === "id") throw new Error(`Unknown prefab ${def.family} option: ${key}`);
            if (key === "output") { if (!IDENT.test(value)) throw new Error("Prefab output must be a simple variable name"); }
            else if (key === "shader" || key === "renderShader") complete[key] = JSON.stringify(this.shaderText(value));
            else if (key === "shaderMode" || key === "renderShaderMode") {
                const mode = this.expression(value);
                if (!this.ts.isStringLiteral(mode) || !["source", "body"].includes(mode.text)) throw new Error("shaderMode must be the literal source or body");
                complete[key] = JSON.stringify(mode.text);
            }
            else this.expression(value);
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

    private fill(template: string, values: PrefabOptions): string {
        return template.replace(/\{\{([\w@]+)\}\}/g, (_, key) => {
            if (!(key in values)) throw new Error(`Missing prefab template option: ${key}`);
            return values[key];
        });
    }

    private reconcile(state: Snapshot, body: string): PrefabOptions {
        const definition = this.definitions.get(state.family)!;
        const expected = this.render(definition, state.options, state.level, state.id);
        if (this.fill(expected.template, expected.values) !== this.fill(state.template, state.values)) throw new Error("Prefab registry definition changed since this snapshot; load the original registry or detach both markers to keep visible code");
        if (state.level === definition.invocationLevel) {
            const tokens = this.tokens(body);
            const invocation = tokens.findIndex(t => !t.comment);
            if (tokens[invocation]?.text !== "prefab") throw new Error("Tracked invocation was structurally changed; restore it or detach both markers");
            const parsed = this.invocation(body, tokens, invocation).candidate;
            if (parsed.family !== state.family || body.slice(parsed.end).trim() || body.slice(0, parsed.start).trim()) throw new Error("Tracked invocation contains structural edits; restore it or detach both markers");
            return parsed.options;
        }
        const normalizedBody = this.layout(body);
        if (normalizedBody === this.layout(this.fill(state.template, state.values))) return this.canonical(definition, state.options);
        const keys: string[] = [];
        let pattern = "^", last = 0;
        const template = this.layout(state.template);
        for (const match of template.matchAll(/\{\{([\w@]+)\}\}/g)) {
            pattern += escapeRE(template.slice(last, match.index)) + "([\\s\\S]*?)";
            keys.push(match[1]); last = match.index! + match[0].length;
        }
        pattern += escapeRE(template.slice(last)) + "$";
        const matches = new RegExp(pattern).exec(normalizedBody);
        if (!matches) throw new Error(`Prefab ${state.family}: unsupported structural edit. Keep the visible code, undo the structural edit, or remove BOTH marker comments to detach it; no edits were discarded.`);
        const changes = new Map<string, Set<string>>();
        keys.forEach((key, i) => {
            if (matches[i + 1] !== state.values[key]) {
                if (!changes.has(key)) changes.set(key, new Set());
                changes.get(key)!.add(matches[i + 1]);
            }
        });
        let options = { ...state.options };
        for (const [key, values] of changes) {
            if (values.size > 1) throw new Error(`Conflicting edits to prefab option ${key}; make repeated occurrences agree before transforming`);
            const value = [...values][0];
            if (key === "@shader" || key === "@barsShader") {
                // InlineWgsl normalization changes spelling/labels, never shader meaning.
                if (this.shaderText(value) === this.shaderText(state.values[key])) continue;
                // The workgroup literal is also visible in a complete WGSL shader.
                if (key === "@shader" && state.level === 0 && !state.options.shader) {
                    const before = this.shaderText(state.values[key]);
                    const after = this.shaderText(value);
                    const match = /@workgroup_size\((\d+)\)/.exec(after);
                    if (match && after.replace(/@workgroup_size\(\d+\)/, "@workgroup_size(*)") === before.replace(/@workgroup_size\(\d+\)/, "@workgroup_size(*)")) {
                        if (changes.has("workgroupSize") && [...changes.get("workgroupSize")!][0] !== match[1]) throw new Error("Conflicting workgroupSize edits; make the WGSL literal and dispatch option agree");
                        options.workgroupSize = match[1]; continue;
                    }
                }
                const name = key === "@barsShader" && state.family === "signal-viewer" ? "renderShader" : "shader";
                options[name] = JSON.stringify(this.shaderText(value));
                options[name + "Mode"] = state.options[name + "Mode"] ?? JSON.stringify(state.level === 0 ? "source" : "body");
            }
            else if (key.startsWith("@") || key === "id") throw new Error(`Generated prefab name ${key} was changed; restore it or detach both markers`);
            else options[key] = value;
        }
        for (const [key, value] of Object.entries(options)) {
            const locals = [state.values["@value"], state.values["@index"]].filter(Boolean);
            if (key !== "expression" && locals.some(local => new RegExp(`\\b${escapeRE(local)}\\b`).test(value))) throw new Error(`Option ${key} depends on a local compute parameter; keep this level or detach both markers instead of replacing it with a scalar uniform`);
        }
        try { return this.canonical(definition, options); }
        catch (error) { throw new Error(`Invalid option or unsupported structural edit in prefab ${state.family}: ${(error as Error).message}. Restore the edited slot or detach BOTH markers; no edits were discarded.`); }
    }

    private render(def: Definition, original: PrefabOptions, level: number, id: string): { template: string; values: PrefabOptions } {
        const options = { ...original };
        if (!options.output && def.builtin && def.family !== "render-bars") options.output = `${id}_values`;
        const values = { ...options, id };
        if (level === def.invocationLevel) {
            return { template: `prefab ${def.family} {\n${Object.keys(options).map(key => `  ${key}: ${hole(key)}`).join("\n")}\n}`, values };
        }
        if (!def.builtin) return { template: def.levels[String(level)], values };
        if (def.family === "signal-viewer") {
            const normalized = this.compute("normalize", options, level, `${id}_normalize`);
            const bars = this.bars({ ...options, input: options.output, shader: options.renderShader, shaderMode: options.renderShaderMode }, level, `${id}_bars`);
            // Both stages share option holes; the renderer reads exactly the GPU output.
            const barTemplate = bars.template.replace(/\{\{input\}\}/g, hole("output"));
            return { template: normalized.template + "\n" + barTemplate,
                values: { ...values, ...normalized.values, ...Object.fromEntries(Object.entries(bars.values).filter(([key]) => key.startsWith("@bars"))) } };
        }
        return def.family === "render-bars" ? this.bars(options, level, id, true) : this.compute(def.family, options, level, id);
    }

    private compute(family: string, options: PrefabOptions, level: number, id: string): { template: string; values: PrefabOptions } {
        const values: PrefabOptions = { ...options, "@program": `${id}_compute`, "@params": `${id}_params` };
        let expression: string, body: string, params: string[] = [];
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
            body = `if (id.x >= arrayLength(&other)) { kernelOutput[id.x] = 0.0; return; }\n${body}`;
            // Match robust WGSL reads for mismatched lengths at the concise level too.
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
            return { template: `compute ${hole("@program")} {\n  function: (${hole("@value")}, ${hole("@index")}) => ${expression}\n  input: ${hole("input")}\n  output: ${hole("output")}\n  workgroupSize: ${hole("workgroupSize")}\n}`, values };
        }
        let prefix = "", uniforms = "";
        if (params.length) {
            prefix = `gpuStruct ${hole("@params")} {\n${params.map(key => `  ${key}: f32 = ${hole(key)}`).join("\n")}\n}\n`;
            uniforms = `  uniforms: { params: ${hole("@params")} }\n`;
        }
        const reads = family === "combine" ? `  reads: { other: ${hole("other")} }\n` : "";
        let shader = body;
        if (level === 0) {
            const declarations = ["@group(0) @binding(0) var<storage, read> kernelInput: array<f32>;"];
            if (family === "combine") declarations.push("@group(0) @binding(1) var<storage, read> other: array<f32>;");
            if (params.length) declarations.push(`struct Params_params { ${params.map(key => `${key}: f32,`).join(" ")} };\n@group(0) @binding(1) var<uniform> params: Params_params;`);
            declarations.push(`@group(0) @binding(${family === "combine" || params.length ? 2 : 1}) var<storage, read_write> kernelOutput: array<f32>;`);
            shader = declarations.join("\n") + BINDINGS_END + `@compute @workgroup_size(${options.workgroupSize})\nfn main(@builtin(global_invocation_id) id: vec3<u32>) {\nif (id.x >= arrayLength(&kernelInput) || id.x >= arrayLength(&kernelOutput)) { return; }\n${body}\n}`;
        }
        values["@shader"] = this.visibleShader(options.shader ? this.shaderText(options.shader) : shader);
        const source = options.shader ? options.shaderMode === '"source"' : level === 0;
        const adapter = source && !options.shader ? `.text.split(${JSON.stringify(BINDINGS_END)})[1]` : "";
        // User shaders explicitly opt into source/body mode, never discarded on compaction.
        const customAdapter = source && options.shader && this.shaderText(options.shader).includes(BINDINGS_END) ? `.text.split(${JSON.stringify(BINDINGS_END)})[1]` : "";
        return { template: `${prefix}compute ${hole("@program")} {\n  wgsl: ${hole("@shader")}${adapter}${customAdapter}\n${source ? "  source: true\n" : ""}  input: ${hole("input")}\n${reads}${uniforms}  output: ${hole("output")}\n  workgroupSize: ${hole("workgroupSize")}\n}`, values };
    }

    private visibleShader(text: string): string {
        const escaped = text.replace(/`/g, "\\`").replace(/\$\{/g, "\\${");
        return `wgsl\`${text.startsWith("\n") ? "" : "\n"}${escaped}${text.endsWith("\n") ? "" : "\n"}\``;
    }

    private shaderText(text: string): string {
        const ts = this.ts;
        const file = ts.createSourceFile("prefab-shader.ts", `const shader = (${text});`, ts.ScriptTarget.Latest, true);
        if ((file as TypeScript.SourceFile & { parseDiagnostics: TypeScript.Diagnostic[] }).parseDiagnostics.length || file.statements.length !== 1) throw new Error("shader must be a literal WGSL string");
        let node = (file.statements[0] as TypeScript.VariableStatement).declarationList.declarations[0].initializer!;
        while (ts.isParenthesizedExpression(node)) node = node.expression;
        if (ts.isTaggedTemplateExpression(node) && ts.isIdentifier(node.tag) && node.tag.text === "wgsl" && ts.isNoSubstitutionTemplateLiteral(node.template)) return (node.template.rawText ?? node.template.text).replace(/\\`/g, "`").replace(/\\\$\{/g, "${");
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "wgsl" && node.arguments.length >= 1 && node.arguments.length <= 2 && node.arguments.every(arg => ts.isStringLiteral(arg))) return (node.arguments[0] as TypeScript.StringLiteral).text;
        if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
        throw new Error("shader must be a literal WGSL string, wgsl`...`, or normalized wgsl(string, label); interpolation and executable shader loaders are not allowed");
    }

    /** AST-only numeric map translation with no free captures (use scale/combine for data). */
    private math(text: string): string {
        const ts = this.ts;
        const node = this.expression(text);
        const expression = (part: TypeScript.Expression): string => {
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

    private bars(options: PrefabOptions, level: number, id: string, namedOutput = false): { template: string; values: PrefabOptions } {
        const values: PrefabOptions = { ...options, "@barsProgram": `${id}_render`, "@barsParams": `${id}_view` };
        const fragment = `@fragment fn fragmentMain(@builtin(position) p: vec4<f32>) -> @location(0) vec4<f32> {\nlet n = arrayLength(&values);\nif (n == 0u) { return vec4<f32>(0.04, 0.06, 0.08, 1.0); }\nlet x = p.x / max(view.width, 1.0) * f32(n);\nlet i = min(u32(x), n - 1u);\nlet h = clamp(f32(values[i]) * view.gain, 0.0, 1.0);\nlet y = 1.0 - p.y / max(view.height, 1.0);\nif (fract(x) < 1.0 - clamp(view.gap, 0.0, 1.0) && y <= h) { return vec4<f32>(0.1, 0.8, 0.55, 1.0); }\nreturn vec4<f32>(0.04, 0.06, 0.08, 1.0);\n}`;
        const vertex = `@vertex fn vertexMain(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {\nlet p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));\nreturn vec4<f32>(p[i], 0.0, 1.0);\n}\n`;
        const declarations = "@group(0) @binding(0) var<storage, read> values: array<f32>;\nstruct Params_view { gain: f32, width: f32, height: f32, gap: f32, };\n@group(0) @binding(1) var<uniform> view: Params_view;";
        values["@barsShader"] = this.visibleShader(options.shader ? this.shaderText(options.shader) : level === 0 ? declarations + BINDINGS_END + vertex + fragment : fragment);
        const full = options.shader ? options.shaderMode === '"source"' : level === 0;
        const adapter = full && this.shaderText(values["@barsShader"]).includes(BINDINGS_END) ? `.text.split(${JSON.stringify(BINDINGS_END)})[1]` : "";
        const keys = ["gain", "width", "height", "gap"];
        const prefix = level === 2 ? "" : `gpuStruct ${hole("@barsParams")} {\n${keys.map(key => `  ${key}: f32 = ${hole(key)}`).join("\n")}\n}\n`;
        const uniforms = level === 2 ? `{ ${keys.map(key => `${key}: (${hole(key)})`).join(", ")} }` : hole("@barsParams");
        return { template: `${prefix}renderGPU ${hole(namedOutput && options.output ? "output" : "@barsProgram")} {\n  wgsl: ${hole("@barsShader")}${adapter}\n  reads: { values: ${hole("input")} }\n  uniforms: { view: ${uniforms} }\n  canvas: ${hole("canvas")}\n${full ? '  vertexEntry: "vertexMain"\n' : ""}  count: 3\n}`, values };
    }
}

/** Curated examples are tracked, rather than heuristically reinterpreting arbitrary raw DSL. */
export function createPrefabExamples(ts: typeof TypeScript): Array<{ family: string; level: number; source: string }> {
    const engine = new PrefabEngine(ts);
    const examples = [
        "prefab scale(samples, gain) -> scaled { offset: 1 }",
        "prefab map(samples, Math.sin(value)) -> mapped",
        'prefab combine(samples, other) -> combined { operation: "add" }',
        "prefab render-bars(samples, canvas) -> bars",
        "prefab normalize(samples, -1, 1) -> normalized",
        "prefab signal-viewer(samples, canvas) -> viewed { min: -1 max: 1 }",
    ];
    const result: Array<{ family: string; level: number; source: string }> = [];
    for (const invocation of examples) {
        let source = engine.transform(invocation, 0, "backprop").text;
        source = engine.transform(source, 0, "postprop").text;
        for (let level = 3; level >= 0; level--) {
            result.push({ family: engine.inspect(source, 0)!.family, level, source });
            if (level) source = engine.transform(source, 0, "backprop").text;
        }
    }
    return result;
}

export default PrefabEngine;
