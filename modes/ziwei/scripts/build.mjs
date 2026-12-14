// build.mjs —— 构建交互排盘 HTML。用法: node scripts/build.mjs [输出路径]
import { buildHtml } from '../assets/bundle.mjs';
import { fileURLToPath } from 'url';
const out = process.argv[2] || fileURLToPath(new URL('../dist/紫微斗数排盘器.html', import.meta.url));
const s = await buildHtml(out);
console.log(`bundle ${s.bundleKB} KB → ${out} (${s.htmlKB} KB)`);
