# chinese-astrology · 紫微斗数 × 八字 · 双盘互证

A single agent skill with **three modes**: a verified **Zi Wei Dou Shu (紫微斗数)** engine, a verified **BaZi (八字)** engine, and a **hybrid mode** that feeds the same birth data through both engines and cross-validates the results year by year across 8 life dimensions.

> 紫微斗数排盘 ｜ 八字排盘 ｜ 双盘互证（同盘同问、逐年对齐、共振/分歧判定）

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

Each mode writes self-contained artifacts to `--out-dir`:

| File | Contents |
|---|---|
| `*-互证.html` | single-file interactive report (both engines compute **in-browser**, ~1.8 MB): dual-curve charts per dimension (Zi Wei red / BaZi blue, 70/40 band zones), corroborated/divergent badges, resonance & conflict year lists, decade×dayun alignment table, per-year synthesis |
| `*-互证.json` | full aligned data: per-year dual scores + band relations, per-dim metrics (Pearson r / band agreement / mean gap), events, merged timeline |
| `*-互证年表.csv` | UTF-8 BOM, years × 43 columns, pivot-ready |
| `*-YYYY合成详批.md` | consistency overview, per-dimension verdicts, event years, decade alignment, synthesized advice with confidence levels |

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
