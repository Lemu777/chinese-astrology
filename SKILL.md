---
name: chinese-astrology
description: Dual-verified Chinese astrology skill with five modes sharing one verified core per school - (1) ziwei: Zi Wei Dou Shu 紫微斗数 12-palace chart & life-fortune engine, (2) bazi: BaZi 四柱 blind-school combo readings + ZiPing strength quantification, (3) hybrid: same birth data through BOTH engines, year-by-year cross-validation of 8 life dimensions with consensus/conflict verdicts, resonance years and a decade-alignment timeline, (4) full-book: a multi-volume life book threading palace analyses, classical text excerpts, decade/luck transitions and year-by-year readings into one sourced Markdown document, (5) quarter-book: a season-by-season life reading from age 0 to 100 (404 quarters), each quarter with period, decade luck, yearly palace & four transformations, season command, 8-dimension synthesis, strong/weak dimension detail and action guidance. v1.1 adds sourced classical layers (紫微斗数全书格局/分宫断语, 穷通宝鉴120组调候, 子平真诠八格, 三命通会判词, 四化落宫). Invoke for 紫微斗数、八字、四柱、排盘、命盘、命理分析、运势、流年、大限、大运、星曜、十神、用神、调候、双盘互证、交叉验证、完整命书、逐季运势、季度详批、一生详批、逐季命书、0到100岁 requests.
---

# 中文命理五模式：紫微斗数 · 八字 · 双盘互证 · 完整命书 · 逐季命书

一个 skill，五模式：紫微与八字是两套**各自独立通过三层实测验证**的完整引擎；hybrid 模式把同一份出生数据同时喂给两个引擎，按农历年逐位对齐八维评分，给出互证/分歧判定、共振与冲突年份、大限×大运时间轴与合成建议；full-book 模式把命盘、典籍判词、运限与逐年流年贯通成一份长篇命书；quarter-book 模式把周岁 0–100 拆成 404 个季度，每季给出带运限、四化、季令与八维合成的连贯详批。**所有模式只消费已验证输出，排盘与评分内核零改动。**

| 模式 | 引擎可靠性 | 入口 |
|---|---|---|
| ziwei | 独立安星 oracle × iztro 交叉验证 267/267；引擎不变量；流年逐位对齐 iztro | `modes/ziwei/scripts/cli.mjs` |
| bazi | 干支算术 oracle × lunar-typescript × lunar-lite 三源 60087/60087（含节气边界）；122095 项不变量；外部锚点命例 | `modes/bazi/scripts/cli.mjs` |
| hybrid | 对齐/指标/事件纯函数单测 + 双引擎真实盘集成 + CLI 端到端 | `scripts/hybrid.mjs` |
| full-book | 消费上述三模式已验证输出，零新增算法；长篇命书生成器 | `scripts/full-book.mjs` |
| quarter-book | 消费上述三模式已验证输出，零新增算法；0–100 岁逐季详批 | `scripts/quarter-book.mjs` |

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
- **要完整命书**（用户说"详细一点/全面批命/写一份完整报告/从命盘到流年都要"）→ `node scripts/full-book.mjs --solar 1987-10-31 --time 6 --gender 男 --out-dir OUT`（六卷长篇；`--no-year-detail` 出速览版）
- **要逐季命书**（用户说"逐季度/每一季/从0到100岁/一生逐季详批/每个季度运势"）→ `node scripts/quarter-book.mjs --solar 1987-10-31 --time 6 --gender 男 --out-dir OUT`（404 季每季一段详批；`--brief` 出逐年四季速览表；`--end-age N` 调整终点）

## quarter-book 逐季命书说明

- 覆盖周岁 0 到 `--end-age`（默认 100，引擎上限 119），跨度 = 终点+1 个虚岁；紫微按农历四季、八字按节气四季，两套口径并列——公历时段取自八字节气季，农历月份取自紫微季，不强行合并月令。
- 每季固定六段：时段与季令 → **这季怎么说**（人话叙述：运限、流年重心、四化引动、最旺最弱场景）→ 八维合成评分表（含全年互证等级）→ 行动清单（优先做 / 要留心 / 身体提醒）→ 引擎逐维建议原文（核对用）。
- `scripts/narrative.mjs` 是独立的**叙述层**：把术语翻成人话（「禄在太阴」→「机会上门，落在长辈与文书」）、把分数翻成生活场景（事业 68 →「不温不火，正是打磨手艺攒作品的阶段」）、把建议变成具体动作；全部用「容易 / 倾向 / 宜」的概率措辞，不作确定性预言。叙述层只做语言编织，不引入任何新算法。
- 话语按年龄段切换：童蒙期（≤17 岁）养育口径、成人期（18–59 岁）事业生活口径、老年期（≥60 岁）退休健康传承口径；同一维度在三套库里说法完全不同，避免对孩子说「争曝光」、对老人说「谈晋升」。
- 星曜、宫位、十神、四化均有口语化转写表；典籍与引擎原始断语保留在「佐证」段，人话正文可逐条回溯到规则来源。
- 「全年互证等级」是整段人生的逐年统计判定，「档位」才是当季强弱，两者口径不同，正文已标明；出生当年按农历年整年推演，出生前月份属回溯性禀赋底色。
- `--brief` 输出逐年四行速览表（每季事业/财富/婚恋/健康分与最旺最弱），用于快速定位后再看详批。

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

## 典籍深化层（v1.1，逐条标注来源与可信度）

新增内容**只进判词与解读，不参与安星、排盘与评分**，两套引擎的历史验证结果保持不变。

| 体系 | 新增内容 | 出处与等级 |
|---|---|---|
| 紫微 | 《全书》原文格局 47 条（部分可自动判定）、十四主星分宫断语、四化落十二宫 | 维基文库《紫微斗數全書/卷一》= 古籍原文（最高）；四化落宫 = 近现代整理（参考级，已单独标注） |
| 八字 | 《穷通宝鉴》十干十二月 120 组调候、《子平真诠》八格成/败/救应/取运、十神六亲与宫位类象、天德/月德贵人 | 维基文库《穷通宝鉴》《滴天髓》《三命通会》= 原典（最高）；神煞仅作辅助象 |
| 互证 | 合成详批并入两引擎当年逐维建议 | 消费已验证输出，无新算法 |

**可靠性纪律**：异文单列不冒充定本（如甲木卯月调候三说）；原典用语保留（「伤官见官，祸患百端」而非民间「为祸百端」）；「英雄独压万人」已归回原典「二月甲木阳刃驾杀见财」条，不再误挂食神制杀。神煞分级：天乙/天德/月德=高（相对），文昌/驿马/华盖/将星/桃花=中，金舆/红鸾天喜=低，红艳/十恶大败/孤鸾/阴阳差错=民俗堆砌不纳入。《滴天髓》任铁樵：「吉凶神煞之多端，何如生克制化之一理。」

**待核实区（未进主判词）**：段建业《盲派命理》原著原文未取得，网络整理只作旁注；王亭之/陆斌兆讲义格局未核对原书；飞宫 144 决等现代口诀为参考级。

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
