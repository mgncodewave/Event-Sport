import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";
import { messages } from "@/messages/fr";
import { purgeDocuments } from "../purge";
import { openDocument } from "../review";
import { noopScanProvider, type ScanProvider } from "../scan";
import { finalizeUpload, startUpload, type UploadDeps } from "../upload";
import { fakeDb, fakeStorage } from "./fakes";
import { cleanPdf, jpegWithExif, plainPng, text } from "./fixtures";

const INCOMING = "user-1/reg-1/doc-1.part";
const FINAL_ID = "99999999-9999-4999-8999-999999999999";

function setup(incoming: Uint8Array | null, dbOverrides = {}, scanner: ScanProvider = noopScanProvider) {
  const store = fakeStorage(incoming ? { [INCOMING]: incoming } : {});
  const db = fakeDb(dbOverrides);
  const deps: UploadDeps = { db, storage: store.storage, scanner, userId: "user-1", newId: () => FINAL_ID };
  return { ...store, db, deps };
}

const refusedWith = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error("expected a refusal");
};

describe("deposit, step 1", () => {
  it("returns an upload-only address for the path the database reserved", async () => {
    const { deps, storage } = setup(null);
    const started = await startUpload(deps, {
      registrationId: "reg-1",
      type: "identity",
      contentType: "image/jpeg",
      size: 1000,
    });
    expect(started).toEqual({ documentId: "doc-1", path: INCOMING, token: "upload-token" });
    expect(storage.ensureBucket).toHaveBeenCalled();
  });

  it("turns a refusal of the database into a sentence for the parent", async () => {
    const { deps } = setup(null, {
      startUpload: vi.fn(async () => ({ data: null, error: { message: "too_many_files", code: "P0001" } })),
    });
    const error = await refusedWith(
      startUpload(deps, { registrationId: "reg-1", type: "identity", contentType: "image/jpeg", size: 1 }),
    );
    expect(error.code).toBe("VALIDATION");
    expect(error.message).toBe(messages.documents.errors.too_many_files);
  });

  it("keeps rate limiting and unknown files apart from validation errors", async () => {
    const limited = setup(null, {
      startUpload: vi.fn(async () => ({ data: null, error: { message: "rate_limited", code: "P0001" } })),
    });
    expect(
      (
        await refusedWith(
          startUpload(limited.deps, { registrationId: "r", type: "identity", contentType: "image/jpeg", size: 1 }),
        )
      ).code,
    ).toBe("TROP_DE_REQUETES");
    const unknown = setup(null, {
      startUpload: vi.fn(async () => ({ data: null, error: { message: "not_found", code: "P0002" } })),
    });
    expect(
      (
        await refusedWith(
          startUpload(unknown.deps, { registrationId: "r", type: "identity", contentType: "image/jpeg", size: 1 }),
        )
      ).code,
    ).toBe("INTROUVABLE");
  });

  it("drops the reserved row when no address could be made", async () => {
    const { deps, db, storage } = setup(null);
    vi.mocked(storage.signedUpload).mockRejectedValueOnce(new Error("store down"));
    await expect(
      startUpload(deps, { registrationId: "reg-1", type: "identity", contentType: "image/jpeg", size: 1 }),
    ).rejects.toThrow("store down");
    expect(db.discard).toHaveBeenCalledWith({ documentId: "doc-1", actorId: "user-1" });
  });
});

describe("deposit, step 2 (T13)", () => {
  it("keeps the clean copy under a generated name, removes the incoming file, then declares it", async () => {
    const { deps, db, files, removed } = setup(await jpegWithExif());
    const result = await finalizeUpload(deps, "doc-1");
    const finalPath = `user-1/reg-1/${FINAL_ID}.jpg`;
    expect(result).toEqual({ state: "done", registrationStatus: "documents_review" });
    expect(files.has(finalPath)).toBe(true);
    expect(removed).toContain(INCOMING);
    expect(files.has(INCOMING)).toBe(false);
    expect(db.finalize).toHaveBeenCalledWith({
      documentId: "doc-1",
      actorId: "user-1",
      path: finalPath,
      contentType: "image/jpeg",
      size: files.get(finalPath)!.length,
    });
    expect((await sharp(files.get(finalPath)!).metadata()).exif).toBeUndefined();
  });

  it("keeps a PDF as a PDF", async () => {
    const { deps, files } = setup(await cleanPdf());
    await finalizeUpload(deps, "doc-1");
    expect(files.has(`user-1/reg-1/${FINAL_ID}.pdf`)).toBe(true);
  });

  it("neutralizes a PNG sent as if it were something else: it comes out as a clean JPEG", async () => {
    const { deps, db } = setup(await plainPng());
    await finalizeUpload(deps, "doc-1");
    expect(vi.mocked(db.finalize).mock.calls[0]?.[0].contentType).toBe("image/jpeg");
  });

  it("refuses a script named like a photo: no row, no object, a sentence that says what to do", async () => {
    const { deps, db, files, removed } = setup(text("<script>alert(1)</script>"));
    const error = await refusedWith(finalizeUpload(deps, "doc-1"));
    expect(error.message).toBe(messages.documents.refusals.format);
    expect(error.fields).toEqual({ document: "format" });
    expect(db.discard).toHaveBeenCalledWith({ documentId: "doc-1", actorId: "user-1" });
    expect(db.finalize).not.toHaveBeenCalled();
    expect(removed).toContain(INCOMING);
    expect([...files.keys()]).toEqual([]);
  });

  it("refuses a file of 50 MB", async () => {
    const { deps, db } = setup(new Uint8Array(50 * 1024 * 1024));
    expect((await refusedWith(finalizeUpload(deps, "doc-1"))).fields).toEqual({ document: "too_large" });
    expect(db.finalize).not.toHaveBeenCalled();
  });

  it("asks for a photo instead of a PDF that runs a script", async () => {
    const { pdfWithJavascript } = await import("./fixtures");
    const { deps } = setup(await pdfWithJavascript());
    expect((await refusedWith(finalizeUpload(deps, "doc-1"))).message).toBe(messages.documents.refusals.pdf_active);
  });

  it("asks to try again when nothing arrived, and keeps the reservation", async () => {
    const { deps, db } = setup(null);
    const error = await refusedWith(finalizeUpload(deps, "doc-1"));
    expect(error.message).toBe(messages.documents.errors.incomplete_upload);
    expect(db.discard).not.toHaveBeenCalled();
  });

  it("removes the clean copy when the database refuses to declare it", async () => {
    const { deps, files } = setup(await jpegWithExif(), {
      finalize: vi.fn(async () => ({ data: null, error: { message: "invalid_path", code: "P0001" } })),
    });
    await expect(finalizeUpload(deps, "doc-1")).rejects.toBeInstanceOf(AppError);
    expect(files.has(`user-1/reg-1/${FINAL_ID}.jpg`)).toBe(false);
  });

  it("is harmless when called twice (a lost answer)", async () => {
    const { deps, storage } = setup(null, {
      uploadInfo: vi.fn(async () => ({
        data: { registration_id: "reg-1", type: "identity" as const, status: "pending", storage_path: "x.jpg" },
        error: null,
      })),
    });
    expect(await finalizeUpload(deps, "doc-1")).toEqual({ state: "done" });
    expect(storage.download).not.toHaveBeenCalled();
  });

  it("does not find a deposit that is not the caller's", async () => {
    const { deps } = setup(null, { uploadInfo: vi.fn(async () => ({ data: null, error: null })) });
    expect((await refusedWith(finalizeUpload(deps, "doc-1"))).code).toBe("INTROUVABLE");
  });
});

describe("opening a document (T14)", () => {
  const grantAs = (code: string) =>
    vi.fn(async () => ({
      data: {
        ok: code === "OK",
        code,
        storage_path: "user-1/reg-1/final.jpg",
        content_type: "image/jpeg",
        reviewer_name: "Vérificateur Exemple",
        registration_id: "reg-1",
        doc_type: "identity" as const,
      },
      error: null,
    }));

  it("sends the document with the reviewer's name burned in, and nothing else of the original", async () => {
    const stored = await sharp(await jpegWithExif(800, 600))
      .jpeg()
      .toBuffer();
    const { storage } = fakeStorage({ "user-1/reg-1/final.jpg": new Uint8Array(stored) });
    const db = fakeDb();
    const opened = await openDocument(
      { db, storage, now: () => new Date("2026-12-03T08:41:00Z") },
      { documentId: "doc-1", device: "Tablette" },
    );
    expect(opened.contentType).toBe("image/jpeg");
    expect(Buffer.from(opened.bytes).equals(stored)).toBe(false);
    expect(db.grant).toHaveBeenCalledWith("doc-1", "Tablette");
  });

  it.each([
    ["FORBIDDEN", "INTERDIT"],
    ["QUOTA", "TROP_DE_REQUETES"],
    ["NOT_FOUND", "INTROUVABLE"],
  ])("answers %s without touching the store", async (code, expected) => {
    const { storage } = fakeStorage();
    const error = await refusedWith(
      openDocument({ db: fakeDb({ grant: grantAs(code) }), storage }, { documentId: "doc-1", device: null }),
    );
    expect(error.code).toBe(expected);
    expect(storage.download).not.toHaveBeenCalled();
  });

  it("does not hand over a half answer when the object is missing", async () => {
    const { storage } = fakeStorage();
    const error = await refusedWith(openDocument({ db: fakeDb(), storage }, { documentId: "doc-1", device: null }));
    expect(error.code).toBe("INTROUVABLE");
  });
});

describe("deletion 30 days after the event (T36)", () => {
  const due = (id: string, path: string | null) => ({ id, storage_path: path, delete_after: "2026-11-01T00:00:00Z" });

  it("removes the files, tells the database, and writes the report", async () => {
    const { storage, files } = fakeStorage({ "a/1.jpg": new Uint8Array([1]), "a/2.pdf": new Uint8Array([2]) });
    const db = fakeDb({
      dueForDeletion: vi
        .fn()
        .mockResolvedValueOnce({ data: [due("d1", "a/1.jpg"), due("d2", "a/2.pdf"), due("d3", null)], error: null })
        .mockResolvedValue({ data: [], error: null }),
    });
    const report = await purgeDocuments({ db, storage });
    expect(report).toMatchObject({ due: 3, deleted: 3, failed: 0, oldestDue: "2026-11-01T00:00:00Z", reportId: 1 });
    expect(files.size).toBe(0);
    expect(db.markDeleted).toHaveBeenCalledWith(["d1", "d2", "d3"]);
    expect(db.recordPurge).toHaveBeenCalledWith({ due: 3, deleted: 3, failed: 0, oldestDue: "2026-11-01T00:00:00Z" });
  });

  it("leaves a file due when its removal failed, and says so in the report", async () => {
    const { storage, failingPaths } = fakeStorage({ "a/1.jpg": new Uint8Array([1]), "a/2.pdf": new Uint8Array([2]) });
    failingPaths.add("a/2.pdf");
    const db = fakeDb({
      dueForDeletion: vi
        .fn()
        .mockResolvedValueOnce({ data: [due("d1", "a/1.jpg"), due("d2", "a/2.pdf")], error: null })
        .mockResolvedValue({ data: [], error: null }),
    });
    const report = await purgeDocuments({ db, storage });
    expect(report).toMatchObject({ due: 2, deleted: 1, failed: 1 });
    expect(db.markDeleted).toHaveBeenCalledWith(["d1"]);
  });

  it("writes a report even when there is nothing to remove: a silent job is one nobody sees stop", async () => {
    const { storage } = fakeStorage();
    const db = fakeDb();
    const report = await purgeDocuments({ db, storage });
    expect(report).toMatchObject({ due: 0, deleted: 0, failed: 0, oldestDue: null });
    expect(db.recordPurge).toHaveBeenCalledTimes(1);
    expect(db.markDeleted).not.toHaveBeenCalled();
  });

  it("fails loudly when the list cannot be read", async () => {
    const { storage } = fakeStorage();
    const db = fakeDb({
      dueForDeletion: vi.fn(async () => ({ data: null, error: { message: "boom", code: "XX000" } })),
    });
    await expect(purgeDocuments({ db, storage })).rejects.toThrow("documents_purge_list_failed");
  });
});
