export type Tile = 'B' | 'Y' | 'G';
export type Pattern = `${Tile}${Tile}${Tile}${Tile}${Tile}`;

// Five base-3 digits (gray, yellow, green). Precompute the readable patterns
// once so high-volume scoring and board filtering use the same duplicate rules.
const patterns = Array.from({ length: 3 ** 5 }, (_, code) =>
  code.toString(3).padStart(5, '0').replace(/[012]/g, digit => 'BYG'[Number(digit)]) as Pattern,
);

export function feedbackPattern(guessRaw: string, answerRaw: string): Pattern {
  const guess = guessRaw.toLowerCase();
  const answer = answerRaw.toLowerCase();
  if (guess.length !== 5 || answer.length !== 5) throw new Error('guess/answer must be length 5');

  return patterns[feedbackCode(guess, answer)];
}

/** Hot path for already normalized five-letter dictionary entries. */
export function feedbackCode(guess: string, answer: string): number {
  let greens = 0;
  for (let i = 0; i < 5; i++) {
    if (guess[i] === answer[i]) greens |= 1 << i;
  }
  let used = greens;
  let code = 0;
  for (let i = 0; i < 5; i++) {
    code *= 3;
    if (greens & (1 << i)) {
      code += 2;
      continue;
    }
    for (let j = 0; j < 5; j++) {
      if (!(used & (1 << j)) && guess[i] === answer[j]) {
        used |= 1 << j;
        code++;
        break;
      }
    }
  }
  return code;
}

export function isValidPattern(p: string): p is Pattern {
  return /^[BYG]{5}$/.test(p);
}
