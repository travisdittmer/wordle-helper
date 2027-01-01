# Answer probabilities and historical performance

**Use the adaptive model with the wider candidate pool.** All three versions solved all 2,021 puzzles. The selected model saved 278 guesses relative to milestone 1, a 3.96% reduction. Of that improvement, 263 guesses came from the weighting change alone. The selected version solved 1,325 puzzles by turn three, up from 1,106. Five- or six-guess finishes fell from 102 to 79.

| Full search policy | Total guesses | Mean | By three | Six guesses | Last 200 mean |
|---|---:|---:|---:|---:|---:|
| Fixed weights (milestone 1) | 7,012 | 3.470 | 54.73% | 13 | 3.495 |
| Adaptive weights, old filter | 6,749 | 3.339 | 64.08% | 17 | **3.250** |
| Adaptive weights, wider pool | **6,734** | **3.332** | **65.56%** | 13 | 3.295 |

## What changed

The [model](../src/lib/wordle/prior.ts) first estimates three group probabilities. Each puzzle uses up to 120 preceding puzzles and 20 smoothing observations split 18.5, 0.5 and 1 between unused curated words, repeats and new outside-list words. A rare word that appears twice counts as a repeat on its second appearance. Empty groups have their budget distributed proportionally among the others.

Within each group the model normalizes relative word weights just once. Each clue then eliminates incompatible words. A shrinking group loses probability as evidence goes against it. Repeats favor earlier first appearances and get a further discount after the second appearance. Unused words get fixed familiarity bands from [SUBTLEX-US](https://github.com/words/subtlex-word-frequencies), with additional discounts for likely names and inflections outside the curated list. These weights are estimates. The subtitle corpus can underrepresent ordinary words from other contexts.

The opening search still uses the curated list plus previous answers. Both adaptive variants use the same opening and decision rules. The old filter adds wider matches at 20 or fewer main candidates. The selected version admits all compatible legal words after the first clue. This keeps real answers visible even when uncommon. For example, the old filter left MOOCH out after all-gray RAISE on puzzle 1700. The new solver played RAISE, CLOMB, MOOCH in three. On puzzle 1792 it took six for MOVER where the baseline took three.

## Interpreting the evidence

- The snapshot spans June 19, 2021 through December 30, 2026. We verified all 68 appended records against their NYT dates and puzzle numbers. All runs used the same frozen 2,309-word list and contemporary 14,855-word guess dictionary. Each turn used full search settings. Each run's 2,021 traces were checked for answer alignment, past counts, legal guesses and actual wins.
- The first 1,821 puzzles informed the familiarity bands and repeat model. The final 200 (June 14 through December 30, 2026) were reserved from coefficient tuning. The model updates from earlier puzzles in that block as they become available. We inspected recent coverage when proposing the wider pool. This is a retrospective comparison, with the same present-day dictionary throughout. A future untouched window will provide a stronger test.
- The wider pool saved 24 guesses on the first 1,821 games versus adaptive weights alone and had three fewer six-guess finishes. It cost nine extra guesses on the last 200. The 95% paired interval for the incremental full-history benefit spans −0.0163 to +0.0312 guesses per game. The evidence for the probability change is stronger than for widening the pool. We chose wider coverage because it avoids eliminating valid answers, with the best development mean and fewer last-turn finishes among the two adaptive variants.
- Performance varies by answer type. On 35 repeats the selected model saved 28 guesses. On 91 outside-list debuts it saved 31. On 1,895 curated debuts it saved 219, though six-guess finishes in that group rose from three to eleven. A perfect historical solve rate cannot guarantee future wins.

## Paired comparison (full)

A is milestone-1. B is wide. Losses count as seven guesses. Groups overlap.

| Puzzles | Run | Played | Solved | Losses | Mean | By three | In five | In six |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| All | A | 2021 | 100.00% | 0 | 3.470 | 54.73% | 89 | 13 |
| All | B | 2021 | 100.00% | 0 | 3.332 | 65.56% | 66 | 13 |
| Before holdout | A | 1821 | 100.00% | 0 | 3.467 | 54.42% | 75 | 10 |
| Before holdout | B | 1821 | 100.00% | 0 | 3.336 | 65.02% | 53 | 12 |
| Last 200 (from #1821) | A | 200 | 100.00% | 0 | 3.495 | 57.50% | 14 | 3 |
| Last 200 (from #1821) | B | 200 | 100.00% | 0 | 3.295 | 70.50% | 13 | 1 |
| From #1688 | A | 333 | 100.00% | 0 | 3.514 | 57.96% | 27 | 8 |
| From #1688 | B | 333 | 100.00% | 0 | 3.249 | 74.17% | 16 | 3 |
| Repeated answers | A | 35 | 100.00% | 0 | 4.400 | 14.29% | 13 | 3 |
| Repeated answers | B | 35 | 100.00% | 0 | 3.600 | 42.86% | 2 | 0 |

Positive savings favor B. Better, tied and worse count puzzles by B’s score relative to A.

| Puzzles | Better | Tied | Worse | Total saved | Saved per game | 95% interval |
|---|---:|---:|---:|---:|---:|---:|
| All | 539 | 1210 | 272 | 278 | 0.1376 | 0.1069 to 0.1677 |
| Before holdout | 478 | 1093 | 250 | 238 | 0.1307 | 0.0977 to 0.1636 |
| Last 200 (from #1821) | 61 | 117 | 22 | 40 | 0.2000 | 0.1050 to 0.2950 |
| From #1688 | 110 | 187 | 36 | 88 | 0.2643 | 0.1802 to 0.3483 |
| Repeated answers | 21 | 10 | 4 | 28 | 0.8000 | 0.4286 to 1.1714 |

Paired percentile bootstrap with 10000 draws and seed 20260923. Intervals treat puzzles as independent and measure uncertainty in mean savings within each sample.

## Probability checks

| Puzzles | Evidence | Model | N | Misses | Log loss in bits (covered) | Brier (all) |
|---|---|---|---:|---:|---:|---:|
| All | All legal words | Fixed | 2021 | 0 | 11.5474 | 0.999461 |
| All | All legal words | Mixture | 2021 | 0 | 10.5523 | 0.999171 |
| All | RAISE | Fixed | 2020 | 71 | 4.7732 | 0.928379 |
| All | RAISE | Mixture | 2020 | 71 | 4.4986 | 0.911407 |
| All | RAISE (wide) | Fixed | 2020 | 0 | 5.5587 | 0.935439 |
| All | RAISE (wide) | Mixture | 2020 | 0 | 4.7048 | 0.910840 |
| All | RAISE + CLOUT | Fixed | 2019 | 1 | 1.9728 | 0.550020 |
| All | RAISE + CLOUT | Mixture | 2019 | 1 | 1.4279 | 0.478126 |
| All | RAISE + CLOUT (wide) | Fixed | 2019 | 0 | 1.9869 | 0.550230 |
| All | RAISE + CLOUT (wide) | Mixture | 2019 | 0 | 1.4316 | 0.478117 |
| Last 200 | All legal words | Fixed | 200 | 0 | 12.1235 | 0.999437 |
| Last 200 | All legal words | Mixture | 200 | 0 | 10.8309 | 0.999019 |
| Last 200 | RAISE | Fixed | 200 | 40 | 4.3378 | 0.919923 |
| Last 200 | RAISE | Mixture | 200 | 40 | 3.8639 | 0.900399 |
| Last 200 | RAISE (wide) | Fixed | 200 | 0 | 5.9740 | 0.922346 |
| Last 200 | RAISE (wide) | Mixture | 200 | 0 | 4.9017 | 0.893302 |
| Last 200 | RAISE + CLOUT | Fixed | 199 | 0 | 2.3710 | 0.584611 |
| Last 200 | RAISE + CLOUT | Mixture | 199 | 0 | 1.6188 | 0.475683 |
| Last 200 | RAISE + CLOUT (wide) | Fixed | 199 | 0 | 2.3710 | 0.584611 |
| Last 200 | RAISE + CLOUT (wide) | Mixture | 199 | 0 | 1.6188 | 0.475683 |

Lower scores are better. The all-legal row is a diagnostic that extends each model over the same whole vocabulary before any clues. Actual opening search uses the main pool. RAISE and CLOUT are fixed diagnostic guesses, independent of each solver's choices. Rows exclude games already solved by a diagnostic guess. “Misses” counts true answers absent from the candidate pool. Any misses make unconditional log loss infinite, so compare covered log loss only on identical supports. The multiclass Brier score includes missed answers. Wide rows include every consistent legal word for both sets of weights.

## Reproduction

Run the [README commands](../README.md#comparing-probability-models) using this snapshot. The benchmark stores the exact per-game guesses under the gitignored `benchmark/results/` directory. The three runs used the working tree based on `a76042d` with corpus SHA-256 `6f67496113a4f4a6bb52b3d212021b38bcf22be473e1249f22f86b73dbe33173`. Parallelism changes timing only. Compare on puzzle scores, since runs overlapped on the same machine.
