'use client';

import { useEffect, useMemo, useReducer, useRef, useState, useCallback } from 'react';
import { isValidPattern, Pattern, Tile } from '@/lib/wordle/feedback';
import { countsBefore, puzzleIndex } from '@/lib/wordle/history';
import { applyFeedback, puzzleWeights, createBoard, type Board } from '@/lib/wordle/engine';
import { legalGuesses, puzzleCandidates } from '@/lib/wordle/vocabulary';
import { draftReducer, initialDraft } from '@/lib/wordle/draft';
import { gameStatus, MAX_GUESSES, turnsLeft } from '@/lib/wordle/game';
import { topGuesses, scoreGuessWeightedEntropy } from '@/lib/wordle/solver';
import { isStaleWorkerResponse, type WorkerRequest, type WorkerResponse } from '@/lib/wordle/workerProtocol';
import Image from 'next/image';
import Link from 'next/link';
import { FeedbackEntry } from '@/components/FeedbackEntry';
import { GuessHistory } from '@/components/GuessHistory';
import { InfoModal } from '@/components/InfoModal';
import { VisualKeyboard } from '@/components/VisualKeyboard';
import type { LetterState } from '@/components/VisualKeyboard';
import { AnswerZone } from '@/components/AnswerZone';
import { AnalysisDrawer } from '@/components/AnalysisDrawer';

import { OnboardingOverlay } from '@/components/OnboardingOverlay';
import { SupportPopover } from '@/components/SupportPopover';
import { ExploreAlternatives } from '@/components/ExploreAlternatives';
import { ThemeToggle } from '@/components/ThemeToggle';

function normalizeWord(s: string): string {
  return s.trim().toLowerCase();
}

/**
 * Detect contradictions between accumulated feedback and a new guess+pattern.
 * Returns a warning string if a contradiction is found, null otherwise.
 *
 * Contradictions detected:
 * - A letter was Yellow/Green in a prior guess (confirmed present) but is now Black
 *   in the new guess with no duplicate-letter explanation.
 */
function detectFeedbackContradiction(
  history: Array<{ guess: string; pattern: Pattern }>,
  newGuess: string,
  newPattern: Pattern,
): string | null {
  // Build knowledge from prior guesses: minimum letter counts confirmed present.
  const minCounts = new Map<string, number>();
  for (const { guess, pattern } of history) {
    const counts = new Map<string, number>();
    for (let i = 0; i < 5; i++) {
      const tile = pattern[i] as Tile;
      if (tile === 'G' || tile === 'Y') {
        const ch = guess[i];
        counts.set(ch, (counts.get(ch) ?? 0) + 1);
      }
    }
    for (const [ch, n] of counts) {
      minCounts.set(ch, Math.max(minCounts.get(ch) ?? 0, n));
    }
  }

  // Check the new guess for contradictions.
  // Count how many of each letter are Yellow/Green vs Black in the new guess.
  const newPresent = new Map<string, number>();
  const newAbsent = new Map<string, number>();
  for (let i = 0; i < 5; i++) {
    const ch = newGuess[i];
    const tile = newPattern[i] as Tile;
    if (tile === 'G' || tile === 'Y') {
      newPresent.set(ch, (newPresent.get(ch) ?? 0) + 1);
    } else {
      newAbsent.set(ch, (newAbsent.get(ch) ?? 0) + 1);
    }
  }

  // A Black tile for letter X means the answer has at most (presentCount) copies of X.
  // If prior guesses established more copies exist, that's a contradiction.
  for (const [ch, absentCount] of newAbsent) {
    if (absentCount === 0) continue;
    const priorMin = minCounts.get(ch) ?? 0;
    if (priorMin === 0) continue;
    const currentPresent = newPresent.get(ch) ?? 0;
    // The new feedback implies the answer has exactly `currentPresent` copies of ch.
    // But prior feedback established at least `priorMin` copies.
    if (currentPresent < priorMin) {
      return `Possible contradiction: "${ch.toUpperCase()}" was confirmed present in a prior guess but is marked gray here. Double-check your tiles.`;
    }
  }

  return null;
}

/** Derive keyboard letter states from guess history. */
function deriveLetterStates(history: Array<{ guess: string; pattern: Pattern }>): Map<string, LetterState> {
  const states = new Map<string, LetterState>();
  for (const { guess, pattern } of history) {
    for (let i = 0; i < 5; i++) {
      const letter = guess[i];
      const tile = pattern[i] as Tile;
      const current = states.get(letter) ?? 'unknown';
      if (tile === 'G') {
        states.set(letter, 'correct');
      } else if (tile === 'Y' && current !== 'correct') {
        states.set(letter, 'present');
      } else if (tile === 'B' && current === 'unknown') {
        states.set(letter, 'absent');
      }
    }
  }
  return states;
}

export default function Home() {
  // Freeze the puzzle day across all rows, including a game that spans midnight.
  const [day, setDay] = useState(() => puzzleIndex());
  const past = useMemo(() => countsBefore(day), [day]);
  const initial = useMemo(() => createBoard(puzzleCandidates(past, true), legalGuesses), [past]);
  const [boards, setBoards] = useState<Board[]>([]);
  const board = boards[boards.length - 1] ?? initial;
  const { candidates, history } = board;
  const status = gameStatus(history);
  const weightsFor = useMemo(() => puzzleWeights(past, initial.canonical, legalGuesses, day), [past, initial, day]);
  const weights = useMemo(() => weightsFor(candidates), [candidates, weightsFor]);
  // Solver suggestions only fill the editor until the user edits it (see draft.ts).
  const [draft, dispatchDraft] = useReducer(draftReducer, initialDraft);
  const { guess, tiles } = draft;
  const editGuess = useCallback((g: string) => dispatchDraft({ type: 'edit-guess', guess: g }), []);
  const editTiles = useCallback((t: Tile[]) => dispatchDraft({ type: 'edit-tiles', tiles: t }), []);
  const [explorerOpen, setExplorerOpen] = useState(false);
  const [dataWarning, setDataWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showInfo, setShowInfo] = useState<boolean>(false);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [analysisGuess, setAnalysisGuess] = useState<string>('');

  const requestIdRef = useRef(0);
  const allowedGuessSet = useMemo(() => new Set(legalGuesses), []);
  const [recommended, setRecommended] = useState<Extract<WorkerResponse, { type: 'result' }> | null>(null);
  const [solverError, setSolverError] = useState<string | null>(null);
  const isComputing = status === 'playing' && !recommended && !solverError;

  useEffect(() => {
    if (status !== 'playing') return;
    const requestId = ++requestIdRef.current;
    let cancelled = false;
    let worker: Worker | undefined;

    function receive(msg: WorkerResponse) {
      if (cancelled || isStaleWorkerResponse(msg, requestIdRef.current)) return;
      if (msg.type === 'error') {
        setSolverError(`Solver error: ${msg.message}`);
      } else if (msg.type === 'result') {
        setRecommended(msg);
        dispatchDraft({ type: 'suggest', guess: msg.guess });
      }
    }

    // Skip work for a discarded mount, and cancel obsolete searches on undo or reset.
    queueMicrotask(() => {
      if (cancelled) return;
      const failed = () => receive({ type: 'error', requestId, message: 'Unable to compute a guess. Reload to retry.' });
      try {
        worker = new Worker(new URL('../lib/wordle/solverWorker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (ev: MessageEvent<WorkerResponse>) => receive(ev.data);
        worker.onerror = failed;
        worker.onmessageerror = failed;
        worker.postMessage({
          type: 'compute', requestId, candidates, weights, turnsLeft: turnsLeft(history),
          firstGuess: history[0]?.guess,
        } satisfies WorkerRequest);
      } catch {
        failed();
      }
    });

    return () => {
      cancelled = true;
      worker?.terminate();
    };
  }, [candidates, history, status, weights]);

  const draftPattern: Pattern | null = useMemo(() => {
    const p = tiles.join('');
    return isValidPattern(p) ? (p as Pattern) : null;
  }, [tiles]);

  const activeCandidates = useMemo(() => {
    return candidates.filter((_, i) => weights[i] > 0);
  }, [candidates, weights]);

  const activeWeights = useMemo(() => {
    return weights.filter((w) => w > 0);
  }, [weights]);

  const remainingCandidatesDisplay = activeCandidates.length;

  const candidateSet = useMemo(() => new Set(candidates), [candidates]);
  const isRecommendedProbe = recommended ? !candidateSet.has(recommended.guess) : false;

  const topGuessesList = useMemo(() => {
    if (!explorerOpen || status !== 'playing' || turnsLeft(history) === 1) return [];
    const list = topGuesses({ candidates, weights, allowedGuesses: legalGuesses, limit: 50 });
    // Ensure the solver's recommended guess appears in the list (the worker uses
    // heuristic scoring which may pick a word not top-ranked by pure entropy).
    if (recommended && !list.some(g => g.guess === recommended.guess)) {
      const recScore = scoreGuessWeightedEntropy(recommended.guess, candidates, weights);
      list.push({ guess: recommended.guess, score: recScore });
      list.sort((a, b) => b.score - a.score);
    }
    return list;
  }, [explorerOpen, candidates, weights, history, status, recommended]);

  // Derive keyboard letter states from history.
  const letterStates = useMemo(() => deriveLetterStates(history), [history]);

  /** Apply the editor's guess + tiles, or an explicit entry (e.g. "Mark solved"). */
  function onApplyFeedback(entry?: { guess: string; pattern: Pattern }) {
    if (status !== 'playing') return;
    setError(null);
    setDataWarning(null);
    const g = normalizeWord(entry?.guess ?? guess);
    const pattern = entry?.pattern ?? draftPattern;
    if (g.length !== 5) return setError('Guess must be 5 letters.');
    if (!allowedGuessSet.has(g)) return setError('Not in allowed guess list.');
    if (!pattern) return setError('Feedback pattern must be 5 tiles.');

    // Warn about feedback contradictions before filtering.
    const contradiction = detectFeedbackContradiction(history, g, pattern);
    if (contradiction) setDataWarning(contradiction);

    const next = applyFeedback(board, { guess: g, pattern });
    if (next.candidates.length === 0) {
      return setError('No possible answers remain. Double-check your feedback tiles for this guess.');
    }

    if (next.warning) setDataWarning(next.warning);
    if (next.candidates.every(word => past.has(word))) {
      setDataWarning('All remaining words are past answers. Wordle may be reusing one.');
    }
    changeBoard([...boards, next]);
  }

  function changeBoard(nextBoards: Board[]) {
    setBoards(nextBoards);
    setRecommended(null);
    setSolverError(null);
    setError(null);
    dispatchDraft({ type: 'board-changed' });
    setAnalysisOpen(false);
  }

  function onUndo() {
    if (!boards.length) return;
    setDataWarning(null);
    changeBoard(boards.slice(0, -1));
  }

  function onReset() {
    setDay(puzzleIndex());
    setDataWarning(null);
    changeBoard([]);
  }

  return (
    <div className="relative z-10 min-h-screen text-zinc-900 dark:text-zinc-50">
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-8">
          <OnboardingOverlay />
          {/* Slim header */}
          <header className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Image unoptimized src="/icon.png" alt="" width={24} height={24} className="rounded" aria-hidden="true" />
              <div className="flex flex-col">
                <h1 className="text-lg font-semibold tracking-tight leading-tight">Wordle Helper</h1>
                <span className="text-[10px] text-zinc-400 dark:text-zinc-500 leading-tight">{status === 'playing' ? `Guess ${history.length + 1} of ${MAX_GUESSES}` : `${history.length} of ${MAX_GUESSES} guesses used`}</span>
              </div>
              <button
                onClick={() => setShowInfo(true)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-300 text-xs text-zinc-500 hover:bg-zinc-100 dark:border-zinc-600 dark:text-zinc-400 dark:hover:bg-zinc-800"
                aria-label="How does this work?"
                title="How does this work?"
              >
                i
              </button>
            </div>
            <div className="flex items-center gap-3">
              <ThemeToggle />
              <SupportPopover />
              <Link
                href="/history"
                target="_blank"
                className="text-xs text-zinc-500 underline-offset-2 hover:underline hover:text-zinc-300"
              >
                History
              </Link>
            </div>
          </header>

          {showInfo && <InfoModal onClose={() => setShowInfo(false)} />}

          {/* Solver Composer — unified recommendation + feedback */}
          <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-gradient-to-b dark:from-zinc-900 dark:to-zinc-950">
            <AnswerZone
              variant="embedded"
              candidateCount={remainingCandidatesDisplay}
              candidates={activeCandidates}
              weights={activeWeights}
              recommended={recommended}
              isComputing={isComputing}
              onSelectWord={editGuess}
              history={history}
              status={status}
              turnsLeft={turnsLeft(history)}
              onConfirmSolved={
                activeCandidates.length === 1
                  ? () => onApplyFeedback({ guess: activeCandidates[0], pattern: 'GGGGG' })
                  : undefined
              }
              isProbe={isRecommendedProbe}
              onWhyClick={() => { setAnalysisGuess(recommended?.guess ?? ''); setAnalysisOpen(true); }}
            />

            {status === 'playing' && (
              <div className="border-t border-zinc-200 dark:border-zinc-800/50" />
            )}

            {status === 'playing' && (
              <div className="p-5">
                <FeedbackEntry
                  guess={guess}
                  onGuessChange={editGuess}
                  tiles={tiles}
                  onTilesChange={editTiles}
                  onApply={() => onApplyFeedback()}
                  error={error ?? solverError}
                  dataWarning={dataWarning}
                  statusLabel={
                    recommended && guess === recommended.guess
                      ? `Suggested guess${isRecommendedProbe ? ' · info probe' : ''}`
                      : recommended && guess !== recommended.guess && guess.length === 5
                        ? 'Your guess'
                        : null
                  }
                  onUseSuggestion={
                    recommended && guess !== recommended.guess
                      ? () => editGuess(recommended.guess)
                      : undefined
                  }
                  onCompare={
                    recommended && guess !== recommended.guess && guess.length === 5 && allowedGuessSet.has(normalizeWord(guess))
                      ? () => { setAnalysisGuess(normalizeWord(guess)); setAnalysisOpen(true); }
                      : undefined
                  }
                />
              </div>
            )}
          </section>

          {/* Guess history + undo/reset */}
          {history.length > 0 && (
            <section className="rounded-xl border border-zinc-200/50 bg-white p-4 dark:border-zinc-800/50 dark:bg-zinc-950">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-400">Guesses</h2>
                <div className="flex gap-3 text-xs">
                  <button onClick={onUndo} className="text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 underline-offset-2 hover:underline">&#8617; Undo</button>
                  <button onClick={onReset} className="text-red-400/70 hover:text-red-500 dark:text-red-500/50 dark:hover:text-red-400 underline-offset-2 hover:underline">Start over</button>
                </div>
              </div>
              <div className="mt-3">
                <GuessHistory history={history} />
              </div>
            </section>
          )}

          {/* Keyboard */}
          {history.length > 0 && (
            <section className="rounded-xl border border-zinc-200/50 bg-white p-4 dark:border-zinc-800/50 dark:bg-zinc-950">
              <h2 className="text-sm font-semibold text-zinc-400 mb-3">Keyboard</h2>
              <VisualKeyboard letterStates={letterStates} />
            </section>
          )}

          {status === 'playing' && turnsLeft(history) > 1 && candidates.length > 1 && (
            <ExploreAlternatives
              open={explorerOpen}
              onOpenChange={setExplorerOpen}
              guesses={topGuessesList}
              candidateSet={candidateSet}
              onSelectGuess={editGuess}
              candidateCount={remainingCandidatesDisplay}
              totalCount={legalGuesses.length}
              showSpeedNote={candidates.length > 200}
            />
          )}
      </main>
      {recommended && (
        <AnalysisDrawer
          open={analysisOpen}
          onClose={() => setAnalysisOpen(false)}
          guess={analysisGuess || recommended.guess}
          candidates={activeCandidates}
          weights={activeWeights}
          history={history}
          recommendedGuess={recommended.guess}
        />
      )}
    </div>
  );
}
