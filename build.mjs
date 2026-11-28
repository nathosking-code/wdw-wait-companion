// Compiles source/app.jsx and injects it into source/template.html -> public/index.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const result = await build({
  entryPoints: ['source/app.jsx'],
  loader: { '.jsx': 'jsx' },
  jsx: 'transform',
  target: 'es2019',
  write: false,
});

const app = result.outputFiles[0].text.replace(/<\/script>/g, '<\\/script>');
const template = readFileSync('source/template.html', 'utf8');
if (!template.includes('/*APP*/')) throw new Error('Placeholder /*APP*/ not found in template.html');

mkdirSync('public', { recursive: true });
writeFileSync('public/index.html', template.replace('/*APP*/', () => app));
console.log('Built public/index.html');
