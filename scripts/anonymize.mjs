/**
 * RD 130/2019 art. 7.7: whoever reuses the published subsidies must first
 * anonymize personal data. Only beneficiaries with a full legal-entity NIF keep
 * their name; anything else (masked, DNI, NIE, missing or malformed) is treated
 * as a natural person. The grant code goes too: it leads back to the name.
 */
export const ANONYMOUS_ID = "ANONIMITZAT"; // same value in src/lib/beneficiari-identity.ts

// E (communities of property) and J (civil companies) are entities, though their name may include a person's.
const LEGAL_ENTITY_NIF = /^[A-HJNP-SUVW]-?\d{7}[0-9A-J]$/i;

export function anonymize(row) {
  if (LEGAL_ENTITY_NIF.test(row.beneficiari_nif)) return row;
  return {
    ...row,
    codi_concessio: "",
    beneficiari_nif: ANONYMOUS_ID,
    beneficiari_nom: "Persones físiques (anonimitzat)",
  };
}
