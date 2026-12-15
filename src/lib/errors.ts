import { sec_errors } from "@/messages/sections/errors";

const messages = { errors: sec_errors } as const;
/**
 * Uniform API error format (doc 02 §5): `{ code, message, action }`.
 * Codes are stable identifiers; messages come from `src/messages/fr.ts`.
 */
export const errorCatalog = {
  VALIDATION: { status: 400, action: "corriger" },
  NON_AUTHENTIFIE: { status: 401, action: "se_connecter" },
  SECOND_FACTEUR_REQUIS: { status: 401, action: "second_facteur" },
  REAUTHENTIFICATION_REQUISE: { status: 401, action: "reauthentifier" },
  INTERDIT: { status: 403, action: null },
  INTROUVABLE: { status: 404, action: null },
  CONFLIT: { status: 409, action: "recharger" },
  SERVICE_INDISPONIBLE: { status: 503, action: "reessayer_plus_tard" },
  PLACE_INDISPONIBLE: { status: 409, action: "liste_attente" },
  TROP_DE_REQUETES: { status: 429, action: "patienter" },
  ERREUR_INTERNE: { status: 500, action: "reessayer" },
} as const satisfies Record<string, { status: number; action: string | null }>;

export type ErrorCode = keyof typeof errorCatalog;

export interface ApiErrorBody {
  code: ErrorCode;
  message: string;
  action: string | null;
  /** Field-level details for validation errors (field path -> message). Never contains personal data. */
  fields?: Record<string, string>;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly action: string | null;
  readonly fields?: Record<string, string>;

  constructor(code: ErrorCode, options: { message?: string; fields?: Record<string, string>; cause?: unknown } = {}) {
    super(options.message ?? messages.errors[code], { cause: options.cause });
    this.name = "AppError";
    this.code = code;
    this.status = errorCatalog[code].status;
    this.action = errorCatalog[code].action;
    this.fields = options.fields;
  }

  toBody(): ApiErrorBody {
    const body: ApiErrorBody = { code: this.code, message: this.message, action: this.action };
    if (this.fields) body.fields = this.fields;
    return body;
  }
}

/** Converts anything thrown into a safe AppError (unknown errors never leak details). */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  return new AppError("ERREUR_INTERNE", { cause: error });
}
