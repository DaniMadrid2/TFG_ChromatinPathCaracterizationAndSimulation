const fs = require('node:fs/promises');
const path = require('node:path');
const {hierarchy,selectHierarchy}=require('./hierarchy.cjs');

/** Resolve each cursor/selection on the unchanged source, then return one atomic batch of local edits. */
async function propagate(request, supplied = {}) {
  const core = supplied.core || require('./prefabs.cjs');
  const { PrefabEngine, SourceProjection: projection, typescript: ts } = core;
  const source = request.source;
  if (typeof source !== 'string' || !['backprop', 'postprop'].includes(request.direction)) throw new Error('Invalid propagation request');
  const root = path.resolve(request.projectRoot || path.dirname(request.filename));
  const definitions = supplied.definitions || await readJSON(path.join(root, 'dnti.prefabs.json'), { families: [] });
  if (!Array.isArray(definitions.families)) throw new Error('dnti.prefabs.json requires a families array');
  const engine = new PrefabEngine(ts, definitions.families);
  const analysis=hierarchy(source,core,definitions.families);
  const selected=selectHierarchy(source,analysis,request.selections || []);
  if(selected.some(item=>!item[request.direction]))throw new Error('La selección no admite esta dirección de transformación. No se ha cambiado el código.');
  if (!selected.length) return { edits: [] };
  let compiler;
  const compile = async input => {
    if (!compiler) compiler = supplied.compile || await projectCompiler(request, root, definitions);
    return compiler(input);
  };
  const edits = [], lower = [];
  for (const item of selected) {
    if (request.direction === 'backprop') {
      if (item.kind === 'projection' || item.kind === 'raw') throw new Error('This operation is already at level -1');
      if (item.kind === 'prefab' && item.level > 0) edits.push(engine.transform(source,item.start,'backprop'));
      else lower.push({start:item.start,end:item.end});
    } else if (item.kind === 'projection') {
      edits.push({ ...await projection.restore(source,item.start,compile), level:0, family:'DSL' });
    } else if (item.kind === 'prefab') edits.push(engine.transform(source,item.start,'postprop'));
    else if (item.postpropText) edits.push({start:item.start,end:item.end,text:item.postpropText,level:3,family:'recognized'});
    else throw new Error('No higher-level prefab is registered for this code. Only saved level -1 projections can be restored automatically.');
  }
  if (lower.length) edits.push(...(await projection.project(source,lower,compile)).map(edit=>({...edit,level:-1,family:'TypeScript'})));
  return { edits: edits.sort((a,b)=>a.start-b.start) };
}

async function readJSON(file, fallback) {
  try { return JSON.parse(await fs.readFile(file,'utf8')); }
  catch(error) { if(error.code==='ENOENT') return fallback; throw error; }
}

/** The project's parser/registries supply the exact same lowering as normal generation, without writes. */
async function projectCompiler(request, root, definitions) {
  const runner = require('./runner.cjs');
  const {DetailedParser} = await runner.loadParser(root);
  if (!DetailedParser.supportsVerbatimTypeScript) throw new Error('The local parser override does not support level -1/typescript blocks. Update that override before projecting code.');
  const config = await readJSON(path.join(root,'shaderdsl.config.json'),{});
  const modules = await runner.loadProjectModules(root,DetailedParser);
  const filename = path.resolve(request.filename);
  const documents = new Map((request.documents || []).map(item=>[path.resolve(item.filename),item.source]));
  const basename = path.basename(filename).replace(/\.shaderdsl\.ts$/i,'').replace(/^parseText/i,'');
  const output = path.resolve(root,config.outDir || 'generated',`generatedParser${basename}.ts`);
  return async source => {
    const resolved = await runner.resolveDsl(filename,[],new Set(),text=>DetailedParser.normalizeToggleLines(text),async file=> {
      if (path.resolve(file)===filename) return source;
      return documents.get(path.resolve(file)) ?? await fs.readFile(file,'utf8');
    });
    return DetailedParser.transpileToFile(resolved,output,undefined,path.basename(filename,'.shaderdsl.ts'),false,
      config.runtimeFeatures || {},[...(config.registryModules || []),...modules.forced],modules.external,{prefabs:definitions.families,emitOnly:true});
  };
}

module.exports = { propagate };
