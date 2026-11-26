const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { registerPrefabEditor, runWorker, metadataFolds } = require('./prefabEditor');

function editorFixture(source, worker, selections = [{ start: 0, end: 0 }]) {
    const commands = new Map(), warnings = [], batches = [];
    const document = { languageId:'parse-text-ts', version:1, uri:{scheme:'file',fsPath:path.resolve('../WebGPUComputeTest/parseTextSelection.shaderdsl.ts')},
        getText:()=>source, offsetAt:p=>p.offset,
        positionAt:offset=>({offset,line:source.slice(0,offset).split('\n').length-1}),
    };
    const editor = {document,selections:selections.map(s=>({start:{offset:s.start},end:{offset:s.end}})),
        edit:async(callback,options)=>{
            const edits=[]; callback({replace:(range,text)=>edits.push({range,text})});
            batches.push({edits,options}); return true;
        },
    };
    const vscode = { workspace:{isTrusted:true,textDocuments:[document]},window:{activeTextEditor:editor,showWarningMessage:message=>warnings.push(message)},
        commands:{registerCommand:(name,callback)=>{commands.set(name,callback); return {dispose(){}};},executeCommand:async()=>{}},
        Range:class {constructor(start,end){this.start=start;this.end=end;}},
    };
    registerPrefabEditor({subscriptions:[]},vscode,{runWorker:worker,getProjectRootPath:()=>path.resolve('../WebGPUComputeTest')});
    return {vscode,editor,document,commands,warnings,batches};
}

test('all selected changes use one edit transaction on the original shaderdsl document',async()=>{
    let request;
    const f=editorFixture('log 1\nlog 2',async input=>{request=input;return {edits:[{start:0,end:5,text:'typescript { console.log(1); }'},{start:6,end:11,text:'typescript { console.log(2); }'}]};},[{start:0,end:0},{start:6,end:6}]);
    await f.commands.get('vsTSSnippets.prefabBackprop')();
    assert.equal(request.selections.length,2);
    assert.equal(request.source,'log 1\nlog 2');
    assert.equal(f.batches.length,1);
    assert.equal(f.batches[0].edits.length,2);
    assert.deepEqual(f.batches[0].options,{undoStopBefore:true,undoStopAfter:true});
    assert.equal(f.warnings.length,0);
});

test('a changed document never receives stale compiler edits',async()=>{
    let f;
    f=editorFixture('log 1',async()=>{f.document.version++;return {edits:[{start:0,end:5,text:'wrong'}]};});
    await f.commands.get('vsTSSnippets.prefabBackprop')();
    assert.equal(f.batches.length,0);
    assert.equal(f.warnings.length,1);
});

test('untrusted workspace and compiler failures do not apply any partial edit',async()=>{
    let calls=0;
    const f=editorFixture('log 1',async()=>{calls++;throw new Error('independent selection failed');});
    f.vscode.workspace.isTrusted=false;
    await f.commands.get('vsTSSnippets.prefabBackprop')();
    assert.equal(calls,0);
    f.vscode.workspace.isTrusted=true;
    await f.commands.get('vsTSSnippets.prefabBackprop')();
    assert.equal(calls,1);
    assert.equal(f.batches.length,0);
});

test('only metadata comments have folding ranges',()=>{
    assert.deepEqual(metadataFolds('/* @prefab:v1\nstate\n*/\ncompute test {\n x\n}\n/*__DSLProjection_v1\nstate\n*/'),[{start:0,end:2},{start:6,end:8}]);
});

test('shipped disposable compiler worker projects an unsaved source without creating an editor tab',async()=>{
    const source='<Pre/>\nlet amount=7\nlog amount\n<Pos>\n';
    const start=source.indexOf('log');
    const projectRoot=path.resolve(__dirname,'../WebGPUComputeTest');
    const result=await runWorker({source,filename:path.join(projectRoot,'parseTextWorker.shaderdsl.ts'),projectRoot,direction:'backprop',selections:[{start,end:start}]});
    assert.equal(result.edits.length,1);
    assert.equal(result.edits[0].level,-1);
    assert.match(result.edits[0].text,/console\.log/);
});
