/**
 * beneficiari-identity.ts
 *
 * Utilities for building consistent identity keys and hrefs for subsidy
 * beneficiaris, handling masked NIFs (natural persons whose NIF is partially
 * obfuscated). The source uses two shapes: "***8850**" and "****8850*".
 */

/** NIF given by scripts/anonymize.mjs to every natural person. */
export const ANONYMOUS_ID = "ANONIMITZAT";

export function isMaskedNif(nif: string): boolean {
  return nif.includes("**");
}

export function normalizeBeneficiariName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toUpperCase();
}

/**
 * Build a stable identity key for a beneficiari.
 * For masked NIFs the key incorporates both the partial NIF and the
 * normalised name so that different natural persons with the same masked NIF
 * pattern are kept separate.
 */
export function buildBeneficiariIdentityKey(nif: string, name: string): string {
  if (!isMaskedNif(nif)) return nif;
  return `${nif}||${normalizeBeneficiariName(name)}`;
}

/**
 * Build an href for the beneficiari detail page.
 * Masked NIFs require a ?name= query param so the page can look the
 * beneficiari up by name when the NIF alone is ambiguous.
 */
export function buildBeneficiariHref(nif: string, name: string): string {
  const base = `/beneficiaris/${encodeURIComponent(nif)}`;
  if (!isMaskedNif(nif)) return base;
  const trimmed = name.trim();
  if (!trimmed) return base;
  return `${base}?name=${encodeURIComponent(trimmed)}`;
}
