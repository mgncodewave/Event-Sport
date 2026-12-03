/** Why the server did not keep a file. Each one has a sentence for the parent (messages.documents.refusals). */
export type RefusalReason =
  | "empty"
  | "too_large"
  | "format"
  | "unreadable"
  | "too_small"
  | "animated"
  | "pdf_invalid"
  | "pdf_encrypted"
  | "pdf_active"
  | "pdf_pages"
  | "pdf_page_size"
  | "infected";

export class DocumentRefusal extends Error {
  constructor(public readonly reason: RefusalReason) {
    super(`document_refused:${reason}`);
    this.name = "DocumentRefusal";
  }
}
