import { NextResponse } from "next/server";
import { candidaturesOuvertes } from "@/lib/ouverture";
import { getUser, createClient } from "@/lib/supabase/server";
import { getUserFavoriteIds } from "@/lib/actions/favorites";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Tout ce qu'affiche /profile, en une seule réponse.
 *
 * La page était rendue à la demande : validation du jeton auprès de Supabase,
 * puis profil, avis et favoris, avant le premier octet — 965 ms à froid,
 * 300 à 400 ms ensuite. Elle devient une coquille statique et récupère ces
 * données ici, en un aller-retour plutôt qu'un par section.
 *
 * Les trois requêtes partent ensemble : elles ne dépendent que de l'identité
 * de l'utilisateur, déjà connue. Les enchaîner triplerait l'attente pour rien.
 */
export async function GET() {
  const sansCache = { "Cache-Control": "private, no-store" };

  try {
    const [user, supabase] = await Promise.all([getUser(), createClient()]);
    const admin = createAdminClient();
    if (!user) {
      return NextResponse.json({ authentifie: false }, { status: 401, headers: sansCache });
    }

    const [{ data: profile }, favIds, { count: adsActives }, { count: adsTotal }, { data: vues }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      getUserFavoriteIds().catch(() => [] as string[]),
      // Compte seul, sans ramener les lignes : la tuile n'affiche qu'un nombre.
      supabase.from("ad_campaigns")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("status", "active"),
      // Toutes campagnes confondues : la tuile de régie ne s'affiche que pour
      // quelqu'un qui en a déjà créé une. Un « 0 campagne » permanent sur le
      // profil de tout le monde est une publicité déguisée en statistique.
      supabase.from("ad_campaigns")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id),
      // Les dernières fiches ouvertes, pour reprendre où l'on en était.
      //
      // Lecture par le client d'administration, et non par celui de
      // l'utilisateur : company_views n'accorde pas la lecture à la personne
      // qui a fait la visite. Le filtre sur son identifiant est donc le seul
      // rempart, et il est posé ici même, juste en dessous. Sans cela la liste
      // revenait vide et la tuile affichait zéro pour quelqu'un qui a consulté
      // cent soixante-seize entreprises.
      admin.from("company_views")
        .select("company_id, viewed_at, companies(id, slug, name, city, subsector, cover_url, cover_color, is_verified)")
        .eq("user_id", user.id)
        // Quarante lignes suffisent a en tirer huit entreprises distinctes.
        // On en lisait deux cents, avec la fiche jointe a chacune : c'est ce
        // qui rendait le profil lent a l'ouverture.
        .order("viewed_at", { ascending: false })
        .limit(40),
    ]);

    // Une entreprise ne se répète pas : on garde sa visite la plus récente.
    type LigneVue = {
      company_id: string;
      companies: { id: string; slug: string; name: string; city: string; subsector: string | null; cover_url: string | null; cover_color: string | null; is_verified: boolean | null } | null;
    };
    const vuesUniques: NonNullable<LigneVue["companies"]>[] = [];
    const dejaVue = new Set<string>();
    for (const ligne of ((vues ?? []) as unknown as LigneVue[])) {
      if (!ligne.companies || dejaVue.has(ligne.company_id)) continue;
      dejaVue.add(ligne.company_id);
      vuesUniques.push(ligne.companies);
      if (vuesUniques.length === 8) break;
    }

    // Compte entreprise : ce qui a été déclaré dans la demande de gestion,
    // affiché en lecture seule. Seule l'équipe Workie peut le modifier.
    let pro: { entreprise: string; slug: string; prenom: string | null; nom: string | null; fonction: string | null; email: string | null; telephone: string | null } | null = null;
    const ficheId = (profile as { claimed_company_id?: string | null } | null)?.claimed_company_id;
    if (ficheId) {
      const [{ data: dem }, { data: fiche }] = await Promise.all([
        admin.from("revendications" as never).select("prenom, nom, fonction, email_pro, telephone")
          .eq("user_id", user.id).eq("company_id", ficheId).order("cree_le", { ascending: false }).limit(1).maybeSingle(),
        admin.from("companies").select("name, slug").eq("id", ficheId).maybeSingle(),
      ]);
      const r = dem as { prenom: string | null; nom: string | null; fonction: string | null; email_pro: string | null; telephone: string | null } | null;
      const c = fiche as { name: string; slug: string } | null;
      if (c) pro = { entreprise: c.name, slug: c.slug, prenom: r?.prenom ?? null, nom: r?.nom ?? null, fonction: r?.fonction ?? null, email: r?.email_pro ?? null, telephone: r?.telephone ?? null };
    }

    // Ses candidatures envoyées sur Workie : la carte du profil n'apparaît
    // qu'après la première, jamais vide.
    let candidatures: { total: number; enCours: number; poste: string; entreprise: string; etape: string } | null = null;
    if (candidaturesOuvertes) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: cands } = await (admin.from("candidatures" as any) as any)
        .select("etape, offre_titre, cree_le, companies(name)").eq("candidat_id", user.id).order("cree_le", { ascending: false }).limit(200);
      const liste = (cands ?? []) as { etape: string; offre_titre: string | null; companies: { name: string } | null }[];
      if (liste.length) {
        const d = liste[0];
        candidatures = {
          total: liste.length,
          enCours: liste.filter(c => c.etape !== "retenue" && c.etape !== "non_retenue").length,
          poste: d.offre_titre ?? "", entreprise: d.companies?.name ?? "", etape: d.etape,
        };
      }
    }

    return NextResponse.json({
      authentifie: true,
      pro,
      candidatures,
      // Identité du destinataire. Le client refuse d'afficher une réponse
      // qui ne lui appartient pas — voir cacheSession.
      compte: user.id,
      email: user.email ?? "",
      creeLe: user.created_at ?? null,
      profile: profile ?? null,
      recentes: vuesUniques,
      favCount: favIds.length,
      adsActives: adsActives ?? 0,
      adsTotal: adsTotal ?? 0,
    }, { headers: sansCache });
  } catch {
    return NextResponse.json({ authentifie: false }, { status: 500, headers: sansCache });
  }
}
