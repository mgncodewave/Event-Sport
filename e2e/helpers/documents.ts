import { createHmac } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import sharp from "sharp";
import { messages } from "../../src/messages/fr";
import {
  addSelfParticipant,
  createAccount,
  createDraft,
  createOpenEvent,
  mintAccessToken,
  reservePlace,
  type Account,
  type OpenEvent,
} from "./participants";
import { adminClient } from "./staff";

/*
 * Helpers of the P06 tests. Same rule as the others: they only talk to the LOCAL stack, and what they check in the
 * database is read there directly (nothing here is "what the screen says").
 */

const LOCAL_DATABASE = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

/** One query on the local database as its owner (refuses any other address). */
export async function sql<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const url = process.env.E2E_DATABASE_URL ?? LOCAL_DATABASE;
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
    throw new Error("These tests only talk to the LOCAL database.");
  }
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query(text, params)).rows as T[];
  } finally {
    await client.end();
  }
}

/** What the payment will do in P07: a held seat becomes paid, so that the papers can be deposited and reviewed. */
export async function markPaid(registrationId: string): Promise<void> {
  await sql("select private.transition_registration($1::uuid, 'paid', 'e2e_payment')", [registrationId]);
}

export async function registrationStatus(registrationId: string): Promise<string> {
  const rows = await sql<{ status: string }>("select status::text as status from public.registrations where id = $1", [
    registrationId,
  ]);
  return rows[0]?.status ?? "missing";
}

/** The documents of a file, newest first. */
export async function documentsOf(registrationId: string, type?: string) {
  return sql<{
    id: string;
    type: string;
    status: string;
    storage_path: string | null;
    deleted_at: string | null;
    rejection_code: string | null;
  }>(
    `select id, type::text as type, status::text as status, storage_path, deleted_at::text as deleted_at, rejection_code
       from public.documents where registration_id = $1 and ($2::text is null or type::text = $2)
      order by created_at desc`,
    [registrationId, type ?? null],
  );
}

/** The consultation log of one document, oldest first: what was opened, refused, and why. */
export async function accessLog(documentId: string) {
  return sql<{ action: string; flag: string | null; actor_id: string | null }>(
    "select action::text as action, flag, actor_id from public.document_access_log where document_id = $1 order by at, id",
    [documentId],
  );
}

/* ------------------------------------------------------------------ files */

/** A made-up identity card (no real person, no real number), light enough to travel fast. */
export async function cardJpeg(label = "EXEMPLE"): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600"><rect width="900" height="600" fill="#e9eef7"/><rect x="24" y="24" width="852" height="552" rx="24" fill="#fff" stroke="#0a2a66" stroke-width="6"/><rect x="24" y="24" width="852" height="90" rx="24" fill="#0a2a66"/><text x="60" y="82" font-size="38" fill="#fff" font-family="sans-serif" font-weight="bold">CARTE FICTIVE ${label}</text><rect x="60" y="160" width="220" height="280" fill="#c7d3ea"/><text x="320" y="220" font-size="30" fill="#233" font-family="sans-serif">Nom : EXEMPLE</text><text x="320" y="280" font-size="30" fill="#233" font-family="sans-serif">Document de test</text></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 80 }).toBuffer();
}

/** A real photo carrying a camera comment and a position, to prove the server strips them. */
export async function jpegWithMetadata(): Promise<Buffer> {
  return sharp(await cardJpeg("EXIF"))
    .withExif({ IFD0: { ImageDescription: "position-secrete-12345", Copyright: "photographe-secret" } })
    .jpeg({ quality: 80 })
    .toBuffer();
}

/** HTML wearing a .jpg name, the typical fake. */
export const FAKE_HTML = Buffer.from("<html><body><script>alert(1)</script></body></html>");

/** A PDF that asks the reader to run a script. */
export const PDF_WITH_SCRIPT = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R /OpenAction << /S /JavaScript /JS (app.alert\\(1\\)) >> >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>\nendobj\ntrailer\n<< /Root 1 0 R /Size 4 >>\n%%EOF\n",
);

/* ------------------------------------------------------------------ signed links (same recipe as the server) */

const b64 = (input: Buffer | string) => Buffer.from(input).toString("base64url");

/** A document link signed with the key of the test server, for any person and any time (to try the refusals). */
export function viewLink(documentId: string, userId: string, expiresInSeconds = 300): string {
  const secret = "fake-document-link-secret-for-e2e-only-0"; // playwright.config.ts, DOCUMENT_LINK_SECRET
  const payload = b64(
    JSON.stringify({ d: documentId, u: userId, e: Math.floor(Date.now() / 1000) + expiresInSeconds }),
  );
  return `${payload}.${b64(createHmac("sha256", Buffer.from(secret)).update(payload).digest())}`;
}

/* ------------------------------------------------------------------ screens */

/** A paper sent through the real screen, as the parent does; waits until the screen says it is in review. */
export async function deposit(page: Page, registrationId: string, type: string, bytes?: Buffer): Promise<void> {
  await page.goto(`/inscriptions/${registrationId}/documents`);
  const file = bytes ?? (await cardJpeg());
  await page.getByTestId(`file-${type}`).setInputFiles({ name: "document.jpg", mimeType: "image/jpeg", buffer: file });
  await expect(page.getByTestId(`slot-state-${type}`)).toContainText(messages.documents.state.pending, {
    timeout: 60_000,
  });
}

/* ------------------------------------------------------------------ a file ready for its papers */

export interface PaidFile {
  event: OpenEvent;
  account: Account;
  registrationId: string;
  /** "First Last" as the queue of the verifiers shows it. */
  name: string;
}

/**
 * An adult whose seat is held and paid (the payment of P07 is played by the database), for an event that asks the given
 * papers. Everything after this goes through the real screens.
 */
export async function paidFile(required: { type: "identity" | "photo" | "medical_certificate" }[]): Promise<PaidFile> {
  const event = await createOpenEvent([{ label: "Adultes", ageMin: 18, ageMax: 40, quota: 5, priceFcfa: 2000 }], {
    requiredDocuments: required,
  });
  const account = await createAccount({ age: 30 });
  const token = mintAccessToken(account.id);
  const registrationId = await createDraft(
    token,
    event.id,
    await addSelfParticipant(account.id),
    event.categories["Adultes"]!,
  );
  const held = await reservePlace(token, registrationId);
  if (!held.body[0]?.ok) throw new Error(`seat not held: ${JSON.stringify(held.body)}`);
  await markPaid(registrationId);
  return { event, account, registrationId, name: `${account.firstName} ${account.lastName}` };
}

/* ------------------------------------------------------------------ the HTTP door, step by step (T13) */

export interface RawDepositAnswer {
  /** The step that answered last: the address request, or the check of the file. */
  stage: "upload-url" | "finalize";
  status: number;
  body: { code?: string; fields?: Record<string, string>; state?: string };
  documentId?: string;
  path?: string;
}

/** The two calls of the deposit as the browser makes them, but with the bytes and the declared type we choose. */
export async function rawDeposit(
  page: Page,
  registrationId: string,
  type: string,
  bytes: Buffer,
  claimedType = "image/jpeg",
): Promise<RawDepositAnswer> {
  const started = await page.request.post("/api/documents/upload-url", {
    data: { registrationId, type, contentType: claimedType, size: bytes.length },
  });
  if (!started.ok()) {
    return { stage: "upload-url", status: started.status(), body: (await started.json()) as RawDepositAnswer["body"] };
  }
  const { documentId, path, token } = (await started.json()) as { documentId: string; path: string; token: string };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon)
    throw new Error("These tests need the local Supabase stack (its URL and keys in the environment).");
  const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const sent = await client.storage
    .from("documents")
    .uploadToSignedUrl(path, token, new Blob([new Uint8Array(bytes)], { type: claimedType }), {
      contentType: claimedType,
    });
  if (sent.error) throw new Error(`upload to the signed address failed: ${sent.error.message}`);
  const done = await page.request.post("/api/documents/finalize", { data: { documentId } });
  return {
    stage: "finalize",
    status: done.status(),
    body: (await done.json()) as RawDepositAnswer["body"],
    documentId,
    path,
  };
}

/** What the private bucket holds at this path (read with the service key), or null when there is nothing. */
export async function objectBytes(path: string): Promise<Buffer | null> {
  const { data, error } = await adminClient().storage.from("documents").download(path);
  if (error || !data) return null;
  return Buffer.from(await data.arrayBuffer());
}
