import { candidaturesOuvertes } from "@/lib/ouverture";
import { prixEnTest } from "@/lib/tarifs";

/*
 * Pro Max ne se vend que là où il est montré aux candidats. Stripe et la base
 * sont partagés entre l'essai et la production : un Pro Max payé au vrai prix
 * sur l'essai ouvrirait une réception que workie.ch ne montre pas encore.
 * À l'essai, il ne se vend donc qu'au prix de test.
 */
export function proMaxEnVente(): boolean {
  if (!candidaturesOuvertes) return false;
  return process.env.VERCEL_ENV === "production" || prixEnTest();
}

/** L'abonnement a-t-il été créé au prix de test ? Il ne change de niveau que dans le même monde. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const creeEnTest = (sub: any): boolean => sub?.metadata?.prix_test === "1";
