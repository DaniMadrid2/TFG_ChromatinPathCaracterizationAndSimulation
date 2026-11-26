import type * as TypeScript from "typescript";
import { controlTemplates, ControlKind } from "../../HTML/HtmlControls.js";
import { ComputeBlock } from "./ComputeBlock.js";

/** DOM declarations and callbacks; template IO belongs to the package HTML generator. */
export class HtmlBlock {
    /** Split ranges/bindings using the TS scanner so expressions and strings retain their delimiters. */
    static split(text: string, separator: ":" | ",", ts: typeof TypeScript): string[] {
        const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, text);
        let depth = 0, start = 0;
        const result: string[] = [];
        for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
            if ([ts.SyntaxKind.OpenBraceToken, ts.SyntaxKind.OpenParenToken, ts.SyntaxKind.OpenBracketToken].includes(token)) depth++;
            if ([ts.SyntaxKind.CloseBraceToken, ts.SyntaxKind.CloseParenToken, ts.SyntaxKind.CloseBracketToken].includes(token)) depth--;
            if (!depth && scanner.getTokenText() === separator) { result.push(text.slice(start, scanner.getTokenPos()).trim()); start = scanner.getTextPos(); }
        }
        result.push(text.slice(start).trim()); return result;
    }
    /** Decode literal IDs/paths through the TS parser rather than evaluating user code. */
    static literal(text: string, ts: typeof TypeScript): string {
        const file = ts.createSourceFile("html-literal.ts", `const value=${text}`, ts.ScriptTarget.Latest, true);
        const value = (file.statements[0] as TypeScript.VariableStatement).declarationList.declarations[0].initializer;
        if (!value || !ts.isStringLiteral(value)) throw new Error("HTML paths and control IDs must be string literals");
        return value.text;
    }
    /** Read one control declaration, retaining expressions until runtime initialization. */
    static control(line: string, ts: typeof TypeScript) {
        line = ComputeBlock.uncomment(line, ts).trim();
        const match = /^(?:([A-Za-z_]\w*)\s*=\s*)?(Slider|NumberSelect|Select|Checkbox|Button|TextInput|Output)\s+("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')(.*)$/.exec(line.trim());
        if (!match) return;
        const kind = match[2] as ControlKind, id = this.literal(match[3], ts);
        if (!/^[A-Za-z_][\w-]*$/.test(id)) throw new Error(`Invalid control ID: ${id}`);
        const name = match[1] ?? id.replace(/-([A-Za-z0-9])/g, (_, letter: string) => letter.toUpperCase());
        let argumentsText = match[4].trim().replace(/;$/, "");
        const arrow = /\s*=>\s*([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\s*$/.exec(argumentsText);
        if (arrow) argumentsText = argumentsText.slice(0, arrow.index).trim();
        const vertical = /\s+vertical$/.test(argumentsText);
        if (vertical) argumentsText = argumentsText.replace(/\s+vertical$/, "").trim();
        const expression = (text: string) => text.startsWith("{") && text.endsWith("}") ? text.slice(1, -1) : text;
        const options: string[] = [];
        if (kind === "Slider" || kind === "NumberSelect") {
            const range = this.split(argumentsText, ":", ts);
            if (range.length !== 2 && range.length !== 3 || range.some(value => !value)) throw new Error(`${kind} range must be min:max or min:step:max`);
            options.push(`min: (${expression(range[0])})`, `max: (${expression(range[range.length - 1])})`, `step: (${range.length === 3 ? expression(range[1]) : "0.001"})`, `vertical: ${vertical}`);
        } else if (kind === "Select") {
            if (!argumentsText) throw new Error("Select requires an array of options");
            options.push(`choices: (${expression(argumentsText)})`);
        } else if (argumentsText) options.push(`${kind === "Button" || kind === "Output" ? "label" : "value"}: (${expression(argumentsText)})`);
        if (arrow) {
            if (kind === "Button" || kind === "Output") throw new Error(`${kind} does not support a value binding`);
            options.push(`value: (${arrow[1]})`, `bind: (value) => { ${arrow[1]} = value; }`);
        }
        return { kind, id, name, options: options.join(", "), template: controlTemplates[kind] };
    }
    /** Collect the template directive and controls for the Node-generated web page. */
    static document(source: string, ts: typeof TypeScript) {
        const controls: ReturnType<typeof HtmlBlock.control>[] = [];
        let template: string | undefined;
        for (const raw of source.split(/\r?\n/)) {
            const line = ComputeBlock.uncomment(raw, ts).trim();
            const html = /^html\s+("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')\s*;?$/.exec(line);
            if (/^html\s+/.test(line) && !html) throw new Error('Expected html "template.html"');
            if (html) { if (template) throw new Error("Only one html template may be declared"); template = this.literal(html[1], ts); }
            const control = this.control(line, ts);
            if (control) {
                if (controls.some(value => value?.id === control.id)) throw new Error(`Duplicate control ID: ${control.id}`);
                controls.push(control);
            }
        }
        return { template, controls };
    }
    /** Read controls into scalar/array variables; texture <= transfers remain with their existing parser. */
    static transfer(line: string, controls: Set<string>, ts: typeof TypeScript): string | undefined {
        line = ComputeBlock.uncomment(line, ts).trim();
        const match = /^([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\s*<=\s*(.+?)\s*;?$/.exec(line);
        if (!match) return;
        const names = this.split(match[2].replace(/;$/, ""), ",", ts);
        if (!names.every(name => controls.has(name))) return;
        return `${match[1]} = htmlUI.readInto(${match[1]}, [${names.join(", ")}]);`;
    }
    /** Normalize event sugar and direct callback assignment to the same asynchronous DSL body. */
    static callback(line: string) {
        const step = /^step\s+([A-Za-z_]\w*)\s*\{/.exec(line);
        if (step) return { step: true, name: step[1], header: `var ${step[1]} = htmlUI.step(${JSON.stringify(step[1])}, async (event) => {` };
        const event = /^event\s+([A-Za-z_]\w*)\s+["']([A-Za-z][\w:-]*)["']\s*\{/.exec(line);
        const sugar = /^(onInput|onChange|onClick)\s+([A-Za-z_]\w*)\s*\{/.exec(line);
        const assignment = /^([A-Za-z_]\w*)\.(onInput|onChange|onClick)\s*=\s*(?:async\s*)?\(\s*\)\s*=>\s*\{/.exec(line);
        const name = event?.[1] ?? sugar?.[2] ?? assignment?.[1];
        const type = event?.[2] ?? (sugar?.[1] ?? assignment?.[2])?.slice(2).toLowerCase();
        if (name && type) return { step: false, name, header: `${name}.on(${JSON.stringify(type)}, async (event) => {` };
    }
    /** Expand semicolon-separated inline DSL statements while preserving nested blocks and strings. */
    static statements(text: string, ts: typeof TypeScript): string[] {
        const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, text);
        let depth = 0;
        const characters = text.split("");
        for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
            if ([ts.SyntaxKind.OpenBraceToken, ts.SyntaxKind.OpenParenToken, ts.SyntaxKind.OpenBracketToken].includes(token)) depth++;
            if ([ts.SyntaxKind.CloseBraceToken, ts.SyntaxKind.CloseParenToken, ts.SyntaxKind.CloseBracketToken].includes(token)) depth--;
            if (!depth && token === ts.SyntaxKind.SemicolonToken) characters[scanner.getTokenPos()] = "\n";
        }
        return characters.join("").split("\n");
    }
}
