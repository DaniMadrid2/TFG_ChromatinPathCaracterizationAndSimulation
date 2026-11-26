const path = require('node:path');
const { spawn } = require('node:child_process');
const {registerHierarchyView}=require('./hierarchyView');

/** Compiler work runs on demand in a disposable Node process, not on every cursor move. */
function runWorker(request, token) {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [path.join(__dirname, 'generated', 'prefab-worker.cjs')], {
            env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, windowsHide: true,
            cwd: request.projectRoot, stdio: ['pipe', 'pipe', 'pipe'],
        });
        let output = '', errors = '';
        const timer = setTimeout(() => { child.kill(); reject(new Error('La expansión ha superado 120 segundos; no se ha modificado el documento.')); }, 120000);
        const cancellation = token?.onCancellationRequested?.(() => { child.kill(); reject(new Error('Conversión cancelada; no se ha modificado el documento.')); });
        child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
        child.stdout.on('data', chunk => { output += chunk; if (output.length > 32 * 1024 * 1024) { child.kill(); reject(new Error('Resultado demasiado grande')); } });
        child.stderr.on('data', chunk => { errors = (errors + chunk).slice(-16000); });
        child.on('error', error => { clearTimeout(timer); cancellation?.dispose(); reject(error); });
        child.on('close', () => {
            clearTimeout(timer); cancellation?.dispose();
            const position = output.lastIndexOf('__DNTI_RESULT__');
            if (position < 0) { reject(new Error(errors || 'El compilador no devolvió una conversión')); return; }
            try {
                const result = JSON.parse(output.slice(position + '__DNTI_RESULT__'.length).trim());
                if (result.error) reject(new Error(result.error)); else resolve(result);
            } catch (error) { reject(error); }
        });
        child.stdin.on('error', () => {});
        child.stdin.end(JSON.stringify(request));
    });
}

/** Only state comments are folded, never the visible program or an unrelated operation. */
function metadataFolds(text) {
    const lines = text.split(/\r?\n/), result = [];
    for (let index = 0; index < lines.length; index++) {
        if (!/^\s*\/\*(?: @prefab:v1\s*|__DSLProjection_v1\s*)$/.test(lines[index])) continue;
        const start = index;
        while (++index < lines.length && !/^\s*\*\/\s*$/.test(lines[index])) {}
        if (index < lines.length) result.push({ start, end: index });
    }
    return result;
}

/** Register in-place transforms with one undo transaction and stale-document protection. */
function registerPrefabEditor(context, vscode, options = {}) {
    const worker = options.runWorker || runWorker;
    const rootFor = options.getProjectRootPath || (document => path.dirname(document.uri.fsPath));
    const hierarchyView=registerHierarchyView(context,vscode,rootFor);
    const transform = async (direction,target) => {
        const editor = vscode.window.activeTextEditor;
        if (!editor || editor.document.languageId !== 'parse-text-ts') return;
        if (vscode.workspace.isTrusted === false) { vscode.window.showWarningMessage('Confía en este proyecto antes de ejecutar el compilador y sus módulos.'); return; }
        if (editor.document.uri.scheme && editor.document.uri.scheme !== 'file') { vscode.window.showWarningMessage('Guarda el shaderdsl.ts antes de convertirlo.'); return; }
        const document = editor.document, version = document.version;
        const projectRoot = rootFor(document);
        if(target&&(target.uri!==document.uri.toString()||target.version!==version)){vscode.window.showWarningMessage('El indicador ha quedado desactualizado. Repite la acción.');return;}
        const selections = target?[{start:target.start,end:target.end}]:(editor.selections || [editor.selection]).map(selection => ({ start: document.offsetAt(selection.start), end: document.offsetAt(selection.end) }));
        if(hierarchyView)try{
            const units=hierarchyView.resolve(editor,selections);
            if(!units.length||units.some(unit=>!unit[direction]))return;
        }catch(error){vscode.window.showWarningMessage(String(error.message||error));return;}
        const request = {
            source: document.getText(), filename: document.uri.fsPath, projectRoot, direction, selections,
            documents: (vscode.workspace.textDocuments || []).filter(item => item.uri.scheme === 'file' && item.uri.fsPath.startsWith(projectRoot + path.sep))
                .map(item => ({ filename: item.uri.fsPath, source: item.getText() })),
        };
        try {
            const execute = token => worker(request, token);
            const result = vscode.window.withProgress
                ? await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Shader DSL: ${direction}`, cancellable: true }, (_, token) => execute(token))
                : await execute();
            if (document.version !== version || vscode.window.activeTextEditor !== editor) throw new Error('El documento o editor ha cambiado; repite la conversión. No se aplicó ningún cambio.');
            if (!result.edits.length) return;
            const changed = await editor.edit(edit => {
                for (const change of result.edits) edit.replace(new vscode.Range(document.positionAt(change.start), document.positionAt(change.end)), change.text);
            }, { undoStopBefore: true, undoStopAfter: true });
            if (!changed) throw new Error('El editor rechazó la operación; no se ha aplicado la conversión.');
            hierarchyView?.refresh();
            let delta = 0;
            const changedLines = [...result.edits].sort((a,b)=>a.start-b.start).map(edit => {
                const start = edit.start + delta;
                delta += edit.text.length - (edit.end - edit.start);
                return { start: document.positionAt(start).line, end: document.positionAt(start + edit.text.length).line };
            });
            const folds = metadataFolds(document.getText()).filter(fold => changedLines.some(range=>fold.start>=range.start && fold.start<=range.end));
            if (folds.length && vscode.commands.executeCommand) {
                await vscode.commands.executeCommand('editor.fold', { levels: 1, direction: 'down', selectionLines: folds.map(fold => fold.start) });
            }
        } catch (error) { vscode.window.showWarningMessage(String(error.message || error)); }
    };
    context.subscriptions.push(
        vscode.commands.registerCommand('vsTSSnippets.prefabBackprop', target => transform('backprop',target)),
        vscode.commands.registerCommand('vsTSSnippets.prefabPostprop', target => transform('postprop',target)),
    );
}

module.exports = { registerPrefabEditor, runWorker, metadataFolds };
