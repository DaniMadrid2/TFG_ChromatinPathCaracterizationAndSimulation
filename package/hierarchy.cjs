/** Pure hierarchy discovery shared by editor hints, command availability and the compiler worker. */
function hierarchy(source, core, definitions = []) {
    const {PrefabEngine, SourceProjection: projection, VerbatimTypeScript: verbatim, InlineWgsl, typescript:ts}=core;
    const shaders=InlineWgsl.regions(source);
    const engine=new PrefabEngine(ts,definitions);
    const recognizer=new core.PrefabRecognizer(ts,engine);
    const prefabs=engine.instances(source).map(item=>{
        let backprop=item.level===0,postprop=false;
        try {engine.transform(source,item.start,'backprop'); backprop=true;} catch {}
        try {engine.transform(source,item.start,'postprop'); postprop=true;} catch {}
        return {...item,kind:'prefab',backprop,postprop};
    });
    const raw=verbatim.regions(source,ts).map(item=>({...item,kind:projection.inspectProjection(source,item.start)?'projection':'raw',level:-1,backprop:false,postprop:!!projection.inspectProjection(source,item.start)}));
    const generic=projection.candidates(source).filter(item=>{
        if(prefabs.some(p=>item.start>=p.start&&item.end<=p.end))return false;
        if(shaders.some(p=>item.start>=p.start&&item.end<=p.end))return false;
        // Plain TypeScript, shader declarations and compile-time-only definitions have no DSL hierarchy.
        const text=source.slice(item.start,item.end).trim();
        if(/^(?:resource|html|in-tex2D|uniforms|attributes)\b/.test(text)||/^\w+\s*=\s*(?:uniforms|attributes|rebind|framebuffer)\s*\{/.test(text))return false;
        return /^(?:draw(?:Points|Lines|LineStrip|LineLoop|Triangles|TriangleStrip|TriangleFan)|compute|renderGPU|gpuStruct|program|tex2D|new-tex2D|use|lduse|rebind(?:-temp)?|swap|pingpong|step|event|onInput|onChange|onClick|log|unbindFBO)\b/i.test(text)
            || /^(?:[A-Za-z_]\w*\s*=\s*)?(?:Slider|NumberSelect|Select|Checkbox|Button|TextInput|Output)\b/.test(text)
            || /^[A-Za-z_]\w*\s*=\s*(?:compute|calculate)\b/.test(text)
            || /^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*\s*(?:<=|<=>)/.test(text);
    }).map(item=>{
        const postpropText=recognizer.recognize(source,item.start,item.end);
        return {...item,kind:'dsl',backprop:true,postprop:!!postpropText,postpropText};
    });
    return {pool:[...prefabs,...raw,...generic],shaders};
}

/** Resolve against the unchanged document. Never promote a shader-internal cursor to its host declaration. */
function selectHierarchy(source, analysis, selections) {
    const selected=[];
    for(const selection of selections){
        const start=Math.min(selection.start,selection.end),end=Math.max(selection.start,selection.end);
        if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>source.length)throw new Error('Invalid selection range');
        if(analysis.shaders.some(p=>start>=p.start&&end<=p.end))throw new Error('El WGSL no es DSL: no admite Backprop ni Postprop.');
        let matches;
        if(start===end){
            matches=analysis.pool.filter(item=>{
                if(start>=item.start&&start<=item.end)return true;
                const lineStart=source.lastIndexOf('\n',item.start-1)+1;
                return start>=lineStart&&start<item.start&&/^[\t \r]*$/.test(source.slice(lineStart,item.start));
            }).sort((a,b)=>(a.end-a.start)-(b.end-b.start)).slice(0,1);
        }else{
            const intersects=analysis.pool.filter(item=>start<item.end&&end>item.start);
            const contained=intersects.filter(item=>item.start>=start&&item.end<=end);
            matches=contained.length?contained.filter(item=>!contained.some(parent=>parent!==item&&parent.start<=item.start&&parent.end>=item.end))
                :intersects.filter(item=>!intersects.some(child=>child!==item&&child.start>=item.start&&child.end<=item.end));
        }
        if(!matches.length)throw new Error('No hay una unidad DSL jerárquica en esta selección.');
        for(const item of matches)if(!selected.some(other=>other.start===item.start&&other.end===item.end))selected.push(item);
    }
    selected.sort((a,b)=>a.start-b.start);
    for(let i=1;i<selected.length;i++)if(selected[i].start<selected[i-1].end)throw new Error('Selections overlap; choose independent operations. Nothing was changed.');
    return selected;
}
module.exports={hierarchy,selectHierarchy};
