#!/usr/bin/env node
// build.mjs —— 只构建交互排盘 HTML
import { buildHtml } from '../assets/bundle.mjs';
const out = process.argv[2] || './八字排盘器.html';
const s = await buildHtml(out);
console.log(`已生成 ${out}（HTML ${s.htmlKB}KB / bundle ${s.bundleKB}KB）`);
