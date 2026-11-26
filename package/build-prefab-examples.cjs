const fs = require('node:fs/promises');
const path = require('node:path');

/** The catalogue comes from the same templates as the editor, never a second handwritten implementation. */
async function buildPrefabExamples(output) {
    const core = require(path.join(output,'prefabs.cjs'));
    const {propagate} = require(path.join(output,'prefab-tools.cjs'));
    const engine = new core.PrefabEngine(core.typescript);
    const chapter = path.join(output,'tutorials','18_webgpu_prefabs');
    await fs.mkdir(chapter,{recursive:true});
    const links = [];
    for (const example of core.createPrefabExamples(core.typescript)) {
        const stem = example.family.replace(/-/g,'_');
        const folder = `${stem}/level_${example.level}`;
        const id = stem.replace(/_/g,'')+example.level;
        const prefix = `// ${example.family}: nivel ${example.level}. Backprop muestra detalle; Postprop recupera la forma superior.\nhtml "./page.html"\n\n<Pre/>\nlet samples = [-1, -0.5, 0, 0.5, 1]\nlet other = [1, 1, 1, 1, 1]\nlet gain = 0.25\nlet canvas = document.getElementById("gpu-output")\n\n`;
        const options = engine.inspect(example.source,0).options;
        const suffix = example.family === 'render-bars' ? '\n<Pos>\n' : `\nawait GPUResults.show("results", ${options.output})\n<Pos>\n`;
        await save(folder,id,prefix+example.source+suffix);
        if (example.level === 0) {
            const source=prefix+example.source+suffix;
            const filename=path.join(chapter,stem,'level_m1',`parseText${stem}m1.shaderdsl.ts`);
            const result=await propagate({source,filename,projectRoot:chapter,direction:'backprop',selections:[{start:prefix.length,end:prefix.length}]});
            let raw=source;
            for (const edit of [...result.edits].reverse()) raw=raw.slice(0,edit.start)+edit.text+raw.slice(edit.end);
            await save(`${stem}/level_m1`,`${stem}m1`,raw);
        }
    }
    const composed = '// Dos operaciones dependientes: selecciona ambas para transformarlas independientemente.\nhtml "./page.html"\n<Pre/>\nlet samples=[-1,0,1]\nlet gain=0.5\nlet canvas=document.getElementById("gpu-output")\n\nprefab scale(samples,gain) -> scaled {offset:0.5}\n\n\nprefab render-bars(scaled,canvas) -> bars\n\n<Pos>\n';
    await save('dependent_selections','Dependent',composed);
    await fs.mkdir(path.join(chapter,'parser_snippets','shared'),{recursive:true});
    await fs.writeFile(path.join(chapter,'parser_snippets','shared','00_pre_imports_and_async_func_wrapper.snippet.ts'),'(async () => {\n');
    await fs.writeFile(path.join(chapter,'parser_snippets','shared','commonImports.snippet.ts'),'');
    await fs.writeFile(path.join(chapter,'index.html'),`<!doctype html><html lang="es"><meta charset="utf-8"><title>Prefabs WebGPU</title><h1>Prefabs WebGPU</h1><ul>${links.join('')}</ul></html>`);
    await fs.writeFile(path.join(chapter,'README.md'),'# Prefabs WebGPU\n\nEjecuta `dnti_shaderdsl parse . --serve --no-backup-server` y abre `index.html`.\n\nLas herramientas scale, map, combine y render-bars preceden a los usos normalize y signal-viewer. Cada una tiene niveles -1, 0, 1, 2 y 3. Normalizar usa límites conocidos, no una reducción para calcularlos.\n\nEn la extensión, coloca el cursor en una operación y usa Backprop/Postprop desde el menú contextual. Varias selecciones son independientes. `dependent_selections` conecta dos operaciones; `signal_viewer` las transforma como una unidad compuesta. El código exterior no cambia. El nivel -1 conserva TypeScript editable y metadatos plegables para volver al DSL.\n');

    async function save(folder,id,source) {
        const directory=path.join(chapter,folder);
        await fs.mkdir(directory,{recursive:true});
        await fs.writeFile(path.join(chapter,`parseText${id}.shaderdsl.ts`),source.replace('html "./page.html"',`html "./${folder}/page.html"`));
        await fs.writeFile(path.join(directory,'page.html'),'<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>WebGPU prefab</title><style>body{font:16px system-ui;background:#f5f6f8;color:#20262b;margin:24px}canvas{max-width:100%;height:auto;background:#0a1014}pre{overflow:auto}</style><canvas id="gpu-output" width="640" height="240"></canvas><pre id="results"></pre></html>');
        links.push(`<li><a href="generated/web/${id}.html">${folder}</a></li>`);
    }
}
module.exports={buildPrefabExamples};
