/** Problems the caller can act on. Anything else the engine throws is a bug. */
export type ErrorCode = "DATA_TOO_LONG" | "MISSING_GLYPH" | "INVALID_OPTION" | "CONCEPT_INVALID";

/** Thrown for a problem the caller can fix. Branch on `code`, not on the message. */
export class DrawQrError extends Error {
  readonly code: ErrorCode;
  /** Characters with no strokes; set for `MISSING_GLYPH`. */
  readonly missing: readonly string[];

  constructor(code: ErrorCode, message: string, missing: readonly string[] = []) {
    super(message);
    this.name = "DrawQrError";
    this.code = code;
    this.missing = missing;
  }
}
