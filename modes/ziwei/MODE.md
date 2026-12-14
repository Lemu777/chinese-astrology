---
name: ziwei-astrology
description: Verified Zi Wei Dou Shu (紫微斗数) chart & life-fortune engine: 12-palace chart, classic patterns, 8-dimension life profile, year & quarter fortune tables with comprehensive non-overlapping advice. Outputs HTML/JSON/CSV/Markdown. Invoke for 紫微斗数、排盘、命盘、运势、流年、大限、星曜、命理分析 requests.
---

# 紫微斗数排盘与人生运势分析

可靠性经过三层实测验证的排盘与分析引擎：独立古典安星法 oracle × iztro 交叉验证（267/267 一致）、引擎不变量测试（4 盘×82 年×8 维×4 季）、流年流月与 iztro `horoscope()` 逐位对齐（56 点）。八维人生剖面覆盖全部十二宫，建议按规则 id + 文本双重去重（不重），每年每季每维强制档位建议（不漏）。

## 环境（一次性）

```bash
cd <skill目录> && sh scripts/setup.sh          # 安装 iztro/lunar-lite/esbuild
sh scripts/setup.sh --with-tests               # 额外装 jsdom（DOM 测试）
```

离线或无网络时：`dist/紫微斗数排盘器.html` 为已构建成品，可直接复制交付（但无法定制重建）。

## 快速开始

```bash
# 场景 A：全交付物 CLI（推荐）——输出目录含 交互HTML + 全量JSON + 年表CSV + 当年流年详批MD
node scripts/cli.mjs --solar 1987-10-31 --time 6 --gender 男 --name 张三 --out-dir /tmp/out

# 场景 B：农历生日 + 闰月 + 中州派 + 晚子时归当日 + 推演到100虚岁 + 指定流年详批
node scripts/cli.mjs --lunar 1975-6-9 --leap --time 12 --gender 女 --school zhongzhou \
  --day-divide current --years 100 --focus-year 2026 --out-dir /tmp/out

# 场景 C：只构建交互排盘 HTML
node scripts/build.mjs /tmp/盘.html

# 场景 D：重跑全部测试（改代码后必跑）
npm test
```

## 参数（灵活性）

| 参数 | 取值 | 说明 |
|---|---|---|
| `--solar/--lunar` | YYYY-M-D | 二选一必填；lunar 配 `--leap` 为闰月 |
| `--time` | 0-12 | 时辰序：0子…11亥，12=晚子时 |
| `--gender` | 男/女 | 影响大限顺逆 |
| `--school` | sanhe(默认)/zhongzhou | 三合通行本（甲年廉贞化忌）vs 中州派（甲年廉贞化禄），差异仅甲年四化 |
| `--day-divide` | forward(默认)/current | 晚子时归次日 / 归当日 |
| `--years` | 40-120（默认82） | 推演虚岁上限 |
| `--focus-year` | 农历年号 | 流年详批 MD 的目标年 |
| `--out-dir` | 目录 | 交付物输出位置 |
| `--no-html` | flag | 跳过交互 HTML |

## 交付物（详细）

| 文件 | 内容 |
|---|---|
| `*.html` | 单文件交互排盘：十二宫格、逐宫详解、格局判词、八维生涯剖面、82 年年表（每行展开 8 维建议卡 + 4 季度评分与逐月四化建议）、年段快筛、方法论弹窗、免责声明 |
| `*.json` | 全量结构化数据：input/ana(盘面+逐宫lines+格局+八维)/table(82年×4季×8维分数与建议) |
| `*-年表.csv` | UTF-8 BOM，N年×40列：干支/虚岁/大限/流年命宫/四化星/8 年维分/32 季维分，可直接 Excel 透视 |
| `*-流年详批.md` | 指定流年：总论/四化/八维建议/四季逐月事件与建议 |

## 定制指引

- **星曜/格局/建议文本**：`assets/kb.mjs`（STAR_TEXTS/MINOR_TEXTS/SIHUA/GEJU/PALACE_TOPICS，含经典出处）
- **维度与权重**：`assets/kb.mjs` 的 `DIMENSIONS`（宫位加权映射，新增维度自动进入全部交付物）
- **评分模型**：`assets/engine.mjs` 顶部常量（YD/DD/MD 四化 delta、MINOR_SCORE、宫基分 50、借对宫×0.6）
- **档位阈值**：70/40（hi/mid/lo），见 engine 的 band 建议

## 验证与测试（改必跑）

`npm test` 依次跑：oracle 交叉验证（verify.mjs）→ 引擎不变量（test-engine.mjs：分数 0-100、建议非空去重、四化齐、流派差异、晚子时）→ 流年对齐（test-align.mjs）。装了 jsdom 且 dist 有 HTML 时自动加跑 DOM 端到端。

## 方法论

安星法原理、坐标系（寅0）、斗君流月公式、流月干四化口径、评分模型全表、不重不漏机制、流派差异实证、局限与免责：见 [references/methodology.md](references/methodology.md)。

## 交付要求

1. 交付给用户时**必须**附免责声明（模板见 methodology.md 末尾）。
2. 交付物为生成文件本体（computer:// 链接），中间产物放工作目录外。
3. 未跑 `npm test`（或至少 test-engine + test-align）不得宣称结果可靠。

## 故障排查

- `Cannot find package 'iztro'` → 未跑 setup.sh，或 cwd 不在 skill 目录（node 从 cwd 向上找 node_modules）。
- `Named export 'DIMENSIONS' not found` → 文件被存成 .js，本引擎全部使用 .mjs。
- npm 无网络 → 直接用 dist/ 成品 HTML，或手动放置 node_modules。
- 时辰不确定 → 让用户确认出生钟点；时辰错则命宫可能错，结果无意义。
