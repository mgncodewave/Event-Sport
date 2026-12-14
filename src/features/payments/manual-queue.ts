import type { DeclareInput } from "./manual";

/**
 * Declarations typed without network wait on this phone (localStorage) and leave when the connection is back.
 * Only what the participant typed for their own payment; the screenshot is not kept (too heavy), and the queue is
 * erased at sign-out with the rest of what the phone keeps (see purgeLocalTickets).
 */
export const QUEUE_KEY = "events-sporting-declarations";

type Queue = Record<string, DeclareInput>;

function read(): Queue {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? (parsed as Queue) : {};
  } catch {
    return {};
  }
}

function write(queue: Queue): void {
  try {
    if (Object.keys(queue).length === 0) localStorage.removeItem(QUEUE_KEY);
    else localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Storage blocked (private window): the participant will type it again.
  }
}

export function queueDeclaration(input: DeclareInput): void {
  write({ ...read(), [input.paymentId]: input });
}

export function queuedDeclaration(paymentId: string): DeclareInput | null {
  return read()[paymentId] ?? null;
}

export function dropDeclaration(paymentId: string): void {
  const queue = read();
  delete queue[paymentId];
  write(queue);
}

/**
 * A screenshot made small enough for a slow network: redrawn as JPEG, longest side 1600 px, quality lowered until it
 * fits in `maxBytes`. Returns null when the browser cannot decode it (the server checks the real type anyway).
 */
export async function compressImage(file: File, maxBytes: number): Promise<Blob | null> {
  if (file.size <= maxBytes && file.type === "image/jpeg") return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return null;
  }
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.8, 0.65, 0.5, 0.35]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= maxBytes) return blob;
  }
  return null;
}
