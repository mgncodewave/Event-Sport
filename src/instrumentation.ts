/**
 * Runs once when the server starts: validate the environment and fail explicitly
 * (with variable names, never values) instead of failing later on the first request.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { parsePublicEnv, parseServerEnv } = await import("@/lib/env");
  parsePublicEnv(process.env);
  parseServerEnv(process.env);
}
