"use client";

import { urlFiche } from "@/lib/urlFiche";

/**
 * L'entreprise qu'on vient de toucher, le temps que sa fiche arrive.
 *
 * Son nom et sa photo sont déjà sous les yeux dans la liste : l'écran d'attente
 * les reprend, plutôt que de montrer une page grise.
 */
export type FicheOuverte = { nom: string; photo: string | null; couleur: string | null };
let derniere: { adresse: string; fiche: FicheOuverte } | null = null;

export function noterFicheOuverte(c: Parameters<typeof urlFiche>[0] & { name: string; cover_url?: string | null; cover_color?: string | null }): void {
  derniere = { adresse: urlFiche(c), fiche: { nom: c.name, photo: c.cover_url ?? null, couleur: c.cover_color ?? null } };
}

/** Seulement si elle correspond à la page en cours : jamais le nom d'une autre. */
export function ficheOuverte(chemin: string): FicheOuverte | null {
  return derniere && derniere.adresse === chemin ? derniere.fiche : null;
}
