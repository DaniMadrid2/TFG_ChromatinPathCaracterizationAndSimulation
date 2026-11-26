import type * as TypeScript from "typescript";
import type { KernelDefinition } from "../../WebGPU/GPUKernel.js";
import { MathKernelCompiler } from "../../WebGPU/MathKernelCompiler.js";

/** Short mathematical program syntax; actual resource management lives in GPUKernel. */
export class MathProgramBlock {
    /** Recognize the mathematical body after optional comments, without confusing WebGL programs. */
    static definition(body: string, ts: typeof TypeScript): string | undefined {
        const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, body);
        scanner.scan(); if (scanner.getTokenText() !== "create") return;
        scanner.scan(); if (scanner.getTokenText() !== "wgsl") return;
        return body.slice(scanner.getTextPos()).trim();
    }
    /** Generate lazy lexical getters; undeclared formal arguments are supplied at invocation. */
    static scope(definition: KernelDefinition): string {
        const names = new Set([...definition.compiled.captures.map(capture => capture.path), ...definition.parameters.map(parameter => parameter.name)]);
        return `() => ({ ${[...names].map(name => `${JSON.stringify(name)}: typeof ${name.split(".")[0]} !== "undefined" ? ${name} : undefined`).join(", ")} })`;
    }
    /** Create an unexecuted reusable program from a mathematical arrow expression. */
    static program(header: string, body: string, declared: Set<string>, ts: typeof TypeScript): { name: string; code: string[] } {
        const match = /^program\s+([A-Za-z_]\w*)(?:\s+("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'))?\s*\{$/.exec(header);
        if (!match) throw new Error("Expected program name [\"source label\"] { create wgsl (...) => ... }");
        const math = this.definition(body, ts);
        if (!math) throw new Error("A mathematical program needs one create wgsl expression");
        const label = match[2] ? (ts.createSourceFile("label.ts", `const label=${match[2]}`, ts.ScriptTarget.Latest, true).statements[0] as TypeScript.VariableStatement).declarationList.declarations[0].initializer as TypeScript.StringLiteral : undefined;
        const definition = new MathKernelCompiler(ts).compile(math, label?.text ?? match[1]);
        const name = match[1];
        if (declared.has(name)) throw new Error(`Mathematical program already declared: ${name}`);
        declared.add(name);
        return { name, code: [`var ${name} = computeRuntime.kernel(${JSON.stringify(`program:${name}`)}, ${JSON.stringify(definition)}, ${this.scope(definition)});`] };
    }
    /** Read named overrides, including shorthand names and expressions with nested commas. */
    static overrides(text: string, ts: typeof TypeScript): string {
        const values: string[] = [], seen = new Set<string>();
        for (const entry of new MathKernelCompiler(ts).split(text)) {
            if (!entry) continue;
            const match = /^([A-Za-z_]\w*)(?:\s*=\s*([\s\S]+))?$/.exec(entry);
            if (!match) throw new Error(`Expected parameter or parameter=value: ${entry}`);
            if (seen.has(match[1])) throw new Error(`Duplicate mathematical override: ${match[1]}`);
            seen.add(match[1]); values.push(`${JSON.stringify(match[1])}: (${match[2] ?? match[1]})`);
        }
        return `{ ${values.join(", ")} }`;
    }
    /** Emit compute/calculate assignment expressions, keyed by destination for stable output reuse. */
    static assignment(line: string, declared: Set<string>, ts: typeof TypeScript, id: string): string[] | undefined {
        const match = /^(?:(let|const|var)\s+)?([A-Za-z_]\w*)\s*=\s*(compute|calculate)\b\s*([\s\S]+)$/.exec(line);
        if (!match) return;
        const [, keyword, destination, kind, tail] = match;
        const compiler = new MathKernelCompiler(ts);
        const declaration = declared.has(destination) ? destination : `${keyword ?? "var"} ${destination}`;
        declared.add(destination);
        if (kind === "compute") {
            const bracket = tail.startsWith("[") ? compiler.list(tail, "[") : undefined;
            const list = bracket && bracket.rest && !bracket.rest.startsWith(".") ? bracket : { inside: "", rest: tail };
            const overrides = this.overrides(list.inside, ts);
            return [`${declaration} = await computeRuntime.compute((${list.rest.replace(/;$/, "") || "undefined"}), ${overrides}, ${JSON.stringify(destination)});`];
        }
        const list = compiler.list(tail, "[");
        const definition = compiler.compile(list.rest);
        return [`${declaration} = await computeRuntime.kernel(${JSON.stringify(`calculate:${id}`)}, ${JSON.stringify(definition)}, ${this.scope(definition)}).calculate([${list.inside}], ${JSON.stringify(destination)});`];
    }
}
