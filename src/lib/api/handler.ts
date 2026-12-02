import { NextResponse } from "next/server";
import type { z } from "zod";
import { AppError, toAppError, type ApiErrorBody } from "@/lib/errors";
import { log } from "@/lib/log";

type Handler<TBody, TResult> = (input: { body: TBody; request: Request }) => Promise<TResult>;

interface RouteOptions<TSchema extends z.ZodType> {
  /** Zod schema for the JSON body. Omit for routes without a body. */
  body?: TSchema;
  /** Name used in logs (never personal data). */
  name: string;
}

/**
 * Typed route handler: parses and validates the JSON body with Zod, runs the handler,
 * and maps every error to the uniform `{ code, message, action }` format.
 * Responses are `no-store`: API responses are never cached by browsers or service workers.
 */
export function route<TSchema extends z.ZodType, TResult>(
  options: RouteOptions<TSchema>,
  handler: Handler<z.infer<TSchema>, TResult>,
) {
  return async (request: Request): Promise<NextResponse<TResult | ApiErrorBody>> => {
    try {
      let body: z.infer<TSchema> = undefined as z.infer<TSchema>;
      if (options.body) {
        const raw: unknown = await request.json().catch(() => {
          throw new AppError("VALIDATION");
        });
        const parsed = options.body.safeParse(raw);
        if (!parsed.success) {
          const fields: Record<string, string> = {};
          for (const issue of parsed.error.issues) fields[issue.path.join(".")] = issue.message;
          throw new AppError("VALIDATION", { fields });
        }
        body = parsed.data;
      }
      const result = await handler({ body, request });
      return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      const appError = toAppError(error);
      if (appError.status >= 500) log.error("route_failed", { route: options.name, code: appError.code });
      return NextResponse.json(appError.toBody(), {
        status: appError.status,
        headers: { "Cache-Control": "no-store" },
      });
    }
  };
}
