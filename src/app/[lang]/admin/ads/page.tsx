import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin · Publicités", robots: { index: false, follow: false } };

import { redirect } from "next/navigation";
import { getIsAdmin } from "@/lib/supabase/server";
import { AdminAdsClient } from "./AdminAdsClient";

export default async function AdminAdsPage() {
  const isAdmin = await getIsAdmin();
  if (!isAdmin) redirect("/");

  return (
    <main className="admin-page" style={{ maxWidth: 1100 }}>
      <AdminAdsClient />
    </main>
  );
}
