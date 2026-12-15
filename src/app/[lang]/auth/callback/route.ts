import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sendWelcomeEmail } from "@/lib/email";
import { langueRequete } from "@/i18n/requete";

function extractGeo(request: Request) {
  const h = request.headers;
  const rawCity = h.get("x-vercel-ip-city");
  return {
    canton: h.get("x-vercel-ip-country-region") ?? null, // e.g. "GE", "VD"
    city:   rawCity ? decodeURIComponent(rawCity) : null, // Vercel URL-encodes accented chars
    country: h.get("x-vercel-ip-country") ?? null,
  };
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const rawNext = searchParams.get("next") ?? "";
  const next = /^\/(?![/\\])/.test(rawNext) && !rawNext.toLowerCase().includes("javascript:") ? rawNext : "";

  const supabase = await createClient();

  const geo = extractGeo(request);

  // Helper: upsert profile with geo data.
  // On INSERT: generates a username from the user's email to satisfy NOT NULL.
  // On UPDATE (conflict on id): preserves existing username via ignoreDuplicates=false
  // but the WITH CHECK on the UPDATE RLS policy blocks role changes server-side.
  // Returns true if this is a brand-new profile (used to decide onboarding redirect)
  /**
   * Premier passage après inscription ? Le profil est créé par la base dès
   * l'inscription, avant le clic sur le lien : « le profil existe déjà » ne
   * dit donc rien. Ce qui le dit, c'est une marque posée dans le compte la
   * première fois (bienvenue_le) : bienvenue et e-mail ne partent qu'une fois.
   */
  async function premierPassage(): Promise<boolean> {
    const { data: { user: u } } = await supabase.auth.getUser();
    if (!u || u.user_metadata?.bienvenue_le) return false;
    // Compte créé par le parcours entreprise (revendication ou création) : il
    // ne reçoit jamais le message de bienvenue des candidats, ni Explorer.
    if (u.user_metadata?.compte_entreprise) return false;
    // Les comptes antérieurs à cette marque ne la portent pas : seul un compte
    // récent peut être en train de vivre sa première connexion.
    if (Date.now() - new Date(u.created_at).getTime() > 7 * 86400_000) return false;
    await supabase.auth.updateUser({ data: { bienvenue_le: new Date().toISOString() } });
    return true;
  }

  async function upsertProfileGeo(userId: string, extra?: Record<string, unknown>): Promise<boolean> {
    const geoFields = geo.city ? { city: geo.city } : {};

    const { data: { user: u } } = await supabase.auth.getUser();
    const metaCanton = u?.user_metadata?.canton as string | undefined;

    // Check if the profile already exists to avoid overwriting username/role
    const { data: existing } = await supabase
      .from("profiles")
      .select("id, username")
      .eq("id", userId)
      .maybeSingle();

    if (existing) {
      // Profile exists — update city from geo, canton from metadata if present, + extra
      const cantonUpdate = metaCanton ? { canton: metaCanton } : {};
      const updates = { ...geoFields, ...cantonUpdate, ...(extra as object) };
      if (Object.keys(updates).length > 0) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await supabase.from("profiles").update(updates as any).eq("id", userId);
      }
      return false; // Profil existant — ne pas renvoyer l'email de bienvenue
    } else {
      // New profile — use canton from user_metadata, fallback to geo
      const emailBase = u?.email?.split("@")[0]?.replace(/[^a-z0-9]/gi, "").toLowerCase() ?? "user";
      const username = (u?.user_metadata?.username as string | undefined) ?? `${emailBase}_${userId.slice(0, 6)}`;
      const fullName = (u?.user_metadata?.full_name as string | undefined) ?? null;
      const cantonField = metaCanton ? { canton: metaCanton } : {};
      const metaBirthYear = u?.user_metadata?.birth_year as number | undefined;
      const birthYearField = metaBirthYear ? { birth_year: metaBirthYear } : {};
      await supabase.from("profiles").upsert(
        { id: userId, username, full_name: fullName, ...cantonField, ...birthYearField, ...geoFields, ...extra },
        { onConflict: "id", ignoreDuplicates: true }
      );
      return true;
    }
  }

  // Handle Supabase invite / magic-link (token_hash flow)
  if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash,
      type: type as "invite" | "email" | "recovery" | "signup" | "magiclink",
    });

    if (!error) {
      // Password reset flow
      if (type === "recovery") {
        return NextResponse.redirect(`${origin}/reset-password`);
      }

      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        // L'entreprise revendiquée ne vient jamais des métadonnées d'inscription,
        // que l'utilisateur contrôle : elle est attribuée par l'admin.
        await upsertProfileGeo(user.id);
        const isNew = await premierPassage();
        if (isNew) {
          void sendWelcomeEmail(user.email!, user.user_metadata?.username as string ?? user.email!.split("@")[0], await langueRequete());
          // Une inscription commencée ailleurs (ex. revendiquer une fiche) y revient.
          return NextResponse.redirect(`${origin}${next || "/explore?welcome=1"}`);
        }
      }
      if (next) return NextResponse.redirect(`${origin}${next}`);
      return NextResponse.redirect(`${origin}${user?.user_metadata?.compte_entreprise ? "/espace-entreprise" : "/explore"}`);
    }
    return NextResponse.redirect(`${origin}/login?error=invite`);
  }

  // Handle OAuth / email code flow
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const { data: { user } } = await supabase.auth.getUser();

      if (user) {
        // L'entreprise revendiquée ne vient jamais des métadonnées d'inscription,
        // que l'utilisateur contrôle : elle est attribuée par l'admin.
        await upsertProfileGeo(user.id);
        const isNew = await premierPassage();
        if (isNew) {
          void sendWelcomeEmail(user.email!, user.user_metadata?.username as string ?? user.email!.split("@")[0], await langueRequete());
        }
        if (next) return NextResponse.redirect(`${origin}${next}`);
        if (isNew) return NextResponse.redirect(`${origin}/explore?welcome=1`);
        // Une entreprise qui revient arrive dans son espace.
        const { data: p } = await supabase.from("profiles").select("claimed_company_id").eq("id", user.id).maybeSingle();
        return NextResponse.redirect(`${origin}${p?.claimed_company_id ? "/espace-entreprise" : "/explore"}`);
      }

      return NextResponse.redirect(`${origin}/explore`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=oauth`);
}
