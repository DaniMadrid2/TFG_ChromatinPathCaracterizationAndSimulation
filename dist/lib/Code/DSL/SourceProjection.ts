import * as TypeScript from "typescript";
import { VerbatimTypeScript, decodeCodeUnits, dslTokens, encodeCodeUnits } from "./VerbatimTypeScript.js";
import type { DSLToken } from "./VerbatimTypeScript.js";

/** All offsets are UTF-16, relative to the unmodified full document. */
export interface ProjectionRange { start: number; end: number; }
export interface ProjectionEdit extends ProjectionRange { text: string; }
export interface ProjectionCandidate extends ProjectionRange { kind: "statement" | "block"; label: string; }
export type ProjectionCompiler = (source: string) => Promise<string>;
export interface ProjectionInfo extends ProjectionRange {
    contentStart: number;
    contentEnd: number;
    original: string;
    emittedTS: string;
    rawTS: string;
    unchanged: boolean;
}

interface Snapshot { version: 1; original: string; emittedTS: string; checksum: string; }
const metadataHeader = "/*__DSLProjection_v1\n";

/** Persistent, selection-local level -1 views. This class never writes files or applies edits. */
export class SourceProjection {
    /** Smallest first; omit offset to enumerate all owners. Buffered bodies have no child owners. */
    static candidates(source: string, offset?: number, ts: typeof TypeScript = TypeScript): ProjectionCandidate[] {
        if (offset !== undefined) this.checkRange(source, { start: offset, end: offset });
        const tokens = dslTokens(source, ts), raw = VerbatimTypeScript.regions(source, ts);
        if (offset !== undefined && raw.some(region => this.contains(source, region, offset))) return [];
        const rawAt = new Map(raw.map(region => [region.start, region]));
        const pairs = new Map<number, number>(), stack: number[] = [];
        const opens = new Map([["{", "}"], ["(", ")"], ["[", "]"]]);
        for (let i = 0; i < tokens.length; i++) {
            const token = tokens[i];
            if (opens.has(token.text)) stack.push(i);
            else if (["}", ")", "]"].includes(token.text)) {
                const open = stack.pop();
                if (open !== undefined && opens.get(tokens[open].text) === token.text) pairs.set(open, i);
            }
        }
        const result: ProjectionCandidate[] = [];
        const lineBreak = (left: DSLToken, right: DSLToken) => /[\r\n]/.test(source.slice(left.end, right.start));
        const isBlock = (header: string) => {
            if (/^(?:uniforms|rebind|framebuffer|attributes|let|var)\b/.test(header) && !/=/.test(header)) return true;
            if (/^\w+\s*=\s*(?:uniforms|rebind|framebuffer|attributes)\b/.test(header)) return true;
            if (/^(?:if|else|while|for|switch|try|catch|finally|function|class)\b/.test(header)) return true;
            if (/\.(?:onInput|onChange|onClick)\s*=/.test(header)) return true;
            return !/[=]/.test(header);
        };
        const buffered = (header: string) =>
            /^(?:compute|renderGPU|gpuStruct|program|resource|rebind|framebuffer|unbindFBO|uniforms|attributes|drawPoints|drawLineStrip|drawLineLoop|drawLines|drawTriangleStrip|drawTriangleFan|drawTriangles|let|var|const|function|class)\b/i.test(header) ||
            /^\w+\s*=\s*(?:uniforms|rebind|framebuffer|attributes)\b/.test(header) ||
            // Parameterized DSL functions buffer their bodies before expansion at their call sites.
            /^(?!(?:if|while|for|switch|catch)\b)[A-Za-z_$][\w$]*\s*\([^)]*\S[^)]*\)\s*$/.test(header);
        const collect = (from: number, to: number) => {
            for (let i = from; i < to;) {
                if ([";", "}"].includes(tokens[i].text)) { i++; continue; }
                const startIndex = i, start = tokens[i].start;
                const rawRegion = rawAt.get(start);
                if (rawRegion) { while (i < to && tokens[i].start < rawRegion.end) i++; continue; }
                const lineEnd = source.indexOf("\n", start);
                const marker = /^<(?:\/)?[A-Za-z_][\w-]*(?:\/)?>\s*(?:\r?$)/.test(source.slice(start, lineEnd < 0 ? source.length : lineEnd));
                if (marker) { while (i < to && (lineEnd < 0 || tokens[i].start < lineEnd)) i++; continue; }
                let blockOpen = -1, blockClose = -1;
                let endIndex = i;
                for (let j = i; j < to; j++) {
                    const token = tokens[j];
                    const paired = pairs.get(j);
                    if (paired !== undefined && paired < to) {
                        if (token.text === "{" && isBlock(source.slice(start, token.start).trim())) {
                            blockOpen = j; blockClose = paired; endIndex = paired;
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
                // A clause header is not independently executable; own the complete if/try chain.
                const clause = /^if\b/.test(header) ? /^(?:else)$/ : /^try\b/.test(header) ? /^(?:catch|finally)$/ : undefined;
                while (clause && clause.test(tokens[endIndex + 1]?.text ?? "")) {
                    let open = endIndex + 2;
                    for (; open < to && tokens[open].text !== "{"; open++) {
                        const pair = pairs.get(open);
                        if (pair !== undefined && tokens[open].text === "(") open = pair;
                        else if ([";", "}"].includes(tokens[open].text)) break;
                    }
                    const close = pairs.get(open);
                    if (tokens[open]?.text !== "{" || close === undefined || close >= to) break;
                    segments.push({ open, close }); endIndex = close;
                }
                const end = tokens[endIndex].end;
                const candidate: ProjectionCandidate = { start, end, kind: blockOpen < 0 ? "statement" : "block", label: header.split(/\r?\n/, 1)[0] };
                result.push(candidate);
                if (blockOpen >= 0 && !buffered(header)) for (const segment of segments) collect(segment.open + 1, segment.close);
                i = Math.max(startIndex + 1, endIndex + 1);
            }
        };
        collect(0, tokens.length);
        return result.filter(candidate => offset === undefined || this.contains(source, candidate, offset))
            .sort((left, right) => (left.end - left.start) - (right.end - right.start) || left.start - right.start);
    }

    static find(source: string, offset: number, ts: typeof TypeScript = TypeScript): ProjectionCandidate | undefined {
        return this.candidates(source, offset, ts)[0];
    }

    /** Nonempty ranges are resolved atomic owners, including full tracked prefab regions. */
    static async project(source: string, ranges: readonly ProjectionRange[], compile: ProjectionCompiler): Promise<ProjectionEdit[]> {
        const resolved = ranges.map(range => {
            this.checkRange(source, range);
            if (range.start !== range.end) return { start: range.start, end: range.end };
            const candidate = this.find(source, range.start);
            if (!candidate) throw new Error(`No executable DSL operation at UTF-16 offset ${range.start}`);
            return { start: candidate.start, end: candidate.end };
        });
        const unique = resolved.filter((range, index) => !resolved.slice(0, index).some(other => other.start === range.start && other.end === range.end));
        unique.sort((left, right) => left.start - right.start);
        for (let i = 1; i < unique.length; i++) {
            if (unique[i].start < unique[i - 1].end) throw new Error("Projection ranges overlap; choose independent operations");
        }
        const existing = VerbatimTypeScript.regions(source, TypeScript);
        for (const range of unique) {
            if (existing.some(region => range.start < region.end && range.end > region.start)) throw new Error("Selection contains an existing typescript block; restore it first");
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
            anchored = anchored.slice(0, range.start) + `\n<${name.start}>\n` + source.slice(range.start, range.end) + `\n<${name.end}>\n` + anchored.slice(range.end);
        }
        const generated = await compile(anchored);
        // Construct every edit before returning: one failure makes the entire multi-selection atomic.
        return unique.map((range, index) => {
            const emittedTS = this.between(generated, names[index].start, names[index].end);
            if (!this.hasStatements(emittedTS)) throw new Error(`Selected DSL operation at ${range.start} emits no executable TypeScript (compile-time-only directive)`);
            const original = source.slice(range.start, range.end);
            const snapshot: Snapshot = { version: 1, original, emittedTS, checksum: this.checksum(original, emittedTS) };
            const payload = encodeCodeUnits(JSON.stringify(snapshot));
            const chunks = payload.match(/.{1,240}/g) ?? [];
            const text = `typescript {\n${metadataHeader}${chunks.join("\n")}\n*/\n${emittedTS}\n}`;
            // Reject invalid extraction instead of storing a wrapper that cannot be reopened.
            VerbatimTypeScript.regions(text, TypeScript);
            return { ...range, text };
        });
    }

    static inspectProjection(source: string, offset: number): ProjectionInfo | undefined {
        this.checkRange(source, { start: offset, end: offset });
        const region = VerbatimTypeScript.regions(source, TypeScript).find(value => this.contains(source, value, offset));
        if (!region) return;
        const decoded = this.snapshot(region.code);
        if (!decoded) return;
        const rawTS = region.code.slice(decoded.end);
        // Exactly one framing newline belongs to the wrapper, not the editable generated code.
        const framing = /\r?\n$/.exec(rawTS);
        if (!framing) throw new Error("Projection framing changed; raw TypeScript was retained");
        const raw = rawTS.slice(0, -framing[0].length);
        return {
            start: region.start, end: region.end, contentStart: region.contentStart, contentEnd: region.contentEnd,
            original: decoded.value.original, emittedTS: decoded.value.emittedTS, rawTS: raw,
            unchanged: this.normalizeNewlines(raw) === this.normalizeNewlines(decoded.value.emittedTS),
        };
    }

    /** Dependency view only. Compilation must continue to use the actual, possibly edited raw body. */
    static originalView(source: string): string {
        let result = source;
        for (const region of VerbatimTypeScript.regions(source, TypeScript).reverse()) {
            const snapshot = this.snapshot(region.code);
            if (snapshot) result = result.slice(0, region.start) + snapshot.value.original + result.slice(region.end);
        }
        return result;
    }

    /** Exact restore needs no compiler; changed raw code is never silently discarded. */
    static async restore(source: string, offset: number, compile?: ProjectionCompiler): Promise<ProjectionEdit> {
        const projection = this.inspectProjection(source, offset);
        if (!projection) throw new Error("No saved DSL projection at this position");
        if (projection.unchanged) return { start: projection.start, end: projection.end, text: projection.original };
        if (!compile) throw new Error("Raw TypeScript changed; a compiler is required for safe restoration");
        const original = this.mappedMutation(projection.original, this.normalizeNewlines(projection.emittedTS), this.normalizeNewlines(projection.rawTS));
        if (original === undefined) throw new Error("Raw TypeScript edits cannot be mapped uniquely to DSL; raw code was retained");
        const restored = source.slice(0, projection.start) + original + source.slice(projection.end);
        const rawCode = await compile(source);
        const restoredCode = await compile(restored);
        if (this.canonical(rawCode) !== this.canonical(restoredCode)) throw new Error("Restored DSL does not compile to the edited TypeScript; raw code was retained");
        return { start: projection.start, end: projection.end, text: original };
    }

    private static checkRange(source: string, range: ProjectionRange): void {
        if (!Number.isInteger(range.start) || !Number.isInteger(range.end) || range.start < 0 || range.end < range.start || range.end > source.length) throw new Error("Invalid UTF-16 projection range");
        for (const offset of [range.start, range.end]) {
            if (offset > 0 && /[\uD800-\uDBFF]/.test(source[offset - 1]) && /[\uDC00-\uDFFF]/.test(source[offset] ?? "")) throw new Error("Projection range splits a UTF-16 surrogate pair");
        }
    }

    private static contains(source: string, range: ProjectionRange, offset: number): boolean {
        if (offset >= range.start && offset <= range.end) return true;
        const lineStart = source.lastIndexOf("\n", range.start - 1) + 1;
        return offset >= lineStart && offset < range.start && /^[\t \r]*$/.test(source.slice(lineStart, range.start));
    }

    private static checkOwner(source: string, range: ProjectionRange): void {
        const tokens = dslTokens(source, TypeScript);
        if (!source.slice(range.start, range.end).trim()) throw new Error("An empty selection is not executable DSL");
        if (tokens.some(token => token.start < range.start && token.end > range.start || token.start < range.end && token.end > range.end)) throw new Error("Projection selection cuts through a source token");
        const owners = this.candidates(source);
        // Arbitrary full tracked regions may include several owners, but may not cut through one.
        const contained = owners.filter(owner => range.start <= owner.start && range.end >= owner.end);
        let enclosed = false;
        for (const owner of owners) {
            const intersects = range.start < owner.end && range.end > owner.start;
            const contains = range.start <= owner.start && range.end >= owner.end;
            const inside = owner.start <= range.start && owner.end >= range.end;
            if (intersects && !contains && !inside) throw new Error("Projection selection cuts through an executable operation");
            if (inside && !contains) enclosed = true;
        }
        if (enclosed && tokens.some(token => token.start >= range.start && token.end <= range.end && !contained.some(owner => owner.start <= token.start && owner.end >= token.end))) throw new Error("Select complete executable owners, not a buffered option or expression");
    }

    private static snapshot(code: string): { value: Snapshot; end: number } | undefined {
        const start = /^\s*/.exec(code)![0].length;
        const header = /^\/\*__DSLProjection_v1\r?\n/.exec(code.slice(start));
        if (!header) {
            if (code.slice(start).startsWith("/*__DSLProjection_")) throw new Error("Unsupported or damaged DSL projection metadata");
            return;
        }
        const close = code.indexOf("*/", start + header[0].length);
        const following = close < 0 ? null : /^\r?\n/.exec(code.slice(close + 2));
        if (!following) throw new Error("Damaged DSL projection metadata");
        const encoded = code.slice(start + header[0].length, close).replace(/\r?\n/g, "");
        let value: Snapshot;
        try { value = JSON.parse(decodeCodeUnits(encoded)); }
        catch { throw new Error("Damaged DSL projection metadata; raw TypeScript was retained"); }
        if (value?.version !== 1 || typeof value.original !== "string" || typeof value.emittedTS !== "string") throw new Error("Unsupported DSL projection metadata");
        if (value.checksum !== this.checksum(value.original, value.emittedTS)) throw new Error("Damaged DSL projection metadata checksum; raw TypeScript was retained");
        return { value, end: close + 2 + following[0].length };
    }

    private static normalizeNewlines(source: string): string { return source.replace(/\r\n/g, "\n"); }

    /** Detect accidental changes to valid JSON/hex too; this is integrity checking, not authentication. */
    private static checksum(original: string, emittedTS: string): string {
        const serialized = JSON.stringify([1, original, emittedTS]);
        let hash = 2166136261;
        for (let i = 0; i < serialized.length; i++) hash = Math.imul(hash ^ serialized.charCodeAt(i), 16777619);
        return (hash >>> 0).toString(16).padStart(8, "0");
    }

    private static between(generated: string, start: string, end: string): string {
        // Only actual comment trivia can be an anchor, never a string/template containing //<...>.
        const comments = dslTokens(generated, TypeScript, true).filter(token => token.kind === TypeScript.SyntaxKind.SingleLineCommentTrivia);
        const locate = (name: string, closing: boolean) => {
            const exact = `//<${closing ? "/" : ""}${name}>`;
            const matches = comments.filter(token => token.text.trim() === exact);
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
        // Keep indentation verbatim: whitespace inside multiline JS literals is significant.
        return code;
    }

    private static hasStatements(code: string): boolean {
        const file = TypeScript.createSourceFile("projection.ts", code, TypeScript.ScriptTarget.Latest, true);
        const diagnostics = (file as TypeScript.SourceFile & { parseDiagnostics: readonly TypeScript.Diagnostic[] }).parseDiagnostics;
        if (diagnostics.length) throw new Error("Compiler emitted invalid projected TypeScript");
        return file.statements.some(statement => !TypeScript.isEmptyStatement(statement) && !TypeScript.isNotEmittedStatement(statement));
    }

    private static mappedMutation(original: string, baseline: string, edited: string): string | undefined {
        const before = dslTokens(baseline, TypeScript), after = dslTokens(edited, TypeScript);
        if (before.length !== after.length) return;
        const changes = before.map((token, index) => token.kind === after[index].kind && token.text === after[index].text ? -1 : index).filter(index => index >= 0);
        if (!changes.length) return;
        const allowed = [TypeScript.SyntaxKind.Identifier, TypeScript.SyntaxKind.NumericLiteral, TypeScript.SyntaxKind.BigIntLiteral, TypeScript.SyntaxKind.StringLiteral, TypeScript.SyntaxKind.TrueKeyword, TypeScript.SyntaxKind.FalseKeyword];
        const sourceTokens = dslTokens(original, TypeScript), mapped: ProjectionEdit[] = [];
        let patchedBaseline = baseline;
        for (const index of changes.reverse()) {
            const previous = before[index], next = after[index];
            if (!allowed.includes(previous.kind) || !allowed.includes(next.kind)) return;
            if (previous.kind !== next.kind && !(["true", "false"].includes(previous.text) && ["true", "false"].includes(next.text))) return;
            if (before.filter(token => token.text === previous.text).length !== 1) return;
            const matches = sourceTokens.filter(token => token.kind === previous.kind && token.text === previous.text);
            if (matches.length !== 1) return;
            mapped.push({ start: matches[0].start, end: matches[0].end, text: next.text });
            patchedBaseline = patchedBaseline.slice(0, previous.start) + next.text + patchedBaseline.slice(previous.end);
        }
        // Whitespace/comment/other edits, even beside valid token edits, must not disappear on restore.
        if (patchedBaseline !== edited) return;
        let patchedOriginal = original;
        for (const edit of mapped.sort((left, right) => right.start - left.start)) patchedOriginal = patchedOriginal.slice(0, edit.start) + edit.text + patchedOriginal.slice(edit.end);
        return patchedOriginal;
    }

    private static canonical(code: string): string {
        const file = TypeScript.createSourceFile("projection-verify.ts", code, TypeScript.ScriptTarget.Latest, true);
        const diagnostics = (file as TypeScript.SourceFile & { parseDiagnostics: readonly TypeScript.Diagnostic[] }).parseDiagnostics;
        if (diagnostics.length) throw new Error("Cannot verify generated TypeScript with syntax errors; raw code was retained");
        return TypeScript.createPrinter({ removeComments: true, newLine: TypeScript.NewLineKind.LineFeed }).printFile(file);
    }
}
