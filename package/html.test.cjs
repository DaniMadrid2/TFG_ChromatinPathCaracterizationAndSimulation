const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const esbuild = require('esbuild');
const {loadParser,parseFiles} = require('../dist/runner.cjs');

test('HTML DSL generates native placeholders and translates step/event/property forms', async () => {
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'dnti-html-'));
  try {
    await fs.writeFile(path.join(root,'page.html'),'<!doctype html><html><head><title>Authored</title></head><body><Slider1><NumberSelect id="number1"></NumberSelect><Button id="run">Go</Button><script>const literal="<Slider1>";</script></body></html>');
    const source='html "./page.html"\n<Pre/>\nlet factor=2\nlet max_factor=10\nlet values=[0,0]\nSlider "slider1" 0:0.1:{factor*3} vertical => factor\nnumber1=NumberSelect "number1" 0:{max_factor}\nrun=Button "run" "Go"\nstep refresh {\n values<=slider1,number1\n log factor\n}\nonInput slider1 {refresh()}\nevent number1 "change" {factor<=number1; refresh()}\nrun.onClick = ()=>{refresh()}\n<Pos>';
    await fs.writeFile(path.join(root,'parseTextUI.shaderdsl.ts'),source);
    const [output]=await parseFiles(['parseTextUI.shaderdsl.ts'],{cwd:root});
    assert.equal(output.htmlFile,path.join(root,'generated','web','UI.html'));
    const html=await fs.readFile(output.htmlFile,'utf8');
    assert.match(html,/<input[^>]*id="slider1"/);
    assert.match(html,/type="number"/);
    assert.match(html,/<base href="\.\.\/\.\.\/">/);
    assert.match(html,/src="generated\/generatedParserUI.js"/);
    assert.match(html,/const literal="<Slider1>"/);
    assert.ok(html.startsWith('<!doctype html>'));
    const generated=await fs.readFile(output.tsFile,'utf8');
    assert.match(generated,/htmlUI.step\("refresh", async/);
    assert.match(generated,/htmlUI.readInto\(values, \[slider1, number1\]\)/);
    assert.match(generated,/step: \(0.001\)/);
    assert.match(generated,/slider1.on\("input", async/);
    assert.match(generated,/number1.on\("change", async/);
    assert.match(generated,/run.on\("click", async/);
    assert.doesNotMatch(generated,/getContext\("webgl2"\)/);
    const {DetailedParser}=await loadParser(root);
    assert.throws(()=>DetailedParser.htmlDocument('Slider "same" 0:10\nSlider "same" 0:10'),/Duplicate/);
    await fs.writeFile(path.join(root,'page.html'),'<html><head></head><body></body></html>');
    await assert.rejects(parseFiles(['parseTextUI.shaderdsl.ts'],{cwd:root}),/expected one placeholder/);
  } finally {await fs.rm(root,{recursive:true,force:true});}
});

test('HTML bindings precede callbacks, step awaits do not deadlock, and arrays retain identity', async () => {
  const build=esbuild.buildSync({entryPoints:[path.join(__dirname,'../src/dependencies/Code/HTML/HtmlControls.ts')],bundle:true,write:false,platform:'node',format:'cjs'});
  const module={exports:{}};new Function('module','exports',build.outputFiles[0].text)(module,module.exports);
  const {HtmlUI}=module.exports;
  const previous=globalThis.document;
  function input(id,type){const listeners=new Map();return {id,tagName:'INPUT',type,min:'',max:'',step:'',value:'',get valueAsNumber(){return Number(this.value);},checkValidity(){return true;},hasAttribute(){return false;},style:{removeProperty(){}},addEventListener(name,fn){listeners.set(name,fn);},removeEventListener(name){listeners.delete(name);},dispatchEvent(event){listeners.get(event.type)?.(event);},setAttribute(){}};}
  const elements={slider1:input('slider1','range'),number1:input('number1','number')};
  const errors={textContent:''};
  globalThis.document={getElementById:id=>elements[id],querySelector:()=>errors};
  const ui=new HtmlUI();
  try {
    let factor=2;
    const slider=ui.control('Slider','slider1',{min:0,max:10,step:0.1,value:2,bind:value=>factor=value});
    const number=ui.control('NumberSelect','number1',{min:0,max:20,value:4});
    const seen=[];
    const step=ui.step('refresh',async()=>seen.push(factor));
    slider.onInput=async()=>{await step();};
    elements.slider1.value='3';elements.slider1.dispatchEvent(new Event('input'));
    elements.slider1.value='5';elements.slider1.dispatchEvent(new Event('input'));
    await ui.settled();assert.deepEqual(seen,[3,5]);assert.equal(factor,5);
    let keyEvent;
    slider.on('keydown',event=>{keyEvent=event.type;});
    elements.slider1.dispatchEvent(new Event('keydown'));await ui.settled();assert.equal(keyEvent,'keydown');
    const array=[0,0];assert.equal(ui.readInto(array,[slider,number]),array);assert.deepEqual(array,[5,4]);
    slider.range(0,4,0.1);assert.equal(factor,4);
    slider.setValue(1);await ui.settled();assert.equal(factor,1);
    ui.dispose();elements.slider1.value='7';elements.slider1.dispatchEvent(new Event('input'));await ui.settled();assert.equal(factor,1);
  } finally {ui.dispose();if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});
