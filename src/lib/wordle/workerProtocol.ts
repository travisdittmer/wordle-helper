export type WorkerRequest =
  | { type: 'compute'; requestId: number; candidates: string[]; weights: number[]; turnsLeft: number; firstGuess?: string }
  | { type: 'ping' };

export type WorkerResponse =
  | { type: 'result'; requestId: number; guess: string; score: number; expectedAttempts?: number; tookMs: number }
  | { type: 'error'; requestId: number; message: string }
  | { type: 'pong' };

export function isStaleWorkerResponse(msg: WorkerResponse, latestRequestId: number): boolean {
  return 'requestId' in msg && msg.requestId !== latestRequestId;
}
