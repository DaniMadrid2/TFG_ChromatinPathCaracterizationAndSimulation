import type * as TypeScript from "typescript";
import { ComputeBlock } from "../../WebGL/parser/ComputeBlock.js";
import { PrefabEngine } from "./PrefabEngine.js";
import { dslTokens } from "../VerbatimTypeScript.js";

/** Recognize explicit code by its AST, without a saved snapshot or an instance identifier. */
export class PrefabRecognizer {
    constructor(private readonly ts: typeof TypeScript, private readonly engine: PrefabEngine) {}

    /** Only replace a complete compute whose named program has no other document references. */
    recognize(source: string, start: number, end: number): string | undefined {
        const ts = this.ts, text = source.slice(start, end);
        const header = /^compute(?:\s+([A-Za-z_]\w*))?\s*\{/.exec(text);
        if (!header) return;
        if (header[1] && dslTokens(source, ts).filter(token => token.text === header[1]).length !== 1) return;
        const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, text);
        for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
            if ([ts.SyntaxKind.SingleLineCommentTrivia, ts.SyntaxKind.MultiLineCommentTrivia].includes(token)) return;
        }
        try {
            const fields = ComputeBlock.options(text.slice(header[0].length, text.lastIndexOf("}")), ts);
            if (Object.keys(fields).some(key => !["function", "input", "output", "workgroupSize"].includes(key))) return;
            if (!fields.function || !fields.input || !/^[A-Za-z_]\w*$/.test(fields.output ?? "")) return;
            const file = ts.createSourceFile("recognize.ts", `const callback = (${fields.function});`, ts.ScriptTarget.Latest, true);
            if ((file as TypeScript.SourceFile & { parseDiagnostics: readonly TypeScript.Diagnostic[] }).parseDiagnostics.length) return;
            let fn = (file.statements[0] as TypeScript.VariableStatement).declarationList.declarations[0].initializer!;
            while (ts.isParenthesizedExpression(fn)) fn = fn.expression;
            if (!ts.isArrowFunction(fn) || fn.modifiers?.length || fn.parameters.length < 1 || fn.parameters.length > 2) return;
            if (fn.parameters.some(param => !ts.isIdentifier(param.name) || param.initializer || param.dotDotDotToken)) return;
            const names = fn.parameters.map(param => (param.name as TypeScript.Identifier).text);
            let body: TypeScript.Expression;
            if (ts.isBlock(fn.body)) {
                if (fn.body.statements.length !== 1 || !ts.isReturnStatement(fn.body.statements[0]) || !fn.body.statements[0].expression) return;
                body = fn.body.statements[0].expression;
            } else body = fn.body;
            const unwrap = (node: TypeScript.Expression): TypeScript.Expression => ts.isParenthesizedExpression(node) ? unwrap(node.expression) : node;
            const isValue = (node: TypeScript.Expression) => ts.isIdentifier(unwrap(node)) && (unwrap(node) as TypeScript.Identifier).text === names[0];
            const closed = (node: TypeScript.Node): boolean => {
                if (ts.isIdentifier(node) && names.includes(node.text)) return false;
                let result = true;
                ts.forEachChild(node, child => { if (!closed(child)) result = false; });
                return result;
            };
            const candidate = (family: string, options: string, positional: string, extras = "") => {
                const invocation = `prefab ${family} { input: ${fields.input}\n output: ${fields.output}\n ${options}${fields.workgroupSize ? `\n workgroupSize: ${fields.workgroupSize}` : ""}\n}`;
                this.engine.expand(invocation); // Reuse option validation and the family's expression compiler.
                const optional = [extras, fields.workgroupSize ? `workgroupSize: ${fields.workgroupSize}` : ""].filter(Boolean).join(" ");
                return `prefab ${family}(${fields.input}, ${positional}) -> ${fields.output}${optional ? ` { ${optional} }` : ""}`;
            };
            let term = unwrap(body), offset = "0";
            if (ts.isBinaryExpression(term) && term.operatorToken.kind === ts.SyntaxKind.PlusToken && closed(term.right)) {
                offset = term.right.getText(file); term = unwrap(term.left);
            }
            if (ts.isBinaryExpression(term) && term.operatorToken.kind === ts.SyntaxKind.AsteriskToken) {
                const factor = isValue(term.left) ? term.right : isValue(term.right) ? term.left : undefined;
                if (factor && closed(factor)) return candidate("scale", `factor: ${factor.getText(file)}\n offset: ${offset}`, factor.getText(file), `offset: ${offset}`);
            }
            if (isValue(term)) return candidate("scale", `factor: 1\n offset: ${offset}`, "1", `offset: ${offset}`);
            // Map accepts only its own numeric vocabulary; free captures cannot silently become constants.
            const transformed = ts.transform(body, [context => root => {
                const visit: TypeScript.Visitor = node => ts.isIdentifier(node) && names.includes(node.text)
                    ? context.factory.createIdentifier(node.text === names[0] ? "value" : "index") : ts.visitEachChild(node, visit, context);
                return ts.visitNode(root, visit) as TypeScript.Expression;
            }]);
            try {
                const expression = ts.createPrinter().printNode(ts.EmitHint.Expression, transformed.transformed[0], file);
                return candidate("map", `expression: ${expression}`, expression);
            } finally { transformed.dispose(); }
        } catch { return; }
    }
}
