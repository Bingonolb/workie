// Que faire quand la lecture d'un employeur échoue.

/** Sans lecture réussie depuis ce nombre de jours, ses offres sont retirées : une offre affichée doit être sûre. */
export const JOURS_SANS_LECTURE = 2;

/** Une panne de réseau ou du serveur, qui passe souvent d'elle-même. Un refus (403, 429) n'en est pas une : on n'insiste pas. */
export const panneCourte = m => /ETIMEDOUT|ECONNRESET|ECONNREFUSED|EHOSTUNREACH|EAI_AGAIN|socket hang up|délai dépassé|^5\d\d /.test(String(m ?? ""));

/** Node réunit parfois plusieurs échecs sous un message vide : on garde leur code. */
export const messageErreur = e => e?.message || e?.code || e?.errors?.map(x => x.code ?? x.message).filter(Boolean).join(", ") || "erreur inconnue";

/** Une panne courte est relue une fois, plusieurs heures après, au lieu d'attendre le lendemain. */
export const aReprendre = (s, maintenant = Date.now()) => panneCourte(s.derniere_erreur)
  && maintenant - new Date(s.derniere_synchro).getTime() > 6 * 3600 * 1000;

/** Plus d'un employeur sur dix muet à la fois : la panne est chez nous, pas chez eux. */
export const tropDePannes = (muettes, total) => muettes > Math.max(5, total / 10);
