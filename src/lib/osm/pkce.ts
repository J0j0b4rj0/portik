// PKCE (RFC 7636) : la preuve qui remplace le secret d'une appli sans serveur. Portik tire un vérificateur au
// hasard, n'envoie que son empreinte (le « défi ») à la connexion, puis le vérificateur pour obtenir le jeton.

/** Encodage base64url sans « = » final (RFC 4648 §5) */
export function base64url(octets: Uint8Array): string {
  let binaire = '';
  for (const o of octets) binaire += String.fromCharCode(o);
  return btoa(binaire).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Valeur au hasard (vérificateur, état) : 32 octets, soit 43 caractères base64url */
export function auHasard(octets = 32): string {
  return base64url(crypto.getRandomValues(new Uint8Array(octets)));
}

/** Défi envoyé à la connexion : SHA-256 du vérificateur, en base64url (méthode S256) */
export async function defiPkce(verificateur: string): Promise<string> {
  const empreinte = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verificateur));
  return base64url(new Uint8Array(empreinte));
}
