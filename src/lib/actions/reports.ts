"use server";

import { effacerDocumentsDe } from "@/lib/candidatures";
import { revalidateTag } from "next/cache";
import { createClient, getNiveauAal } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";
import { tRequete } from "@/i18n/requete";

// « ad_campaign » : les annonces sont désormais diffusées dès le paiement,
// sans relecture préalable. Le signalement est ce qui remplace ce blocage, et
// deux signalements distincts mettent l'annonce en pause automatiquement.
export type ReportTargetType = "review" | "company" | "profile" | "ad_campaign";
export type ReportStatus = "pending" | "reviewed" | "dismissed" | "content_deleted";

export interface Report {
  id: string;
  created_at: string;
  reporter_id: string | null;
  reporter_email: string | null;
  reporter_name: string | null;
  target_type: ReportTargetType;
  target_id: string;
  target_label: string | null;
  category: string;
  explanation: string | null;
  status: ReportStatus;
  target_url: string | null;
}

export async function submitReport(payload: {
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  category: string;
  explanation: string;
}): Promise<{ error?: string }> {
  const user = await getUser();
  if (!user) return { error: (await tRequete())("signaler.errConnecte") };

  // Sanitize lengths to prevent oversized payloads
  if (payload.targetLabel.length > 500) payload = { ...payload, targetLabel: payload.targetLabel.slice(0, 500) };
  if (payload.explanation.length > 2000) return { error: (await tRequete())("signaler.errLongueur") };

  const supabase = await createClient();

  // Rate limit: max 5 reports per user in the last 24 hours
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await supabase
    .from("reports")
    .select("id", { count: "exact", head: true })
    .eq("reporter_id", user.id)
    .gte("created_at", since);
  if ((count ?? 0) >= 5) return { error: (await tRequete())("signaler.errLimite") };

  // Deduplicate: prevent re-reporting the same content
  const { data: duplicate } = await supabase
    .from("reports")
    .select("id")
    .eq("reporter_id", user.id)
    .eq("target_type", payload.targetType)
    .eq("target_id", payload.targetId)
    .maybeSingle();
  if (duplicate) return { error: (await tRequete())("signaler.errDoublon") };

  const { error } = await supabase.from("reports").insert({
    reporter_id: user.id,
    target_type: payload.targetType,
    target_id: payload.targetId,
    target_label: payload.targetLabel || null,
    category: payload.category,
    explanation: payload.explanation || null,
    status: "pending",
  });

  if (error) return { error: (await tRequete())("signaler.errEnvoi") };
  return {};
}

export async function getReports(): Promise<{ reports?: Report[]; error?: string }> {
  const user = await getUser();
  if (!user) return { error: "Non autorisé" };

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.role !== "admin") return { error: "Accès refusé" };
  if ((await getNiveauAal()) !== "aal2") return { error: "Double authentification requise" };

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("reports")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) return { error: error.message };

  const rows = data as Omit<Report, "target_url" | "reporter_email" | "reporter_name">[];

  // Batch-resolve reporter info (email from auth, name from profiles)
  const reporterIds = [...new Set(rows.map(r => r.reporter_id).filter(Boolean))] as string[];
  const reporterEmailMap: Record<string, string> = {};
  const reporterNameMap: Record<string, string> = {};

  // Single SQL query — profiles.email is synced from auth.users via trigger
  if (reporterIds.length > 0) {
    const { data: profiles } = await admin
      .from("profiles")
      .select("id, full_name, email")
      .in("id", reporterIds);
    for (const p of profiles ?? []) {
      if (p.email) reporterEmailMap[p.id] = p.email;
      if (p.full_name) reporterNameMap[p.id] = p.full_name;
    }
  }

  // Resolve company_id for review-type reports so admin can navigate to them
  const reviewIds = rows.filter(r => r.target_type === "review").map(r => r.target_id);
  const reviewCompanyMap: Record<string, string> = {};
  if (reviewIds.length > 0) {
    const { data: reviews } = await admin
      .from("reviews")
      .select("id, company_id")
      .in("id", reviewIds);
    if (reviews) {
      for (const rv of reviews as { id: string; company_id: string }[]) {
        reviewCompanyMap[rv.id] = rv.company_id;
      }
    }
  }

  const reports: Report[] = rows.map(r => {
    let target_url: string | null = null;
    if (r.target_type === "company") target_url = `/company/${r.target_id}`; // redirige vers /entreprise/{slug}
    // No public profile page exists — profile reports have no target_url
    else if (r.target_type === "review" && reviewCompanyMap[r.target_id])
      target_url = `/company/${reviewCompanyMap[r.target_id]}`;
    return {
      ...r,
      target_url,
      reporter_email: r.reporter_id ? (reporterEmailMap[r.reporter_id] ?? null) : null,
      reporter_name:  r.reporter_id ? (reporterNameMap[r.reporter_id] ?? null) : null,
    };
  });

  return { reports };
}

export async function updateReportStatus(
  id: string,
  status: "reviewed" | "dismissed" | "content_deleted"
): Promise<{ error?: string }> {
  const user = await getUser();
  if (!user) return { error: "Non autorisé" };

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.role !== "admin") return { error: "Accès refusé" };
  if ((await getNiveauAal()) !== "aal2") return { error: "Double authentification requise" };

  const admin = createAdminClient();
  const { error } = await admin
    .from("reports")
    .update({ status })
    .eq("id", id);

  if (error) return { error: error.message };
  return {};
}

export async function deleteReportedContent(
  reportId: string,
  targetType: ReportTargetType,
  targetId: string,
): Promise<{ error?: string }> {
  const user = await getUser();
  if (!user) return { error: "Non autorisé" };

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.role !== "admin") return { error: "Accès refusé" };
  if ((await getNiveauAal()) !== "aal2") return { error: "Double authentification requise" };

  const admin = createAdminClient();

  if (targetType === "review") {
    const { error } = await admin.from("reviews").delete().eq("id", targetId);
    if (error) return { error: error.message };
  } else if (targetType === "company") {
    // Mark company as hidden rather than hard-delete (too destructive)
    const { error } = await admin.from("companies").update({ is_verified: false }).eq("id", targetId);
    if (error) return { error: error.message };
  } else if (targetType === "profile") {
    await effacerDocumentsDe(targetId);
    const { error } = await admin.auth.admin.deleteUser(targetId);
    if (error) return { error: error.message };
  } else {
    return { error: "Type de cible non supporté." };
  }

  // Mark the report as content_deleted (distinct from reviewed/dismissed)
  await admin.from("reports").update({ status: "content_deleted" }).eq("id", reportId);

  // Invalidate all caches that might show the deleted content
  revalidateTag("companies", {});
  revalidateTag("reviews", {});
  revalidateTag("top-companies", {});
  revalidateTag("landing-counts", {});

  return {};
}
