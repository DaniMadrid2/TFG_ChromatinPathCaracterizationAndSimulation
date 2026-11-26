import type * as TypeScript from "typescript";
import type { KernelDefinition, KernelParameter } from "./GPUKernel.js";
import { ComputeFunctionCompiler } from "./ComputeFunctionCompiler.js";

/**
 * Node-side mathematical arrow syntax. Parameters become named resources,
 * i is an implicit invocation index, ** means power, and enum defaults encode
 * strings before GPU submission. Ordinary TS functions retain ordinary TS rules.
 */
export class MathKernelCompiler {
    constructor(readonly ts: typeof TypeScript) {}
    /** Split a list without splitting commas inside arrays, strings, calls or choices. */
    split(text: string): string[] {
        const scanner = this.ts.createScanner(this.ts.ScriptTarget.Latest, true, this.ts.LanguageVariant.Standard, text);
        let depth = 0, start = 0;
        const parts: string[] = [];
        for (let token = scanner.scan(); token !== this.ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
            if ([this.ts.SyntaxKind.OpenParenToken, this.ts.SyntaxKind.OpenBracketToken, this.ts.SyntaxKind.OpenBraceToken].includes(token)) depth++;
            if ([this.ts.SyntaxKind.CloseParenToken, this.ts.SyntaxKind.CloseBracketToken, this.ts.SyntaxKind.CloseBraceToken].includes(token)) depth--;
            if (token === this.ts.SyntaxKind.CommaToken && depth === 0) { parts.push(text.slice(start, scanner.getTokenPos()).trim()); start = scanner.getTextPos(); }
        }
        const last = text.slice(start).trim();
        if (last) parts.push(last);
        return parts;
    }
    /** Return a balanced leading argument list and the remaining expression. */
    list(text: string, opening: "(" | "["): { inside: string; rest: string } {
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
    private literal(text: string): string | number | boolean {
        const file = this.ts.createSourceFile("literal.ts", `const value = ${text};`, this.ts.ScriptTarget.Latest, true);
        const node = (file.statements[0] as TypeScript.VariableStatement)?.declarationList?.declarations[0]?.initializer;
        if (node && this.ts.isStringLiteral(node)) return node.text;
        if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text.trim()) && Number.isFinite(Number(text))) return Number(text);
        if (text.trim() === "true" || text.trim() === "false") return text.trim() === "true";
        throw new Error(`Mathematical defaults must be literals: ${text}`);
    }
    /** Encode tuple choices as boolean matches or numeric mappings with an optional final fallback. */
    private choice(text: string): NonNullable<KernelParameter["choice"]> {
        const list = this.list(text, "(");
        if (list.rest) throw new Error("Unexpected text after choice declaration");
        const values: Record<string, number | boolean> = Object.create(null);
        let fallback: number | boolean = false;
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
        // Numeric maps without an explicit fallback use zero, not a boolean field.
        if (Object.values(values).every(value => typeof value === "number") && !hasFallback) fallback = 0;
        if (new Set([...Object.values(values), fallback].map(value => typeof value)).size > 1) throw new Error("Choice mappings and fallback must have the same numeric/boolean type");
        return { values, fallback };
    }
    /** Translate the mathematical signature/body into the existing numeric AST compiler. */
    compile(source: string, label?: string): KernelDefinition {
        const signature = this.list(source, "(");
        if (!signature.rest.startsWith("=>")) throw new Error("create wgsl requires an arrow function");
        const parameters: KernelParameter[] = [];
        const types = new Map<string, string>();
        let indexName = "i";
        let hasIndex = false;
        for (const entry of this.split(signature.inside)) {
            const match = /^([A-Za-z_]\w*)\s*(?::\s*([A-Za-z_]\w*(?:\[\])?))?\s*(?:=\s*([\s\S]+))?$/.exec(entry);
            if (!match) throw new Error(`Invalid mathematical parameter: ${entry}`);
            const [, name, type, initial] = match;
            if (name === "i" || name === "index") {
                if (initial || type && !["int", "i32", "u32", "number"].includes(type)) throw new Error("Invocation index must be an integer without a default");
                if (hasIndex) throw new Error("Only one invocation index is supported");
                indexName = name; hasIndex = true; continue;
            }
            if (parameters.some(parameter => parameter.name === name)) throw new Error(`Duplicate mathematical parameter: ${name}`);
            if (type && !/^(?:f32|i32|u32|int|number|bool)(?:\[\])?$/.test(type)) throw new Error(`Unsupported mathematical parameter type: ${type}`);
            const parameter: KernelParameter = { name, ...(type?.endsWith("[]") ? { array: true } : {}) };
            if (initial) {
                if (initial.trim().startsWith("(")) parameter.choice = this.choice(initial);
                else { const value = this.literal(initial); if (typeof value === "string") throw new Error("Use a choice declaration for strings"); parameter.default = value; }
            }
            parameters.push(parameter);
            if (type) types.set(name, type);
        }
        let body = signature.rest.slice(2).trim().replace(/;$/, "");
        const conditional = /^IF\s+([A-Za-z_]\w*)\s+([\s\S]+?)\s+ELSE\s+([\s\S]+)$/.exec(body);
        if (conditional) body = `(${conditional[1]} ? (${conditional[2]}) : (${conditional[3]}))`;
        if (body.startsWith("{")) {
            const file = this.ts.createSourceFile("body.ts", `const fn = () => ${body}`, this.ts.ScriptTarget.Latest, true);
            const arrow = (file.statements[0] as TypeScript.VariableStatement).declarationList.declarations[0].initializer as TypeScript.ArrowFunction;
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
            const capture = compiled.captures.find(item => item.path === parameter.name);
            if (capture?.kind === "array") parameter.array = true;
            const type = types.get(parameter.name);
            if (capture?.kind === "scalar" && ["f32", "i32", "u32", "int"].includes(type ?? "")) capture.type = type === "int" ? "i32" : type as "f32" | "i32" | "u32";
        }
        return { compiled, parameters, label };
    }
}
