import { z } from "zod";
import { isWallTime } from "@/lib/dates";
import { parseFcfa } from "@/lib/money";
import { sec_events } from "@/messages/sections/events";
import { isValidSlug } from "./slug";
import { categorySexes, documentTypes, refundRules } from "./status";

const messages = { events: sec_events } as const;
/**
 * S20 validation, shared by the browser (live messages) and the server actions (authority).
 * Form values are strings (what inputs hold); parsing yields the typed values stored in the database.
 * Wall times are Libreville "YYYY-MM-DDTHH:mm" (RG-06); conversion to instants happens in `payloads.ts`.
 */
const e = messages.events.errors;

const text = (min: number, max: number, tooShort: string) =>
  z.string().trim().min(min, tooShort).max(max, e.tooLong(max));

const optionalId = z.uuid().optional();
const wallTime = z.string().refine(isWallTime, e.dateTime);
const optionalWallTime = z
  .string()
  .refine((value) => value === "" || isWallTime(value), e.dateTime)
  .transform((value) => (value === "" ? null : value));

function requiredInteger(min: number, max: number) {
  return z.string().transform((raw, ctx) => {
    const value = raw.trim();
    if (!/^\d+$/.test(value)) {
      ctx.addIssue({ code: "custom", message: e.integer });
      return z.NEVER;
    }
    const n = Number(value);
    if (n < min || n > max) {
      ctx.addIssue({ code: "custom", message: e.range(min, max) });
      return z.NEVER;
    }
    return n;
  });
}

function optionalInteger(min: number, max: number) {
  const required = requiredInteger(min, max);
  return z.string().transform((raw, ctx) => {
    if (raw.trim() === "") return null;
    const parsed = required.safeParse(raw);
    if (parsed.success) return parsed.data;
    for (const issue of parsed.error.issues) ctx.addIssue({ code: "custom", message: issue.message });
    return z.NEVER;
  });
}

/** "5 000", "5000 FCFA", "5.000": a whole amount, never a decimal (RG-07). */
const price = z.string().transform((raw, ctx) => {
  const amount = parseFcfa(raw);
  if (amount === null) {
    ctx.addIssue({ code: "custom", message: e.price });
    return z.NEVER;
  }
  if (amount > 10_000_000) {
    ctx.addIssue({ code: "custom", message: e.priceMax });
    return z.NEVER;
  }
  return amount;
});

// ---- Step 1: information, sessions, registration window --------------------------------------------------------

export const sessionSchema = z
  .object({
    key: z.string().optional(),
    id: optionalId,
    name: text(1, 80, e.required),
    startsAt: wallTime,
    endsAt: wallTime,
  })
  .superRefine((session, ctx) => {
    if (isWallTime(session.startsAt) && isWallTime(session.endsAt) && session.endsAt <= session.startsAt) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: e.endBeforeStart });
    }
  });

export const infoSchema = z
  .object({
    name: text(3, 120, e.nameShort),
    slug: z
      .string()
      .trim()
      .refine((value) => isValidSlug(value), e.slug),
    sport: text(2, 60, e.sportShort),
    description: z.string().trim().max(5000, e.tooLong(5000)),
    venue: z.string().trim().max(200, e.tooLong(200)),
    venueMapUrl: z
      .string()
      .trim()
      .max(500, e.tooLong(500))
      .refine((value) => value === "" || /^https:\/\/\S+$/.test(value), e.https)
      .transform((value) => (value === "" ? null : value)),
    registrationOpensAt: optionalWallTime,
    registrationClosesAt: optionalWallTime,
    cashHoldHours: requiredInteger(1, 336),
    sessions: z.array(sessionSchema).max(20, e.tooManySessions),
  })
  .superRefine((info, ctx) => {
    if (
      info.registrationOpensAt &&
      info.registrationClosesAt &&
      info.registrationClosesAt <= info.registrationOpensAt
    ) {
      ctx.addIssue({ code: "custom", path: ["registrationClosesAt"], message: e.windowOrder });
    }
  });

// ---- Step 2 and 3: age rule, categories, prices, documents, refund policy ---------------------------------------

const requirement = z.enum(["none", "all", "minors"]);

export const categorySchema = z
  .object({
    key: z.string().optional(),
    id: optionalId,
    label: text(1, 60, e.required),
    ageMin: requiredInteger(0, 99),
    ageMax: optionalInteger(0, 120),
    sex: z.enum(categorySexes),
    level: z.string().trim().max(40, e.tooLong(40)),
    quota: requiredInteger(0, 100_000),
    price,
    deadline: optionalWallTime,
    documents: z.object({
      identity: requirement,
      parental_authorization: requirement,
      medical_certificate: requirement,
      photo: requirement,
    }),
  })
  .superRefine((category, ctx) => {
    if (category.ageMax !== null && category.ageMax < category.ageMin) {
      ctx.addIssue({ code: "custom", path: ["ageMax"], message: e.ageOrder });
    }
  });

export const categoriesSchema = z
  .object({
    ageReferenceMode: z.enum(["first_match", "jan_1"]),
    ageCalculation: z.enum(["completed_years", "birth_year"]),
    refundCutoffDays: requiredInteger(0, 90),
    refundBeforeCutoff: z.enum(refundRules),
    refundAfterCutoff: z.enum(refundRules),
    refundMedicalException: z.boolean(),
    categories: z.array(categorySchema).max(30, e.tooManyCategories),
  })
  .superRefine((value, ctx) => {
    const seen = new Map<string, number>();
    value.categories.forEach((category, index) => {
      const normalized = category.label.toLocaleLowerCase("fr");
      if (seen.has(normalized)) {
        ctx.addIssue({ code: "custom", path: ["categories", index, "label"], message: e.duplicateLabel });
      } else seen.set(normalized, index);
    });
  });

// ---- Step 3: rules ---------------------------------------------------------------------------------------------

export const rulesSchema = z.object({
  body: z.string().trim().min(1, e.rulesEmpty).max(30000, e.rulesTooLong),
});

// ---- Other forms -----------------------------------------------------------------------------------------------

export const createEventSchema = z.object({
  name: text(3, 120, e.nameShort),
  sport: text(2, 60, e.sportShort),
});

export const reasonSchema = z.string().trim().min(10, e.reasonLength).max(500, e.reasonLength);

export type InfoInput = z.input<typeof infoSchema>;
export type InfoParsed = z.output<typeof infoSchema>;
export type CategoriesInput = z.input<typeof categoriesSchema>;
export type CategoriesParsed = z.output<typeof categoriesSchema>;
export type RulesInput = z.input<typeof rulesSchema>;

/** "sessions.0.startsAt" -> message. First issue per field wins. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[issue.path.join(".")] ??= issue.message;
  return fields;
}

export { documentTypes };
