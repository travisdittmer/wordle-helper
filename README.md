# Wordle Helper

Solve Wordle faster. Get the best guess instantly, every day.

A mobile-first Wordle solver that simulates follow-up moves and searches endgames exactly. Built with Next.js, installable as a PWA. Live at [wordle.arco42.com](https://wordle.arco42.com).

## How it works

1. **Enter your guess** -- play the suggestion in Wordle or select **Played another word?** to enter your own
2. **Match the colors** -- tap each tile to cycle through gray, yellow, and green to match Wordle's feedback
3. **Get your next guess** -- select **Get next guess** and the solver narrows down possibilities and suggests the best next word

The solver estimates the chances of three kinds of answer from the previous 120 puzzles. The groups are unused curated words, repeats and new words from the wider dictionary. Smoothing keeps a group possible even if it hasn't appeared lately. Within groups, the model considers how familiar the word is, whether it looks like a name or inflection, and when a repeated word first appeared. The app freezes those estimates for the player's local puzzle day. Each clue eliminates incompatible words and redistributes probability among the survivors in proportion to their original weights.

The solver compares eight openings using the current answer probabilities and a precomputed book of follow-up guesses. You can enter any legal first guess. Opening probabilities use the curated list plus previously observed answers. After the first clue the solver considers every legal word that matches all feedback. All percentages are model estimates conditional on the candidates being considered.

On large boards with three to five turns left, the solver screens every legal guess against the 200 most likely answers. It then simulates continuations for up to 24 strong moves plus the eight likeliest answers, using the full remaining distribution. It minimizes expected guesses with a penalty for simulated losses. That penalty rises sharply with three turns left. Explore still ranks words by information gain.

With 14 or fewer candidates, the solver considers every legal normal-mode guess, combines equivalent feedback patterns, and searches the remaining turns. With four or more turns left it extends this search to 22 candidates. For responsiveness, boards with five or more turns left and over 14 words sharing four fixed positions use bounded search instead. Exact search maximizes the estimated chance of solving by guess six, breaking ties by the fewest expected attempts. A loss uses all remaining attempts. Forecasts assume the current candidates, weights and optimal follow-up play. A probe can win this comparison even when it cannot be the answer.

With two guesses left, the solver evaluates every legal guess at any board size. With one left, it chooses the most likely answer.

## Features

- Turn-aware recommendations and endgame forecasts
- Adaptive Answer Zone -- shows the suggestion, a shortlist ranked by estimated chance, "only one word fits", or the solved / out-of-guesses result
- "Why this guess?" analysis drawer -- pattern outcomes and letter coverage, plus a comparison for any guess you type
- Inline instructions until the first successful submission
- Daily progress stored in this browser, including unfinished feedback and the history needed for Undo
- Keyboard entry with Enter to submit from the word field. On focused tiles, Space cycles colors, arrows move between tiles and 0/1/2 set gray/yellow/green
- Visual keyboard tracking letter states
- Editable guess history with Undo and Start over. Corrections replay later guesses and ask before dropping conflicting rows.
- Optional feedback symbols in More options (× gray, ↔ yellow, ✓ green), saved in this browser
- Animated candidate counts, recommendation transitions and a solved tile wave that respect reduced motion
- Top-N guess explorer for power users
- Post-solve shareable emoji grid and a one-line reward sentence
- **Answer history** (`/history`) -- every past Wordle answer with annotations for reused words and rare picks (answers NYT chose from outside the curated answer list)
- Light mode by default, with a dark mode toggle
- Installable as a PWA
- Solver runs client-side in a Web Worker

## Development

```bash
npm install
npm run dev              # start dev server on port 3000
npm run build            # production build
npm run lint             # ESLint
npm run test             # run all tests
npm run benchmark -- --last=50  # replay the last 50 bundled puzzles with the app's policy
npm run benchmark               # replay all bundled puzzles
npm run benchmark:quick         # skip midgame simulations and use a shorter entropy shortlist
```

The app and benchmark share board filtering, weights and recommendations. Each replay uses answers known before that puzzle, including when running a subset. Previously unseen rare answers join the main pool only after their first appearance. Undated manual overrides apply only in the app. Replays use today's bundled legal guess list throughout, so they cannot reconstruct every historical dictionary. Benchmark averages count a loss as seven. Compare runs over the same puzzles in `benchmark/dashboard.html`.

### Milestone 5 experiments

The [milestone 5 comparison](benchmark/2027-01-01-milestone-5.md) covers learned preferences, targeted probes for similar words and expanded exact search. The local default matches `exact-early`. Reproduce the full comparison with the following commands and pass the printed result paths to `benchmark:compare`.

```bash
for config in milestone-4 learned debuts adaptive-strength families expanded exact-early m5-combined focused m5-targeted strength-early production
do
  npm run benchmark -- --workers=5 --config="benchmark/configs/$config.json"
done
npm run benchmark:compare -- baseline.json challenger.json --holdout=200
npm run benchmark:priors -- --holdout=200
```

### Opening book and probability experiments

See the [milestone 4 report](benchmark/2027-01-01-openings.md) for the results. To reproduce individual experiments, replace the config filename with the corresponding name from the report.

```bash
npm run benchmark -- --workers=5 --config=benchmark/configs/milestone-3.json
npm run benchmark -- --workers=5 --config=benchmark/configs/milestone-4.json
npm run benchmark:compare -- baseline.json challenger.json --holdout=200
npm run benchmark:priors -- --holdout=200
```

The browser and benchmark use bundled data. After dictionary changes, run `npm run build:openings` to regenerate the second-guess shortlists from the curated list with an empty history. The `adaptive` option scores openings using those shortlists and current opening probabilities. The `book` option adds suggestions for the actual first clue to the live second-turn search. The two options can be tested separately.

To refresh the [wordfreq bands](public/wordfreq-license.txt), install `wordfreq==3.1.1` in a Python virtual environment and run `python scripts/build-zipf.py`. The generated data uses quarter-point English Zipf frequency bands. Python is only needed for regeneration.

### Comparing search strategies

Run full replays over the same history. The second run changes only the opening. The third changes only the midgame.

```bash
npm run benchmark -- --workers=5 --config=benchmark/configs/wide.json
npm run benchmark -- --workers=5 --config=benchmark/configs/wide-slate.json
npm run benchmark -- --workers=5 --config=benchmark/configs/balanced-entropy.json
npm run benchmark -- --workers=5 --config=benchmark/configs/milestone-3.json
npm run benchmark:compare -- baseline.json challenger.json --holdout=200
```

Replace the comparison filenames with the printed paths for any two full runs. The `balanced-*` and `rollout-*` configurations test individual openings with the two search policies. For example, compare `balanced-tarse.json` with `balanced-slate.json` to isolate the opening choice. Long midgame replays cache feedback across puzzles and can use about 210 MiB per worker for that cache. Reduce the worker count on memory-constrained machines.

### Comparing probability models

Run these from the repository root. Each worker reconstructs history up to the day before its puzzle. Adjust the worker count for your machine.

```bash
npm run benchmark -- --workers=5 --config=benchmark/configs/milestone-1.json
npm run benchmark -- --workers=5 --config=benchmark/configs/mixture.json
npm run benchmark -- --workers=5 --config=benchmark/configs/wide.json
npm run benchmark:compare -- baseline.json challenger.json --holdout=200
npm run benchmark:priors -- --holdout=200
```

Use the paths printed by the first three commands in place of `baseline.json` and `challenger.json`. The comparison separates earlier puzzles from the final block and computes paired bootstrap intervals. The probability check holds the clues constant and reports log loss, Brier score and missing answers. See [the comparison report](benchmark/2026-12-31-probabilities.md) for the measured results.

`milestone-1` preserves the old fixed weights. `mixture` changes only probability estimates. The milestone 2 default, `wide`, additionally admits every matching legal word after the first clue. Both adaptive runs use the same fixed familiarity bands. The bands come from [SUBTLEX-US](https://github.com/words/subtlex-word-frequencies), via the pinned development package. Run `npm run build:familiarity` to regenerate the compact lookup and [license notice](public/subtlex-license.txt). The browser uses the bundled data locally.

## Wordlist maintenance

`src/data/possible_words.txt` is the frozen curated answer list (NYT's 2,309-word version of the original Wordle answers). It isn't edited by scripts. `npm run sync:wordlists` regenerates `src/lib/wordlists.ts` from the source files, adding every confirmed answer that isn't in the curated list and marking it as a rare pick.

Fetch confirmed answers from the NYT API:

```bash
npm run fetch:answers
npm run sync:wordlists
```

To add an answer before the fetch picks it up, add it to `src/data/answer_overrides.txt` and rerun `npm run sync:wordlists`.

Refresh the full list of valid guesses from NYT's Wordle bundle:

```bash
npm run fetch:allowed
npm run sync:wordlists
```

GitHub Actions keep the data current: answers are fetched daily (scheduled for 5:30 AM UTC), and the valid-guess list is refreshed on the 1st and 15th of each month. Both auto-commit their changes.

## Tech stack

- Next.js 16 (App Router)
- React 19
- Tailwind CSS v4
- CSS transitions and keyframes
- TypeScript
