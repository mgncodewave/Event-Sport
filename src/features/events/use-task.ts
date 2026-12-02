"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionResult } from "./types";

/** Runs a server action from a button or a form, keeps its answer, and refreshes the page on success. */
export function useTask<R = null>() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult<R> | null>(null);

  function run(task: () => Promise<ActionResult<R>>, onSuccess?: (data: R) => void) {
    start(async () => {
      const answer = await task();
      setResult(answer);
      if (answer.ok) {
        onSuccess?.(answer.data);
        router.refresh();
      }
    });
  }
  return { pending, result, run, reset: () => setResult(null), router };
}
