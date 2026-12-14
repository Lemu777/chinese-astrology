// bundle.mjs —— esbuild 打包互证 ui.mjs（含双引擎）注入 template.html，产出单文件交互 HTML
import esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const ASSETS = dirname(fileURLToPath(import.meta.url));

export async function buildHtml(outPath) {
  const res = await esbuild.build({
    entryPoints: [join(ASSETS, 'ui.mjs')],
    bundle: true, format: 'iife', globalName: 'AstroHybrid',
    write: false, charset: 'utf8', minify: false, logLevel: 'silent',
  });
  const bundle = res.outputFiles[0].text;
  const tpl = readFileSync(join(ASSETS, 'template.html'), 'utf8');
  const html = tpl.replace('/*__BUNDLE__*/', bundle);
  mkdirSync(dirname(resolve(outPath)), { recursive: true });
  writeFileSync(outPath, html);
  return { bundleKB: +(bundle.length / 1024).toFixed(0), htmlKB: +(html.length / 1024).toFixed(0) };
}
