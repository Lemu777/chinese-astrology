---
name: bazi-analysis
description: Verified BaZi (八字/四柱) chart & life-fortune engine: natal pillars with blind-school (盲派) combo readings + ZiPing strength/useful-god quantification, 10-day major luck cycles, 8-dimension life profile, year & quarter (solar-term based) fortune tables with comprehensive non-overlapping advice covering ages 0-95. Outputs HTML/JSON/CSV/Markdown. Invoke for 八字、四柱、排盘、大运、流年、盲派命理、日主旺衰、用神忌神、命理分析 requests.
---

# 八字排盘与人生运势分析（盲派为基准）

可靠性经三层实测验证的排盘与分析引擎：**独立干支算术 oracle × lunar-typescript EightChar × lunar-lite 三源交叉验证（60087/60087 一致，含 1901-2099 全部 12 节气边界 ±1h/+5.5h、子时边界 ×2 流派、大运 7 案例 ×2 性别）**，外部锚点验证公开命例（毛泽东 1893-12-26 辰时 → 癸巳甲子丁酉甲辰），引擎不变量测试 122095 项（分数 0-100、档位一致、建议 id 去重+档位兜底不漏、大运方向与 60 甲子序列、节气界年月柱切换、0-95 岁覆盖），jsdom 端到端 DOM 测试。判词框架以盲派十神组合做功为基准，旺衰用忌取子平通法，全部规则附典籍出处。

## 环境（一次性）

```bash
cd <skill目录> && sh scripts/setup.sh          # 安装 lunar-typescript/lunar-lite/esbuild
sh scripts/setup.sh --with-tests               # 额外装 jsdom（DOM 测试）
```

## 快速开始

```bash
# 场景 A：全交付物 CLI（推荐）——输出目录含 交互HTML + 全量JSON + 年表CSV + 当年流年详批MD
node scripts/cli.mjs --solar 1987-10-31 --time 6 --gender 男 --name 张三 --out-dir /tmp/out

# 场景 B：农历生日 + 闰月 + 晚子时归次日（通行派）+ 推演到100虚岁 + 指定流年详批
node scripts/cli.mjs --lunar 1975-6-9 --leap --time 12 --gender 女 \
  --day-divide forward --years 100 --focus-year 2026 --out-dir /tmp/out

# 场景 C：只构建交互排盘 HTML
npm run build /tmp/盘.html

# 场景 D：重跑全部测试（改代码后必跑）
npm test
```

## 参数（灵活性）

| 参数 | 取值 | 说明 |
|---|---|---|
| `--solar/--lunar` | YYYY-M-D | 二选一必填；lunar 配 `--leap` 为闰月 |
| `--time` | 0-12 | 时辰序：0早子…11亥，12=晚子时(23-24点) |
| `--gender` | 男/女 | 影响大运顺逆（阳男阴女顺排） |
| `--day-divide` | current(默认)/forward | 晚子时归属：current=日柱归当日、时柱按次日日干起遁（盲派实践）；forward=日柱时柱俱进次日（通行） |
| `--years` | 40-120（默认96） | 推演虚岁上限，默认覆盖周岁 0-95 |
| `--focus-year` | 农历年号 | 流年详批 MD 的目标年 |
| `--out-dir` | 目录 | 交付物输出位置 |
| `--no-html` | flag | 跳过交互 HTML |

## 交付物（详细）

| 文件 | 内容 |
|---|---|
| `*.html` | 单文件交互排盘：四柱卡（干支/十神/藏干十神/十二长生）、盲派组合判词、神煞+调候、大运 12 步表、八维生涯剖面、96 年年表（每行展开 8 维建议卡 + 4 节气季评分与建议）、年段快筛、方法论弹窗、免责声明 |
| `*.json` | 全量结构化数据：input/chart(排盘+起运)/ana(旺衰用忌+组合+判词lines)/table(96年×4季×8维分数与建议) |
| `*-年表.csv` | UTF-8 BOM，96年×47列：干支/虚岁/周岁/大运/流年干十神/8 年维分/32 季维分，可直接 Excel 透视 |
| `*-流年详批.md` | 指定流年：总论/人生阶段/八维建议/四季（含节气月柱干支）逐维建议 |

## 口径（重要）

- **节气界**：年柱以立春交接精确时刻、月柱以 12 节交接时刻为界（非农历正月初一）
- **虚岁**=农历年差+1，周岁≈虚岁-1；默认推演虚岁 1-96（周岁 0-95）
- **季度**=节气季：春=立春~立夏、夏=立夏~立秋、秋=立秋~立冬、冬=立冬~立春，每季含 3 个节气月柱
- **起运折算**：出生距节令天数÷3=年，余×4=月，再余×30=天
- **时辰**：23-24 点为晚子时，归属流派见 `--day-divide`

## 定制指引

- **判词/组合/建议文本**：`assets/kb.mjs`（SHISHEN 十神、COMBO_RULES 盲派组合、BAND_ADVICE 档位建议、AGE_STAGES 阶段议题，含典籍出处）
- **维度与权重**：`assets/kb.mjs` 的 `DIMENSIONS`（8 维：事业财运婚恋家庭健康学业社交心性）
- **评分模型**：`assets/engine.mjs` 顶部常量（得令 ±35/25/15、通根系数、十神维度权重 SS_DIM、宫位定向 POS_DIM_HIT、大运×1.0/流年×0.6/流月×0.5）
- **档位阈值**：70/40（hi/mid/lo），见 engine 的 band 建议

## 验证与测试（改必跑）

`npm test` 依次跑：排盘三源交叉验证（verify.mjs，60087 断言）→ 引擎不变量（test-engine.mjs，122095 项）→ DOM 端到端（test-dom.mjs，jsdom）。

## 方法论

盲派/子平流派取舍、评分模型全表、十神维度权重、不重不漏机制、起运与晚子时口径、局限与免责：见 [references/methodology.md](references/methodology.md)。

## 交付要求

1. 交付给用户时**必须**附免责声明（模板见 methodology.md 末尾）。
2. 交付物为生成文件本体（computer:// 链接），中间产物放工作目录外。
3. 未跑 `npm test`（至少 verify + test-engine）不得宣称结果可靠。

## 故障排查

- `Cannot find package 'lunar-typescript'` → 未跑 setup.sh，或 cwd 不在 skill 目录。
- `Named export 'DIMENSIONS' not found` → 文件被存成 .js，本引擎全部使用 .mjs。
- 时辰不确定 → 让用户确认出生钟点；时辰错则时柱十神全错，建议让用户提供最接近的时段。
- 真太阳时：本引擎不做经度校正，出生地偏离东经 120° 较远时时柱可能偏差一位（局限已声明）。
