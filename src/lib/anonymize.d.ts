export const ANONYMOUS_ID: string;
export const ANONYMOUS_NAME: string;
export const ALLOWED_KEYS: readonly string[];
export function normalizeNif(raw: unknown): string;
export function isValidLegalEntityNif(raw: unknown): boolean;
export function sanitizeHttpUrl(raw: unknown): string;
export function anonymize<T extends Record<string, unknown>>(
  row: T,
  suppressedNifs?: Iterable<string>
): T;
