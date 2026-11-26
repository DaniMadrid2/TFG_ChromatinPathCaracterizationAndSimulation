/** Source offsets use UTF-16, as in TypeScript and VS Code. */
export interface InlineWgslRegion {
    start: number; end: number; contentStart: number; contentEnd: number;
    delimiter: "`" | '"""'; tagged: boolean; source: string;
}

/** Protect shader text from line-based DSL directives, comments and interpolation. */
export class InlineWgsl {
    /** Skip ordinary JS strings without treating their contents as shader declarations. */
    private static quote(text: string, start: number, delimiter: string): number {
        for (let i = start + 1; i < text.length; i++) {
            if (text[i] === "\\") { i++; continue; }
            if (text[i] === delimiter) return i + 1;
        }
        return text.length;
    }
    /** Skip ordinary templates, including nested strings/templates inside interpolations. */
    private static template(text: string, start: number): number {
        let depth = 0;
        for (let i = start + 1; i < text.length; i++) {
            if (text[i] === "\\") { i++; continue; }
            if (!depth && text[i] === "`") return i + 1;
            if (!depth && text.startsWith("${", i)) { depth = 1; i++; continue; }
            if (depth) {
                if (text[i] === "'" || text[i] === '"') { i = this.quote(text, i, text[i]) - 1; continue; }
                if (text[i] === "`") { i = this.template(text, i) - 1; continue; }
                if (text.startsWith("//", i)) { const end = text.indexOf("\n", i); i = end < 0 ? text.length : end; continue; }
                if (text.startsWith("/*", i)) { const end = text.indexOf("*/", i + 2); i = end < 0 ? text.length : end + 1; continue; }
                if (text[i] === "{") depth++;
                if (text[i] === "}") depth--;
            }
        }
        return text.length;
    }
    /** Locate tagged WGSL and raw multiline file/wgsl option literals outside comments/strings. */
    static regions(text: string): InlineWgslRegion[] {
        const regions: InlineWgslRegion[] = [];
        for (let i = 0; i < text.length; i++) {
            if (text.startsWith("//", i)) { const end = text.indexOf("\n", i); i = end < 0 ? text.length : end; continue; }
            if (text.startsWith("/*", i)) { const end = text.indexOf("*/", i + 2); i = end < 0 ? text.length : end + 1; continue; }
            const delimiter = text.startsWith('"""', i) ? '"""' : text[i] === "`" ? "`" : undefined;
            if (delimiter) {
                const prefix = text.slice(0, i);
                const tag = /(?<![\w$.])wgsl\s*$/.exec(prefix);
                const property = /\b(?:file|wgsl)\s*:\s*$/.test(prefix);
                if (tag || property) {
                    const contentStart = i + delimiter.length;
                    let close = contentStart;
                    for (; close < text.length; close++) {
                        if (text[close] === "\\") { close++; continue; }
                        if (text.startsWith("${", close)) throw new Error(`Inline WGSL at line ${text.slice(0, close).split("\n").length}: interpolation is not supported; pass uniforms instead`);
                        if (text.startsWith(delimiter, close)) break;
                    }
                    if (close >= text.length) throw new Error(`Unclosed inline WGSL at line ${prefix.split("\n").length}`);
                    const raw = text.slice(contentStart, close);
                    const source = delimiter === '"""' ? raw.replace(/\\"""/g, '"""') : raw.replace(/\\`/g, "`").replace(/\\\$\{/g, "${");
                    const end = close + delimiter.length;
                    regions.push({ start: tag ? tag.index : i, end, contentStart, contentEnd: close, delimiter, tagged: !!tag, source });
                    i = end - 1; continue;
                }
                if (delimiter === "`") { i = this.template(text, i) - 1; continue; }
            }
            if (text[i] === "'" || text[i] === '"') i = this.quote(text, i, text[i]) - 1;
        }
        return regions;
    }
    /** Emit branded values as JSON strings and preserve surrounding source line numbering. */
    static normalize(text: string): string {
        const regions = this.regions(text);
        let output = text;
        for (const region of regions.reverse()) {
            const line = text.slice(0, region.start).split("\n").length;
            const padding = "\n".repeat(text.slice(region.start, region.end).split("\n").length - 1);
            const quoted = JSON.stringify(region.source).replace(/[{}<>]/g, character => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`);
            // Keep a chained expression on its property line; line padding must not split DSL options.
            const newline = output.indexOf("\n", region.end);
            const lineEnd = newline < 0 ? output.length : newline;
            output = output.slice(0, region.start) + `wgsl(${quoted}, ${JSON.stringify(`inline WGSL:${line}`)})`
                + output.slice(region.end, lineEnd) + padding + output.slice(lineEnd);
        }
        return output;
    }
}
