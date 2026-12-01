"use client";

import { useState, useTransition } from "react";
import { Eye, EyeOff } from "lucide-react";
import { changerVisibilite } from "@/lib/actions/espaceEntreprise";
import { useT } from "@/i18n/FournisseurLangue";

/** Interrupteur : la fiche en ligne, ou retirée de Workie. */
export function Visibilite({ masquee }: { masquee: boolean }) {
  const t = useT();
  const [visible, setVisible] = useState(!masquee);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [enCours, demarrer] = useTransition();

  const basculer = () => {
    const suivant = !visible;
    if (!suivant && !window.confirm(t("visibilite.confirmer"))) return;
    setVisible(suivant);
    setMessage(null);
    demarrer(async () => {
      const r = await changerVisibilite(suivant);
      if (r.error) { setVisible(!suivant); setMessage({ ok: false, texte: r.error }); }
      else setMessage({ ok: true, texte: t("visibilite.enregistre") });
    });
  };

  return (
    <section className="carte-espace" style={{ maxWidth: 760 }}>
      <div className="carte-titre"><h2>{t("visibilite.titre")}</h2></div>
      <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "16px 22px 18px" }}>
        <span aria-hidden="true" style={{ width: 38, height: 38, borderRadius: 11, display: "grid", placeItems: "center", flexShrink: 0, background: visible ? "rgba(16,185,129,0.13)" : "var(--surface2)", color: visible ? "#10b981" : "var(--text-muted)" }}>
          {visible ? <Eye size={18} /> : <EyeOff size={18} />}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p id="libelle-visibilite" style={{ fontSize: 14.5, fontWeight: 700, color: "var(--text)" }}>{t("visibilite.libelle")}</p>
          <p style={{ fontSize: 13, color: "var(--text-muted)", lineHeight: 1.5, marginTop: 2 }}>{visible ? t("visibilite.aideOn") : t("visibilite.aideOff")}</p>
          {message && <p role="status" style={{ fontSize: 12.5, marginTop: 6, color: message.ok ? "#10b981" : "#ef4444" }}>{message.texte}</p>}
        </div>
        <button type="button" role="switch" aria-checked={visible} aria-labelledby="libelle-visibilite" onClick={basculer} disabled={enCours} className="interrupteur" data-on={visible ? "1" : undefined} />
      </div>
    </section>
  );
}
