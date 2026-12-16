// Module serveur, PAS « use server » : avec cette directive, chaque fonction
// d'envoi deviendrait appelable depuis un navigateur, sans aucun contrôle.

import { Resend } from "resend";
import { SITE_URL } from "@/lib/siteUrl";
import { traducteur } from "@/i18n/serveur";
import { estOuverte, type Langue } from "@/i18n/config";
import type { Traduire } from "@/i18n/traduire";
import { ABONNEMENT, prixChf } from "@/lib/tarifs";

/**
 * Les courriels de Workie, sous un seul gabarit.
 *
 * Chaque message portait son propre en-tête : un dégradé violet vers orange,
 * le mot « workie » tapé en texte à la place du logotype, l'accroche « Avis et
 * salaires des entreprises suisses », des emojis en guise d'icônes, le
 * tutoiement, et un compteur figé à « 1 700+ entreprises ». Tout cela datait
 * d'avant le nouveau logo et d'avant l'abandon des avis.
 *
 * Un seul gabarit désormais, que chaque message remplit : l'en-tête sombre du
 * site avec le vrai logotype, un titre, un texte, un bouton. Le logotype est
 * une image PNG et non le SVG du site : Gmail et Outlook refusent le SVG dans
 * un courriel.
 *
 * Les styles sont écrits sur chaque balise, et la mise en page tient dans des
 * tableaux. C'est archaïque, et c'est la seule façon d'être lu pareil dans
 * Gmail, Outlook et Apple Mail.
 */

/**
 * EMAILS_CONSOLE = 1 (essais en local seulement, jamais sur Vercel) : les
 * courriels ne partent pas, ils s'écrivent dans le terminal, code compris. Le
 * parcours de création se teste ainsi de bout en bout sans boîte de réception.
 */
const consoleSeule = process.env.EMAILS_CONSOLE === "1" && process.env.VERCEL !== "1";
const resend = consoleSeule
  ? ({
    emails: {
      send: async (m: { to: string; subject: string; html: string }) => {
        const texte = m.html.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
        console.log(`[courriel] à ${m.to} · ${m.subject}\n${texte.slice(0, 1200)}`);
        return { data: { id: "console" }, error: null };
      },
    },
  } as unknown as Resend)
  : process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

const FROM = "Workie <onboarding@workie.ch>";
// Les liens mènent au site d'où part l'e-mail : un e-mail envoyé depuis
// l'adresse d'essai renvoie à l'essai, sinon une fiche de test y serait introuvable.
const BASE = SITE_URL;

const ENCRE = "#101319";
const MARQUE = "#4f3cc9";
const TEXTE = "#101319";
const DISCRET = "#5f6575";
const FILET = "#e3e6eb";
const FOND = "#f5f6f8";

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** La langue d’un destinataire, si elle est ouverte sur ce site ; « fr » sinon. */
const langueDe = (l: unknown): Langue => (estOuverte(l) ? l : "fr");
/** Une page du site dans la langue du destinataire (« /explore » → « /de/explore »). */
const lien = (chemin: string, langue: Langue) => `${BASE}${langue === "fr" ? "" : `/${langue}`}${chemin}`;
const gras = (texte: string) => `<strong style="color:${TEXTE};">${escapeHtml(texte)}</strong>`;

type Gabarit = {
  /** Titre du document, lu par certaines messageries. */
  titre: string;
  /** Première ligne du message, en gros. */
  accroche: string;
  /** Paragraphes, déjà échappés. */
  paragraphes: string[];
  cta?: { libelle: string; href: string };
  /** Petite ligne sous le bouton, facultative. */
  apres?: string;
  langue: Langue;
  t: Traduire;
};

function gabarit({ titre, accroche, paragraphes, cta, apres, langue, t }: Gabarit): string {
  const corps = paragraphes
    .map(p => `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:${DISCRET};">${p}</p>`)
    .join("");

  const bouton = cta
    ? `<table cellpadding="0" cellspacing="0" style="margin:28px 0 0;"><tr><td style="border-radius:11px;background:${MARQUE};">
         <a href="${cta.href}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:11px;">${cta.libelle}</a>
       </td></tr></table>`
    : "";

  const suite = apres
    ? `<p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:${DISCRET};">${apres}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="${langue}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="color-scheme" content="light only" />
<title>${titre}</title>
</head>
<body style="margin:0;padding:0;background:${FOND};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,Helvetica,Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:${FOND};padding:40px 16px;">
<tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border:1px solid ${FILET};border-radius:16px;overflow:hidden;">
  <tr>
    <td style="background:${ENCRE};padding:28px 36px;">
      <img src="https://www.workie.ch/email-logo.png" width="134" height="36" alt="Workie" style="display:block;border:0;height:36px;width:auto;" />
    </td>
  </tr>
  <tr>
    <td style="padding:40px 36px 36px;">
      <h1 style="margin:0 0 18px;font-size:24px;line-height:1.25;font-weight:800;letter-spacing:-0.02em;color:${TEXTE};">${accroche}</h1>
      ${corps}
      ${bouton}
      ${suite}
    </td>
  </tr>
  <tr>
    <td style="padding:22px 36px;border-top:1px solid ${FILET};">
      <p style="margin:0;font-size:12px;line-height:1.6;color:${DISCRET};">
        ${t("mail.pied")}
        <a href="${lien("/confidentialite", langue)}" style="color:${DISCRET};">${t("mail.confidentialite")}</a>
      </p>
    </td>
  </tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

// ── Les messages ────────────────────────────────────────────────────────────

export async function sendWelcomeEmail(email: string, username: string, langueRecue?: unknown): Promise<void> {
  if (!resend) return;
  const langue = langueDe(langueRecue);
  const t = await traducteur(langue);
  const nom = escapeHtml(username);
  try {
    await resend.emails.send({
      from: FROM,
      to: email,
      subject: t("mail.bienvenueSujet", { nom: username }),
      html: gabarit({
        langue, t,
        titre: t("mail.bienvenueTitre"),
        accroche: t("mail.bienvenueAccroche", { nom }),
        paragraphes: [
          t("mail.bienvenueP1"),
          t("mail.bienvenueP2"),
          gras(t("mail.bienvenueP3")),
        ],
        cta: { libelle: t("mail.commencer"), href: lien("/explore", langue) },
      }),
    });
  } catch { /* un courriel qui échoue ne doit pas bloquer l'inscription */ }
}

// ── Revendication d'une fiche ─────────────────────────────────────────────

/** Le code à 6 chiffres qui prouve l'accès à l'adresse professionnelle. */
/** `creation` : le message parle de créer la fiche, pas de la gérer. */
export async function sendCodeRevendication(email: string, prenom: string, entreprise: string, code: string, langueRecue?: unknown, creation = false): Promise<boolean> {
  if (!resend) return false;
  const langue = langueDe(langueRecue);
  const t = await traducteur(langue);
  try {
    const { error } = await resend.emails.send({
      from: FROM,
      to: email,
      subject: t(creation ? "mail.codeSujetCreation" : "mail.codeSujet", { code, entreprise }),
      html: gabarit({
        langue, t,
        titre: t("mail.codeTitre"),
        accroche: t("mail.bonjour", { prenom: escapeHtml(prenom) }),
        paragraphes: [
          t(creation ? "mail.codeP1Creation" : "mail.codeP1", { entreprise: gras(entreprise) }),
          `<span style="display:inline-block;font-size:32px;font-weight:800;letter-spacing:0.25em;color:${TEXTE};font-variant-numeric:tabular-nums;">${escapeHtml(code)}</span>`,
          t("mail.codeValide"),
        ],
        apres: t("mail.codeIgnorez"),
      }),
    });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Prévient l'administration qu'une demande attend une validation manuelle,
 * avec de quoi juger d'un coup d'œil (la fiche proposée, le numéro IDE, le
 * domaine de l'adresse).
 */
export async function sendRevendicationAValider(entreprise: string, demandeur: string, emailDemandeur: string, creation = false, details: string[] = []): Promise<void> {
  const destinataire = process.env.ADMIN_EMAIL?.trim();
  if (!resend || !destinataire) return;
  try {
    await resend.emails.send({
      from: FROM,
      to: destinataire,
      subject: creation ? `Nouvelle entreprise à valider : ${entreprise}` : `Revendication à valider : ${entreprise}`,
      html: gabarit({
        langue: "fr", t: await traducteur("fr"),
        titre: creation ? "Nouvelle entreprise à valider" : "Revendication à valider",
        accroche: `${escapeHtml(entreprise)}`,
        paragraphes: [
          creation
            ? `${escapeHtml(demandeur)} (${escapeHtml(emailDemandeur)}) propose de créer cette fiche. Relisez-la avant de l'accepter : elle sera publiée dès le paiement.`
            : `${escapeHtml(demandeur)} (${escapeHtml(emailDemandeur)}) demande à gérer cette fiche. Son adresse n'appartient pas au domaine officiel de l'entreprise.`,
          ...details.map(escapeHtml),
          "L'entreprise attend une réponse sous un jour ouvré.",
        ],
        cta: { libelle: "Examiner la demande", href: `${BASE}/admin/revendications` },
      }),
    });
  } catch { /* la demande reste visible dans l'admin */ }
}

/** Alerte interne : un incident qui demande une action à la main (paiement sans fiche…). */
export async function sendAlerteAdmin(sujet: string, lignes: string[], cta: { libelle: string; chemin: string } = { libelle: "Ouvrir les demandes", chemin: "/admin/revendications" }): Promise<void> {
  const destinataire = process.env.ADMIN_EMAIL?.trim();
  if (!resend || !destinataire) return;
  try {
    await resend.emails.send({
      from: FROM, to: destinataire, subject: `Alerte Workie : ${sujet}`,
      html: gabarit({
        langue: "fr", t: await traducteur("fr"), titre: "Action requise", accroche: escapeHtml(sujet),
        paragraphes: lignes.map(escapeHtml),
        cta: { libelle: cta.libelle, href: `${BASE}${cta.chemin}` },
      }),
    });
  } catch { /* l'incident reste dans les journaux */ }
}

/** Accusé de réception : l'adresse est confirmée, la demande attend notre relecture. */
export async function sendDemandeRecue(email: string, prenom: string, entreprise: string, creation: boolean, langueRecue?: unknown, categorieFermee?: string | null): Promise<void> {
  if (!resend) return;
  const langue = langueDe(langueRecue);
  const t = await traducteur(langue);
  try {
    await resend.emails.send({
      from: FROM,
      to: email,
      subject: t("mail.recueSujet", { entreprise }),
      html: gabarit({
        langue, t,
        titre: t("mail.recueTitre"),
        accroche: t("mail.bonjour", { prenom: escapeHtml(prenom) }),
        paragraphes: [
          t(creation ? "mail.recueP1Creation" : "mail.recueP1", { entreprise: gras(entreprise) }),
          t("mail.recueP2"),
          ...(categorieFermee ? [t("mail.recueCategorie", { secteur: gras(categorieFermee) })] : []),
          t("mail.recueP3"),
        ],
        apres: t("mail.question"),
      }),
    });
  } catch { /* la page de la demande dit la même chose */ }
}

/** La demande manuelle est acceptée : il ne reste qu'à s'abonner. */
export async function sendRevendicationAcceptee(email: string, prenom: string, entreprise: string, adresse: string, langueRecue?: unknown, creation = false): Promise<void> {
  if (!resend) return;
  const langue = langueDe(langueRecue);
  const t = await traducteur(langue);
  try {
    await resend.emails.send({
      from: FROM,
      to: email,
      subject: t(creation ? "mail.accepteeSujetCreation" : "mail.accepteeSujet", { entreprise }),
      html: gabarit({
        langue, t,
        titre: t(creation ? "mail.accepteeTitreCreation" : "mail.accepteeTitre"),
        accroche: t("mail.accepteeAccroche", { prenom: escapeHtml(prenom) }),
        paragraphes: [
          t(creation ? "mail.accepteeP1Creation" : "mail.accepteeP1", { entreprise: gras(entreprise) }),
          t("mail.accepteeTarif", { mois: prixChf(ABONNEMENT.mensuel.chf), an: prixChf(ABONNEMENT.annuel.chf) }),
        ],
        cta: { libelle: t(creation ? "mail.activerPublier" : "mail.activer"), href: adresse },
        apres: t("mail.question"),
      }),
    });
  } catch { /* le lien reste accessible depuis la fiche */ }
}

/** La demande manuelle n'est pas retenue : la personne le sait, avec une porte de sortie. */
export async function sendRevendicationRefusee(email: string, prenom: string, entreprise: string, langueRecue?: unknown, creation = false, motif = ""): Promise<void> {
  if (!resend) return;
  const langue = langueDe(langueRecue);
  const t = await traducteur(langue);
  try {
    await resend.emails.send({
      from: FROM,
      to: email,
      subject: t(creation ? "mail.refuseeSujetCreation" : "mail.refuseeSujet", { entreprise }),
      html: gabarit({
        langue, t,
        titre: t(creation ? "mail.refuseeTitreCreation" : "mail.refuseeTitre"),
        accroche: t("mail.bonjour", { prenom: escapeHtml(prenom) }),
        paragraphes: [
          t(creation ? "mail.refuseeP1Creation" : "mail.refuseeP1", { entreprise: gras(entreprise) }),
          ...(motif.trim() ? [t("mail.refuseeMotif", { motif: escapeHtml(motif.trim()) })] : []),
          t(creation ? "mail.refuseeP2Creation" : "mail.refuseeP2"),
        ],
        apres: t("mail.question"),
      }),
    });
  } catch { /* la décision reste visible sur la page de revendication */ }
}

/** Confirmation : l'abonnement est actif, l'espace entreprise est ouvert. */
/** `proMax` : un seul e-mail à l'activation, qui annonce aussi la réception des candidatures. */
export async function sendAbonnementActif(email: string, prenom: string, entreprise: string, langueRecue?: unknown, creation?: { slug: string }, proMax = false): Promise<void> {
  if (!resend) return;
  const langue = langueDe(langueRecue);
  const t = await traducteur(langue);
  try {
    await resend.emails.send({
      from: FROM,
      to: email,
      subject: t(creation ? "mail.aboSujetCreation" : "mail.aboSujet", { entreprise }),
      html: gabarit({
        langue, t,
        titre: t(creation ? "mail.aboTitreCreation" : "mail.aboTitre"),
        accroche: t("mail.aboAccroche", { prenom: escapeHtml(prenom) }),
        paragraphes: [...(creation
          ? [
            t("mail.aboP1Creation", { entreprise: gras(entreprise) }),
            t("mail.aboEtapes"),
            `<a href="${lien(`/entreprise/${encodeURIComponent(creation.slug)}`, langue)}" style="color:${MARQUE};font-weight:700;">${t("mail.voirFiche")}</a>`,
          ]
          : [
            t("mail.aboP1", { entreprise: gras(entreprise) }),
            t("mail.aboP2"),
          ]), ...(proMax ? [t("mail.maxP1", { entreprise: gras(entreprise) }), t("mail.maxP2")] : [])],
        cta: { libelle: t("mail.ouvrirEspace"), href: lien("/espace-entreprise?accueil=1", langue) },
        apres: t("mail.question"),
      }),
    });
  } catch { /* sans conséquence pour l'abonnement */ }
}

/*
 * Les deux messages liés aux avis restent déclarés, parce que le module des
 * avis les appelle encore, mais ils ne partent plus : les avis ne sont plus
 * publiés, et annoncer à une entreprise un « nouvel avis 4/5 » qu'elle ne
 * trouvera nulle part sur sa fiche serait pire que ne rien dire.
 */
export async function sendNewReviewEmail(_email: string, _companyName: string, _companyId: string, _rating: number): Promise<void> {
  return;
}

export async function sendAdminFlagAlert(
  _companyName: string,
  _flagReason: string,
  _excerpt: string,
): Promise<void> {
  return;
}

// ── Candidatures (Pro Max) ────────────────────────────────────────────────

/** Au candidat : sa candidature est bien partie. */
export async function sendCandidatureRecue(email: string, prenom: string, poste: string, entreprise: string, langueRecue?: unknown): Promise<void> {
  if (!resend) return;
  const langue = langueDe(langueRecue);
  const t = await traducteur(langue);
  try {
    await resend.emails.send({
      from: FROM, to: email,
      subject: t("mail.candRecueSujet", { poste, entreprise }),
      html: gabarit({
        langue, t, titre: t("mail.candRecueTitre"),
        accroche: t("mail.bonjour", { prenom: escapeHtml(prenom) }),
        paragraphes: [
          t("mail.candRecueP1", { poste: gras(poste), entreprise: gras(entreprise) }),
          t("mail.candRecueP2"),
        ],
        cta: { libelle: t("mail.candRecueCta"), href: lien("/mes-candidatures", langue) },
      }),
    });
  } catch { /* la page « Mes candidatures » dit la même chose */ }
}

/** À l'entreprise : une candidature vient d'arriver. Pas de CV en pièce jointe : il reste chez nous. */
export async function sendCandidatureAlerte(email: string, poste: string, candidat: string, langueRecue?: unknown): Promise<void> {
  if (!resend) return;
  const langue = langueDe(langueRecue);
  const t = await traducteur(langue);
  try {
    await resend.emails.send({
      from: FROM, to: email,
      subject: t("mail.candAlerteSujet", { poste }),
      html: gabarit({
        langue, t, titre: t("mail.candAlerteTitre"),
        accroche: t("mail.candAlerteAccroche"),
        paragraphes: [t("mail.candAlerteP1", { candidat: gras(candidat), poste: gras(poste) })],
        cta: { libelle: t("mail.candAlerteCta"), href: lien("/espace-entreprise/candidatures", langue) },
      }),
    });
  } catch { /* l'onglet Candidatures les montre de toute façon */ }
}

/** Au candidat : une réponse, même négative, plutôt qu'un silence. */
/** Rend vrai si l'e-mail est parti : un refus non envoyé ne doit pas passer pour envoyé. */
export async function sendCandidatureNonRetenue(email: string, prenom: string, poste: string, entreprise: string, langueRecue?: unknown): Promise<boolean> {
  if (!resend) return false;
  const langue = langueDe(langueRecue);
  const t = await traducteur(langue);
  try {
    const { error } = await resend.emails.send({
      from: FROM, to: email,
      subject: t("mail.candNonSujet", { poste, entreprise }),
      html: gabarit({
        langue, t, titre: t("mail.candNonTitre"),
        accroche: t("mail.bonjour", { prenom: escapeHtml(prenom) }),
        paragraphes: [
          t("mail.candNonP1", { poste: gras(poste), entreprise: gras(entreprise) }),
          t("mail.candNonP2"),
        ],
        cta: { libelle: t("mail.candNonCta"), href: lien("/emploi", langue) },
      }),
    });
    return !error;
  } catch { return false; }
}

/** Pro Max commence : les candidatures arrivent désormais sur Workie. */
export async function sendProMaxActif(email: string, prenom: string, entreprise: string, langueRecue?: unknown): Promise<void> {
  if (!resend) return;
  const langue = langueDe(langueRecue);
  const t = await traducteur(langue);
  try {
    await resend.emails.send({
      from: FROM, to: email,
      subject: t("mail.maxSujet", { entreprise }),
      html: gabarit({
        langue, t, titre: t("mail.maxTitre"),
        accroche: prenom ? t("mail.bonjour", { prenom: escapeHtml(prenom) }) : t("mail.maxTitre"),
        paragraphes: [
          t("mail.maxP1", { entreprise: gras(entreprise) }),
          t("mail.maxP2"),
          t("mail.maxP3"),
        ],
        cta: { libelle: t("mail.maxCta"), href: lien("/espace-entreprise/candidatures", langue) },
        apres: t("mail.question"),
      }),
    });
  } catch { /* l'espace entreprise le dit aussi */ }
}

/** Pro Max s'arrête : plus de nouvelles candidatures, les dossiers reçus restent jusqu'à leur effacement. */
export async function sendProMaxFin(email: string, prenom: string, entreprise: string, langueRecue?: unknown): Promise<void> {
  if (!resend) return;
  const langue = langueDe(langueRecue);
  const t = await traducteur(langue);
  try {
    await resend.emails.send({
      from: FROM, to: email,
      subject: t("mail.maxFinSujet", { entreprise }),
      html: gabarit({
        langue, t, titre: t("mail.maxFinTitre"),
        accroche: prenom ? t("mail.bonjour", { prenom: escapeHtml(prenom) }) : t("mail.maxFinTitre"),
        paragraphes: [t("mail.maxFinP1", { entreprise: gras(entreprise) }), t("mail.maxFinP2")],
        cta: { libelle: t("mail.maxFinCta"), href: lien("/espace-entreprise/candidatures", langue) },
      }),
    });
  } catch { /* l'espace entreprise le dit aussi */ }
}

/** L'abonnement entier s'arrête : la fiche n'est plus gérée, l'espace se ferme. */
export async function sendAbonnementFin(email: string, prenom: string, entreprise: string, langueRecue?: unknown): Promise<void> {
  if (!resend) return;
  const langue = langueDe(langueRecue);
  const t = await traducteur(langue);
  try {
    await resend.emails.send({
      from: FROM, to: email,
      subject: t("mail.aboFinSujet"),
      html: gabarit({
        langue, t, titre: t("mail.aboFinTitre"),
        accroche: prenom ? t("mail.bonjour", { prenom: escapeHtml(prenom) }) : t("mail.aboFinTitre"),
        paragraphes: [t("mail.aboFinP1", { entreprise: gras(entreprise) }), t("mail.aboFinP2")],
        cta: { libelle: t("mail.aboFinCta"), href: lien("/pour-les-entreprises", langue) },
        apres: t("mail.question"),
      }),
    });
  } catch { /* rien d'autre à faire : l'abonnement est terminé chez Stripe */ }
}
