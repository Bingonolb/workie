import { describe, it, expect, vi, beforeEach } from "vitest";

// ── Column-security invariants (pure static assertions, no mocking needed) ──

import { REVIEW_PUBLIC_COLS, COMPANY_PUBLIC_COLS, COMPANY_CARD_COLS } from "@/lib/actions/columns";
import type { createClient as ClientServeur } from "@/lib/supabase/server";
type ClientSupabase = Awaited<ReturnType<typeof ClientServeur>>;
import { RATING_CATEGORIES } from "@/lib/reviewCategories";

describe("REVIEW_PUBLIC_COLS", () => {
  const cols = REVIEW_PUBLIC_COLS.split(",");

  it("never exposes submitter_ip to the frontend", () => {
    expect(cols).not.toContain("submitter_ip");
  });

  it("never exposes flag_reason to the frontend", () => {
    expect(cols).not.toContain("flag_reason");
  });

  // Un avis affiché « anonyme » partait avec l'identifiant de compte de son
  // auteur. Aucun composant ne s'en servait : c'était une fuite pure.
  it("never exposes user_id to the frontend", () => {
    expect(cols).not.toContain("user_id");
  });

  it("includes all fields required to render a review card", () => {
    const required = [
      "id", "company_id", "rating_overall", "content",
      "pros", "cons", "job_title", "helpful_count", "created_at",
      "status", "is_verified_author", "is_anonymous",
    ];
    for (const col of required) {
      expect(cols).toContain(col);
    }
  });

  // Dérivé de la liste réellement affichée, pas d'une copie manuelle : ajouter
  // une catégorie à l'interface sans l'ajouter ici fait échouer ce test.
  // Sans ce garde-fou, les 4 catégories ajoutées (flexibilité, reconnaissance,
  // charge, diversité) étaient écrites en base mais jamais relues, et
  // s'affichaient « — » alors que l'utilisateur les avait bien renseignées.
  it("selects every rated category rendered by the UI", () => {
    for (const { key } of RATING_CATEGORIES) {
      expect(cols).toContain(key);
    }
  });

  it("selects the yes/no answers rendered on a review", () => {
    expect(cols).toContain("would_recommend");
    expect(cols).toContain("would_return");
  });
});

describe("COMPANY_PUBLIC_COLS", () => {
  const cols = COMPANY_PUBLIC_COLS.split(",");

  it("never exposes stripe_customer_id to the frontend", () => {
    expect(cols).not.toContain("stripe_customer_id");
  });

  it("never exposes stripe_subscription_id to the frontend", () => {
    expect(cols).not.toContain("stripe_subscription_id");
  });

  it("never exposes claimed_by to the frontend", () => {
    expect(cols).not.toContain("claimed_by");
  });

  it("never exposes subscription billing internals to the frontend", () => {
    expect(cols).not.toContain("subscription_ends_at");
    expect(cols).not.toContain("subscription_cancel_at_period_end");
  });

  it("n'envoie jamais score, note, nombre d'avis ni salaire au navigateur", () => {
    for (const liste of [cols, COMPANY_CARD_COLS.split(",")]) {
      for (const col of ["score", "profile_score", "avg_rating", "review_count", "avg_salary_chf"]) {
        expect(liste).not.toContain(col);
      }
    }
  });

  it("includes all fields required to render a company card and page", () => {
    const required = [
      "id", "name", "sector", "city",
      "cover_url", "logo_url", "is_verified", "is_subscribed",
      "website_url", "linkedin_url", "description",
    ];
    for (const col of required) {
      expect(cols).toContain(col);
    }
  });
});

// ── submitReview per-user 24h rate limit ─────────────────────────────────────

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn(() => ({ getAll: () => [], set: vi.fn() })),
  headers: vi.fn(async () => ({ get: vi.fn(() => null) })),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => {
    const proxy: unknown = new Proxy({}, {
      get: (_t, prop) => {
        if (prop === "then") return undefined;
        return () => proxy;
      },
    });
    return proxy;
  }),
}));

import { submitReview } from "@/lib/actions/reviews";

// Les avis sont fermés en production ; ces tests vérifient leur logique interne.
process.env.AVIS_OUVERTS = "1";

function makeFormData(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const defaults: Record<string, string> = {
    company_id: "company-1",
    rating_overall: "4",
    content: "C'est une entreprise vraiment très bien. Bonne ambiance, bon management, bonnes perspectives de carrière.",
    pros: "Très bonne ambiance de travail et collègues sympa.",
    cons: "Quelques problèmes de communication interne.",
    job_title: "Développeur",
    duration_range: "1-3 ans",
    would_recommend: "oui",
    ...overrides,
  };
  for (const [k, v] of Object.entries(defaults)) fd.set(k, v);
  return fd;
}

describe("submitReview — per-user 24h rate limit", () => {
  beforeEach(() => vi.clearAllMocks());

  // Builds a supabase mock for submitReview with configurable recentCount.
  // Chain structure mirrors exactly what submitReview does:
  //   profiles:  .select().eq().maybeSingle() → profile
  //   companies: .select().eq().maybeSingle() → company
  //   reviews (dupe check):   .select().eq().eq().maybeSingle() → null (no prior review)
  //   reviews (rate limit):   .select(id, {count,head}).eq().gte() → {count: N}
  //
  // Les deux gardes sur reviews passent par la clé de service : elles filtrent
  // sur user_id, dont le droit de lecture a été retiré aux rôles anon et
  // authenticated. Le mock doit donc couvrir les deux clients.
  function makeReviewsClient(recentCount: number) {
    const user = { id: "u1", email_confirmed_at: "2025-01-01", created_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString() };
    return {
      auth: { getUser: async () => ({ data: { user } }) },
      from: vi.fn((table: string) => {
        if (table === "profiles") {
          return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { claimed_company_id: null, identity_verified: false } }) }) }) };
        }
        if (table === "companies") {
          return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: "c1", name: "ACME" } }) }) }) };
        }
        if (table === "reviews") {
          return {
            // The dupe-per-company check: .select(cols).eq(company_id).eq(user_id).maybeSingle()
            // The rate-limit check:        .select(id, {count,head}).eq(user_id).gte(created_at)
            select: (_cols: string, opts?: { count?: string; head?: boolean }) => {
              if (opts?.count === "exact") {
                // Rate-limit count query
                return { eq: () => ({ gte: () => Promise.resolve({ count: recentCount, data: null, error: null }) }) };
              }
              // Deux chaînes partagent ce préfixe .select().eq().eq() :
              //   - le doublon par entreprise, qui finit en .maybeSingle()
              //   - findSimilarReview, qui finit en .limit()
              // Le mock doit donc offrir les deux terminaisons.
              return {
                eq: () => ({
                  eq: () => ({
                    maybeSingle: async () => ({ data: null }),
                    limit: async () => ({ data: [], error: null }),
                  }),
                }),
              };
            },
            insert: async () => ({ error: null }),
          };
        }
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) };
      }),
    } as unknown as ClientSupabase;
  }

  it("allows submission when user has 0 reviews in the last 24h", async () => {
    const { createClient } = await import("@/lib/supabase/server");
    const { createAdminClient } = await import("@/lib/supabase/admin");
    vi.mocked(createClient).mockResolvedValue(makeReviewsClient(0));
    vi.mocked(createAdminClient).mockReturnValue(makeReviewsClient(0));
    const result = await submitReview(undefined, makeFormData());
    // May hit other checks (content quality etc.) but NOT the rate limit
    expect(result?.error).not.toBe("Tu as atteint la limite de 3 avis par 24h. Réessaie demain.");
  });

  it("blocks submission when user has 3 reviews in the last 24h", async () => {
    const { createClient } = await import("@/lib/supabase/server");
    const { createAdminClient } = await import("@/lib/supabase/admin");
    vi.mocked(createClient).mockResolvedValue(makeReviewsClient(3));
    vi.mocked(createAdminClient).mockReturnValue(makeReviewsClient(3));
    const result = await submitReview(undefined, makeFormData());
    expect(result?.error).toBe("Tu as atteint la limite de 3 avis par 24h. Réessaie demain.");
  });
});
