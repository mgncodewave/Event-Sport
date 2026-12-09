/**
 * Runs a call again when the network drops it. Safe here because every registration call is idempotent on the
 * server: a hold that was granted is returned as it is, and a second tap or a retry after a lost answer costs
 * nothing (SEC-06). Only thrown errors (the request or its answer was lost) are retried: an answer, even a refusal,
 * is final.
 */
export interface RetryOptions {
  attempts?: number;
  delaysMs?: readonly number[];
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (attempt: number) => void;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function withRetry<T>(call: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const { attempts = 3, delaysMs = [600, 1800], sleep = wait, onRetry } = options;
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await call();
    } catch (error) {
      lastError = error;
      if (attempt === attempts) break;
      onRetry?.(attempt);
      await sleep(delaysMs[Math.min(attempt - 1, delaysMs.length - 1)] ?? 0);
    }
  }
  throw lastError;
}
