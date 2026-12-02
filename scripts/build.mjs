import { build } from 'esbuild';
import { cp, mkdir, readFile, readdir, rm } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';

const root = new URL('../', import.meta.url).pathname;
const fonts = resolve(root, 'node_modules/@fontsource-variable/manrope/files');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

const client = await build({
  absWorkingDir: root, entryPoints: ['src/app.js'], outdir: 'client',
  bundle: true, minify: true, write: false, format: 'esm', target: 'safari16.4',
});
const assets = {};
for (const name of await readdir(resolve(root, 'public'))) {
  const extension = extname(name);
  if (!types[extension]) throw new Error('Unsupported asset: ' + name);
  const buffer = await readFile(resolve(root, 'public', name));
  const body = extension === '.png' ? {base64: buffer.toString('base64')} : buffer.toString('utf8');
  assets['/' + name] = [types[extension], body];
}
assets['/'] = assets['/index.html'];
delete assets['/index.html'];
assets['/app.js'] = [types['.js'], client.outputFiles[0].text];
for (const alphabet of ['latin', 'cyrillic']) {
  const font = await readFile(resolve(fonts, 'manrope-' + alphabet + '-wght-normal.woff2'));
  assets['/manrope-' + alphabet + '.woff2'] = [types['.woff2'], {base64: font.toString('base64')}];
}
const output = resolve(root, 'dist/server/index.js');
await rm(resolve(root, 'dist'), {recursive: true, force: true});
await mkdir(dirname(output), {recursive: true});
await build({
  absWorkingDir: root, entryPoints: ['src/worker.js'], outfile: output, bundle: true, format: 'esm', target: 'es2022',
  plugins: [{
    name: 'calendar-assets',
    setup(plugin) {
      plugin.onResolve({filter: /^virtual:assets$/}, () => ({path: 'assets', namespace: 'inline'}));
      plugin.onLoad({filter: /^assets$/, namespace: 'inline'}, () => ({
        contents: 'export const assets = Object.freeze(' + JSON.stringify(assets) + ');', loader: 'js',
      }));
    },
  }],
});
await cp(resolve(root, '.openai'), resolve(root, 'dist/.openai'), {recursive: true});
await cp(resolve(root, 'drizzle'), resolve(root, 'dist/server/drizzle'), {recursive: true});
console.log('Built dist/server/index.js');
