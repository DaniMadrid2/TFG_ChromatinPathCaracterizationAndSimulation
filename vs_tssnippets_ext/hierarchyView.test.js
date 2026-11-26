const test=require('node:test');
const assert=require('node:assert/strict');
const {registerHierarchyView,groupEndLines}=require('./hierarchyView');
const path=require('node:path');

function fixture(source){
    const commands=new Map(),contexts=new Map(),providers={},decorations=[];
    const lines=source.split('\n');
    const document={version:1,languageId:'parse-text-ts',uri:{scheme:'file',fsPath:path.resolve('hierarchy.shaderdsl.ts'),toString:()=> 'file:///hierarchy.shaderdsl.ts'},
        getText:()=>source,
        positionAt(offset){const before=source.slice(0,offset).split('\n');return {line:before.length-1,character:before.at(-1).length};},
        offsetAt(p){return lines.slice(0,p.line).reduce((sum,line)=>sum+line.length+1,0)+p.character;},
        lineAt(line){return {text:lines[line],range:{end:{line,character:lines[line].length}}};},
    };
    const editor={document,selections:[{start:{line:0,character:0},end:{line:0,character:0}}],setDecorations:(style,ranges)=>decorations.push(ranges)};
    const disposable={dispose(){}};
    const status={show(){this.visible=true;},hide(){this.visible=false;},dispose(){}};
    const vscode={
        EventEmitter:class {event=()=>{};fire(){}dispose(){}},
        ThemeColor:class {constructor(name){this.name=name;}},StatusBarAlignment:{Right:2},
        InlayHintLabelPart:class {constructor(value){this.value=value;}},
        InlayHint:class {constructor(position,label){this.position=position;this.label=label;}},
        MarkdownString:class {value='';appendMarkdown(s){this.value+=s;}appendCodeblock(s){this.value+=s;}},
        Range:class {constructor(start,end){this.start=start;this.end=end;}},Hover:class {constructor(contents){this.contents=contents;}},
        window:{activeTextEditor:editor,visibleTextEditors:[editor],createStatusBarItem:()=>status,createTextEditorDecorationType:()=>disposable,
            onDidChangeActiveTextEditor:callback=>{providers.active=callback;return disposable;},
            onDidChangeTextEditorSelection:callback=>{providers.selection=callback;return disposable;}},
        workspace:{onDidChangeTextDocument:()=>disposable,onDidCloseTextDocument:()=>disposable},
        languages:{registerInlayHintsProvider:(selector,provider)=>{providers.inlays=provider;return disposable;},registerHoverProvider:(selector,provider)=>{providers.hover=provider;return disposable;}},
        commands:{registerCommand:(name,fn)=>{commands.set(name,fn);return disposable;},executeCommand:async(name,key,value)=>{if(name==='setContext')contexts.set(key,value);}},
    };
    const saved=new Map();
    const context={subscriptions:[],workspaceState:{get:(key,fallback)=>saved.get(key)??fallback,update:async(key,value)=>saved.set(key,value)}};
    const controller=registerHierarchyView(context,vscode,()=>path.resolve('.'));
    return {document,editor,status,commands,contexts,providers,decorations,saved,controller,dispose(){for(const item of context.subscriptions)item.dispose();}};
}

test('status toggle persists mode; shader cursors have no commands and no shader indicators',async()=>{
    const source='bars=wgsl`\n@fragment fn fragmentMain() {\n return;\n}\n`\nlog 3';
    const f=fixture(source);
    try{
        assert.equal(f.status.command,'vsTSSnippets.toggleHierarchyView');
        assert.equal(f.status.visible,true);
        assert.equal(f.contexts.get('shaderdsl.canBackprop'),false);
        await f.commands.get('vsTSSnippets.toggleHierarchyView')();
        assert.equal(f.saved.get('shaderdsl.hierarchyVisible'),true);
        const hints=f.providers.inlays.provideInlayHints(f.document,{start:{line:0},end:{line:20}});
        assert.deepEqual(hints.map(h=>h.position.line),[5]);
        assert.deepEqual(hints[0].label.map(p=>p.value),['(backprop)']);
        f.editor.selections=[{start:{line:2,character:2},end:{line:2,character:2}}];
        f.providers.selection();
        assert.equal(f.contexts.get('shaderdsl.canBackprop'),false);
        assert.equal(f.contexts.get('shaderdsl.canPostprop'),false);
        f.editor.selections=[{start:{line:5,character:1},end:{line:5,character:1}}];f.providers.selection();
        assert.equal(f.contexts.get('shaderdsl.canBackprop'),true);
        assert.equal(f.contexts.get('shaderdsl.canPostprop'),false);
        assert.equal(hints[0].label[0].command.arguments[0].version,1);
    }finally{f.dispose();}
});

test('one indicator per line keeps the last unit; hover highlights without a preview popup',async()=>{
    const f=fixture('log 1; log 2;');
    try{
        await f.commands.get('vsTSSnippets.toggleHierarchyView')();
        const hints=f.providers.inlays.provideInlayHints(f.document,{start:{line:0},end:{line:0}});
        assert.equal(hints.length,1);
        assert.equal(hints[0].label[0].command.arguments[0].start,7);
        f.providers.inlays.resolveInlayHint(hints[0]);
        assert.equal(f.decorations.at(-1).length,2);
        assert.equal(hints[0].label[0].tooltip,undefined);
        const hover=f.providers.hover.provideHover(f.document,{line:0,character:13});
        assert.equal(hover,undefined);
        assert.equal(f.decorations.at(-1).length,2);
    }finally{f.dispose();}
});

test('grouping never offers unavailable directions',()=>{
    const doc={positionAt:offset=>({line:0,character:offset})};
    const groups=groupEndLines(doc,[{start:0,end:3,backprop:false,postprop:false},{start:4,end:8,backprop:true,postprop:false}]);
    assert.equal(groups.length,1);assert.equal(groups[0].units.length,1);
});

test('untracked affine compute enables Postprop in both the context menu and the inline indicator',async()=>{
    const f=fixture('compute affineExample {\n function: (value) => value * factor + offset[0]\n input: samples\n output: affineValues\n}');
    try{
        assert.equal(f.contexts.get('shaderdsl.canPostprop'),true);
        await f.commands.get('vsTSSnippets.toggleHierarchyView')();
        const hints=f.providers.inlays.provideInlayHints(f.document,{start:{line:0},end:{line:4}});
        assert.deepEqual(hints[0].label.map(p=>p.value),['(backprop)','(postprop)']);
        f.providers.inlays.resolveInlayHint(hints[0]);
        assert.ok(hints[0].label.every(part=>part.tooltip===undefined));
    }finally{f.dispose();}
});
