const fs = require('node:fs/promises');
const path = require('node:path');

/** Generate a page from authored HTML, using parsed source locations to replace only actual placeholder tags. */
async function generateHTML({ template, destination, script, controls }) {
  const { parse, parseFragment, serializeOuter } = await import('parse5');
  const source = await fs.readFile(template, 'utf8');
  const document = parse(source, { sourceCodeLocationInfo: true });
  const edits = [];
  const counts = new Map(controls.map(control => [control.id, 0]));
  let head, body;
  function walk(node) {
    if (node.tagName === 'head') head = node;
    if (node.tagName === 'body') body = node;
    const attrs = Object.fromEntries((node.attrs || []).map(attr => [attr.name, attr.value]));
    const control = controls.find(entry => node.tagName === entry.id.toLowerCase() && (!attrs.id || attrs.id === entry.id) || node.tagName === entry.kind.toLowerCase() && (attrs.id === entry.id || !attrs.id && controls.filter(other => other.kind === entry.kind).length === 1));
    if (control) {
      counts.set(control.id, counts.get(control.id) + 1);
      const native = parseFragment(`<${control.template.tag}></${control.template.tag}>`).childNodes[0];
      const attributes = { ...attrs, ...control.template.attributes, id: control.id, 'data-dnti-control': control.kind };
      native.attrs = Object.entries(attributes).map(([name, value]) => ({ name, value }));
      // Preserve authored children/text separately when the placeholder was not explicitly closed.
      const rendered = serializeOuter(native);
      const location = node.sourceCodeLocation;
      if (!location?.startTag) throw new Error(`Cannot locate HTML placeholder: ${control.id}`);
      const closing = `</${control.template.tag}>`;
      const nonvoid = rendered.endsWith(closing);
      edits.push({ start: location.startTag.startOffset, end: location.startTag.endOffset, text: location.endTag && nonvoid ? rendered.slice(0, -closing.length) : rendered });
      if (location.endTag) edits.push({ start: location.endTag.startOffset, end: location.endTag.endOffset, text: nonvoid ? closing : '' });
    }
    if (node.tagName === 'script' && attrs.src?.split(/[?#]/)[0].split('/').pop() === path.basename(script)) {
      const location = node.sourceCodeLocation;
      edits.push({ start: location.startOffset, end: location.endOffset, text: '' });
    }
    if (node.tagName === 'base' && node.sourceCodeLocation) edits.push({ start: node.sourceCodeLocation.startOffset, end: node.sourceCodeLocation.endOffset, text: '' });
    for (const child of node.childNodes || []) walk(child);
    if (node.content) walk(node.content);
  }
  walk(document);
  for (const [id, count] of counts) if (count !== 1) throw new Error(`HTML control ${id}: expected one placeholder, found ${count}`);
  const escape = value => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const urlPath = value => value.split(path.sep).map(part => encodeURIComponent(part)).join('/');
  const base = urlPath(path.relative(path.dirname(destination), path.dirname(template))) + '/';
  const scriptPath = urlPath(path.relative(path.dirname(template), script));
  const headAt = head?.sourceCodeLocation?.startTag?.endOffset ?? head?.childNodes?.find(node => node.sourceCodeLocation)?.sourceCodeLocation.startOffset ?? document.childNodes.find(node => node.tagName === 'html')?.sourceCodeLocation?.startTag?.endOffset ?? 0;
  const bodyAt = body?.sourceCodeLocation?.endTag?.startOffset ?? document.childNodes.find(node => node.tagName === 'html')?.sourceCodeLocation?.endTag?.startOffset ?? source.length;
  edits.push({ start: headAt, end: headAt, text: `\n<base href="${escape(base)}">\n` });
  edits.push({ start: bodyAt, end: bodyAt, text: `\n<script type="module" src="${escape(scriptPath)}"></script>\n` });
  let result = source;
  for (const edit of edits.sort((a, b) => b.start - a.start || b.end - a.end)) result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(destination, result);
  return destination;
}
module.exports = { generateHTML };
