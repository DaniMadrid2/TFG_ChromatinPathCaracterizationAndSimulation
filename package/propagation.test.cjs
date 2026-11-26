const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { propagate } = require('../dist/prefab-tools.cjs');
const core = require('../dist/prefabs.cjs');
const filename = path.resolve('WebGPUComputeTest/parseTextEditorSmoke.shaderdsl.ts');
const request = (source, selections, direction = 'backprop') => ({ source, selections, direction, filename, projectRoot: path.dirname(filename) });
const point = (source, text) => ({ start: source.indexOf(text), end: source.indexOf(text) });
const apply = (source, edits) => [...edits].sort((a,b)=>b.start-a.start).reduce((text,e)=>text.slice(0,e.start)+e.text+text.slice(e.end),source);

test('Postprop recognizes affine compute by AST without snapshots and keeps exterior source unchanged',async()=>{
    const prefix='<Pre/>\nlet samples=[1,2,3]\nlet factor=2\nlet offset=[1]\n';
    const unit='compute affineExample {\n function: (value) => value * factor + offset[0]\n input: samples\n output: affineValues\n}';
    const source=prefix+unit+'\nlog affineValues\n<Pos>';
    const {edits}=await propagate(request(source,[point(source,'compute affineExample')],'postprop'));
    assert.equal(edits.length,1);
    assert.equal(edits[0].text,'prefab scale(samples, factor) -> affineValues { offset: offset[0] }');
    assert.equal(edits[0].start,prefix.length);
    assert.equal(edits[0].end,prefix.length+unit.length);
    assert.doesNotMatch(apply(source,edits),/__DSLProjection|@prefab:v1/);
});

test('structural recognition supports renamed parameters, returned expressions, maps and workgroup options',async()=>{
    const variants=[
        ['(sample) => (gain * sample) + shift','scale(samples, gain) -> result { offset: shift workgroupSize: 32 }'],
        ['(p) => { return p * 4; }','scale(samples, 4) -> result { offset: 0 workgroupSize: 32 }'],
        ['(p) => Math.sin(p)','map(samples, Math.sin(value)) -> result { workgroupSize: 32 }'],
    ];
    for(const [fn,expected]of variants){
        const source=`compute example {\n function: ${fn}\n input: samples\n output: result\n workgroupSize: 32\n}`;
        const {edits}=await propagate(request(source,[{start:0,end:0}],'postprop'));
        assert.equal(edits[0].text,'prefab '+expected);
    }
});

test('recognition never drops comments, extra options or an externally referenced program',async()=>{
    const unit='compute example {\n function: (value) => value * gain\n input: samples\n output: result\n}';
    for(const source of [unit+'\nawait example.run()',unit.replace(' input:',' // keep this\n input:'),unit.replace(' output:',' run: false\n output:')]){
        await assert.rejects(propagate(request(source,[{start:0,end:0}],'postprop')),/dirección/);
    }
});

test('actual compiler projects a selected control in place and restores it without touching its event', async () => {
    const source = 'html "./pipeline.html"\n<Pre/>\nlet factor=2\nslider = Slider "factor" 0:1:8 => factor\nstep refresh {\n log factor\n}\nonInput slider {\n refresh()\n}\n<Pos>\n';
    const { edits } = await propagate(request(source,[point(source,'slider =')]));
    assert.equal(edits.length,1);
    assert.equal(edits[0].level,-1);
    assert.match(edits[0].text,/htmlUI\.control/);
    const raw = apply(source,edits);
    assert.ok(raw.endsWith(source.slice(edits[0].end)));
    const restored = await propagate(request(raw,[{start:edits[0].start+1,end:edits[0].start+1}],'postprop'));
    assert.equal(apply(raw,restored.edits),source);
});

test('several cursors lower independently, duplicate cursors deduplicate and exterior bytes stay unchanged',async()=>{
    const source='<Pre/>\nlet gain=2\n// untouched\nprefab scale(samples, gain) -> scaled\n\n// separator\nprefab map(other, Math.sin(value)) -> mapped\n<Pos>\n';
    const selections=[point(source,'prefab scale'),point(source,'prefab map'),point(source,'scale')];
    const {edits}=await propagate(request(source,selections));
    assert.equal(edits.length,2);
    assert.ok(edits.every(edit=>edit.level===2));
    const result=apply(source,edits);
    assert.ok(result.includes('\n\n// separator\n'));
    assert.equal(core.PrefabEngine ? new core.PrefabEngine(core.typescript).instances(result).length:0,2);
});

test('range selection chooses independent operations, while selecting a composed prefab keeps its dependencies together',async()=>{
    const source='prefab scale(samples,gain) -> scaled\n// retained\nprefab render-bars(scaled,canvas) -> bars';
    const {edits}=await propagate(request(source,[{start:0,end:source.length}]));
    assert.equal(edits.length,2);
    assert.ok(apply(source,edits).includes('// retained'));
    const composed='prefab signal-viewer(samples,canvas) -> viewed {min:-1 max:1}';
    const result=await propagate(request(composed,[{start:0,end:composed.length}]));
    assert.equal(result.edits.length,1);
    assert.equal(result.edits[0].family,'signal-viewer');
    assert.match(result.edits[0].text,/compute /);
    assert.match(result.edits[0].text,/renderGPU /);
});

test('mixed cursor operations fail atomically rather than partially applying supported changes',async()=>{
    const source='prefab scale(samples,gain) -> scaled\nlog 1';
    await assert.rejects(propagate(request(source,[point(source,'prefab'),point(source,'log')],'postprop')),/dirección/);
});

test('shader-internal cursors and shader-only selections never promote to their host declaration',async()=>{
    const source='<Pre/>\nlet factor=2\nbars_wgsl=wgsl ```SHADER```\nrenderGPU bars {\n file:bars_wgsl\n canvas:canvas\n}\n<Pos>'.replace('```SHADER```','`\n@fragment fn fragmentMain()->@location(0) vec4<f32> {\n return vec4<f32>(1.0);\n}\n`');
    for(const direction of ['backprop','postprop']){
        await assert.rejects(propagate(request(source,[point(source,'return')],direction)),/WGSL/);
        await assert.rejects(propagate(request(source,[{start:source.indexOf('@fragment'),end:source.indexOf('\n`')}],direction)),/WGSL/);
    }
    await assert.rejects(propagate(request(source,[point(source,'bars_wgsl=')])),/jerárquica/);
    await assert.rejects(propagate(request(source,[point(source,'let factor')])),/jerárquica/);
});

test('indentation cursors select a tracked operation, not an unrelated generic statement',async()=>{
    const source='step update {\n    prefab scale(samples,gain) -> scaled\n}';
    const start=source.indexOf('    prefab');
    const result=await propagate(request(source,[{start,end:start}]));
    assert.equal(result.edits.length,1);
    assert.equal(result.edits[0].family,'scale');
    assert.equal(result.edits[0].level,2);
});

test('a level-zero composed operation projects through the real parser and returns to the same tracked operation',async()=>{
    const engine=new core.PrefabEngine(core.typescript);
    let unit='prefab signal-viewer(samples,canvas) -> viewed {min:-1 max:1}';
    for(let i=0;i<3;i++) unit=engine.transform(unit,0,'backprop').text;
    const prefix='<Pre/>\nlet samples=[-1,0,1]\nlet canvas=document.getElementById("gpu-output")\n';
    const source=prefix+unit+'\n<Pos>\n';
    const result=await propagate(request(source,[{start:prefix.length,end:prefix.length}]));
    assert.equal(result.edits.length,1);
    assert.equal(result.edits[0].level,-1);
    assert.match(result.edits[0].text,/computeRuntime/);
    const raw=apply(source,result.edits);
    const restored=await propagate(request(raw,[{start:prefix.length,end:prefix.length}],'postprop'));
    assert.equal(apply(raw,restored.edits),source);
});
