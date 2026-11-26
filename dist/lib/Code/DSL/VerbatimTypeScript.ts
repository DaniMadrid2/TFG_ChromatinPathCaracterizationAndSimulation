import type * as TypeScript from "typescript";

export interface VerbatimRegion {
    start: number;
    end: number;
    contentStart: number;
    contentEnd: number;
    code: string;
}

export interface DSLToken {
    kind: TypeScript.SyntaxKind;
    start: number;
    end: number;
    text: string;
}

/** Code-unit encoding is portable to Node and the extension, including lone UTF-16 surrogates. */
export function encodeCodeUnits(value: string): string {
    let result = "";
    for (let i = 0; i < value.length; i++) result += value.charCodeAt(i).toString(16).padStart(4, "0");
    return result;
}

export function decodeCodeUnits(value: string): string {
    if (!/^(?:[\da-f]{4})*$/i.test(value)) throw new Error("Invalid encoded TypeScript payload");
    let result = "";
    for (let i = 0; i < value.length; i += 4) result += String.fromCharCode(parseInt(value.slice(i, i + 4), 16));
    return result;
}

/** Lex DSL boundaries, keeping JS literals opaque. Raw block closing braces use the AST below. */
export function dslTokens(source: string, ts: typeof TypeScript, trivia = false): DSLToken[] {
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, source);
    const tokens: DSLToken[] = [];
    let previous = "", expression = true;
    const parens: boolean[] = [];
    for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan()) {
        const start = scanner.getTokenPos();
        if (kind >= ts.SyntaxKind.FirstTriviaToken && kind <= ts.SyntaxKind.LastTriviaToken) {
            if (trivia) tokens.push({ kind, start, end: scanner.getTextPos(), text: scanner.getTokenText() });
            continue;
        }
        if (source.startsWith('"""', start)) {
            let end = start + 3;
            for (; end < source.length; end++) {
                if (source[end] === "\\") { end++; continue; }
                if (source.startsWith('"""', end)) { end += 3; break; }
            }
            scanner.setTextPos(Math.min(end, source.length));
            kind = ts.SyntaxKind.StringLiteral;
        } else if (kind === ts.SyntaxKind.TemplateHead) {
            // The parser performs all template/regex rescans, including nested ${...} expressions.
            const prefix = "const __dsl_value = ";
            const file = ts.createSourceFile("dsl-template.ts", prefix + source.slice(start), ts.ScriptTarget.Latest, true);
            const statement = file.statements[0];
            if (statement && ts.isVariableStatement(statement)) {
                const initializer = statement.declarationList.declarations[0]?.initializer;
                if (initializer && ts.isTemplateExpression(initializer)) scanner.setTextPos(start + initializer.end - prefix.length);
            }
        } else if ((kind === ts.SyntaxKind.SlashToken || kind === ts.SyntaxKind.SlashEqualsToken) && expression) {
            kind = scanner.reScanSlashToken();
        }
        const end = scanner.getTextPos(), text = source.slice(start, end);
        tokens.push({ kind, start, end, text });
        if (text === "(") { parens.push(/^(?:if|while|for|with|switch|catch)$/.test(previous)); expression = true; }
        else if (text === ")") expression = parens.pop() ?? false;
        else expression = !(
            kind === ts.SyntaxKind.Identifier || kind === ts.SyntaxKind.StringLiteral ||
            kind === ts.SyntaxKind.NumericLiteral || kind === ts.SyntaxKind.BigIntLiteral ||
            kind === ts.SyntaxKind.RegularExpressionLiteral || kind === ts.SyntaxKind.NoSubstitutionTemplateLiteral ||
            kind === ts.SyntaxKind.TemplateHead || /^(?:\]|\+\+|--|true|false|null|this|super)$/.test(text)
        );
        previous = text;
    }
    return tokens;
}

/** An opaque escape hatch: no line-based DSL transformation may inspect its contents. */
export class VerbatimTypeScript {
    private static marker = "__DSL_VERBATIM_TS_V1_";

    static regions(source: string, ts: typeof TypeScript): VerbatimRegion[] {
        const tokens = dslTokens(source, ts);
        const regions: VerbatimRegion[] = [];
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
            const diagnostics = (file as TypeScript.SourceFile & { parseDiagnostics: readonly TypeScript.Diagnostic[] }).parseDiagnostics;
            const invalid = diagnostics.find(diagnostic => (diagnostic.start ?? 0) < block.end);
            if (invalid) throw new Error(`Invalid typescript block at UTF-16 offset ${token.start}: ${ts.flattenDiagnosticMessageText(invalid.messageText, " ")}`);
            const contentStart = open + 1, contentEnd = open + close.getStart(file);
            const end = open + block.end;
            regions.push({ start: token.start, end, contentStart, contentEnd, code: source.slice(contentStart, contentEnd) });
            while (tokens[i + 1] && tokens[i + 1].start < end) i++;
        }
        return regions;
    }

    /** Replace each block with a single safe marker plus its original newline sequences. */
    static protect(source: string, ts: typeof TypeScript): string {
        let result = source;
        for (const region of this.regions(source, ts).reverse()) {
            const padding = source.slice(region.start, region.end).match(/\r\n|\r|\n/g)?.join("") ?? "";
            result = result.slice(0, region.start) + this.marker + encodeCodeUnits(region.code) + "__" + padding + result.slice(region.end);
        }
        return result;
    }

    static decodeLine(line: string): string | undefined {
        const match = /^\s*__DSL_VERBATIM_TS_V1_((?:[\da-f]{4})*)__\s*;?\s*$/i.exec(line);
        return match ? decodeCodeUnits(match[1]) : undefined;
    }

    /** Inspect syntax, never strings/comments or evaluated values, for parser declaration state. */
    static inspect(code: string, ts: typeof TypeScript): {
        declared: string[];
        controls: { name: string; kind: string; id: string }[];
        kernels: string[];
        steps: string[];
    } {
        const file = ts.createSourceFile("verbatim-inspect.ts", code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
        const declared = new Set<string>(), kernels = new Set<string>(), steps = new Set<string>();
        const controls: { name: string; kind: string; id: string }[] = [];
        const binding = (name: TypeScript.BindingName) => {
            if (ts.isIdentifier(name)) declared.add(name.text);
            else for (const element of name.elements) if (ts.isBindingElement(element)) binding(element.name);
        };
        const call = (name: string, expression: TypeScript.Expression | undefined) => {
            if (!expression) return;
            while (ts.isParenthesizedExpression(expression) || ts.isAwaitExpression(expression)) expression = expression.expression;
            if (!ts.isCallExpression(expression) || !ts.isPropertyAccessExpression(expression.expression)) return;
            const access = expression.expression, receiver = access.expression;
            if (!ts.isIdentifier(receiver)) return;
            if (receiver.text === "htmlUI" && access.name.text === "control") {
                const [kind, id] = expression.arguments;
                if (kind && id && ts.isStringLiteralLike(kind) && ts.isStringLiteralLike(id)) controls.push({ name, kind: kind.text, id: id.text });
            }
            if (receiver.text === "htmlUI" && access.name.text === "step") steps.add(name);
            if (receiver.text === "computeRuntime" && access.name.text === "kernel") kernels.add(name);
        };
        const visit = (node: TypeScript.Node, topLevel = false) => {
            if (ts.isVariableStatement(node)) {
                for (const declaration of node.declarationList.declarations) {
                    // Block-scoped locals must not leak into subsequent DSL statements; var does.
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
            ts.forEachChild(node, child => visit(child));
        };
        for (const statement of file.statements) visit(statement, true);
        return { declared: [...declared], controls, kernels: [...kernels], steps: [...steps] };
    }
}
