import type * as TypeScript from "typescript";
import { ComputeFunctionCompiler } from "../../WebGPU/ComputeFunctionCompiler.js";

/** Parser-side compute block extraction and emission; runtime logic lives in WebGPU. */
export class ComputeBlock {
    /** Remove TS comments while retaining newlines and quoted WGSL/string contents. */
    static uncomment(text: string, ts: typeof TypeScript): string {
        const characters = text.split("");
        const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, text);
        for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
            if (token !== ts.SyntaxKind.SingleLineCommentTrivia && token !== ts.SyntaxKind.MultiLineCommentTrivia) continue;
            for (let i = scanner.getTokenPos(); i < scanner.getTextPos(); i++) if (characters[i] !== "\n" && characters[i] !== "\r") characters[i] = " ";
        }
        return characters.join("");
    }

    /** Read balanced braces with the TS scanner, ignoring braces inside strings and comments. */
    static take(lines: string[], start: number, ts: typeof TypeScript): { body: string; end: number } {
        const text = lines.slice(start).join("\n");
        const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, text);
        let depth = 0, first = -1;
        for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
            if (token === ts.SyntaxKind.TemplateHead) throw new Error("compute strings must not contain template interpolation; reference globals in the function instead");
            if (token === ts.SyntaxKind.OpenBraceToken) { if (first < 0) first = scanner.getTextPos(); depth++; }
            if (token === ts.SyntaxKind.CloseBraceToken && --depth === 0) {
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
    static functionDeclaration(lines: string[], start: number, ts: typeof TypeScript): { name: string; code: string; end: number } | undefined {
        if (!/^\s*(?:let|var|const)\s+[A-Za-z_]\w*\s*=/.test(lines[start])) return;
        const helper = /=\s*new\s+(?:GPUFlow|LiveControls)\b/.test(lines[start]);
        if (!helper && !/=>|=\s*(?:function\b|\{)/.test(lines[start])) return;
        const text = lines.slice(start).join("\n");
        const file = ts.createSourceFile("function.ts", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
        const statement = file.statements[0];
        if (!statement || !ts.isVariableStatement(statement) || statement.declarationList.declarations.length !== 1) return;
        const declaration = statement.declarationList.declarations[0];
        if (!ts.isIdentifier(declaration.name) || !declaration.initializer) return;
        let expression = declaration.initializer;
        while (ts.isParenthesizedExpression(expression)) expression = expression.expression;
        const object = ts.isObjectLiteralExpression(expression) && expression.properties.some(property => ts.isPropertyAssignment(property));
        if (!helper && !ts.isArrowFunction(expression) && !ts.isFunctionExpression(expression) && !object) return;
        return { name: declaration.name.text, code: statement.getText(file), end: start + text.slice(0, statement.end).split("\n").length - 1 };
    }

    /** Preserve ordinary TS calls with inline callbacks rather than treating their bodies as DSL substitutions. */
    static callbackCall(lines: string[], start: number, ts: typeof TypeScript): { code: string; end: number } | undefined {
        if (!/=>/.test(lines[start])) return;
        const text = lines.slice(start).join("\n").split(/\n\s*<(?:Pre\/?|Pos|Mid)>/)[0];
        const file = ts.createSourceFile("callback-call.ts", text, ts.ScriptTarget.Latest, true);
        const statement = file.statements[0];
        if (!statement || !ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression)) return;
        const code = statement.getText(file);
        const isolated = ts.createSourceFile("call.ts", code, ts.ScriptTarget.Latest, true) as TypeScript.SourceFile & { parseDiagnostics: TypeScript.Diagnostic[] };
        if (isolated.parseDiagnostics.length) return;
        return { code, end: start + text.slice(0, statement.end).split("\n").length - 1 };
    }

    /** Collect multiline options without confusing nested callbacks/objects with block options. */
    static options(body: string, ts: typeof TypeScript): Record<string, string> {
        const fields: Record<string, string> = {};
        let key = "", value: string[] = [], depth = 0;
        const flush = () => { if (key) fields[key] = value.join("\n").trim().replace(/;$/, ""); };
        for (const line of this.uncomment(body, ts).split("\n")) {
            const property = depth === 0 ? /^\s*([A-Za-z_]\w*)\s*:\s*(.*)$/.exec(line) : null;
            if (property) {
                flush(); key = property[1]; value = [property[2]];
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
    static structure(header: string, body: string | undefined, declared: Set<string>, ts: typeof TypeScript): string[] {
        const match = /^gpuStruct\s+([A-Za-z_]\w*)\s+(?:from\s+(.+)|\{)$/.exec(this.uncomment(header, ts).trim());
        if (!match) throw new Error("Expected gpuStruct name { ... } or gpuStruct name from object");
        const name = match[1];
        const values: string[] = [], schema: Record<string, string> = {};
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
    static wgsl(header: string, fields: Record<string, string>, declared: Set<string>): string[] {
        const render = header.startsWith("renderGPU");
        const allowed = new Set(render
            ? ["wgsl", "file", "reads", "uniforms", "canvas", "count", "draw", "vertexEntry", "fragmentEntry", "primitive", "blend", "constants", "run"]
            : ["wgsl", "file", "reads", "uniforms", "input", "output", "size", "type", "workgroupSize", "source", "entryPoint", "constants", "run"]);
        for (const key of Object.keys(fields)) if (!allowed.has(key)) throw new Error(`Unknown ${render ? "renderGPU" : "WGSL compute"} option: ${key}`);
        if (Boolean(fields.file) === Boolean(fields.wgsl)) throw new Error("Specify exactly one WGSL file or inline wgsl source");
        if (!render && fields.size && /^\s*\[/.test(fields.size)) throw new Error("DSL WGSL compute currently uses a scalar size; use the runtime API for multidimensional dispatch");
        if (fields.run && !["true", "false"].includes(fields.run)) throw new Error("GPU block run must be true or false");
        let name = /^(?:compute|renderGPU)\s+([A-Za-z_]\w*)\s*\{$/.exec(header)?.[1];
        if (!name) { const base = render ? "renderProgram" : "computeProgram"; name = base; let index = 2; while (declared.has(name)) name = `${base}${index++}`; }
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
        if (output) { emitted.push(`${declared.has(output) ? output : `var ${output}`} = ${name}.output;`); declared.add(output); }
        if (fields.run !== "false") emitted.push(`await ${name}.${render ? "draw" : "run"}();`);
        return emitted;
    }

    /** Emit lexical getters for every free scalar/array referenced by the translated callback. */
    static transpile(header: string, body: string, source: string, declared: Set<string>, ts: typeof TypeScript): string[] {
        const fields = this.options(body, ts);
        if (header.startsWith("renderGPU") || fields.file || fields.wgsl) return this.wgsl(header, fields, declared);
        const allowed = new Set(["function", "input", "output", "size", "workgroupSize", "run"]);
        for (const name of Object.keys(fields)) if (!allowed.has(name)) throw new Error(`Unknown compute option: ${name}`);
        if (!fields.function) throw new Error("compute requires function: a TypeScript function or string expression");
        let callback = fields.function;
        if (/^[A-Za-z_]\w*$/.test(callback)) {
            const pattern = new RegExp(`^\\s*(?:let|var|const)\\s+${callback}\\s*=`, "m");
            const match = pattern.exec(source);
            if (!match) throw new Error(`compute function ${callback} must be defined in the DSL for this proof of concept`);
            const file = ts.createSourceFile("callback.ts", source.slice(match.index), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
            const statement = file.statements[0] as TypeScript.VariableStatement;
            callback = statement.declarationList.declarations[0].initializer!.getText(file);
        }
        const compiled = new ComputeFunctionCompiler(ts).compile(callback);
        const captures = compiled.captures.map(item => `${JSON.stringify(item.path)}: ${item.path}`).join(", ");
        let name = /^compute\s+([A-Za-z_]\w*)\s*\{$/.exec(header)?.[1];
        if (!name) { name = "computeProgram"; let index = 2; while (declared.has(name)) name = `computeProgram${index++}`; }
        const options: string[] = [];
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
        if (output) { emitted.push(`${declared.has(output) ? output : `var ${output}`} = ${name}.output;`); declared.add(output); }
        if (fields.run && !["true", "false"].includes(fields.run)) throw new Error("compute run must be true or false");
        if (fields.run !== "false") emitted.push(`await ${name}.run();`);
        return emitted;
    }
}
