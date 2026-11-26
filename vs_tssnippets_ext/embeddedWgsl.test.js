const test = require('node:test');
const assert = require('node:assert/strict');
const { getEmbeddedWgslRegions, createWgslSupport, registerEmbeddedWgsl, isWgslPosition, maskEmbeddedWgsl } = require('./embeddedWgsl');

function mockVscode() {
    const listeners = {}, registrations = {}, styles = [], diagnostics = new Map();
    const disposable = () => ({ dispose() {} });
    const on = name => callback => { listeners[name] = callback; return disposable(); };
    const vscode = {
        Position: class { constructor(line, character) { Object.assign(this, { line, character }); } },
        Range: class { constructor(start, end) { Object.assign(this, { start, end }); } },
        CompletionItem: class { constructor(label, kind) { Object.assign(this, { label, kind }); } },
        CompletionItemKind: { Struct: 1, Function: 2, Variable: 3, Property: 4, EnumMember: 5, Keyword: 6 },
        MarkdownString: class { constructor(value) { this.value = value; } },
        Hover: class { constructor(contents, range) { Object.assign(this, { contents, range }); } },
        Diagnostic: class { constructor(range, message, severity) { Object.assign(this, { range, message, severity }); } },
        DiagnosticSeverity: { Warning: 1 },
        InlayHint: class { constructor(position, label, kind) { Object.assign(this, { position, label, kind }); } },
        InlayHintKind: { Parameter: 2 },
        DecorationRangeBehavior: { ClosedClosed: 1 },
        SemanticTokensLegend: class { constructor(types) { this.types = types; } },
        SemanticTokensBuilder: class { constructor() { this.tokens = []; } push(...token) { this.tokens.push(token); } build() { return this.tokens; } },
        window: {
            visibleTextEditors: [],
            createTextEditorDecorationType(style) { styles.push(style); return { style, ...disposable() }; },
            onDidChangeActiveTextEditor: on('active'), onDidChangeVisibleTextEditors: on('visible'),
        },
        workspace: {
            textDocuments: [],
            onDidOpenTextDocument: on('open'), onDidChangeTextDocument: on('change'), onDidCloseTextDocument: on('close'),
            findFiles() { throw new Error('must not scan workspace'); },
        },
        languages: {
            createDiagnosticCollection() { return { ...disposable(), set(uri, items) { diagnostics.set(uri, items); }, delete(uri) { diagnostics.delete(uri); } }; },
            registerCompletionItemProvider(selector, provider) { registrations.completion = { selector, provider }; return disposable(); },
            registerHoverProvider(selector, provider) { registrations.hover = { selector, provider }; return disposable(); },
            registerInlayHintsProvider(selector, provider) { registrations.inlays = { selector, provider }; return disposable(); },
            registerDocumentSemanticTokensProvider(selector, provider) { registrations.semantic = { selector, provider }; return disposable(); },
        },
    };
    return { vscode, listeners, registrations, styles, diagnostics };
}

function document(text, languageId = 'parse-text-ts') {
    return {
        languageId, uri: { toString: () => 'untitled:shader' },
        getText() { return text; },
        setText(value) { text = value; },
        offsetAt({ line, character }) {
            return text.split('\n').slice(0, line).reduce((sum, value) => sum + value.length + 1, 0) + character;
        },
        positionAt(offset) {
            const prefix = text.slice(0, Math.min(offset, text.length)), lines = prefix.split('\n');
            return { line: lines.length - 1, character: lines.at(-1).length };
        },
    };
}
function cursor(doc, needle, delta = needle.length) { return doc.positionAt(doc.getText().indexOf(needle) + delta); }
function labels(support, doc, needle, delta) { return support.completion.provideCompletionItems(doc, cursor(doc, needle, delta)).map(item => item.label); }

test('scanner exposes exact exclusive UTF-16 offsets for tagged and renderGPU file literals', () => {
    const text = '\u{1F600}\r\nbars_wgsl = wgsl `\r\n@vertex fn vs() {}\r\n`\r\nother = wgsl """\nfn main() {}\n"""\nrenderGPU bars { file: `\n@fragment fn fs() {}\n` }';
    const regions = getEmbeddedWgslRegions(text);
    assert.equal(regions.length, 3);
    assert.deepEqual(regions.map(region => region.delimiter), ['`', '"""', '`']);
    assert.deepEqual(regions.map(region => region.source), ['wgsl', 'wgsl', 'renderGPU.file']);
    assert.deepEqual(regions.map(region => text.slice(region.contentStart, region.contentEnd)),
        ['\r\n@vertex fn vs() {}\r\n', '\nfn main() {}\n', '\n@fragment fn fs() {}\n']);
    for (const region of regions) {
        assert.equal(text.slice(region.contentStart - region.delimiter.length, region.contentStart), region.delimiter);
        assert.equal(text.slice(region.contentEnd, region.end), region.delimiter);
        assert.ok(['wgsl', 'file'].includes(text.slice(region.start).match(/^\w+/)[0]));
    }
});

test('scanner ignores host strings/comments, nested block comments, and non-render file properties', () => {
    const text = [
        '// wgsl `fake`', '/* outer /* wgsl """bad""" */ renderGPU x { file: `bad` } */',
        'message = "wgsl `fake`"', 'template = `wgsl """fake"""`',
        'notGpu { file: `ordinary` }', 'object.wgsl `ordinary`',
        'renderGPU x { nested: { file: `ordinary` } file: "./external.wgsl" }',
        'real = wgsl /* note */ `fn ok() {}`',
    ].join('\n');
    assert.deepEqual(getEmbeddedWgslRegions(text).map(region => text.slice(region.contentStart, region.contentEnd)), ['fn ok() {}']);
});

test('unescaped host delimiters close shaders even inside WGSL comments and invalid strings', () => {
    for (const delimiter of ['`', '"""']) {
        for (const content of ['// trailing comment ', '/* unfinished comment ', '/* outer /* inner ', "let invalid = 'text ", 'let invalid = "text ']) {
            for (const prefix of ['s = wgsl ', 'renderGPU view { file: ']) {
                const suffix = `${prefix.startsWith('renderGPU') ? ' }' : ''}\nafter = 1\nnext = wgsl ${delimiter}fn next() {}${delimiter}`;
                const text = `${prefix}${delimiter}${content}${delimiter}${suffix}`;
                const regions = getEmbeddedWgslRegions(text), [region] = regions;
                assert.equal(regions.length, 2);
                assert.equal(text.slice(region.contentStart, region.contentEnd), content);
                assert.equal(text.slice(region.end), suffix);
                assert.equal(text.slice(regions[1].contentStart, regions[1].contentEnd), 'fn next() {}');
                assert.equal(maskEmbeddedWgsl(text).slice(region.end, text.indexOf('next =')), suffix.slice(0, suffix.indexOf('next =')));
            }
        }
    }
});

test('escaped host delimiters remain in shader content, including comments and invalid strings', () => {
    for (const delimiter of ['`', '"""']) {
        const content = `\n// \\${delimiter}\n/* a /* \\${delimiter} */ b */\nlet invalid = '\\${delimiter}';\nfn main() {}\n`;
        const text = `s = wgsl ${delimiter}${content}${delimiter}\nafter = 1`;
        const [region] = getEmbeddedWgslRegions(text);
        assert.equal(text.slice(region.contentStart, region.contentEnd), content);
        assert.equal(text.slice(region.end), '\nafter = 1');
    }
});

test('editor services stop at same-line comment delimiters instead of swallowing subsequent DSL', () => {
    const { vscode } = mockVscode(), support = createWgslSupport(vscode);
    for (const delimiter of ['`', '"""']) {
        const doc = document(`s = wgsl ${delimiter}fn f() {} // trailing comment${delimiter}; after = abs\nnext = wgsl ${delimiter}fn g() { textureS }${delimiter}`);
        const regions = getEmbeddedWgslRegions(doc.getText()), [first] = regions;
        assert.equal(regions.length, 2);
        assert.equal(isWgslPosition(doc, cursor(doc, 'after')), false);
        assert.deepEqual(labels(support, doc, 'after = abs'), []);
        assert.equal(support.hover.provideHover(doc, cursor(doc, 'after = abs', 9)), null);
        assert.deepEqual(support.diagnostics(doc), []);
        assert.ok(labels(support, doc, '{ textureS').includes('textureSample'));
        const tokens = support.semanticTokens(doc);
        assert.ok(tokens.every(token => regions.some(region => token.start >= region.contentStart && token.start + token.length <= region.contentEnd)));
        const firstLine = support.decorationRanges(doc).filter(range => range.start.line === 0);
        assert.ok(firstLine.every(range => doc.offsetAt(range.end) <= first.contentEnd));
    }
});

test('backslash parity determines whether a host delimiter closes a shader', () => {
    for (const delimiter of ['`', '"""']) {
        for (let count = 0; count < 6; count++) {
            const prefix = `s = wgsl ${delimiter}// comment ${'\\'.repeat(count)}`;
            const text = `${prefix}${delimiter} tail ${delimiter}`;
            const [region] = getEmbeddedWgslRegions(text);
            assert.equal(region.contentEnd, count % 2 ? text.length - delimiter.length : prefix.length);
        }
    }
});

test('ordinary nested JS templates and interpolation expressions never create shader regions', () => {
    const templates = [
        'const message = `outer ${`wgsl `} tail`;',
        'const message = `outer ${`nested ${`wgsl `}`} tail`;',
        'const message = `outer ${fn({ value: `wgsl `, text: "}" })} tail`;',
        'const message = `outer ${/* } ` wgsl */ `wgsl `} tail`;',
        'const message = `outer ${// } ` wgsl\n `wgsl `} tail`;',
        'const message = `outer ${"escaped \\\" }" + `wgsl `} tail`;',
        'const message = `outer ${`renderGPU fake { file: \\`bad\\` }`} tail`;',
        'const message = `escaped \\${wgsl \\`notShader\\`} ${`wgsl `} tail`;',
    ];
    for (const template of templates) {
        assert.deepEqual(getEmbeddedWgslRegions(template), []);
        const text = `${template}\nreal = wgsl \`fn real() {}\``;
        assert.deepEqual(getEmbeddedWgslRegions(text).map(region => text.slice(region.contentStart, region.contentEnd)), ['fn real() {}']);
    }
});

test('unterminated ordinary nested templates stay host strings through EOF', () => {
    for (const text of ['const message = `outer ${`wgsl `}', 'const message = `outer ${`nested ${"wgsl `"}', 'const message = `outer ${/* wgsl `']) {
        assert.deepEqual(getEmbeddedWgslRegions(text), []);
    }
});

test('raw wgsl: and file: forms, multiple render blocks, comments around colon', () => {
    const text = 'renderGPU a { wgsl: """fn a() {}""" file /*x*/ : /*y*/ `fn b() {}` }\nrenderGPU { file: `fn c() {}` }';
    const regions = getEmbeddedWgslRegions(text);
    assert.equal(regions.length, 3);
    assert.deepEqual(regions.map(region => region.source), ['wgsl', 'renderGPU.file', 'renderGPU.file']);
});

test('unterminated regions and comments extend to EOF without inventing more regions', () => {
    for (const tail of ['fn main() {', '/* unfinished', '// trailing comment', "'unfinished", '\\`'] ) {
        const text = `s = wgsl \`${tail}`;
        const regions = getEmbeddedWgslRegions(text);
        assert.equal(regions.length, 1);
        assert.equal(regions[0].contentEnd, text.length);
        assert.equal(regions[0].end, text.length);
    }
    assert.deepEqual(getEmbeddedWgslRegions('wgsl'), []);
});

test('legacy DSL masking preserves offsets/newlines without styling shader braces as DSL tags', () => {
    const text = 'host = 1\r\ns = wgsl `\r\nfn main() { let x = 1; } // \u{1F600}\r\n`\r\nafter = 2';
    const masked = maskEmbeddedWgsl(text), [region] = getEmbeddedWgslRegions(text);
    assert.equal(masked.length, text.length);
    assert.equal(masked.slice(0, region.contentStart), text.slice(0, region.contentStart));
    assert.equal(masked.slice(region.contentEnd), text.slice(region.contentEnd));
    assert.equal(masked.slice(region.contentStart, region.contentEnd).trim(), '');
    assert.deepEqual([...masked.matchAll(/\r?\n/g)].map(match => match.index), [...text.matchAll(/\r?\n/g)].map(match => match.index));
});

test('completion is embedded-only and contextual for attributes, builtins, types, functions', () => {
    const { vscode } = mockVscode(), support = createWgslSupport(vscode);
    const doc = document('host = 1\ns = wgsl `\n@work\n@builtin(global_)\nvar t: vec\nfn main() { textureS }\n// textureS\n`');
    assert.deepEqual(labels(support, doc, 'host'), []);
    assert.deepEqual(labels(support, doc, '@work'), ['workgroup_size']);
    assert.deepEqual(labels(support, doc, 'global_'), ['global_invocation_id']);
    assert.ok(labels(support, doc, ': vec').includes('vec3f'));
    assert.ok(labels(support, doc, '{ textureS').includes('textureSampleLevel'));
    assert.deepEqual(labels(support, doc, '// textureS'), []);
    const item = support.completion.provideCompletionItems(doc, cursor(doc, '@work'))[0];
    assert.equal(doc.getText().slice(doc.offsetAt(item.range.start), doc.offsetAt(item.range.end)), 'work');
    assert.ok(isWgslPosition(doc, cursor(doc, 'textureS')));
    assert.equal(isWgslPosition(doc, cursor(doc, 'host')), false);
});

test('locals and parameters obey function and nested lexical scopes without fabricated inference', () => {
    const { vscode } = mockVscode(), support = createWgslSupport(vscode);
    const doc = document('struct Result { x: f32 }\nfn other(hidden: u32) { let secret = 2; }\nfn main(id: vec3<u32>) {\n let visible: f32 = 1.0;\n { let inner = 1; }\n vis\n id\n sec\n inn\n}\n', 'wgsl');
    assert.deepEqual(labels(support, doc, '\n vis'), ['visible']);
    assert.deepEqual(labels(support, doc, '\n id'), ['id']);
    assert.deepEqual(labels(support, doc, '\n sec'), []);
    assert.deepEqual(labels(support, doc, '\n inn'), []);
    const hover = support.hover.provideHover(doc, cursor(doc, '\n vis', 4));
    assert.equal(hover, null); // Partial identifiers do not pretend to resolve.
    assert.match(support.hover.provideHover(doc, cursor(doc, 'visible', 2)).contents.value, /let visible: f32/);
});

test('resource context resolves named shader references and direct literals, not unrelated blocks', () => {
    const { vscode } = mockVscode(), support = createWgslSupport(vscode);
    const doc = document('bars = wgsl `\n@group(0) @binding(0) var<storage, read> values: array<f32>;\nfn main() { val }\n`\nrenderGPU one {\nfile: bars\nreads: { values: finalValues }\nuniforms: { view: viewParameters }\n}\nrenderGPU two {\nfile: `\nfn second() { oth }\n`\nreads: { other: source }\n}\nrenderGPU unrelated { reads: { hidden: hiddenBuffer } }');
    assert.deepEqual(labels(support, doc, '{ val'), ['values']);
    assert.deepEqual(labels(support, doc, '{ oth'), ['other']);
    const hover = support.hover.provideHover(doc, cursor(doc, 'values:', 2));
    assert.match(hover.contents.value, /DSL reads.values <- finalValues/);
    assert.match(hover.contents.value, /var<storage, read> values: array<f32>/);
    const hints = support.inlays.provideInlayHints(doc);
    assert.ok(hints.some(hint => hint.label.includes('finalValues')));
    assert.ok(hints.every(hint => !hint.label.includes('hiddenBuffer')));
});

test('resource shorthand, quoted keys, and comment/string text are treated lexically', () => {
    const { vscode } = mockVscode(), support = createWgslSupport(vscode);
    const doc = document('renderGPU x {\nfile: `fn f() { para }`\n// reads: { fake: other }\nuniforms: { "parameters": config, shared }\nreads: { values: getBuffer({ inner: 2 }) }\n}');
    assert.deepEqual(labels(support, doc, '{ para'), ['parameters']);
    doc.setText(doc.getText().replace('{ para', '{ shar'));
    assert.deepEqual(labels(support, doc, '{ shar'), ['shared']);
    doc.setText(doc.getText().replace('{ shar', '{ fake'));
    assert.deepEqual(labels(support, doc, '{ fake'), []);
});

test('named WGSL property references obtain DSL binding context too', () => {
    const { vscode } = mockVscode(), support = createWgslSupport(vscode);
    const doc = document('bars = wgsl `fn f() { val }`\nrenderGPU bars { wgsl: bars reads: { values: buffer } }');
    assert.deepEqual(labels(support, doc, '{ val'), ['values']);
});

test('structural diagnostics map exact offsets, ignore comments and template angle operators, and disclose limits', () => {
    const { vscode } = mockVscode(), support = createWgslSupport(vscode);
    const good = document('x = wgsl `\n/* [ { /* ( */ */\nvar<storage, read> x: array<vec4<f32>>;\nfn f() { let a = 1 < 2; }\n`');
    assert.deepEqual(support.diagnostics(good), []);
    const bad = document('before\r\nx = wgsl `\r\nfn f() {]\r\n`');
    const diagnostics = support.diagnostics(bad);
    assert.equal(diagnostics.length, 2);
    assert.equal(bad.getText()[bad.offsetAt(diagnostics[0].range.start)], ']');
    assert.ok(diagnostics.every(issue => /lexical\/structural/.test(issue.source) && /not compiler validation/.test(issue.message)));
    assert.deepEqual(support.diagnostics(document('fn f() { missingName(); }', 'wgsl')), []);
});

test('diagnostics report unterminated comments/literals and illegal WGSL strings', () => {
    const { vscode } = mockVscode(), support = createWgslSupport(vscode);
    const unterminated = document('x = wgsl `/* unterminated');
    assert.equal(support.diagnostics(unterminated).length, 2);
    const strings = document('x = wgsl `fn f() { let x = "a"; }`');
    assert.match(support.diagnostics(strings)[0].message, /String literals/);
    const interpolation = document('x = wgsl `fn f() { let x = ${host}; }`');
    assert.ok(support.diagnostics(interpolation).some(issue => /interpolation is not supported/.test(issue.message)));
});

test('workgroup hints are literal-only, range-filtered and never claim inferred limits', () => {
    const { vscode } = mockVscode(), support = createWgslSupport(vscode);
    const doc = document('@compute @workgroup_size(8, 4) fn f() {}\n@compute @workgroup_size(N) fn g() {}\n// @workgroup_size(99)\n', 'wgsl');
    const hints = support.inlays.provideInlayHints(doc);
    assert.equal(hints.length, 1);
    assert.match(hints[0].label, /8 x 4 x 1 invocations\/workgroup/);
    assert.match(hints[0].tooltip, /not dispatch size/);
    assert.deepEqual(support.inlays.provideInlayHints(doc, new vscode.Range({ line: 1, character: 0 }, { line: 2, character: 0 })), []);
});

test('shadowing locals never receive resource inlays or resource hover associations', () => {
    const { vscode } = mockVscode(), support = createWgslSupport(vscode);
    const doc = document('renderGPU bars {\nfile: `fn f() { var values: f32 = 1.0; values = 2.0; }`\nreads: { values: buffer }\n}');
    assert.deepEqual(support.inlays.provideInlayHints(doc), []);
    const hover = support.hover.provideHover(doc, cursor(doc, 'values =', 2));
    assert.doesNotMatch(hover.contents.value, /DSL reads/);
    assert.match(hover.contents.value, /var values: f32/);
});

test('background ranges clip to shader lines, preserve CRLF and exclude host suffix/prefix', () => {
    const { vscode } = mockVscode(), support = createWgslSupport(vscode);
    const doc = document('prefix = wgsl `fn f() {\r\n  return;\r\n}\r\n` hostSuffix\r\nhost = 1');
    const ranges = support.decorationRanges(doc);
    assert.deepEqual(ranges.map(range => doc.getText().slice(doc.offsetAt(range.start), doc.offsetAt(range.end))), ['fn f() {', '  return;', '}']);
    assert.ok(ranges.every(range => range.start.line === range.end.line));
    assert.deepEqual(support.decorationRanges(document('fn f() {}', 'wgsl')), []);
    const full = document('s = wgsl `\n\nfn f() {}\n` trailing');
    const lines = support.decorationRanges(full, true);
    assert.deepEqual(lines.map(range => range.start.line), [1, 2]);
    assert.ok(lines.every(range => range.start.character === 0));
    assert.equal(support.decorationRanges(document('s = wgsl `fn f() {}` trailing'), true).length, 0);
});

test('semantic tokens color only real shader content including nested comments', () => {
    const { vscode } = mockVscode(), support = createWgslSupport(vscode);
    const doc = document('host = 1\ns = wgsl `@compute\nfn main() { let x: f32 = abs(-1.0); /* a /* b */ c */ }`\nafter = 1');
    const tokens = support.semanticTokens(doc), text = doc.getText(), [region] = getEmbeddedWgslRegions(text);
    assert.ok(tokens.length > 10);
    assert.ok(tokens.every(token => token.start >= region.contentStart && token.start + token.length <= region.contentEnd));
    assert.ok(tokens.some(token => token.type === 'decorator' && text.slice(token.start, token.start + token.length) === 'compute'));
    assert.ok(tokens.some(token => token.type === 'type' && text.slice(token.start, token.start + token.length) === 'f32'));
    assert.ok(tokens.some(token => token.type === 'comment'));
});

test('standalone WGSL supports completions/hover at EOF, cancellation, and live cache invalidation', () => {
    const { vscode } = mockVscode(), support = createWgslSupport(vscode);
    const doc = document('textureS', 'wgsl');
    assert.ok(labels(support, doc, 'textureS').includes('textureSample'));
    doc.setText('arrayLength');
    assert.match(support.hover.provideHover(doc, cursor(doc, 'arrayLength', 3)).contents.value, /runtime-sized storage array/);
    doc.setText('// abs');
    assert.deepEqual(labels(support, doc, 'abs'), []);
    doc.setText('abs');
    const cancelled = { isCancellationRequested: true };
    assert.deepEqual(support.completion.provideCompletionItems(doc, cursor(doc, 'abs'), cancelled), []);
    assert.equal(support.hover.provideHover(doc, cursor(doc, 'abs', 1), cancelled), null);
    doc.languageId = 'javascript';
    assert.deepEqual(support.completion.provideCompletionItems(doc, cursor(doc, 'abs')), []);
});

test('registration refreshes visible and opened docs, clears diagnostics on close, no workspace scan', () => {
    const mock = mockVscode(), { vscode, listeners, registrations, diagnostics } = mock;
    const doc = document('s = wgsl `fn bad() {]`');
    const applications = [], editor = { document: doc, setDecorations(decoration, ranges) { applications.push({ decoration, ranges }); } };
    vscode.window.visibleTextEditors.push(editor);
    vscode.workspace.textDocuments.push(doc);
    const context = { subscriptions: [] };
    registerEmbeddedWgsl(context, vscode);
    assert.equal(diagnostics.get(doc.uri).length, 2);
    assert.equal(registrations.semantic.provider.provideDocumentSemanticTokens(doc).length > 0, true);
    assert.ok(registrations.completion.selector.some(entry => entry.language === 'wgsl'));
    assert.equal(mock.styles[0].isWholeLine, undefined);
    assert.equal(mock.styles[1].isWholeLine, true);
    doc.setText('host only');
    listeners.change({ document: doc });
    assert.deepEqual(diagnostics.get(doc.uri), []);
    assert.deepEqual(applications.at(-1).ranges, []);
    listeners.close(doc);
    assert.equal(diagnostics.has(doc.uri), false);
    listeners.open(doc); listeners.active(editor); listeners.visible([editor]);
    assert.ok(context.subscriptions.every(item => typeof item.dispose === 'function'));
});

test('manifest contributes standalone grammar and enables semantic coloring in host modes', () => {
    const manifest = require('./package.json'), grammar = require('./syntaxes/wgsl.tmLanguage.json');
    assert.ok(manifest.activationEvents.includes('onLanguage:wgsl'));
    assert.ok(manifest.contributes.languages.some(language => language.id === 'wgsl' && language.extensions.includes('.wgsl')));
    assert.ok(manifest.contributes.grammars.some(entry => entry.scopeName === grammar.scopeName));
    assert.equal(manifest.contributes.configurationDefaults['[parse-text-ts]']['editor.semanticHighlighting.enabled'], true);
    assert.equal(grammar.repository['block-comment'].patterns[0].include, '#block-comment');
});
