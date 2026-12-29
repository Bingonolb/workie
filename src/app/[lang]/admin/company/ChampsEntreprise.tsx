"use client";

import { useState, useRef, useEffect } from "react";
import { EMPLOYEE_RANGES, CANTONS_SAISIE, CANTON_TOUTE_LA_SUISSE, CANTON_LIECHTENSTEIN, LANGUES_SAISIE } from "@/lib/types";
import type { CompanyAdmin } from "@/lib/types";
import { ImageIcon, ExternalLink } from "lucide-react";
import { lireCadrage, CADRAGE_NEUTRE, type Cadrage } from "@/lib/coverUrl";
import { abregeLangue } from "@/lib/langues";
import { RecadrageBanniere } from "./RecadrageBanniere";
import { ChampLogo } from "./ChampLogo";

/**
 * Les champs d'une fiche entreprise, écrits une seule fois.
 *
 * Ils vivaient en double, dans le formulaire de création et dans celui de
 * modification, et les deux listes avaient divergé : la création n'offrait ni
 * le statut, ni l'envoi d'une image, ni la case « présente dans toute la
 * Suisse ». Une fiche créée devait donc être rouverte en modification pour
 * être complétée, et rien ne signalait ce qui manquait.
 *
 * Une seule liste et les deux écrans ne peuvent plus se contredire. Le
 * formulaire qui l'entoure ne garde que ce qui lui est propre : le bouton
 * d'envoi, et la suppression pour la fiche qui existe déjà.
 */

const inp: React.CSSProperties = {
  width: "100%", background: "var(--surface2)", border: "1px solid var(--border)",
  borderRadius: 10, padding: "10px 14px", fontSize: 16, color: "var(--text)",
  outline: "none", boxSizing: "border-box",
};
const lbl: React.CSSProperties = {
  display: "block", fontSize: 11, fontWeight: 700,
  color: "var(--text-muted)", marginBottom: 5, letterSpacing: "0.05em", textTransform: "uppercase",
};

/** Convention pour une enseigne implantee sur plusieurs sites. */
export const VILLE_MULTI_SITES = "Multi-sites";
export const CANTON_MULTI_SITES = "CH";

export function ChampsEntreprise({
  company,
  sectors,
  infoImage,
  setInfoImage,
}: {
  /** Absent à la création. */
  company?: CompanyAdmin;
  sectors: string[];
  infoImage: string | null;
  setInfoImage: (v: string | null) => void;
}) {
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  /* L'adresse saisie, pour l'ouvrir d'un clic sans la copier. Le formulaire
     est remonté à chaque fiche (clé sur l'identifiant), la valeur initiale
     ne peut donc pas rester celle de la fiche précédente. */
  const [site, setSite] = useState(company?.website_url ?? "");
  const siteOuvrable = /^https?:\/\/\S+\.\S+/i.test(site.trim());
  // L'adresse enregistrée porte le cadrage après un dièse : le champ montre
  // l'adresse seule, et le cadrage vit dans l'éditeur, à côté.
  const [coverUrlValue, setCoverUrlValue] = useState(() => lireCadrage(company?.cover_url ?? "").src);
  const [cadrage, setCadrage] = useState<Cadrage>(() => lireCadrage(company?.cover_url ?? "").cadrage);

  // Multi-sites : une enseigne implantee sur plusieurs sites n'a pas de ville
  // ni de canton propres. La convention est celle de LANDI, la première fiche
  // traitée ainsi, et elle est écrite ici une fois pour toutes plutôt que
  // ressaisie à la main : « Multi-site » ou « multisites » deviendraient des
  // valeurs distinctes de « Multi-sites », et rien ne les rejoindrait plus au
  // moment de filtrer ou de compter.
  const [ville, setVille] = useState(company?.city ?? "");
  const [canton, setCanton] = useState(company?.canton ?? "");
  // La ville saisie avant de passer en multi-sites, rendue si l'on revient à
  // un canton : changer d'avis ne doit pas obliger à la retaper.
  // Les langues de travail, cochees a la main quand la deduction se trompe.
  // Vide, la fiche retombe sur ce que le canton et l'adresse du site
  // indiquent, ce qui couvre l'immense majorite des cas.
  const [langues, setLangues] = useState<string[]>(
    () => (company as { langues?: string[] } | undefined)?.langues ?? [],
  );
  const basculerLangue = (code: string) =>
    setLangues(l => (l.includes(code) ? l.filter(x => x !== code) : [...l, code]));

  const [villeAvant, setVilleAvant] = useState("");
  const multiSites = canton === CANTON_MULTI_SITES;

  // « Toute la Suisse » était une case à cocher à côté du menu, et aussi une
  // option du menu : deux commandes pour le même état, dont une qui n'écrivait
  // pas la ville. Le menu est désormais la seule, et il fait ce que faisait la
  // case : « CH » en canton, « Multi-sites » en ville, ville verrouillée.
  const choisirCanton = (code: string) => {
    if (code === CANTON_MULTI_SITES && !multiSites) {
      setVilleAvant(ville === VILLE_MULTI_SITES ? "" : ville);
      setVille(VILLE_MULTI_SITES);
    } else if (code !== CANTON_MULTI_SITES && multiSites) {
      setVille(villeAvant);
    }
    setCanton(code);
  };

  const fileRef = useRef<HTMLInputElement>(null);
  const blobRef = useRef<string | null>(null);

  useEffect(() => {
    return () => { if (blobRef.current) URL.revokeObjectURL(blobRef.current); };
  }, []);

  const revokeBlobPreview = () => {
    if (blobRef.current) { URL.revokeObjectURL(blobRef.current); blobRef.current = null; }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setInfoImage("Optimisation…");

    // La requête ne peut pas dépasser 8 Mo. Une photo d'appareil les dépasse
    // souvent, et l'envoi échouait alors sans message exploitable — d'où
    // l'impression que « ça bugue » sur une image sur deux. On réduit ici.
    const { preparerImage, formaterPoids } = await import("@/lib/preparerImage");
    const r = await preparerImage(file);

    if (r.reduite && fileRef.current) {
      const dt = new DataTransfer();
      dt.items.add(r.fichier);
      fileRef.current.files = dt.files;
      setInfoImage(`Optimisée : ${formaterPoids(r.avant)} → ${formaterPoids(r.apres)}`);
    } else {
      setInfoImage(`${formaterPoids(r.apres)} · prête`);
    }

    revokeBlobPreview();
    const url = URL.createObjectURL(r.fichier);
    blobRef.current = url;
    setCoverPreview(url);
    setCadrage(CADRAGE_NEUTRE);
  };

  const displayCover = coverPreview ?? (coverUrlValue || null);

  return (
    <>
      <div>
        <label style={lbl}>Langues de travail</label>
        {/* Des interrupteurs et non un menu : on en choisit plusieurs, et
            quatre cases se lisent d'un coup la ou un menu multiple demande
            d'ouvrir, de maintenir une touche et de deviner ce qui est coche.
            Les codes enregistres sont ceux de la norme, FR, DE, EN, IT ; le bouton montre l abreviation francaise (ALL, ANG) :
            ils ne changent pas quand le site passera en allemand, alors que
            « ALL » et « ANG » sont des abreviations francaises. */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {LANGUES_SAISIE.map(({ code, nom }) => {
            const choisie = langues.includes(code);
            return (
              <button
                key={code}
                type="button"
                onClick={() => basculerLangue(code)}
                aria-pressed={choisie}
                className={choisie ? "btn btn-encre btn-sm" : "btn btn-clair btn-sm"}
              >
                {abregeLangue(code)} <span style={{ fontWeight: 500, opacity: 0.75 }}>{nom}</span>
              </button>
            );
          })}
        </div>
        <input type="hidden" name="langues" value={langues.join(",")} />
        <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 8, lineHeight: 1.55 }}>
          {langues.length === 0
            ? "Aucune cochée : la fiche déduit les langues du canton et de l'adresse du site."
            : "Ces langues remplacent la déduction sur la fiche."}
        </p>
      </div>

      <div className="admin-grille-2">
        <div>
          <label style={lbl}>Nom</label>
          <input name="name" defaultValue={company?.name ?? ""} required style={inp} />
        </div>
        <div>
          <label style={lbl}>Secteur</label>
          <select name="sector" defaultValue={company?.sector ?? sectors[0]} style={{ ...inp, cursor: "pointer" }}>
            {sectors.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      <div className="admin-grille-3">
        <div>
          <label style={lbl}>Sous-secteur</label>
          <input name="subsector" defaultValue={company?.subsector ?? ""} style={inp} />
        </div>
        <div>
          <label style={lbl}>Ville</label>
          {/* readOnly et non disabled : un champ désactivé n'est pas envoyé
              avec le formulaire, et la ville est obligatoire. */}
          <input
            name="city"
            value={ville}
            onChange={e => setVille(e.target.value)}
            readOnly={multiSites}
            required
            title={multiSites ? "Une enseigne implantée sur plusieurs sites n'a pas de ville propre" : undefined}
            style={{ ...inp, ...(multiSites ? { opacity: 0.65, cursor: "not-allowed" } : null) }}
          />
        </div>
        <div>
          <label style={lbl}>Canton</label>
          {/* Un menu, et non un champ libre : on pouvait y écrire « XX ». */}
          <select
            name="canton"
            value={canton}
            onChange={e => choisirCanton(e.target.value)}
            required
            style={{ ...inp, cursor: "pointer" }}
          >
            <option value="" disabled>Choisir un canton</option>
            {CANTONS_SAISIE.map(c => (
              <option key={c.code} value={c.code}>{c.nom} ({c.code})</option>
            ))}
            <option value={CANTON_TOUTE_LA_SUISSE.code}>{CANTON_TOUTE_LA_SUISSE.nom} ({CANTON_TOUTE_LA_SUISSE.code})</option>
            <option value={CANTON_LIECHTENSTEIN.code}>{CANTON_LIECHTENSTEIN.nom} ({CANTON_LIECHTENSTEIN.code})</option>
          </select>
        </div>
      </div>

      <div className="admin-grille-2">
        <div>
          <label style={lbl}>Taille</label>
          {/* Option vide en tête : une taille non renseignée doit rester
              non renseignée tant qu'elle n'est pas vérifiée. */}
          <select name="employee_range" defaultValue={company?.employee_range ?? ""} style={{ ...inp, cursor: "pointer" }}>
            <option value="">Non renseignée</option>
            {EMPLOYEE_RANGES.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div>
          <label style={lbl}>Salaire moyen (CHF/an)</label>
          <input name="avg_salary_chf" type="number" defaultValue={company?.avg_salary_chf ?? ""} placeholder="95000" style={inp} />
        </div>
      </div>

      <div>
        <label style={lbl}>Description</label>
        <textarea name="description" rows={3} defaultValue={company?.description ?? ""} style={{ ...inp, resize: "vertical" }} />
      </div>

      <div>
        <label style={lbl}>Image de couverture</label>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <input
            name="cover_url"
            value={coverUrlValue}
            onChange={e => { setCoverUrlValue(e.target.value); revokeBlobPreview(); setCoverPreview(null); setCadrage(CADRAGE_NEUTRE); }}
            placeholder="https://images.unsplash.com/..."
            style={inp}
          />
          <div style={{ display: "flex", alignItems: "center", gap: "8px 12px", flexWrap: "wrap" }}>
            <span style={{ fontSize: 12, color: "var(--text-muted)", flexBasis: "100%" }}>
              {infoImage ?? "Ou choisissez un fichier : toute taille, réduite automatiquement à 2560 px."}
            </span>
            <label style={{
              display: "inline-flex", alignItems: "center", gap: 6,
              padding: "7px 14px", borderRadius: 8, cursor: "pointer",
              background: "var(--surface2)", border: "1px solid var(--border)",
              fontSize: 12, fontWeight: 600, color: "var(--text-muted)",
            }}>
              <ImageIcon size={13} aria-hidden="true" /> Choisir une image
              <input ref={fileRef} name="cover_file" type="file" accept="image/*" onChange={handleFileChange} style={{ display: "none" }} />
            </label>
            {(coverPreview || coverUrlValue) && (
              <button type="button" onClick={() => { revokeBlobPreview(); setCoverPreview(null); setCoverUrlValue(""); setCadrage(CADRAGE_NEUTRE); if (fileRef.current) fileRef.current.value = ""; }} style={{
                fontSize: 12, color: "#ef4444", background: "none", border: "none", cursor: "pointer", fontWeight: 600,
              }}>
                Retirer la bannière
              </button>
            )}
          </div>

          <input type="hidden" name="cover_cadrage" value={`${Math.round(cadrage.x)},${Math.round(cadrage.y)},${cadrage.zoom.toFixed(2)}`} />
          {displayCover && (
            <div style={{ position: "relative" }}>
              <RecadrageBanniere src={displayCover} cadrage={cadrage} onChange={setCadrage} />
              {coverPreview && (
                <p style={{ fontSize: 12, color: "var(--brand)", fontWeight: 600, marginTop: 8 }}>
                  Nouvelle image : aperçu, pas encore enregistrée.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="admin-grille-2">
        <ChampLogo actuel={company?.logo_url ?? ""} nom={company?.name ?? ""} />
        <div>
          <label style={lbl}>Site web</label>
          <input name="website_url" value={site} onChange={e => setSite(e.target.value)} placeholder="https://..." style={inp} />
          {siteOuvrable && (
            <a
              href={site.trim()}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-clair btn-sm"
              style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 10, textDecoration: "none" }}
            >
              Ouvrir le lien <ExternalLink size={14} aria-hidden="true" />
            </a>
          )}
        </div>
        <div>
          <label style={lbl}>LinkedIn</label>
          <input name="linkedin_url" defaultValue={company?.linkedin_url ?? ""} placeholder="https://linkedin.com/company/..." style={inp} />
        </div>
      </div>

      <div>
        <label style={lbl}>Statut</label>
        <select name="is_verified" defaultValue={company?.is_verified ? "true" : "false"} style={{ ...inp, width: "auto", cursor: "pointer" }}>
          <option value="true">Entreprise vérifiée</option>
          <option value="false">Non vérifiée</option>
        </select>
      </div>
    </>
  );
}

export const styleChampAdmin = inp;
export const styleLibelleAdmin = lbl;
