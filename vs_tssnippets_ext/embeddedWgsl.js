// Editor-only assistance. This is not a WGSL compiler or a WebGPU validator.
const SPEC = 'https://www.w3.org/TR/WGSL/';
const identifier = /^[\p{ID_Start}_][\p{ID_Continue}]*$/u;
const wordAt = /[\p{ID_Start}_][\p{ID_Continue}]*/uy;

function templateEnd(text, start) {
    // A zero frame is template text; positive frames track ${...} brace depth.
    const frames = [0];
    let offset = start + 1;
    while (offset < text.length) {
        const frame = frames.length - 1, character = text[offset];
        if (character === '\\') { offset += 2; continue; }
        if (frames[frame] === 0) {
            if (character === '`') {
                frames.pop(); offset++;
                if (!frames.length) return { end: offset, closed: true };
            } else if (text.startsWith('${', offset)) { frames[frame] = 1; offset += 2; }
            else offset++;
        } else if (character === '`') { frames.push(0); offset++; }
        else if ('\'"'.includes(character) || text.startsWith('//', offset) || text.startsWith('/*', offset)) {
            offset = tokenAt(text, offset).end;
        } else {
            if (character === '{') frames[frame]++;
            if (character === '}') frames[frame]--;
            offset++;
        }
    }
    return { end: text.length, closed: false };
}

function tokenAt(text, start, host = false) {
    let end = start + 1;
    const rest = text.slice(start);
    if (/\s/u.test(text[start])) {
        while (end < text.length && /\s/u.test(text[end])) end++;
        return { start, end, kind: 'space', value: text.slice(start, end) };
    }
    if (rest.startsWith('//')) {
        end = text.indexOf('\n', start);
        return { start, end: end < 0 ? text.length : end, kind: 'comment', closed: true, line: true };
    }
    if (rest.startsWith('/*')) {
        let depth = 1;
        end++;
        while (end < text.length && depth) {
            if (text.startsWith('/*', end)) { depth++; end += 2; }
            else if (text.startsWith('*/', end)) { depth--; end += 2; }
            else end++;
        }
        return { start, end, kind: 'comment', closed: depth === 0 };
    }
    if (host && text[start] === '`') {
        const { end, closed } = templateEnd(text, start);
        return { start, end, kind: 'string', closed, value: text.slice(start, end) };
    }
    if ('\'"`'.includes(text[start])) {
        const delimiter = rest.startsWith('"""') ? '"""' : text[start];
        end = start + delimiter.length;
        while (end < text.length) {
            if (text[end] === '\\') { end = Math.min(end + 2, text.length); continue; }
            if (text.startsWith(delimiter, end)) {
                return { start, end: end + delimiter.length, kind: 'string', closed: true, value: text.slice(start, end + delimiter.length) };
            }
            end++;
        }
        return { start, end, kind: 'string', closed: false, value: text.slice(start, end) };
    }
    wordAt.lastIndex = start;
    const word = wordAt.exec(text);
    if (word) end = wordAt.lastIndex;
    else {
        const number = /^(?:0[xX][\da-fA-F]+(?:\.[\da-fA-F]*)?(?:[pP][+-]?\d+)?|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)[fiuh]?/.exec(rest);
        if (number) end = start + number[0].length;
    }
    return { start, end, kind: word ? 'word' : 'code', value: text.slice(start, end) };
}

function lex(text, start = 0, end = text.length) {
    const tokens = [];
    while (start < end) {
        const token = tokenAt(text, start);
        tokens.push(token);
        start = token.end;
    }
    return tokens;
}

function literalEnd(text, start, delimiter) {
    // These are host literal boundaries, even inside WGSL comments or invalid strings.
    let offset = start;
    while (offset < text.length) {
        if (text.startsWith(delimiter, offset)) return offset;
        if (text[offset] === '\\') { offset += 2; continue; }
        offset++;
    }
    return text.length;
}

function scanHost(text) {
    const regions = [], tokens = [], stack = [], blocks = [];
    let offset = 0;
    while (offset < text.length) {
        const token = tokenAt(text, offset, true);
        offset = token.end;
        if (token.kind === 'space' || token.kind === 'comment') continue;
        const previous = tokens.at(-1), before = tokens.at(-2);
        const explicit = token.value === 'wgsl' && previous?.value !== '.';
        const direct = token.value === 'file' && stack.at(-1)?.gpu;
        if (explicit || direct) {
            let cursor = token.end;
            let next;
            do { next = cursor < text.length ? tokenAt(text, cursor, true) : null; cursor = next?.end ?? cursor; }
            while (next && ['space', 'comment'].includes(next.kind));
            if ((direct || explicit) && next?.value === ':') {
                do { next = cursor < text.length ? tokenAt(text, cursor, true) : null; cursor = next?.end ?? cursor; }
                while (next && ['space', 'comment'].includes(next.kind));
            } else if (direct && !explicit) next = null;
            const delimiter = next && (text.startsWith('"""', next.start) ? '"""' : text[next.start] === '`' ? '`' : null);
            if (delimiter) {
                const contentStart = next.start + delimiter.length;
                const contentEnd = literalEnd(text, contentStart, delimiter);
                const end = contentEnd < text.length ? contentEnd + delimiter.length : contentEnd;
                regions.push({ contentStart, contentEnd, start: token.start, end, delimiter,
                    source: explicit ? 'wgsl' : 'renderGPU.file' });
                // Keep a placeholder so host block parsing never sees shader braces.
                tokens.push(token, { start: next.start, end, kind: 'literal', value: '<wgsl>' });
                offset = end;
                continue;
            }
        }
        if (token.value === '{') {
            const gpu = previous?.value === 'renderGPU' || (previous?.kind === 'word' && before?.value === 'renderGPU');
            const block = { start: token.start, end: text.length, gpu, tokensStart: tokens.length };
            stack.push(block);
            if (gpu) blocks.push(block);
        } else if (token.value === '}') {
            const block = stack.pop();
            if (block) block.end = token.end;
        }
        tokens.push(token);
    }
    return { regions, tokens, blocks };
}

/** UTF-16 offsets; all ends exclusive. start includes wgsl/file, end includes the closing delimiter.
 * Unterminated literals extend to EOF. source is 'wgsl' or 'renderGPU.file'. */
function getEmbeddedWgslRegions(text) { return scanHost(text).regions; }

function maskEmbeddedWgsl(text) {
    let result = '', offset = 0;
    for (const region of getEmbeddedWgslRegions(text)) {
        result += text.slice(offset, region.contentStart) + text.slice(region.contentStart, region.contentEnd).replace(/[^\r\n]/g, ' ');
        offset = region.contentEnd;
    }
    return offset ? result + text.slice(offset) : text;
}

const TYPES = ['bool', 'i32', 'u32', 'f32', 'f16', 'array', 'atomic', 'ptr', 'sampler', 'sampler_comparison',
    'texture_1d', 'texture_2d', 'texture_2d_array', 'texture_3d', 'texture_cube', 'texture_cube_array',
    'texture_multisampled_2d', 'texture_depth_2d', 'texture_depth_2d_array', 'texture_depth_cube',
    'texture_depth_cube_array', 'texture_depth_multisampled_2d', 'texture_external',
    'texture_storage_1d', 'texture_storage_2d', 'texture_storage_2d_array', 'texture_storage_3d'];
for (const n of [2, 3, 4]) {
    TYPES.push(`vec${n}`, ...['f', 'i', 'u', 'h'].map(suffix => `vec${n}${suffix}`));
    for (const m of [2, 3, 4]) TYPES.push(`mat${n}x${m}`, `mat${n}x${m}f`, `mat${n}x${m}h`);
}
const ATTRIBUTES = {
    binding: 'Resource binding index within @group; must match the WebGPU bind group layout.',
    group: 'WebGPU bind group index for a module-scope resource.',
    builtin: 'Shader stage input/output provided by WebGPU, e.g. global_invocation_id or position.',
    location: 'User-defined vertex/fragment stage input/output location.',
    workgroup_size: 'Compute workgroup dimensions (x, y = 1, z = 1). Dispatch counts workgroups, not invocations.',
    compute: 'Compute shader entry point; requires @workgroup_size.',
    vertex: 'Vertex shader entry point; outputs @builtin(position).',
    fragment: 'Fragment shader entry point.',
    align: 'Override member alignment in bytes.', size: 'Override member size in bytes.',
    interpolate: 'Interpolation of vertex/fragment stage IO.', invariant: 'Invariant position output.',
    must_use: 'The return value of this function must be used.', id: 'Pipeline-overridable constant ID.',
    diagnostic: 'Control a WGSL diagnostic rule.', blend_src: 'Dual-source blending output index.',
};
const BUILTINS = {
    global_invocation_id: 'vec3<u32>: global invocation coordinates in the compute dispatch.',
    local_invocation_id: 'vec3<u32>: invocation coordinates within its workgroup.',
    local_invocation_index: 'u32: flattened invocation index within its workgroup.',
    workgroup_id: 'vec3<u32>: workgroup coordinates in the compute dispatch.',
    num_workgroups: 'vec3<u32>: workgroup counts passed to dispatchWorkgroups.',
    vertex_index: 'u32: vertex index of the vertex shader invocation.',
    instance_index: 'u32: instance index of the vertex shader invocation.',
    position: 'vec4<f32>: clip-space vertex output or framebuffer-space fragment input.',
    front_facing: 'bool: true for a front-facing fragment.', frag_depth: 'f32: fragment depth output.',
    sample_index: 'u32: sample index for this fragment.', sample_mask: 'u32: multisample coverage mask.',
};
const FUNCTIONS = {
    arrayLength: 'arrayLength(p): u32 - element count of a runtime-sized storage array; pass a pointer (&values).',
    select: 'select(falseValue, trueValue, condition) - scalar or component-wise selection.',
    textureLoad: 'textureLoad(texture, coordinates, ...): unfiltered texel read; arguments depend on texture type.',
    textureStore: 'textureStore(texture, coordinates, value): write a storage texture.',
    textureSample: 'textureSample(texture, sampler, coordinates, ...): filtered sampling with implicit derivatives (fragment stage).',
    textureSampleLevel: 'textureSampleLevel(texture, sampler, coordinates, level, ...): explicit mip level.',
    textureDimensions: 'textureDimensions(texture, ...): texture dimensions; return shape depends on texture type.',
    workgroupBarrier: 'workgroupBarrier(): synchronize workgroup memory; requires uniform control flow.',
    storageBarrier: 'storageBarrier(): synchronize storage memory within a workgroup; requires uniform control flow.',
    textureBarrier: 'textureBarrier(): synchronize storage texture accesses within a workgroup.',
    atomicAdd: 'atomicAdd(pointer, value): atomically add and return the old value.',
    atomicLoad: 'atomicLoad(pointer): atomically read an atomic<i32> or atomic<u32>.',
    atomicStore: 'atomicStore(pointer, value): atomically write a value.',
    bitcast: 'bitcast<T>(value): reinterpret bits, not a numeric conversion.',
    dot: 'dot(a, b): scalar dot product of two vectors.', cross: 'cross(a, b): cross product of two 3D vectors.',
    normalize: 'normalize(v): unit-length vector in the same direction.',
    clamp: 'clamp(value, low, high): scalar or component-wise bounds.',
    mix: 'mix(a, b, weight): linear interpolation.',
    smoothstep: 'smoothstep(low, high, value): smooth Hermite interpolation.',
    dpdx: 'dpdx(value): screen-space x derivative (fragment stage).',
    dpdy: 'dpdy(value): screen-space y derivative (fragment stage).',
};
for (const name of ('abs acos acosh all any asin asinh atan atanh atan2 ceil cos cosh countLeadingZeros countOneBits ' +
    'countTrailingZeros degrees determinant distance exp exp2 extractBits faceForward firstLeadingBit firstTrailingBit floor fma ' +
    'fract frexp insertBits inverseSqrt ldexp length log log2 max min modf pow quantizeToF16 radians reflect refract reverseBits ' +
    'round saturate sign sin sinh sqrt step tan tanh transpose trunc pack4x8snorm pack4x8unorm pack2x16snorm pack2x16unorm ' +
    'pack2x16float unpack4x8snorm unpack4x8unorm unpack2x16snorm unpack2x16unorm unpack2x16float ' +
    'atomicSub atomicMax atomicMin atomicAnd atomicOr atomicXor atomicExchange atomicCompareExchangeWeak ' +
    'textureGather textureGatherCompare textureNumLayers textureNumLevels textureNumSamples textureSampleBias ' +
    'textureSampleCompare textureSampleCompareLevel textureSampleGrad textureSampleBaseClampToEdge ' +
    'dpdxCoarse dpdxFine dpdyCoarse dpdyFine fwidth fwidthCoarse fwidthFine').split(/\s+/)) {
    FUNCTIONS[name] ??= `${name}: WGSL built-in function; overloads depend on argument types. See the WGSL specification.`;
}
const KEYWORDS = 'alias break case const const_assert continue continuing default diagnostic discard else enable false fn for if let loop override requires return struct switch true var while'.split(' ');
const ENUMS = 'function private workgroup uniform storage read write read_write perspective linear flat center centroid sample'.split(' ');

function significant(tokens) { return tokens.filter(token => !['comment', 'space', 'string'].includes(token.kind)); }
function codeOnly(text, tokens) {
    let result = '', end = 0;
    for (const token of tokens) {
        if (!['comment', 'string'].includes(token.kind)) continue;
        result += text.slice(end, token.start) + text.slice(token.start, token.end).replace(/[^\r\n]/g, ' ');
        end = token.end;
    }
    return result + text.slice(end);
}

function shaderSymbols(code, offset) {
    // Scope by lexical braces; never advertise locals from another function or a closed block.
    const scopes = [{ start: 0, end: code.length, parent: null }], stack = [scopes[0]], symbols = [];
    const tokens = significant(lex(code));
    for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        if (token.value === '{') {
            const scope = { start: token.start, end: code.length, parent: stack.at(-1) };
            scopes.push(scope); stack.push(scope);
        } else if (token.value === '}' && stack.length > 1) stack.pop().end = token.end;
        if (/^(var|let|const|override|fn|struct|alias)$/.test(token.value)) {
            let j = i + 1;
            if (tokens[j]?.value === '<') { while (j < tokens.length && tokens[j].value !== '>') j++; j++; }
            const name = tokens[j];
            if (name?.kind !== 'word') continue;
            let end = name.end;
            while (end < code.length && !/[;\n={]/.test(code[end])) end++;
            symbols.push({ name: name.value, kind: token.value === 'fn' ? 'Function' : ['struct', 'alias'].includes(token.value) ? 'Struct' : 'Variable',
                detail: code.slice(token.start, end).trim(), offset: name.start, scope: stack.at(-1) });
            if (token.value === 'fn') {
                let body = j + 1;
                while (body < tokens.length && !['{', ';'].includes(tokens[body].value)) body++;
                let close = body + 1, depth = 1;
                while (close < tokens.length && depth) {
                    if (tokens[close].value === '{') depth++;
                    if (tokens[close].value === '}') depth--;
                    close++;
                }
                const parameterScope = { start: name.end, end: tokens[close - 1]?.end ?? code.length };
                let paren = 0;
                for (let k = j + 1; k < body; k++) {
                    if (tokens[k].value === '(') paren++;
                    if (tokens[k].value === ')') paren--;
                    if (paren === 1 && tokens[k].kind === 'word' && tokens[k + 1]?.value === ':') {
                        let endType = k + 2, angle = 0;
                        while (endType < body) {
                            const value = tokens[endType].value;
                            if (!angle && [',', ')'].includes(value)) break;
                            if (value === '<') angle++;
                            if (value === '>') angle--;
                            endType++;
                        }
                        symbols.push({ name: tokens[k].value, kind: 'Variable', offset: tokens[k].start,
                            detail: code.slice(tokens[k].start, tokens[endType]?.start ?? tokens[k].end).trim(), scope: parameterScope });
                    }
                }
            }
        }
    }
    return symbols.filter(symbol => offset >= symbol.scope.start && offset <= symbol.scope.end &&
        (symbol.scope === scopes[0] || symbol.offset <= offset));
}

function nearbyBindings(host, region) {
    const { tokens, blocks } = host;
    const index = tokens.findIndex(token => token.start === region.start);
    const assigned = tokens[index - 1]?.value === '=' ? tokens[index - 2]?.value : null;
    const owners = blocks.filter(block => region.start > block.start && region.end <= block.end ||
        assigned && tokens.some((token, i) => token.start > block.start && token.end < block.end &&
            ['file', 'wgsl'].includes(token.value) && tokens[i + 1]?.value === ':' && tokens[i + 2]?.value === assigned));
    const bindings = [];
    for (const block of owners) {
        const inside = tokens.filter(token => token.start > block.start && token.end < block.end);
        let depth = 0;
        for (let i = 0; i < inside.length; i++) {
            const token = inside[i];
            if (!depth && ['reads', 'uniforms'].includes(token.value) && inside[i + 1]?.value === ':' && inside[i + 2]?.value === '{') {
                const kind = token.value;
                let j = i + 3, nested = 0, entry = true;
                for (; j < inside.length; j++) {
                    const item = inside[j];
                    if (item.value === '}' && !nested) break;
                    if (!nested && entry && (item.kind === 'word' || item.kind === 'string')) {
                        const name = item.kind === 'string' ? item.value?.slice(1, -1) : item.value;
                        const colon = inside[j + 1]?.value === ':';
                        let end = j + (colon ? 2 : 1), level = 0;
                        while (colon && end < inside.length) {
                            const value = inside[end].value;
                            if (!level && [',', '}'].includes(value)) break;
                            if (['{', '[', '('].includes(value)) level++;
                            if (['}', ']', ')'].includes(value)) level--;
                            end++;
                        }
                        const value = colon ? inside.slice(j + 2, end).map(t => t.value ?? '').join(' ') : name;
                        if (name && identifier.test(name)) bindings.push({ name, kind: 'Variable',
                            detail: `DSL ${kind}.${name} <- ${value} (resource association; WGSL declaration required)` });
                        j = end - 1; entry = false;
                    } else if (item.value === ',' && !nested) entry = true;
                    else if (['{', '[', '('].includes(item.value)) nested++;
                    else if (['}', ']', ')'].includes(item.value)) nested--;
                }
            }
            if (token.value === '{') depth++;
            if (token.value === '}') depth--;
        }
    }
    return bindings.filter((entry, i) => bindings.findIndex(other => other.detail === entry.detail) === i);
}

function analyzeShader(text, region, host) {
    const content = text.slice(region.contentStart, region.contentEnd);
    const tokens = lex(content), code = codeOnly(content, tokens);
    return { region, content, tokens, code, bindings: host ? nearbyBindings(host, region) : [] };
}

function diagnosticsFor(shader, text) {
    const issues = [], stack = [];
    const add = (start, end, message) => issues.push({ start: shader.region.contentStart + start,
        end: shader.region.contentStart + end, message: `WGSL lexical/structural check: ${message} (not compiler validation).` });
    for (const token of shader.tokens) {
        if (token.kind === 'comment') {
            if (!token.closed) add(token.start, token.start + 2, 'Unterminated block comment');
            continue;
        }
        if (token.kind === 'string') { add(token.start, token.end, 'String literals are not WGSL expressions'); continue; }
        if ('([{'.includes(token.value) && token.value.length === 1) stack.push(token);
        else if (')]}'.includes(token.value) && token.value.length === 1) {
            const expected = '([{'.charAt(')]}'.indexOf(token.value));
            if (stack.at(-1)?.value === expected) stack.pop();
            else add(token.start, token.end, `Unmatched '${token.value}'`);
        }
    }
    for (const token of stack) add(token.start, token.end, `Unclosed '${token.value}'`);
    for (const match of shader.code.matchAll(/\$\{/g)) add(match.index, match.index + 2, 'Embedded interpolation is not supported');
    const { region } = shader;
    if (region.delimiter && text.slice(region.contentEnd, region.end) !== region.delimiter) {
        issues.push({ start: region.contentStart - region.delimiter.length, end: region.contentStart,
            message: 'WGSL lexical/structural check: Unterminated embedded literal (not compiler validation).' });
    }
    return issues;
}

function isSupported(document) { return ['wgsl', 'parse-text-ts', 'ts-snippet'].includes(document.languageId); }
function isWgslPosition(document, position) {
    if (document.languageId === 'wgsl') return true;
    if (!isSupported(document) || !document.offsetAt) return false;
    const offset = document.offsetAt(position);
    return getEmbeddedWgslRegions(document.getText()).some(region => offset >= region.contentStart && offset <= region.contentEnd);
}

function createWgslSupport(vscode) {
    const cache = new WeakMap();
    function analysis(document) {
        const text = document.getText();
        const previous = cache.get(document);
        if (previous?.text === text && previous.languageId === document.languageId) return previous;
        const host = document.languageId === 'wgsl' ? null : scanHost(text);
        const regions = host?.regions ?? [{ contentStart: 0, contentEnd: text.length, start: 0, end: text.length, delimiter: '', source: 'wgsl-file' }];
        const value = { text, languageId: document.languageId, shaders: regions.map(region => analyzeShader(text, region, host)) };
        cache.set(document, value);
        return value;
    }
    function at(document, position) {
        if (!isSupported(document) || !document.offsetAt) return null;
        const data = analysis(document), offset = document.offsetAt(position);
        const shader = data.shaders.find(({ region }) => offset >= region.contentStart &&
            offset <= region.contentEnd);
        if (!shader) return null;
        const local = offset - shader.region.contentStart;
        const hidden = shader.tokens.some(token => ['comment', 'string'].includes(token.kind) && local >= token.start &&
            (local < token.end || local === token.end && (!token.closed || token.line)));
        return hidden ? null : { ...shader, local, offset };
    }
    function entries(shader, hover = false) {
        const before = shader.code.slice(0, shader.local);
        if (!hover && /@\w*$/.test(before)) return Object.entries(ATTRIBUTES).map(([name, detail]) => ({ name, detail, kind: 'Property' }));
        if (!hover && /@builtin\s*\(\s*\w*$/.test(before)) return Object.entries(BUILTINS).map(([name, detail]) => ({ name, detail, kind: 'EnumMember' }));
        const values = [
            ...shaderSymbols(shader.code, shader.local).reverse(), ...shader.bindings,
            ...TYPES.map(name => ({ name, kind: 'Struct', detail: `${name}: WGSL type${/h$|^f16$/.test(name) ? ' (requires enable f16)' : ''}.` })),
            ...Object.entries(FUNCTIONS).map(([name, detail]) => ({ name, detail, kind: 'Function' })),
            ...(hover ? Object.entries(ATTRIBUTES).concat(Object.entries(BUILTINS)).map(([name, detail]) => ({ name, detail, kind: 'Property' })) : []),
            ...KEYWORDS.concat(ENUMS).map(name => ({ name, kind: 'Keyword', detail: `${name}: WGSL keyword or enumerant.` })),
        ];
        return values.filter((entry, i) => values.findIndex(other => other.name === entry.name) === i);
    }
    const completion = {
        provideCompletionItems(document, position, cancellation) {
            if (cancellation?.isCancellationRequested) return [];
            const shader = at(document, position);
            if (!shader) return [];
            const prefix = /[\p{ID_Continue}]*$/u.exec(shader.code.slice(0, shader.local))[0];
            if (/\.\s*\w*$/.test(shader.code.slice(0, shader.local))) return [];
            return entries(shader).filter(entry => entry.name.toLowerCase().startsWith(prefix.toLowerCase())).map(entry => {
                const item = new vscode.CompletionItem(entry.name, vscode.CompletionItemKind[entry.kind]);
                item.detail = entry.detail;
                item.documentation = new vscode.MarkdownString(`${entry.detail}\n\n[WGSL specification](${SPEC})`);
                item.range = new vscode.Range(document.positionAt(shader.offset - prefix.length), position);
                return item;
            });
        },
    };
    const hover = {
        provideHover(document, position, cancellation) {
            if (cancellation?.isCancellationRequested) return null;
            const shader = at(document, position);
            if (!shader) return null;
            const token = shader.tokens.find(t => t.kind === 'word' && shader.local >= t.start && shader.local < t.end);
            if (!token) return null;
            const entry = entries(shader, true).find(item => item.name === token.value);
            if (!entry) return null;
            const associations = entry.scope && entry.scope.parent !== null ? [] :
                shader.bindings.filter(item => item.name === entry.name).map(item => item.detail);
            const markdown = new vscode.MarkdownString(`\`\`\`wgsl\n${entry.detail}\n\`\`\`\n\n${associations.join('\n\n')}\n\n[WGSL specification](${SPEC})`);
            return new vscode.Hover(markdown, new vscode.Range(document.positionAt(shader.region.contentStart + token.start),
                document.positionAt(shader.region.contentStart + token.end)));
        },
    };
    const inlays = {
        provideInlayHints(document, range, cancellation) {
            if (!isSupported(document) || cancellation?.isCancellationRequested) return [];
            const result = [];
            for (const shader of analysis(document).shaders) {
                const add = (offset, label, tooltip) => {
                    const position = document.positionAt(shader.region.contentStart + offset);
                    const absolute = shader.region.contentStart + offset;
                    if (range && (absolute < document.offsetAt(range.start) || absolute > document.offsetAt(range.end))) return;
                    const hint = new vscode.InlayHint(position, label, vscode.InlayHintKind.Parameter);
                    hint.paddingLeft = true; hint.tooltip = tooltip; result.push(hint);
                };
                for (const match of shader.code.matchAll(/@workgroup_size\s*\(\s*(\d+)u?\s*(?:,\s*(\d+)u?\s*)?(?:,\s*(\d+)u?\s*)?,?\s*\)/g)) {
                    const dimensions = [match[1], match[2] ?? '1', match[3] ?? '1'].map(Number);
                    if (dimensions.every(n => Number.isSafeInteger(n) && n > 0) && Number.isSafeInteger(dimensions.reduce((a, b) => a * b))) {
                        add(match.index + match[0].length, ` ${dimensions.join(' x ')} invocations/workgroup`,
                            'Literal workgroup dimensions; not dispatch size or device-limit validation.');
                    }
                }
                const moduleVars = new Set();
                let braceDepth = 0;
                for (const token of shader.tokens) {
                    if (token.value === '{') braceDepth++;
                    if (token.value === '}') braceDepth--;
                    if (token.value === 'var' && braceDepth === 0) moduleVars.add(token.start);
                }
                for (const match of shader.code.matchAll(/\bvar\s*(?:<[^;{}>]+>\s*)?([\p{ID_Start}_][\p{ID_Continue}]*)\s*:/gu)) {
                    if (!moduleVars.has(match.index)) continue;
                    const resources = shader.bindings.filter(item => item.name === match[1]);
                    if (resources.length) add(match.index + match[0].lastIndexOf(match[1]) + match[1].length,
                        ` DSL: ${resources.map(item => item.detail.split(' <- ')[1].split(' (resource')[0]).join(' | ')}`,
                        `${resources.map(item => item.detail).join('\n')}\nBinding indices and types are not inferred.`);
                }
            }
            return result;
        },
    };
    function diagnostics(document) {
        if (!isSupported(document)) return [];
        return analysis(document).shaders.flatMap(shader => diagnosticsFor(shader, analysis(document).text)).map(issue => {
            const diagnostic = new vscode.Diagnostic(new vscode.Range(document.positionAt(issue.start), document.positionAt(issue.end)),
                issue.message, vscode.DiagnosticSeverity.Warning);
            diagnostic.source = 'WGSL lexical/structural'; return diagnostic;
        });
    }
    function decorationRanges(document, fullLinesOnly = false) {
        if (!isSupported(document) || document.languageId === 'wgsl') return [];
        const { text, shaders } = analysis(document), ranges = [];
        for (const { region } of shaders) {
            // Clip each line to the content, never tint adjacent host text or delimiter lines.
            let start = region.contentStart;
            while (start < region.contentEnd) {
                const newline = text.indexOf('\n', start);
                let end = Math.min(newline < 0 ? region.contentEnd : newline, region.contentEnd);
                if (text[end - 1] === '\r') end--;
                const position = document.positionAt(start);
                const fullLine = position.character === 0 && newline >= 0 && newline < region.contentEnd;
                if (fullLinesOnly ? fullLine : end > start) ranges.push(new vscode.Range(position, document.positionAt(end)));
                start = newline < 0 ? region.contentEnd : newline + 1;
            }
        }
        return ranges;
    }
    const tokenTypes = ['keyword', 'type', 'function', 'variable', 'comment', 'number', 'operator', 'decorator', 'string'];
    function semanticTokens(document, cancellation) {
        if (!isSupported(document) || cancellation?.isCancellationRequested) return [];
        const result = [];
        for (const shader of analysis(document).shaders) {
            const tokens = shader.tokens;
            let previous;
            for (const token of tokens) {
                if (token.kind === 'space') continue;
                const value = token.value;
                const type = token.kind === 'comment' ? 'comment' : token.kind === 'string' ? 'string' :
                    previous?.value === '@' ? 'decorator' : KEYWORDS.includes(value) || ENUMS.includes(value) ? 'keyword' :
                    TYPES.includes(value) || ['struct', 'alias'].includes(previous?.value) ? 'type' :
                    Object.hasOwn(FUNCTIONS, value) || previous?.value === 'fn' ? 'function' : token.kind === 'word' ? 'variable' :
                    /^(?:\d|\.\d)/.test(value) ? 'number' : 'operator';
                let offset = token.start;
                for (const line of shader.content.slice(token.start, token.end).split('\n')) {
                    const length = line.replace(/\r$/, '').length;
                    if (length) result.push({ start: shader.region.contentStart + offset, length, type });
                    offset += line.length + 1;
                }
                if (token.kind !== 'comment') previous = token;
            }
        }
        return result;
    }
    return { completion, hover, inlays, diagnostics, decorationRanges, semanticTokens, tokenTypes };
}

function registerEmbeddedWgsl(context, vscode) {
    const support = createWgslSupport(vscode);
    const selector = ['parse-text-ts', 'ts-snippet', 'wgsl'].map(language => ({ language, scheme: '*' }));
    const decoration = vscode.window.createTextEditorDecorationType({ backgroundColor: 'rgba(0, 0, 0, 0.22)',
        rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed });
    const lineDecoration = vscode.window.createTextEditorDecorationType({ backgroundColor: 'rgba(0, 0, 0, 0.22)',
        isWholeLine: true, rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed });
    const collection = vscode.languages.createDiagnosticCollection?.('embedded-wgsl');
    function update(document) {
        // Older extension test doubles intentionally omit positional/diagnostic APIs.
        if (!document?.positionAt || !document.offsetAt) return;
        if (collection?.set && vscode.Diagnostic) collection.set(document.uri, support.diagnostics(document));
        for (const editor of vscode.window.visibleTextEditors) {
            if (editor.document === document && editor.setDecorations) {
                const fullLines = support.decorationRanges(document, true);
                const lines = new Set(fullLines.map(range => range.start.line));
                editor.setDecorations(decoration, support.decorationRanges(document).filter(range => !lines.has(range.start.line)));
                editor.setDecorations(lineDecoration, fullLines);
            }
        }
    }
    context.subscriptions.push(decoration, lineDecoration,
        vscode.languages.registerCompletionItemProvider(selector, support.completion, '@'),
        vscode.languages.registerHoverProvider(selector, support.hover),
        vscode.languages.registerInlayHintsProvider(selector, support.inlays));
    if (vscode.SemanticTokensLegend && vscode.SemanticTokensBuilder && vscode.languages.registerDocumentSemanticTokensProvider) {
        const legend = new vscode.SemanticTokensLegend(support.tokenTypes, []);
        context.subscriptions.push(vscode.languages.registerDocumentSemanticTokensProvider(selector, {
            provideDocumentSemanticTokens(document, cancellation) {
                const builder = new vscode.SemanticTokensBuilder(legend);
                for (const token of support.semanticTokens(document, cancellation)) {
                    const position = document.positionAt(token.start);
                    builder.push(position.line, position.character, token.length, support.tokenTypes.indexOf(token.type), 0);
                }
                return builder.build();
            },
        }, legend));
    }
    if (collection) context.subscriptions.push(collection);
    // Own listeners only where available; providers never enumerate the workspace or read files.
    if (vscode.workspace.onDidOpenTextDocument) context.subscriptions.push(vscode.workspace.onDidOpenTextDocument(update));
    context.subscriptions.push(vscode.workspace.onDidChangeTextDocument(event => update(event.document)),
        vscode.workspace.onDidCloseTextDocument(document => collection?.delete?.(document.uri)),
        vscode.window.onDidChangeActiveTextEditor(editor => { if (editor) update(editor.document); }));
    if (vscode.window.onDidChangeVisibleTextEditors) context.subscriptions.push(vscode.window.onDidChangeVisibleTextEditors(editors => {
        for (const editor of editors ?? vscode.window.visibleTextEditors) update(editor.document);
    }));
    for (const document of vscode.workspace.textDocuments ?? []) update(document);
    for (const editor of vscode.window.visibleTextEditors) update(editor.document);
    return support;
}

module.exports = { getEmbeddedWgslRegions, createWgslSupport, registerEmbeddedWgsl, isWgslPosition, maskEmbeddedWgsl };
