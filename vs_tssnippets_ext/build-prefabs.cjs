const fs = require('node:fs/promises');
const path = require('node:path');
const esbuild = require('esbuild');

/** Bundle editor engines and the package compiler sources; no compiler code is loaded at extension startup. */
async function main() {
    const generated = path.join(__dirname,'generated');
    const root = path.resolve(__dirname,'..');
    const source = path.join(root,'src','dependencies','Code','DSL');
    await fs.mkdir(generated,{recursive:true});
    await fs.copyFile(path.join(source,'README.md'),path.join(generated,'importSources','Code','DSL','README.md'));
    await esbuild.build({
        stdin:{contents:'import * as ts from "typescript"; export const typescript=ts; export * from "./prefabs/PrefabEngine.ts"; export * from "./prefabs/PrefabRecognizer.ts"; export * from "./SourceProjection.ts"; export * from "./VerbatimTypeScript.ts"; export * from "./InlineWgsl.ts";',resolveDir:source,loader:'ts'},
        outfile:path.join(generated,'prefabs.cjs'),bundle:true,platform:'node',format:'cjs',target:'node20',external:['typescript'],
    });
    for (const name of ['prefab-tools.cjs','prefab-worker.cjs','registry-loader.cjs','hierarchy.cjs']) await fs.copyFile(path.join(root,'package',name),path.join(generated,name));
    const runner = (await fs.readFile(path.join(root,'package','runner.cjs'),'utf8'))
        .replace("const bundledLib = path.join(packageRoot, 'lib');", "const bundledLib = path.join(packageRoot, 'importSources');");
    await fs.writeFile(path.join(generated,'runner.cjs'),runner);
}
main().catch(error=>{console.error(error);process.exitCode=1;});
