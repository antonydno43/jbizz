# JAI evaluation & quality gate

Run: `npx vitest run tests/unit/jai.test.ts` (part of CI; a failure blocks the build).

**Dataset:** `src/engine/jai/dataset.ts` generates labeled commands from hand-written templates × names/amounts/SKUs × politeness variants — ≥300 per language (en, hinglish, hi), plus negative ("unknown") examples.

**Gate (`QUALITY_GATE` in `evaluate.ts`):** accuracy ≥ 0.90 · macro-F1 ≥ 0.88 · entity accuracy ≥ 0.90 · false-positive rate on non-commands ≤ 0.05 · expected calibration error ≤ 0.25 · ≥ 300 examples per language · per-language accuracy ≥ 0.88.

**Latest local result:** n=2097 · accuracy 1.000 · macro-F1 1.000 · entity accuracy 1.000 (1032 checked) · FPR 0.000 · ECE 0.199.

## ⚠ How to read these numbers
The dataset is **synthetic and written by the same author as the lexicon and rules**, so perfect scores mean "the engine handles the phrasings its authors anticipated" — **not** 100% accuracy on real users.
Expect lower real-world accuracy on free-form phrasing. Treat the gate as a regression guard, and replace/extend the data with real, consented `engine_feedback` examples (per organization) before relying on accuracy claims.
Calibration was fitted on this same synthetic set and will likely be over-confident on real data.

Spec examples are asserted individually in `tests/unit/jai.test.ts` ("JAI parsing (spec examples)").
