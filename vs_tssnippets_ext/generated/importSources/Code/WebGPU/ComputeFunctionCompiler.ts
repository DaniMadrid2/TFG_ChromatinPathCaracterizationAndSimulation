import type * as TypeScript from "typescript";
import type { CompiledComputeFunction, ComputeCapture } from "./ComputeRuntime.js";

/**
 * Node-only AST translation of numeric TypeScript functions to scalar WGSL.
 * No callback is executed on CPU and no TypeScript compiler is shipped to the browser.
 * compile('(value: number) => Math.sin(value) * scale') records `scale` as a capture.
 * The parser emits lexical getters for captures; ComputeRuntime uploads their values.
 */
export class ComputeFunctionCompiler {
    /** Receive the compiler API from Node rather than importing it into browser bundles. */
    constructor(readonly ts: typeof TypeScript) {}

    /** Translate a function or string expression, preserving its external dependencies. */
    compile(source: string | Function): CompiledComputeFunction {
        const ts = this.ts;
        let text = typeof source === "function" ? source.toString() : source.trim();
        let file = ts.createSourceFile("compute.ts", `const callback = (${text});`, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
        let expression = (file.statements[0] as TypeScript.VariableStatement)?.declarationList?.declarations[0]?.initializer;
        while (expression && ts.isParenthesizedExpression(expression)) expression = expression.expression;
        if (expression && (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression))) return this.compile(expression.text);
        if (!expression || !(ts.isArrowFunction(expression) || ts.isFunctionExpression(expression))) {
            text = `(value, index) => (${text})`;
            file = ts.createSourceFile("compute.ts", `const callback = ${text};`, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
            expression = (file.statements[0] as TypeScript.VariableStatement).declarationList.declarations[0].initializer;
        }
        const diagnostics = (file as TypeScript.SourceFile & { parseDiagnostics: TypeScript.Diagnostic[] }).parseDiagnostics;
        if (diagnostics.length) throw new Error(`compute: ${ts.flattenDiagnosticMessageText(diagnostics[0].messageText, " ")}`);
        if (!expression || !(ts.isArrowFunction(expression) || ts.isFunctionExpression(expression))) throw new Error("compute requires a numeric function or expression");
        if (expression.parameters.length > 2 || expression.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.AsyncKeyword) || (ts.isFunctionExpression(expression) && expression.asteriskToken)) throw new Error("compute supports synchronous functions with value and optional index parameters");
        const captures: ComputeCapture[] = [];
        const scopes = [new Map<string, "number" | "bool">()];
        const math = new Set(["sin", "cos", "tan", "asin", "acos", "atan", "atan2", "exp", "log", "log2", "sqrt", "abs", "floor", "ceil", "round", "trunc", "min", "max", "pow", "clamp", "mix"]);
        const fail = (node: TypeScript.Node): never => { throw new Error(`compute does not support: ${node.getText(file)}`); };
        const lookup = (name: string) => { for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i].has(name)) return scopes[i].get(name); return undefined; };
        const capture = (path: string, kind: "scalar" | "array") => {
            const existing = captures.find(item => item.path === path);
            if (existing && existing.kind !== kind) throw new Error(`compute uses ${path} both as a scalar and an array`);
            if (existing) return existing;
            const item = { path, kind, name: `global${captures.length}` };
            captures.push(item);
            return item;
        };
        const path = (node: TypeScript.Expression): string | undefined => {
            if (ts.isIdentifier(node)) return lookup(node.text) ? undefined : node.text;
            if (ts.isPropertyAccessExpression(node)) { const base = path(node.expression); return base ? `${base}.${node.name.text}` : undefined; }
            return undefined;
        };
        type Expr = { code: string; kind: "number" | "bool" };
        const number = (value: Expr): string => value.kind === "bool" ? `select(0.0, 1.0, ${value.code})` : value.code;
        const boolean = (value: Expr): string => value.kind === "bool" ? value.code : `(${value.code} != 0.0)`;
        const expr = (node: TypeScript.Expression): Expr => {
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
                    const exponent = ts.isNumericLiteral(node.right) ? Number(node.right.text) : undefined;
                    if (exponent !== undefined && Number.isInteger(exponent) && exponent >= 0 && exponent <= 8) return { code: exponent === 0 ? "1.0" : `(${Array(exponent).fill(number(left)).join(" * ")})`, kind: "number" };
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
                const args = node.arguments.map(argument => number(expr(argument)));
                const expected = ["clamp", "mix"].includes(name) ? 3 : ["atan2", "pow"].includes(name) ? 2 : ["min", "max"].includes(name) ? undefined : 1;
                if (expected !== undefined && args.length !== expected || expected === undefined && args.length < 2) return fail(node);
                const code = name === "round" ? `floor(${args[0]} + 0.5)` : ["min", "max"].includes(name) ? args.slice(1).reduce((left, right) => `${name}(${left}, ${right})`, args[0]) : `${name}(${args.join(", ")})`;
                return { code, kind: "number" };
            }
            return fail(node);
        };
        const declaration = (list: TypeScript.VariableDeclarationList) => list.declarations.map(item => {
            if (!ts.isIdentifier(item.name) || !item.initializer || lookup(item.name.text)) return fail(item);
            const value = expr(item.initializer);
            scopes[scopes.length - 1].set(item.name.text, value.kind);
            return `var ${item.name.text} = ${value.code};`;
        }).join("\n");
        const update = (node: TypeScript.Expression): string => {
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
        const block = (node: TypeScript.Statement): string => {
            scopes.push(new Map());
            const code = ts.isBlock(node) ? node.statements.map(statement).join("\n") : statement(node);
            scopes.pop();
            return `{\n${code}\n}`;
        };
        const statement = (node: TypeScript.Statement): string => {
            if (ts.isBlock(node)) return block(node);
            if (ts.isVariableStatement(node)) return declaration(node.declarationList);
            if (ts.isReturnStatement(node) && node.expression) return `return ${number(expr(node.expression))};`;
            if (ts.isIfStatement(node)) return `if (${boolean(expr(node.expression))}) ${block(node.thenStatement)}${node.elseStatement ? ` else ${block(node.elseStatement)}` : ""}`;
            if (ts.isWhileStatement(node)) return `while (${boolean(expr(node.expression))}) ${block(node.statement)}`;
            if (ts.isForStatement(node)) {
                scopes.push(new Map());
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
        const argumentsWGSL = parameters.map(parameter => `${parameter.name}: f32`).join(", ");
        return { wgsl: `fn kernelFunction(${argumentsWGSL}) -> f32 {\n${body}\n}`, captures, arguments: parameters.map(parameter => parameter.argument) };
    }
}
