import { recommend } from './engine';
import { legalGuesses } from './vocabulary';
import type { WorkerRequest, WorkerResponse } from './workerProtocol';

self.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const msg = ev.data;
  if (msg.type === 'ping') {
    self.postMessage({ type: 'pong' } satisfies WorkerResponse);
    return;
  }
  const start = performance.now();
  try {
    const result = recommend({
      candidates: msg.candidates,
      weights: msg.weights,
      allowedGuesses: legalGuesses,
      turnsLeft: msg.turnsLeft,
      firstGuess: msg.firstGuess,
    });
    const tookMs = performance.now() - start;
    self.postMessage({ type: 'result', requestId: msg.requestId, ...result, tookMs } satisfies WorkerResponse);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown worker error';
    self.postMessage({ type: 'error', requestId: msg.requestId, message } satisfies WorkerResponse);
  }
};
