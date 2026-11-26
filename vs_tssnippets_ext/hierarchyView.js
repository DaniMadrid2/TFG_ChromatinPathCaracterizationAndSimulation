const fs = require('node:fs');
const path = require('node:path');
const {hierarchy,selectHierarchy}=require('./generated/hierarchy.cjs');

/** One virtual indicator per end line, keeping the last unit but all hover previews. */
function groupEndLines(document,pool){
    const lines=new Map();
    for(const unit of pool.filter(item=>item.backprop||item.postprop)){
        const line=document.positionAt(unit.end).line;
        if(!lines.has(line))lines.set(line,[]);
        lines.get(line).push(unit);
    }
    return [...lines].map(([line,units])=>({line,units:units.sort((a,b)=>a.end-b.end||a.start-b.start),last:units.reduce((a,b)=>b.end>a.end||b.end===a.end&&b.start>a.start?b:a)}));
}

/** Visible-document-only state; no parser process or workspace scan is needed for hints. */
function registerHierarchyView(context,vscode,rootFor){
    if(!vscode.languages?.registerInlayHintsProvider||!vscode.window.createStatusBarItem)return null;
    let enabled=context.workspaceState?.get('shaderdsl.hierarchyVisible',false) || false;
    let cache, timer;
    const changed=new vscode.EventEmitter();
    const status=vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right,25);
    status.command='vsTSSnippets.toggleHierarchyView';
    const highlight=vscode.window.createTextEditorDecorationType({backgroundColor:new vscode.ThemeColor('editor.hoverHighlightBackground'),border:'1px solid',borderColor:new vscode.ThemeColor('editorBracketMatch.border')});
    const selector={language:'parse-text-ts',scheme:'file'};
    const hintOwners=new WeakMap();
    function analyze(document){
        const root=rootFor(document),config=path.join(root,'dnti.prefabs.json');
        const modified=fs.existsSync(config)?fs.statSync(config).mtimeMs:0;
        if(cache?.document===document&&cache.version===document.version&&cache.modified===modified)return cache.analysis;
        const definitions=modified?JSON.parse(fs.readFileSync(config,'utf8')).families:[];
        if(!Array.isArray(definitions))throw new Error('dnti.prefabs.json requires a families array');
        const analysis=hierarchy(document.getText(),require('./generated/prefabs.cjs'),definitions);
        cache={document,version:document.version,modified,analysis};
        return analysis;
    }
    function resolve(editor,selections){return selectHierarchy(editor.document.getText(),analyze(editor.document),selections);}
    function clear(){for(const editor of vscode.window.visibleTextEditors||[])editor.setDecorations(highlight,[]);}
    function update(){
        const editor=vscode.window.activeTextEditor;
        const active=editor?.document.languageId==='parse-text-ts';
        status.text=`$(layers) Jerarquía: ${enabled?'sí':'no'}`;
        status.tooltip='Mostrar/ocultar Backprop y Postprop junto al código DSL';
        if(active)status.show();else{status.hide();cache=undefined;}
        let units=[];
        if(active)try{units=resolve(editor,editor.selections.map(s=>({start:editor.document.offsetAt(s.start),end:editor.document.offsetAt(s.end)})));}catch{}
        void vscode.commands.executeCommand('setContext','shaderdsl.canBackprop',!!units.length&&units.every(u=>u.backprop));
        void vscode.commands.executeCommand('setContext','shaderdsl.canPostprop',!!units.length&&units.every(u=>u.postprop));
        changed.fire();
    }
    function schedule(){clearTimeout(timer);timer=setTimeout(update,140);}
    const inlays=vscode.languages.registerInlayHintsProvider(selector,{
        onDidChangeInlayHints:changed.event,
        provideInlayHints(document,range){
            if(!enabled||document!==vscode.window.activeTextEditor?.document)return [];
            try{return groupEndLines(document,analyze(document).pool).filter(g=>g.line>=range.start.line&&g.line<=range.end.line).map(group=>{
                const unit=group.last;
                const labels=[];
                for(const direction of ['backprop','postprop'])if(unit[direction]){
                    const part=new vscode.InlayHintLabelPart(`(${direction})`);
                    part.command={title:direction,command:direction==='backprop'?'vsTSSnippets.prefabBackprop':'vsTSSnippets.prefabPostprop',arguments:[{uri:document.uri.toString(),version:document.version,start:unit.start,end:unit.end}]};
                    labels.push(part);
                }
                const hint=new vscode.InlayHint(document.lineAt(group.line).range.end,labels);
                hint.paddingLeft=true;
                hintOwners.set(hint,{document,version:document.version,units:group.units});
                return hint;
            });}catch{return [];}
        },
        // VS Code resolves label tooltips on demand, so hovering can mark all owners of the hint.
        resolveInlayHint(hint,token){
            const owners=hintOwners.get(hint);
            const editor=vscode.window.activeTextEditor;
            if(!enabled||token?.isCancellationRequested||!owners||owners.document!==editor?.document||owners.version!==owners.document.version)return hint;
            clear();
            editor.setDecorations(highlight,owners.units.map(u=>new vscode.Range(owners.document.positionAt(u.start),owners.document.positionAt(u.end))));
            return hint;
        },
    });
    const hover=vscode.languages.registerHoverProvider(selector,{
        provideHover(document,position){
            clear();
            if(!enabled||document!==vscode.window.activeTextEditor?.document)return;
            try{
                const group=groupEndLines(document,analyze(document).pool).find(g=>g.line===position.line);
                if(!group||position.character<document.lineAt(position.line).text.trimEnd().length)return;
                vscode.window.activeTextEditor.setDecorations(highlight,group.units.map(u=>new vscode.Range(document.positionAt(u.start),document.positionAt(u.end))));
            }catch{}
        },
    });
    context.subscriptions.push(status,highlight,changed,inlays,hover,
        vscode.commands.registerCommand('vsTSSnippets.toggleHierarchyView',async()=>{enabled=!enabled;await context.workspaceState?.update('shaderdsl.hierarchyVisible',enabled);clear();update();}),
        vscode.window.onDidChangeActiveTextEditor(()=>{clear();cache=undefined;schedule();}),
        vscode.window.onDidChangeTextEditorSelection(()=>{clear();update();}),
        vscode.workspace.onDidChangeTextDocument(event=>{if(event.document===cache?.document){cache=undefined;schedule();}}),
        vscode.workspace.onDidCloseTextDocument(document=>{if(document===cache?.document)cache=undefined;}),
        {dispose(){clearTimeout(timer);cache=undefined;}},
    );
    update();
    return {resolve,refresh:update};
}
module.exports={registerHierarchyView,groupEndLines};
