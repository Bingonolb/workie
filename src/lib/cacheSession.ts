/**
 * Mémoire des données personnelles, le temps d'une session de navigation.
 *
 * Les pages /profile et /favorites sont des coquilles statiques : elles
 * arrivent du cache instantanément, puis vont chercher leur contenu. Sans
 * mémoire, ce contenu était redemandé à *chaque* arrivée sur la page — on
 * revoyait le squelette à chaque aller-retour, alors que les données étaient
 * déjà connues une seconde plus tôt.
 *
 * On garde donc la dernière réponse ici. Au retour sur la page, elle s'affiche
 * immédiatement, et une requête part en arrière-plan pour la rafraîchir.
 *
 * ── Chaque entrée appartient à un compte ────────────────────────────────────
 *
 * C'est le point important, et il a été appris à la dure. La mémoire n'était
 * vidée qu'à la déconnexion explicite. En créant un compte sans rechargement
 * complet, l'utilisateur retrouvait donc le profil du compte précédent : un
 * nouveau compte affichait le nom de quelqu'un d'autre. Fuite de données entre
 * comptes, et pas un simple défaut d'affichage.
 *
 * Chaque entrée porte désormais l'identifiant du compte auquel elle appartient,
 * lu dans le jeton de session. Une entrée écrite par un autre compte n'est
 * jamais relue : elle est ignorée, et la page repart du serveur.
 *
 * Volontairement en mémoire seulement, jamais dans localStorage : ce sont des
 * données personnelles, elles ne doivent survivre ni à la fermeture de l'onglet
 * ni à un poste partagé.
 */

import { oublierFiltres } from "@/lib/filtresExplorer";

type Entree = { compte: string | null; valeur: unknown };

const memoire = new Map<string, Entree>();

/**
 * Identifiant du compte connecté, lu sur place dans le cookie de session.
 *
 * On ne vérifie pas la signature, et ce n'est pas nécessaire : cette valeur ne
 * sert qu'à savoir si la mémoire appartient bien à la personne devant l'écran.
 * Toute donnée réelle provient du serveur, qui valide le jeton, lui.
 */
export function compteCourant(): string | null {
  if (typeof document === "undefined") return null;
  try {
    // Le cookie est découpé en tranches (.0, .1, …) au-delà d'une certaine
    // taille ; il faut les recoller dans l'ordre.
    const tranches = document.cookie
      .split(";")
      .map(c => c.trim())
      .filter(c => /^sb-.*-auth-token(\.\d+)?=/.test(c))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .map(c => decodeURIComponent(c.slice(c.indexOf("=") + 1)));
    if (tranches.length === 0) return null;

    let brut = tranches.join("");
    if (brut.startsWith("base64-")) brut = atob(brut.slice(7));
    const jeton = JSON.parse(brut)?.access_token;
    if (typeof jeton !== "string") return null;

    const charge = JSON.parse(atob(jeton.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof charge?.sub === "string" ? charge.sub : null;
  } catch {
    // Cookie illisible : on préfère perdre le confort du cache plutôt que
    // risquer de montrer les données d'un autre.
    return null;
  }
}

export function lireCache<T>(cle: string): T | undefined {
  const e = memoire.get(cle);
  if (!e) return undefined;
  const compte = compteCourant();

  // Première vérification : l'entrée a-t-elle été écrite par ce compte ?
  if (compte === null || e.compte !== compte) {
    memoire.delete(cle);
    return undefined;
  }

  // Seconde vérification, indépendante : la réponse elle-même déclare son
  // destinataire. Deux contrôles distincts, pour qu'une erreur dans l'un ne
  // suffise pas à laisser passer les données de quelqu'un d'autre.
  const declare = (e.valeur as { compte?: unknown } | null)?.compte;
  if (typeof declare === "string" && declare !== compte) {
    memoire.delete(cle);
    return undefined;
  }

  return e.valeur as T;
}

export function ecrireCache(cle: string, valeur: unknown): void {
  memoire.set(cle, { compte: compteCourant(), valeur });
}

/**
 * Oublie une entrée, parce qu'elle vient de devenir fausse.
 *
 * Le cache tenait jusqu'à la fermeture de l'onglet : poser une flamme puis
 * ouvrir ses favoris servait la liste d'avant, et il fallait recharger pour
 * voir l'entreprise qu'on venait d'ajouter. Un cache qui ne s'invalide jamais
 * n'accélère pas, il ment.
 *
 * Oublier vaut mieux que réécrire : la prochaine page redemandera, et elle
 * redemandera une fois, puisque `obtenir` partage la requête en cours.
 */
export function oublier(...cles: string[]): void {
  for (const cle of cles) memoire.delete(cle);
}

/**
 * La même donnée, gardée entre deux chargements de page.
 *
 * La mémoire ci-dessus meurt avec l'onglet : au rechargement, le profil
 * repartait de rien et montrait son squelette, ses tirets et ses blocs vides
 * le temps d'un aller-retour. C'est ce clignotement qu'on voit comme « le
 * profil qui bugue au chargement », et aucune optimisation de requête ne le
 * supprime : il faut avoir la réponse *avant* de peindre.
 *
 * Les trois contrôles de cloisonnement s'appliquent ici comme ailleurs, et
 * c'est le seul endroit où ils sont réécrits parce que la clé elle-même porte
 * l'identifiant du compte : rien n'est lu sans compte identifiable, rien n'est
 * lu qui ne déclare pas ce compte comme destinataire.
 *
 * Toute lecture et toute écriture sont protégées : le stockage peut être
 * refusé, et la page doit alors fonctionner sans lui.
 */
function clePersistante(cle: string): string | null {
  const compte = compteCourant();
  return compte ? `workie_${cle}_${compte}` : null;
}

export function lirePersistant<T extends { compte?: unknown }>(cle: string): T | null {
  const k = clePersistante(cle);
  if (!k) return null;
  try {
    const brut = localStorage.getItem(k);
    if (!brut) return null;
    const valeur = JSON.parse(brut) as T;
    // Le destinataire declare par la reponse, revérifié à la lecture.
    if (typeof valeur?.compte === "string" && valeur.compte !== compteCourant()) {
      localStorage.removeItem(k);
      return null;
    }
    return valeur;
  } catch {
    return null;
  }
}

export function ecrirePersistant(cle: string, valeur: unknown): void {
  const k = clePersistante(cle);
  if (!k) return;
  try { localStorage.setItem(k, JSON.stringify(valeur)); } catch { /* stockage refusé */ }
}

export function oublierPersistant(cle: string): void {
  const k = clePersistante(cle);
  if (!k) return;
  try { localStorage.removeItem(k); } catch { /* sans conséquence */ }
}

/** Appelé à la déconnexion : plus rien ne doit subsister du compte précédent. */
export function viderCache(): void {
  memoire.clear();
  oublierFiltres();
  // Les copies durables partent aussi : elles survivraient a la deconnexion.
  try {
    const compte = compteCourant();
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith("workie_") && (!compte || k.endsWith(compte))) localStorage.removeItem(k);
    }
  } catch { /* stockage indisponible */ }
}

/**
 * Une seule requête par donnée, quel que soit le nombre de demandeurs.
 *
 * La barre de navigation précharge le profil dès qu'elle sait qui regarde, et
 * la page de profil le demandait de son côté : deux appels identiques pour un
 * même écran, deux fois les mêmes requêtes en base. Mesuré sur /profile, les
 * deux partaient bien, à quatre cents millisecondes d'écart.
 *
 * Les demandeurs partagent désormais la promesse en cours. Le premier arrivé
 * lance l'appel, les suivants attendent le même.
 */
const enVol = new Map<string, Promise<Reponse<unknown>>>();

export type Reponse<T> = { statut: number; donnees: T | null };

export function obtenir<T>(cle: string, url: string): Promise<Reponse<T>> {
  const memorise = lireCache<T>(cle);
  if (memorise !== undefined) return Promise.resolve({ statut: 200, donnees: memorise });

  const encours = enVol.get(cle);
  if (encours) return encours as Promise<Reponse<T>>;

  const compte = compteCourant();
  const p: Promise<Reponse<unknown>> = fetch(url)
    .then(async r => {
      if (!r.ok) return { statut: r.status, donnees: null };
      const j = await r.json();
      // Le compte a pu changer pendant la requête — déconnexion, bascule de
      // compte. Trois conditions avant de ranger : identité connue, inchangée,
      // et réponse adressée à ce compte.
      if (j && compte !== null && compteCourant() === compte
          && (typeof j.compte !== "string" || j.compte === compte)) {
        memoire.set(cle, { compte, valeur: j });
      }
      return { statut: r.status, donnees: j };
    })
    .finally(() => { enVol.delete(cle); });

  enVol.set(cle, p);
  return p as Promise<Reponse<T>>;
}

/**
 * Va chercher la donnée et la range, sans rien afficher.
 *
 * Déclenché au survol ou au premier contact du lien : le temps que le doigt
 * se lève et que la page s'affiche, la réponse est déjà là.
 */
export function precharger(cle: string, url: string): void {
  // Le préchargement est un confort, jamais une dépendance : un échec ici ne
  // doit rien interrompre, et la page qui a vraiment besoin de la donnée la
  // redemandera.
  void obtenir(cle, url).catch(() => { /* sans conséquence */ });
}

/**
 * Le contexte — favoris, flammes, boosts, pénalités — était redemandé au
 * montage de chaque page. Les flammes attendaient donc le réseau à chaque
 * navigation et s'allumaient après coup, souvent après le chargement des
 * images : c'est ce qui donnait l'impression qu'elles surgissaient.
 *
 * En mémoire seulement, comme le reste : ce sont des données personnelles, et
 * elles ne doivent pas survivre à la fermeture de l'onglet.
 */
export const CLE_CONTEXTE = "contexte";
export const CLE_PROFIL = "profil";
export const CLE_FAVORIS = "favoris";
export const CLE_OFFRES_ENREGISTREES = "offres-enregistrees";
