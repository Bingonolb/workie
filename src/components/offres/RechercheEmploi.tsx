import { Search } from "lucide-react";
import { tServeur, langueDeLaPage } from "@/i18n/page";
import { nomCanton } from "@/i18n/cantons";
import { cheminLangue } from "@/i18n/chemin";
import { CANTONS } from "@/lib/pagesEmploi";

/**
 * La recherche en tête des pages /emploi, où l'on arrive depuis Google : un
 * poste, un canton, et l'on est dans les offres d'Explorer. Un formulaire
 * simple, sans JavaScript : il répond avant même que la page soit prête.
 */
export async function RechercheEmploi({ q = "", canton = "", metiers = [] }: { q?: string; canton?: string; metiers?: string[] }) {
  const [t, langue] = await Promise.all([tServeur(), langueDeLaPage()]);
  const cantons = Object.keys(CANTONS).filter(c => c !== "CH")
    .map(c => ({ c, nom: nomCanton(c, langue, CANTONS[c].nom) })).sort((a, b) => a.nom.localeCompare(b.nom, langue));
  return (
    <form action={cheminLangue("/explore", langue)} method="get" role="search" className="rech-emploi">
      <style>{`
        .rech-emploi { display: flex; align-items: stretch; gap: 8px; padding: 8px; margin-bottom: 28px; background: var(--surface); border: 1px solid var(--border2); border-radius: 16px; }
        .rech-emploi-champ { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 10px; padding-left: 12px; color: var(--text-muted); }
        .rech-emploi input[type="search"], .rech-emploi select { width: 100%; min-width: 0; height: 48px; border: 0; background: transparent; color: var(--text); font: inherit; font-size: 16px; border-radius: 10px; }
        .rech-emploi select { padding: 0 10px; cursor: pointer; }
        .rech-emploi select option { background: var(--surface); color: var(--text); }
        .rech-emploi input:focus-visible, .rech-emploi select:focus-visible { outline: 2px solid var(--brand); outline-offset: 1px; }
        .rech-emploi-canton { flex: 0 0 210px; border-left: 1px solid var(--border); padding-left: 8px; }
        .rech-emploi .btn { min-height: 48px; justify-content: center; }
        @media (max-width: 640px) {
          .rech-emploi { flex-direction: column; margin-bottom: 22px; }
          .rech-emploi-canton { flex: none; border-left: 0; border-top: 1px solid var(--border); padding: 4px 0 0; }
        }
      `}</style>
      <input type="hidden" name="vue" value="offres" />
      <label className="rech-emploi-champ">
        <Search size={19} aria-hidden="true" style={{ flex: "none" }} />
        <input type="search" name="q" defaultValue={q} maxLength={120} autoComplete="off" enterKeyHint="search"
          placeholder={t("emploi.chercheQuoi")} aria-label={t("emploi.chercheQuoi")} list={metiers.length ? "rech-emploi-metiers" : undefined} />
      </label>
      {metiers.length > 0 && <datalist id="rech-emploi-metiers">{metiers.map(m => <option key={m} value={m} />)}</datalist>}
      <div className="rech-emploi-canton">
        <select name="canton" defaultValue={canton} aria-label={t("emploi.chercheOu")}>
          <option value="">{t("emploi.touteSuisse")}</option>
          {cantons.map(x => <option key={x.c} value={x.c}>{x.nom}</option>)}
        </select>
      </div>
      <button type="submit" className="btn btn-marque">{t("emploi.chercher")}</button>
    </form>
  );
}
