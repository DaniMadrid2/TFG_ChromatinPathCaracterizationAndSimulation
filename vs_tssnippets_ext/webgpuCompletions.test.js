const test = require('node:test');
const assert = require('node:assert/strict');
const { webgpuCompletions } = require('./webgpuCompletions');

test('offers short WebGPU syntax and helpers without inserting a visible invocation index parameter', () => {
    assert.ok(webgpuCompletions().length >= 9);
    assert.equal(webgpuCompletions('rand')[0].name, 'randomInt');
    const program = webgpuCompletions('pro')[0];
    assert.match(program.body, /x\[i\]/);
    assert.doesNotMatch(program.body, /i:int/);
    assert.match(webgpuCompletions('calculate')[0].body, /\*\* 2/);
    assert.doesNotMatch(webgpuCompletions('compute')[0].body, /value/);
});
