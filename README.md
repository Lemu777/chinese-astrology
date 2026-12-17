# chinese-astrology · 紫微斗数 × 八字 · 双盘互证 · 完整命书 · 逐季命书

A single agent skill with **five modes**: a verified **Zi Wei Dou Shu (紫微斗数)** engine, a verified **BaZi (八字)** engine, a **hybrid mode** that cross-validates both year by year across 8 life dimensions, a **full-book mode** that threads everything into one sourced long-form life book, and a **quarter-book mode** that reads age 0–100 season by season (404 quarters, each with a connected verdict). v1.1 adds a sourced classical-text layer; v1.2 adds the season-by-season book (below).

> 紫微斗数排盘 ｜ 八字排盘 ｜ 双盘互证（同盘同问、逐年对齐、共振/分歧判定）｜ 完整命书（六卷长篇、逐条标注典籍出处）｜ 逐季命书（0–100 岁、每季一段详批）

## v1.1 典籍深化层（全部可核验，逐条标注等级）

新增内容**只进判词与解读，不参与安星、排盘与评分**，历史验证结果保持不变。

| 体系 | 新增 | 来源 | 等级 |
|---|---|---|---|
| 紫微 | 《全书》原文格局 47 条、十四主星分宫断语 | [维基文库《紫微斗數全書·卷一》](https://zh.wikisource.org/wiki/紫微斗數全書/卷一) | 古籍原文（最高） |
| 紫微 | 四化落十二宫 | [紫微麥](https://www.ziwei.my/?p=14146/)、[星尘算命](https://m-zw.kvov.com/sswzx.php?id=5323333666655555735) | 近现代整理（参考级，已单独标注） |
| 八字 | 《穷通宝鉴》十干十二月 120 组调候 | [维基文库《穷通宝鉴》](https://zh.wikisource.org/zh-hant/窮通寶鑑) | 原典（甲木、丁火各月已逐字回核） |
| 八字 | 《子平真诠》八格成/败/救应/取运 | [算准网](http://suanzhun.net/book/300.html) | 原典 |
| 八字 | 十神六亲与宫位类象、《三命通会》判词 | 维基文库等 | 原典 |
| 八字 | 天德/月德贵人 | [卜易居](https://www.buyiju.com/bzzs/szss.html) | 高（相对），仅作辅助象 |

**诚实性纪律**：异文单列不冒充定本（甲木卯月调候三说）；原典用语保留（「伤官见官，祸患百端」而非民间「为祸百端」）；「英雄独压万人」归回原典「二月甲木阳刃驾杀见财」条；神煞分级，红艳/十恶大败/孤鸾/阴阳差错等民俗堆砌不纳入主判词；段建业原著、王亭之/陆斌兆讲义原书未取得，网络整理只作旁注。

## v2.0.1 强弱判定纠错（重要）

修复两处此前从未被测试覆盖的底层 bug：

1. **藏干表索引错误**：`oracle.mjs` 的 12 支藏干中有 8 支的干索引与其自身注释矛盾（如「未」注释己丁乙、数组却作己丙辛），会凭空造出日主余气根、系统性抬高身强判定。已按《渊海子平》人元司事表校正为通行藏干。
2. **财月符号写反**：强弱判定中「日主克月令（财当令）」原为 `strength += 5`，方向反了——财当令是日主失令耗身，应与官杀同为减分。已改为 `-25`。

**影响**：财格身弱者不再被误判为身强、喜用不再全反（如辛金生寅月，修复前误判身强喜火水木，修复后正确为身弱喜土金）。排盘四柱不受影响（藏干只用于十神/旺衰，三源交叉 60087 组仍全过）。

**测试盲区披露**：既有「三源交叉」只验证四柱/大运/节气算术，不覆盖藏干与旺衰真值；这两处 bug 长期未被测出。本版新增旺衰自洽审查（身强喜克泄耗、身弱喜生扶的多盘不变量）作为补充，但旺衰本身属经验推断、无客观真值，仍应结合人工核验。

## 逐季命书（0–100 岁）

`scripts/quarter-book.mjs` 把周岁 0–100 拆成 **404 季**。每季给出：公历时段与季令 → **「这季怎么说」**（当季引动、阶段落点、人生阶段提醒）→ 八维合成评分表 → **行动清单**（优先做 / 要留心 / 身体提醒）→ **可追溯附录**（每条结论的出处与推理链）。

### v2.1 证据驱动叙述层（默认，去模板化）

旧叙述层（`scripts/narrative.mjs`）按「分数档位 → 固定话术」拼装，同一档位永远同一句，逐季复读、无实用价值。默认的证据驱动层改由四个新模块协作，**结论来自具体盘面证据而非分数档位**：

| 模块 | 职责 |
|---|---|
| `scripts/evidence.mjs` | 把两引擎输出归一成带 `source/tier/polarity/weight` 的证据单元；丢弃档位套话 |
| `scripts/rules.mjs` | 星×化×宫规则库（约 280 条）+ 十神×宫位 + 盲派做功，每条是「若盘面则人事+应对」 |
| `scripts/reasoning.mjs` | 证据 → 结论，输出 `claim/action/reasoning/confidence/evidenceRefs`；多信号门槛（孤证降级）、置信度分级、吉凶冲突显式呈现 |
| `scripts/evidence_narrative.mjs` | 变化优先（只讲相对上一季的新引动）+ 人生阶段语境层（10 段：童蒙→高寿）+ 密度分级（宁缺勿凑） |

**可验证的改善**（同一命例 0–100 岁对照，旧 `--template` vs 新默认）：

| 指标 | 旧模板版 | v2.1 证据版 |
|---|---|---|
| 空泛套话命中（「引动这一块 / 万物往上走」等） | 55 次 / 44 季 | **0 次 / 404 季** |
| 「一句话提醒」去重率 | 4.5% | **39.4%** |
| 人生阶段落点去重率 | 无 | 19.8% |

- **讲人话**：每条结论都落在具体人事（「武曲主钱财与执行，把机会和资源带到财帛」），带出处与置信度；措辞用「容易 / 倾向 / 宜」，不作确定性预言。
- **同盘异读**：同一个「贪狼化禄落迁移宫」，19 岁读作升学定向的人缘机会、39 岁读作事业盛期的对外拓展、74 岁读作颐养期的社交连接——相同四化在不同人生阶段落到不同现实抓手，跨十年不再逐字复读。
- **可追溯**：每条结论可用 `<sub>依据：…</sub>` 回答「从哪宫哪星哪层推出」；并标注支持该结论的流派（中州派·四化 / 三合派·《紫微斗数全书》 / 《穷通宝鉴》调候 / 《子平真诠》格局 / 子平·盲派十神宫位等）。**置信度 < 0.40 或仅有单一信号（孤证）的结论不进正文**，统一移入书末「附录 · 低置信度与待验证线索」。
- 紫微按农历四季、八字按节气四季，两套口径并列，不强行合并月令。「全年互证等级」为整段人生统计，「档位」为当季强弱，正文已标明。
- `--brief` 出逐季速览表；`--end-age N` 调整终点（引擎上限 119）。`--template` 可切回旧模板版做对照。**叙述层只做语言编织，不改动排盘与评分内核，三层回归保持全绿。**

### v2.2 贝叶斯先验问卷（50 题，含「不确定/忘记」）

占卜不是从零猜。`scripts/bayes_prior.mjs` + `scripts/consult.mjs` 在起盘前先问 **50 题**（7 组：人生坐标 / 事业学业 / 财务资源 / 感情家庭 / 健康作息 / 人际社交 / 心境决策），把可自报的现实状况转成八维先验，命盘输出作为**似然**，按赔率相乘得后验：

```
posterior odds = prior odds × Bayes factor
logit(P_post)  = logit(P_prior) + k · logit(命盘分 / 100)      // 默认 k = 0.55
```

- **每题都可选「不确定 / 记不清」**：选它不提供信息（LR = 1），不更新先验——绝不强迫作答。也可整卷不答（平坦先验 50%），行为与旧版一致。
- **可靠性**：题目行为化、时间锚定（过去 12 个月 / 最近 3 个月）、选项互斥；单维累计对数似然比用 `tanh` 收缩到 ±1.8，避免题量堆叠出武断先验；卷首展示 `作答数 / 有效信息 / 跳过数 / 可靠度`。
- **问卷结构**：每题带 `why`（为什么问）与主维度，可 `--print-survey` 审阅全部 50 题；进度逐题落盘，支持 `--resume` 续答。
- **交互问诊**：

```bash
node scripts/consult.mjs --solar 1987-10-31 --time 6 --gender 男 --out-dir OUT
# 只看问卷： node scripts/consult.mjs --print-survey
# 已有答案： node scripts/consult.mjs --solar ... --answers prior-answers.json
```

- 生成物中：卷首多出「贝叶斯先验」表（先验概率 / 观察题数 / 关注权重）；每季八维表变为 `紫微 / 八字 / 原始合成 / 后验 / 贝叶斯因子`，并保留原始分可对照；每季标题与表头都带 **年份·虚岁/周岁·公历时段**。

## Why

Zi Wei and BaZi are independent axiom systems. When both independently agree on a trend, that's signal reinforcement; when they diverge, confidence should drop and decisions should lean on real-world feedback. This skill makes that cross-validation mechanical instead of vibes-based:

- Both engines expose the same public contract: `fullReport(input, opts) → { ana, table }` where `table.years[]` carry `{ lunarYear, ganzhi, decade|dayun, dims: {dimId: {score, sugg}} }` over the same 8 dimension ids (`career/wealth/love/family/health/study/social/mind`) scored 0–100 with identical band thresholds (≥70 hi, <40 lo).
- The hybrid layer treats that contract as the only coupling point — **neither sub-engine was modified** to make hybrid work.

## Verification (all green)

| Layer | Check |
|---|---|
| Zi Wei engine | independent star-assignment oracle × iztro cross-check **267/267**, engine invariants, year-table alignment vs iztro |
| BaZi engine | ganzhi arithmetic oracle × lunar-typescript × lunar-lite **60087/60087** (incl. solar-term boundaries), **122,095** invariant checks, external anchor charts, jsdom end-to-end |
| Hybrid | statistics unit tests (pearson/classifier edges), synthetic alignment waveforms (same → corroborated, inverted → divergent + conflicts), real-chart integration (82-year alignment, seamless decade timeline, determinism), CLI end-to-end artifact checks — **10 test groups** |
| Full book / Quarter book | consume the three verified outputs only; zero new algorithms — no engine change, regression covered by the three suites above |

Run everything: `npm test` (three suites, ~minutes).

## Quick start

```bash
sh scripts/setup.sh          # installs root + both sub-engine deps
sh scripts/setup.sh --with-tests   # + jsdom for DOM tests
```

**Mode 1 — Zi Wei only**

```bash
node modes/ziwei/scripts/cli.mjs --solar 1987-10-31 --time 6 --gender 男 --out-dir OUT
# 农历: --lunar 1987-10-31 --leap ; 流派: --school zhongzhou ; --day-divide forward|current
```

**Mode 2 — BaZi only**

```bash
node modes/bazi/scripts/cli.mjs --solar 1987-10-31 --time 6 --gender 男 --out-dir OUT
```

**Mode 3 — Hybrid cross-validation**

```bash
node scripts/hybrid.mjs --solar 1987-10-31 --time 6 --gender 男 --out-dir OUT
# --years 82 (40-120) forces BOTH engines to the same horizon;
# --day-divide is forced onto both engines (default current, blind-school);
# --focus-year 2026 picks the synthesis year; --no-html skips the interactive page.
```

**Mode 4 — Full life book (v1.1)**

```bash
node scripts/full-book.mjs --solar 1987-10-31 --time 6 --gender 男 --out-dir OUT
# One sourced Markdown: 卷一 紫微命盘（十二宫逐宫 + 古籍格局 + 分宫断语）
#                      卷二 八字命局（调候120组 + 八格 + 六亲 + 神煞）
#                      卷三 大限×大运  卷四 逐年逐季双盘详批
#                      卷五 八维一生走势  卷六 重点年与综合建议
# --no-year-detail 出 43KB 速览版；默认全量约 4MB（82 年逐年逐季）。
```

**Mode 5 — Season-by-season life book (v1.2)**

```bash
node scripts/quarter-book.mjs --solar 1987-10-31 --time 6 --gender 男 --out-dir OUT
# 周岁 0-100 共 404 季，每季一段详批（时段/运限/四化/季令/总断/八维/旺弱/指引）
# --end-age 100 调整终点 (engine cap 119) ; --brief 出逐年四季速览表
# 默认全量约 1.8 MB；童蒙阶段自动改为养育口径。
```

Each mode writes self-contained artifacts to `--out-dir`:

| File | Contents |
|---|---|
| `*-互证.html` | single-file interactive report (both engines compute **in-browser**, ~1.8 MB): dual-curve charts per dimension (Zi Wei red / BaZi blue, 70/40 band zones), corroborated/divergent badges, resonance & conflict year lists, decade×dayun alignment table, per-year synthesis |
| `*-互证.json` | full aligned data: per-year dual scores + band relations, per-dim metrics (Pearson r / band agreement / mean gap), events, merged timeline |
| `*-互证年表.csv` | UTF-8 BOM, years × 43 columns, pivot-ready |
| `*-YYYY合成详批.md` | consistency overview, per-dimension verdicts, event years, decade alignment, synthesized advice with confidence levels |
| `*-完整命书.md` | full life book: 6 volumes, sourced classical layer, year-by-year detail |
| `*-0-100岁逐季命书.md` | 404 season verdicts + life overview; each quarter carries period, luck, four transformations, 8-dim synthesis and guidance |

Prebuilt standalone apps: `dist/双盘互证.html` (hybrid), `modes/ziwei/dist/…` and `modes/bazi/dist/…` — open directly in a browser, no install needed.

## Hybrid methodology

1. **Same chart, same question** — identical birth data, forced same horizon (`--years`) and midnight rule (`--day-divide`) into both engines.
2. **Year-by-year alignment** — tables intersect on lunar year (virtual ages coincide by construction), dimension ids and score scales are isomorphic, so scores are directly comparable.
3. **Verdict per dimension** — Pearson r × band-agreement rate → `corroborated` (r ≥ 0.45 ∧ agree ≥ 55%) / `divergent` (r ≤ −0.15 ∨ agree ≤ 35%) / `independent`.
4. **Event extraction** — same-band-hi years = resonance highs; same-band-lo = resonance lows; hi-vs-lo = conflicts (low confidence, tagged which school is optimistic).
5. **Timeline merge** — Zi Wei decade palaces (10-yr limits) × BaZi dayun (10-yr pillars) merged into contiguous segments.
6. **Synthesis** — same band → high-confidence advice; adjacent bands → take the conservative band; conflict → small-step experimentation, real feedback decides.

Thresholds and dimension lists are one place to customize: `hybrid/engine.mjs` (`classifyDim`, `DIM_IDS`).

## Layout

```
SKILL.md                 ← agent skill entry: 3-mode router (ziwei|bazi|hybrid)
scripts/hybrid.mjs       ← hybrid CLI (only new runtime code)
hybrid/                  ← engine.mjs (pure cross-validation core) · report.mjs · ui.mjs · template.html · bundle.mjs · tests/
modes/ziwei/             ← untouched Zi Wei engine (12 palaces, star oracle, grades, MODE.md docs)
modes/bazi/              ← untouched BaZi engine (blind-school combos + ZiPing quantification, MODE.md docs)
scripts/setup.sh · run-tests.sh · package.json
```

## Caveats & disclaimer

- Corroborated ≠ destiny; divergent ≠ error. These are two classical models, not forecasts. All output is for self-reflection and planning only — **not** medical, investment, legal, or psychological advice.
- Without a reliable birth hour both charts are void; confirm the birth time first. No true-solar-time correction (see `modes/bazi/MODE.md`).
- Hybrid requires overlapping horizons; the CLI enforces a single `--years`/`--day-divide` across both engines precisely so comparison stays meaningful.

## License

MIT © 2026 Lemu777
