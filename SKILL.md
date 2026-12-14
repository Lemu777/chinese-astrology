---
name: chinese-astrology
description: Dual-verified Chinese astrology skill with three modes sharing one verified core per school - (1) ziwei: Zi Wei Dou Shu 紫微斗数 12-palace chart & life-fortune engine, (2) bazi: BaZi 四柱 blind-school combo readings + ZiPing strength quantification, (3) hybrid: same birth data through BOTH engines, year-by-year cross-validation of 8 life dimensions with consensus/conflict verdicts, resonance years and a decade-alignment timeline. All modes output interactive HTML/JSON/CSV/Markdown. Invoke for 紫微斗数、八字、四柱、排盘、命盘、命理分析、运势、流年、大限、大运、星曜、十神、用神、双盘互证、交叉验证 requests.
---

# 中文命理三模式：紫微斗数 · 八字 · 双盘互证

一个 skill，三模式：紫微与八字是两套**各自独立通过三层实测验证**的完整引擎；hybrid 模式把同一份出生数据同时喂给两个引擎，按农历年逐位对齐八维评分，给出互证/分歧判定、共振与冲突年份、大限×大运时间轴与合成建议。子引擎零改动，只消费其已验证的公开输出。

| 模式 | 引擎可靠性 | 入口 |
|---|---|---|
| ziwei | 独立安星 oracle × iztro 交叉验证 267/267；引擎不变量；流年逐位对齐 iztro | `modes/ziwei/scripts/cli.mjs` |
| bazi | 干支算术 oracle × lunar-typescript × lunar-lite 三源 60087/60087（含节气边界）；122095 项不变量；外部锚点命例 | `modes/bazi/scripts/cli.mjs` |
| hybrid | 对齐/指标/事件纯函数单测 + 双引擎真实盘集成 + CLI 端到端 | `scripts/hybrid.mjs` |

## 环境（一次性）

```bash
cd <skill目录> && sh scripts/setup.sh            # 根依赖 + 两子引擎依赖
sh scripts/setup.sh --with-tests                 # 额外装 jsdom（DOM 测试）
```

离线：`modes/*/dist/*.html` 为两盘已构建成品；互证 HTML 需先 setup 后 `npm run build:hybrid`。

## 模式路由（先问用户要哪种）

- **只要紫微盘**（十二宫、星曜、格局、大限）→ `node modes/ziwei/scripts/cli.mjs --solar 1987-10-31 --time 6 --gender 男 --out-dir OUT`（详见 modes/ziwei/MODE.md）
- **只要八字盘**（四柱、十神、旺衰用神、盲派组合、大运）→ `node modes/bazi/scripts/cli.mjs --solar 1987-10-31 --time 6 --gender 男 --out-dir OUT`（详见 modes/bazi/MODE.md）
- **要双盘互证**（用户说"都看看/互相印证/哪个准/交叉验证"）→ `node scripts/hybrid.mjs --solar 1987-10-31 --time 6 --gender 男 --out-dir OUT`

## hybrid 互证原理

1. **同盘同问**：同一出生数据、同一 `--years`、同一晚子时口径，分别过紫微 `fullReport()` 与八字 `fullReport()`。
2. **逐年逐维对齐**：两表按农历年交集对齐（虚岁天然一致），八维 id 两体系同构（career/wealth/love/family/health/study/social/mind），评分同为 0-100、档位同为 70/40 阈值，直接可比。
3. **一致性指标**：每维 Pearson r × 档位一致率 → 互证（r≥0.45 且一致率≥55%）/ 分歧（r≤-0.15 或一致率≤35%）/ 独立。
4. **事件提取**：同旺年=共振高峰（强信号）、同弱年=共振低谷（防守）、一旺一弱=冲突年（置信度低）。
5. **时间轴对齐**：大限（紫微十年宫位）× 大运（八字十年干支）合并成连续段表。
6. **合成结论**：档位一致→高置信执行；相邻→稳健档；背离→低置信小步试错，并标注哪派乐观。

## hybrid 参数

与两子 CLI 同名参数语义一致：`--solar/--lunar --leap --time --gender --name --school --day-divide --years(40-120,默认82) --focus-year --out-dir --no-html`。`--day-divide` 与 `--years` 由互证 CLI 强制统一传给双引擎（口径不一致则对照无意义）。

## hybrid 交付物

| 文件 | 内容 |
|---|---|
| `*-互证.html` | 单文件交互页（浏览器内双引擎实时计算）：双盘速览卡、8 维双曲线（紫微红/八字蓝，70/40 档位区）、互证/分歧徽章、共振/冲突年表、大限×大运对齐表、指定年合成详批 |
| `*-互证.json` | 全量：align(逐年八维双分+档位+分差)/metrics(r/一致率/均差/判定)/events/timeline |
| `*-互证年表.csv` | UTF-8 BOM，N年×43列：每年 8 维 ×（紫微分/八字分/分差/档位关系），可直接透视 |
| `*-YYYY合成详批.md` | 指定流年：一致性总览、逐维判定、共振冲突年、时间轴、八维合成结论与置信度 |

## 定制指引

- 互证阈值（r/一致率门槛、共振/冲突定义）：`hybrid/engine.mjs` 顶部 `classifyDim` 与常量
- 维度名单与中文名：`hybrid/engine.mjs` `DIM_IDS/DIM_NAMES`（两子引擎维度改动后需同步）
- 互证页样式与文案：`hybrid/template.html`、`hybrid/ui.mjs`
- 子引擎全部定制项见 `modes/*/MODE.md` 与 `modes/*/references/methodology.md`

## 验证与测试（改必跑）

`npm test` 依次：紫微三层 → 八字三层 → 互证（统计基元单测、双盘对齐不变量、事件与时间轴完整性、CLI 端到端产物校验）。只改互证层可单跑 `node hybrid/tests/test-hybrid.mjs`。

## 交付要求

1. 交付给用户时**必须**附免责声明（模板见 modes/*/references/methodology.md 末尾）。
2. 交付物为生成文件本体（computer:// 链接），中间产物放工作目录外。
3. 未跑 `npm test` 不得宣称结果可靠；hybrid 结论必须同时呈现互证与分歧，不得只报一致面。

## 局限与免责

- 两套体系是不同公理系统：互证=两套独立模型同向（信号增强），分歧=模型间张力（置信度降低），**都不是对未来的断言**。
- 时辰不确定则两盘俱废，先让用户确认出生钟点；真太阳时不校正（见 bazi MODE.md 局限）。
- 命理模型仅供自我反思与规划参考，不构成医疗、投资、法律或心理建议。
