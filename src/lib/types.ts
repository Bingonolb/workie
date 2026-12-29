import { nomVille } from "@/i18n/lieux";
import type { Langue } from "@/i18n/config";
export interface Company {
  /** Rang de langue (1 = langue de l'utilisateur), donné par le mélange. */
  rang_langue?: number;
  id: string;
  /** Adresse lisible de la fiche : /entreprise/{slug}. */
  slug?: string | null;
  zefix_uid: string | null;
  name: string;
  sector: string;
  subsector: string | null;
  city: string;
  canton: string | null;
  // Nullable : la taille d'effectif n'est renseignée que lorsqu'elle provient
  // d'une source vérifiable. Les valeurs pré-remplies ont été purgées.
  employee_range: string | null;
  description: string | null;
  logo_url: string | null;
  cover_url: string | null;
  cover_color: string | null;
  website_url: string | null;
  linkedin_url: string | null;
  twitter_url: string | null;
  instagram_url: string | null;
  founded_year: number | null;
  /**
   * Les etiquettes ne sont plus ni saisies, ni lues, ni affichees.
   *
   * Elles redisaient le secteur en minuscules, sans jamais aider a choisir, et
   * celles du swipe etaient meme inventees a partir d'une table de valeurs par
   * defaut. La colonne reste en base, les valeurs deja saisies avec, mais
   * aucune requete ne la selectionne : le champ est donc absent a l'execution.
   */
  tags?: string[];
  is_verified: boolean;
  is_subscribed: boolean;
  created_at: string;
}

/** Une fiche vue par l'administration : elle seule lit ces valeurs internes. */
export interface CompanyAdmin extends Company {
  avg_salary_chf: number | null;
  avg_rating: number;
  review_count: number;
  score: number;
  profile_score: number | null;
}

export interface Review {
  id: string;
  company_id: string;
  user_id: string | null;
  rating_overall: number;
  rating_culture: number | null;
  rating_management: number | null;
  rating_worklife: number | null;
  rating_career: number | null;
  rating_flexibility: number | null;
  rating_recognition: number | null;
  rating_workload: number | null;
  rating_diversity: number | null;
  title: string | null;
  content: string;
  pros: string | null;
  cons: string | null;
  job_title: string | null;
  salary_chf: number | null;
  is_current: boolean;
  is_anonymous: boolean;
  employment_type: "cdi" | "cdd" | "stage" | "alternance" | "freelance" | null;
  duration_range: string | null;
  work_mode: "présentiel" | "hybride" | "remote" | null;
  would_recommend: "oui" | "non" | "ca_depend" | null;
  would_return: "oui" | "peut_etre" | "non" | null;
  knew_before: string | null;
  start_year: number | null;
  end_year: number | null;
  helpful_count: number;
  created_at: string;
  status: "published" | "flagged" | "removed";
  is_verified_author: boolean;
  flag_reason: string | null;
  submitter_ip: string | null;
}

export interface Profile {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  city: string | null;
  country: string | null;
  bio: string | null;
  role: "user" | "admin" | null;
  birth_year: number | null;
  created_at: string;
}

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: { PostgrestVersion: "14.5" }
  public: {
    Tables: {
      ad_campaigns: {
        Row: {
          admin_note: string | null; body_text: string | null; click_count: number
          company_id: string; cpm_chf: number; created_at: string | null
          cta_label: string; cta_url: string; daily_budget_chf: number
          end_date: string | null; format: string; headline: string; id: string
          image_url: string; impression_count: number; paid_at: string | null
          spent_chf: number; start_date: string; status: string
          stripe_session_id: string | null; target_cantons: string[]
          target_sectors: string[]; total_budget_chf: number
          updated_at: string | null; user_id: string | null
        }
        Insert: {
          admin_note?: string | null; body_text?: string | null; click_count?: number
          company_id: string; cpm_chf: number; created_at?: string | null
          cta_label?: string; cta_url: string; daily_budget_chf: number
          end_date?: string | null; format: string; headline: string; id?: string
          image_url: string; impression_count?: number; paid_at?: string | null
          spent_chf?: number; start_date: string; status?: string
          stripe_session_id?: string | null; target_cantons?: string[]
          target_sectors?: string[]; total_budget_chf: number
          updated_at?: string | null; user_id?: string | null
        }
        Update: Partial<Database["public"]["Tables"]["ad_campaigns"]["Insert"]>
        Relationships: [{ foreignKeyName: "ad_campaigns_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] }]
      }
      ad_clicks: {
        Row: { campaign_id: string; clicked_at: string | null; id: string; user_id: string | null; viewer_canton: string | null; viewer_ip: string | null }
        Insert: { campaign_id: string; clicked_at?: string | null; id?: string; user_id?: string | null; viewer_canton?: string | null; viewer_ip?: string | null }
        Update: Partial<Database["public"]["Tables"]["ad_clicks"]["Insert"]>
        Relationships: [{ foreignKeyName: "ad_clicks_campaign_id_fkey"; columns: ["campaign_id"]; isOneToOne: false; referencedRelation: "ad_campaigns"; referencedColumns: ["id"] }]
      }
      ad_impressions: {
        Row: { campaign_id: string; id: string; user_id: string | null; viewed_at: string | null; viewer_canton: string | null; viewer_city: string | null; viewer_ip: string | null }
        Insert: { campaign_id: string; id?: string; user_id?: string | null; viewed_at?: string | null; viewer_canton?: string | null; viewer_city?: string | null; viewer_ip?: string | null }
        Update: Partial<Database["public"]["Tables"]["ad_impressions"]["Insert"]>
        Relationships: [{ foreignKeyName: "ad_impressions_campaign_id_fkey"; columns: ["campaign_id"]; isOneToOne: false; referencedRelation: "ad_campaigns"; referencedColumns: ["id"] }]
      }
      companies: {
        Row: {
          avg_rating: number | null; avg_salary_chf: number | null; canton: string | null
          city: string; claimed_by: string | null; cover_url: string | null
          cover_color: string | null; cover_credit: string | null; cover_credit_url: string | null
          cover_source: string | null; cover_query: string | null
          created_at: string | null; description: string | null; description_source: string | null; employee_range: string | null
          slug: string
          langues: string[] | null
          founded_year: number | null; id: string; instagram_url: string | null
          is_subscribed: boolean | null; is_verified: boolean | null; linkedin_url: string | null
          logo_url: string | null; name: string; profile_score: number | null; review_count: number | null; score: number
          sector: string; stripe_customer_id: string | null; stripe_subscription_id: string | null
          subscription_cancel_at_period_end: boolean; subscription_ends_at: string | null; subsector: string | null; tags: string[] | null
          twitter_url: string | null; website_url: string | null; zefix_uid: string | null
        }
        Insert: Partial<Database["public"]["Tables"]["companies"]["Row"]> & { city: string; name: string; sector: string }
        Update: Partial<Database["public"]["Tables"]["companies"]["Row"]>
        Relationships: []
      }
      company_claims: {
        Row: {
          company_id: string | null; company_name: string; company_website: string | null
          created_at: string | null; employee_range: string | null; first_name: string; id: string
          job_level: string; job_title: string; last_name: string; message: string | null
          reviewed_at: string | null; reviewed_by: string | null; status: string | null
          user_id: string | null; work_email: string; zefix_url: string | null
        }
        Insert: Partial<Database["public"]["Tables"]["company_claims"]["Row"]> & { company_name: string; first_name: string; job_level: string; job_title: string; last_name: string; work_email: string }
        Update: Partial<Database["public"]["Tables"]["company_claims"]["Row"]>
        Relationships: [{ foreignKeyName: "company_claims_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] }]
      }
      company_replies: {
        Row: { company_id: string; content: string; created_at: string | null; id: string; review_id: string; updated_at: string | null }
        Insert: { company_id: string; content: string; created_at?: string | null; id?: string; review_id: string; updated_at?: string | null }
        Update: Partial<Database["public"]["Tables"]["company_replies"]["Insert"]>
        Relationships: [
          { foreignKeyName: "company_replies_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] },
          { foreignKeyName: "company_replies_review_id_fkey"; columns: ["review_id"]; isOneToOne: true; referencedRelation: "reviews"; referencedColumns: ["id"] }
        ]
      }
      company_views: {
        Row: { company_id: string; id: string; user_id: string | null; viewed_at: string | null; viewer_canton: string | null; viewer_city: string | null }
        Insert: { company_id: string; id?: string; user_id?: string | null; viewed_at?: string | null; viewer_canton?: string | null; viewer_city?: string | null }
        Update: Partial<Database["public"]["Tables"]["company_views"]["Insert"]>
        Relationships: [{ foreignKeyName: "company_views_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] }]
      }
      favorites: {
        Row: { company_id: string; created_at: string | null; user_id: string }
        Insert: { company_id: string; created_at?: string | null; user_id: string }
        Update: Partial<Database["public"]["Tables"]["favorites"]["Insert"]>
        Relationships: [{ foreignKeyName: "favorites_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] }]
      }
      job_apply_clicks: {
        Row: { clicked_at: string | null; company_id: string; id: string; job_id: string; viewer_canton: string | null }
        Insert: { clicked_at?: string | null; company_id: string; id?: string; job_id: string; viewer_canton?: string | null }
        Update: Partial<Database["public"]["Tables"]["job_apply_clicks"]["Insert"]>
        Relationships: [{ foreignKeyName: "job_apply_clicks_job_id_fkey"; columns: ["job_id"]; isOneToOne: false; referencedRelation: "job_offers"; referencedColumns: ["id"] }]
      }
      job_offers: {
        Row: {
          apply_click_count: number | null; apply_url: string | null; company_id: string; contract_type: string | null
          created_at: string | null; description: string | null; experience_level: string | null
          expires_at: string | null; id: string; is_active: boolean | null; location: string | null
          requirements: string | null; salary_range: string | null; title: string; view_count: number | null; work_mode: string | null
          missions: string | null; avantages: string | null
          taux_min: number | null; taux_max: number | null; entree: string | null; langues: string[] | null; canton: string | null
        }
        Insert: Partial<Database["public"]["Tables"]["job_offers"]["Row"]> & { company_id: string; title: string }
        Update: Partial<Database["public"]["Tables"]["job_offers"]["Row"]>
        Relationships: [{ foreignKeyName: "job_offers_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] }]
      }
      notifications: {
        Row: { body: string | null; created_at: string | null; data: Json | null; id: string; read: boolean | null; title: string; type: string; user_id: string }
        Insert: { body?: string | null; created_at?: string | null; data?: Json | null; id?: string; read?: boolean | null; title: string; type: string; user_id: string }
        Update: Partial<Database["public"]["Tables"]["notifications"]["Insert"]>
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null; bio: string | null; birth_year: number | null; canton: string | null; city: string | null
          claimed_company_id: string | null; country: string | null; created_at: string
          email: string | null; full_name: string | null; has_penalty_pass: boolean; has_seen_onboarding: boolean; id: string; identity_verified: boolean
          identity_verified_at: string | null; last_penalty_session_id: string | null; penalty_credits: number; role: string; stripe_verification_session_id: string | null
          updated_at: string; username: string
        }
        Insert: Partial<Database["public"]["Tables"]["profiles"]["Row"]> & { id: string; username: string }
        Update: Partial<Database["public"]["Tables"]["profiles"]["Row"]>
        Relationships: [{ foreignKeyName: "profiles_claimed_company_id_fkey"; columns: ["claimed_company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] }]
      }
      reports: {
        Row: {
          id: string; created_at: string; reporter_id: string | null
          target_type: string; target_id: string; target_label: string | null
          category: string; explanation: string | null; status: string
        }
        Insert: {
          id?: string; created_at?: string; reporter_id?: string | null
          target_type: string; target_id: string; target_label?: string | null
          category: string; explanation?: string | null; status?: string
        }
        Update: Partial<Database["public"]["Tables"]["reports"]["Insert"]>
        Relationships: []
      }
      review_votes: {
        Row: { review_id: string; user_id: string }
        Insert: { review_id: string; user_id: string }
        Update: { review_id?: string; user_id?: string }
        Relationships: [{ foreignKeyName: "review_votes_review_id_fkey"; columns: ["review_id"]; isOneToOne: false; referencedRelation: "reviews"; referencedColumns: ["id"] }]
      }
      reviews: {
        Row: {
          company_id: string; cons: string | null; content: string; created_at: string | null
          duration_range: string | null; employment_type: string | null; end_year: number | null
          flag_reason: string | null; helpful_count: number | null; id: string
          is_anonymous: boolean | null; is_current: boolean | null; is_verified_author: boolean
          job_title: string | null; knew_before: string | null
          pros: string | null; rating_career: number | null; rating_culture: number | null
          rating_management: number | null; rating_overall: number; rating_worklife: number | null
          rating_flexibility: number | null; rating_recognition: number | null
          rating_workload: number | null; rating_diversity: number | null
          salary_chf: number | null; start_year: number | null; status: string
          submitter_ip: string | null; title: string | null
          user_id: string | null; work_mode: string | null; would_recommend: string | null; would_return: string | null
        }
        // content n'est plus obligatoire : la plateforme ne collecte aucun texte
        // d'avis, et la colonne a été rendue facultative en base.
        Insert: Partial<Database["public"]["Tables"]["reviews"]["Row"]> & { company_id: string; rating_overall: number }
        Update: Partial<Database["public"]["Tables"]["reviews"]["Row"]>
        Relationships: [{ foreignKeyName: "reviews_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] }]
      }
      score_events: {
        Row: { company_id: string; created_at: string | null; event_type: string; id: string; points: number; user_id: string }
        Insert: { company_id: string; created_at?: string | null; event_type: string; id?: string; points: number; user_id: string }
        Update: Partial<Database["public"]["Tables"]["score_events"]["Insert"]>
        Relationships: [{ foreignKeyName: "score_events_company_id_fkey"; columns: ["company_id"]; isOneToOne: false; referencedRelation: "companies"; referencedColumns: ["id"] }]
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      get_campaign_canton_stats: { Args: { p_campaign_id: string }; Returns: { canton: string; clicks: number; impressions: number }[] }
      get_campaign_daily_stats: { Args: { p_campaign_id: string }; Returns: { clicks: number; day: string; impressions: number }[] }
      increment_ad_click: { Args: { p_campaign_id: string }; Returns: undefined }
      increment_ad_impression: { Args: { p_campaign_id: string }; Returns: undefined }
      increment_helpful: { Args: { review_id: string }; Returns: undefined }
      lister_entreprises_melangees: { Args: { graine: number; secteur?: string | null; canton_filtre?: string | null; decalage?: number; taille?: number }; Returns: Record<string, unknown>[] }
      voisines_fiche: { Args: { p_id: string }; Returns: { prev_id: string | null; prev_name: string | null; next_id: string | null; next_name: string | null }[] }
      lister_entreprises_melangees_v2: { Args: { graine: number; secteurs?: string[] | null; cantons?: string[] | null; anglais?: boolean; decalage?: number; taille?: number }; Returns: Record<string, unknown>[] }
      rechercher_entreprises: { Args: { terme: string; nb?: number }; Returns: { id: string; slug: string | null; name: string; city: string; sector: string; logo_url: string | null; rang: number; ressemblance: number }[] }
      notify_new_company: { Args: { p_company_id: string; p_company_name: string; p_company_sector: string | null; p_company_city: string | null }; Returns: number }
      increment_job_apply_click: { Args: { job_id: string }; Returns: undefined }
      increment_penalty_credits: { Args: { uid: string; amount: number }; Returns: undefined }
      spend_penalty_credit: { Args: { uid: string }; Returns: boolean }
      list_distinct_brands: { Args: Record<string, never>; Returns: { brand: string }[] }
      show_limit: { Args: Record<string, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"]
export type TablesInsert<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Insert"]

export const SECTOR_COLORS: Record<string, string> = {
  "Tech": "#8b5cf6",
  "Finance": "#3b82f6",
  "Assurances": "#0ea5e9",
  "Pharma": "#10b981",
  "Santé": "#34d399",
  "Conseil": "#f59e0b",
  "Industrie": "#64748b",
  "Automobile": "#6366f1",
  "Horlogerie & Joaillerie": "#f97316",
  "Alimentation": "#84cc16",
  "Agriculture": "#65a30d",
  "Éducation & Recherche": "#06b6d4",
  "Sport": "#c2410c",
  "Mode & Luxe": "#ec4899",
  "Transport": "#14b8a6",
  "Énergie": "#eab308",
  "Droit": "#7c3aed",
  "Bâtiment": "#d97706",
  // Volontairement dans la famille de Bâtiment : les deux se lisent
  // ensemble, l'un conçoit ce que l'autre construit.
  "Ingénierie": "#92400e",
  "Beauté": "#f472b6",
  "Administration publique": "#0891b2",
  "ONG": "#059669",
  "Organisations internationales": "#0369a1",
  "Fondation": "#0d9488",
  "Association": "#22c55e",
  "Commerce de détail": "#c026d3",
  "Hôtellerie & Restauration": "#f43f5e",
  "Immobilier & Gérance": "#a16207",
  "Médias & Communication": "#dc2626",
  "Chimie": "#15803d",
  "Télécoms": "#2563eb",
  "Biens de consommation": "#d946ef",
  "Logistique & Supply Chain": "#0284c7",
  "Matières premières": "#b45309",
  "Aéronautique & Spatial": "#4f46e5",
  "Défense & Sécurité": "#475569",
  // Legacy aliases
  "Sports & Fashion": "#ec4899",
  "Sports & Mode": "#ec4899",
  "Conseil & Services": "#f59e0b",
};

/**
 * Les secteurs proposés au choix, en ordre alphabétique français.
 *
 * L'ordre était historique, donc indevinable : sur trente-trois entrées, on ne
 * retrouvait une catégorie qu'en parcourant toute la liste. Un test garde
 * l'ordre, sinon la prochaine addition se posera en fin de liste.
 *
 * Source unique : le filtre d'exploration, le formulaire d'administration et
 * le calcul d'audience publicitaire s'y réfèrent tous. Ils tenaient chacun
 * leur propre copie, et elles avaient divergé.
 *
 * Une entreprise peut porter un secteur absent d'ici (import ancien, saisie
 * libre) : rien ne le refuse, il hérite simplement des valeurs par défaut.
 */
export const SECTORS = [
  "Administration publique",
  "Aéronautique & Spatial",
  "Agriculture",
  "Alimentation",
  "Association",
  "Assurances",
  "Automobile",
  "Bâtiment",
  "Beauté",
  "Biens de consommation",
  "Chimie",
  // « Commerce » a ete retire : il faisait doublon avec « Commerce de détail »,
  // et les deux listes voisines obligeaient a choisir entre deux mots pour la
  // meme chose. Les fiches ont toutes ete reversees dans « Commerce de détail ».
  "Commerce de détail",
  "Conseil",
  "Défense & Sécurité",
  "Droit",
  "Éducation & Recherche",
  "Énergie",
  "Finance",
  "Fondation",
  "Horlogerie & Joaillerie",
  "Hôtellerie & Restauration",
  "Immobilier & Gérance",
  "Industrie",
  "Ingénierie",
  "Logistique & Supply Chain",
  // Mines et négoce. La Suisse est le premier centre mondial du négoce de
  // matières premières : ces maisons n'avaient pas de place à elles, et
  // Glencore se retrouvait en Finance.
  "Matières premières",
  "Médias & Communication",
  "Mode & Luxe",
  "ONG",
  "Organisations internationales",
  "Pharma",
  "Santé",
  "Sport",
  "Tech",
  "Télécoms",
  "Transport",
] as const;

export const CANTON_NAMES: Record<string, string> = {
  "ZH": "Zürich",
  "BE": "Bern",
  "LU": "Lucerne",
  "UR": "Uri",
  "SZ": "Schwyz",
  "OW": "Obwalden",
  "NW": "Nidwalden",
  "GL": "Glarus",
  "ZG": "Zug",
  "FR": "Fribourg",
  "SO": "Soleure",
  "BS": "Bâle-Ville",
  "BL": "Bâle-Camp.",
  "SH": "Schaffhouse",
  "AR": "Appenzell A.Rh.",
  "AI": "Appenzell I.Rh.",
  "SG": "St-Gallen",
  "GR": "Grisons",
  "AG": "Argovie",
  "TG": "Thurgovie",
  "TI": "Tessin",
  "VD": "Vaud",
  "VS": "Valais",
  "NE": "Neuchâtel",
  "GE": "Genève",
  "JU": "Jura",
};

/**
 * Les cantons proposés à la saisie d'une fiche, nom complet et code.
 *
 * Le canton se tapait à la main : rien n'empêchait d'écrire « XX », « Ge » ou
 * « Genève », trois valeurs qu'aucun filtre ne rejoint. La saisie passe par
 * cette liste, et le serveur refuse tout code qui n'y figure pas.
 *
 * Le code à deux lettres reste ce qui est enregistré et affiché sur les
 * fiches : il est court et tout le monde en Suisse le lit.
 *
 * Deux valeurs hors des vingt-six : « CH » pour une enseigne implantée sur
 * plusieurs sites (convention LANDI), et « FL » pour le Liechtenstein, où une
 * fiche est déjà enregistrée (Oerlikon Balzers, à Balzers).
 */
export const CANTONS_SAISIE: { code: string; nom: string }[] = [
  { code: "AR", nom: "Appenzell Rhodes-Extérieures" },
  { code: "AI", nom: "Appenzell Rhodes-Intérieures" },
  { code: "AG", nom: "Argovie" },
  { code: "BL", nom: "Bâle-Campagne" },
  { code: "BS", nom: "Bâle-Ville" },
  { code: "BE", nom: "Berne" },
  { code: "FR", nom: "Fribourg" },
  { code: "GE", nom: "Genève" },
  { code: "GL", nom: "Glaris" },
  { code: "GR", nom: "Grisons" },
  { code: "JU", nom: "Jura" },
  { code: "LU", nom: "Lucerne" },
  { code: "NE", nom: "Neuchâtel" },
  { code: "NW", nom: "Nidwald" },
  { code: "OW", nom: "Obwald" },
  { code: "SG", nom: "Saint-Gall" },
  { code: "SH", nom: "Schaffhouse" },
  { code: "SZ", nom: "Schwytz" },
  { code: "SO", nom: "Soleure" },
  { code: "TI", nom: "Tessin" },
  { code: "TG", nom: "Thurgovie" },
  { code: "UR", nom: "Uri" },
  { code: "VS", nom: "Valais" },
  { code: "VD", nom: "Vaud" },
  { code: "ZG", nom: "Zoug" },
  { code: "ZH", nom: "Zurich" },
];
/*
 * Le code « CH » dit plusieurs implantations, pas une couverture nationale.
 *
 * Il s'appelait « Toute la Suisse, multi-sites » : une entreprise a trois
 * adresses en Suisse alemanique se voyait alors decrite comme presente
 * partout, ce qu'aucune fiche ne verifie.
 */
export const CANTON_TOUTE_LA_SUISSE = { code: "CH", nom: "Multi-sites" };
export const CANTON_LIECHTENSTEIN = { code: "FL", nom: "Liechtenstein" };

/**
 * Le lieu tel qu'on l'affiche : « Genève, GE », mais « Multi-sites » seul.
 * Le code « CH » est interne : affiché, il laissait croire à un canton.
 */
export function lieuAffiche(ville: string | null | undefined, canton: string | null | undefined, langue: Langue = "fr"): string {
  const v = ville ?? "";
  if (!canton || canton === CANTON_TOUTE_LA_SUISSE.code || v === CANTON_TOUTE_LA_SUISSE.nom) return nomVille(v || CANTON_TOUTE_LA_SUISSE.nom, langue);
  return v ? `${nomVille(v, langue)}, ${canton}` : canton;
}

/** Vrai pour un code accepté à l'enregistrement d'une fiche. */
export function cantonValide(code: string): boolean {
  return code === CANTON_TOUTE_LA_SUISSE.code
    || code === CANTON_LIECHTENSTEIN.code
    || CANTONS_SAISIE.some(c => c.code === code);
}

/**
 * Les langues de travail proposées à la saisie.
 *
 * Les codes sont ceux de la norme internationale, et non des abréviations
 * françaises : « DE » se lit en allemand comme en français, « ALL » ne se lit
 * qu'en français. Le site passera en allemand ; ces quatre codes n'auront pas
 * à être retraduits, et ce sont déjà ceux qu'emploient les offres d'emploi
 * suisses.
 */
export const LANGUES_SAISIE: { code: string; nom: string }[] = [
  { code: "FR", nom: "français" },
  { code: "DE", nom: "allemand" },
  { code: "EN", nom: "anglais" },
  { code: "IT", nom: "italien" },
];

export const EMPLOYEE_RANGES = ["1-10", "11-50", "51-200", "201-500", "501-1000", "1001-5000", "5001-10000", "10001+"];
