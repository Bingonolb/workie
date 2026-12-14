import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { lireCadrage } from "@/lib/coverUrl";

/**
 * La carte d'aperçu d'un lien partagé (WhatsApp, iMessage, LinkedIn, Slack).
 *
 * Un seul dessin pour la fiche, l'offre et le site : la photo en plein cadre,
 * assombrie vers le bas pour que le texte se lise sur n'importe quelle image,
 * le mot Workie en haut, le titre en grand, une ligne de contexte, et une
 * pastille facultative (nombre d'offres, contrat).
 *
 * Rendue en JPEG à 1200 × 630 exactement. Un PNG avec photo pèse plus d'un
 * mégaoctet, et WhatsApp renonce à l'aperçu en grand au-delà de quelques
 * centaines de kilo-octets : le lien arrivait avec une vignette floue.
 */
const W = 1200;
const H = 630;
const FOND = "#101319";

export const ENTETES_CARTE = {
  "Content-Type": "image/jpeg",
  // Une journée au réseau de diffusion, une semaine de repli si le calcul échoue.
  "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
};

async function photo(url: string | null | undefined): Promise<{ src: string; position: string } | null> {
  if (!url) return null;
  const { src: brute, cadrage } = lireCadrage(url);
  // Pexels sert par défaut une version allégée (« tinysrgb ») et réduite :
  // on demande la pleine qualité, à la taille du dessin.
  let src = brute;
  if (/images\.pexels\.com/.test(brute)) {
    const u = new URL(brute);
    u.searchParams.delete("cs"); u.searchParams.delete("h"); u.searchParams.delete("fit");
    u.searchParams.set("auto", "compress"); u.searchParams.set("w", "2600");
    src = u.href;
  }
  try {
    const r = await fetch(src, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    // Réduite avant le dessin : le moteur d'image décode moins, et plus vite.
    const buf = await sharp(Buffer.from(await r.arrayBuffer())).rotate()
      .resize(2600, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 92 }).toBuffer();
    return { src: `data:image/jpeg;base64,${buf.toString("base64")}`, position: `${cadrage.x}% ${cadrage.y}%` };
  } catch {
    return null;
  }
}

export async function carteApercu({ photoUrl, titre, ligne, pastille, petitTitre }: {
  photoUrl?: string | null;
  titre: string;
  ligne?: string | null;
  pastille?: string | null;
  /** Au-dessus du titre, en petit (le nom de l'employeur sur une offre). */
  petitTitre?: string | null;
}): Promise<Response> {
  const [image, fichier, ...polices] = await Promise.all([
    photo(photoUrl),
    // Le logotype entier : le symbole et le mot.
    readFile(join(process.cwd(), "public", "workie-logo.svg"), "utf-8"),
    // La police du site. Celle fournie par défaut au moteur d'image espaçait
    // les mots de façon irrégulière (« 3 offres  d'emploi »).
    // Chemins écrits en entier : Vercel n'embarque dans la fonction que les
    // fichiers qu'il voit nommés.
    readFile(join(process.cwd(), "public", "fonts", "Inter-400.ttf")),
    readFile(join(process.cwd(), "public", "fonts", "Inter-600.ttf")),
    readFile(join(process.cwd(), "public", "fonts", "Inter-700.ttf")),
  ]);
  const traces = [...fichier.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map(m => m[1]);
  const t = titre.length > 90 ? `${titre.slice(0, 88).trimEnd()}…` : titre;
  const taille = t.length > 60 ? 50 : t.length > 34 ? 60 : 76;

  // Dessinée au double (2400 × 1260), puis réduite : le texte, le logo et les
  // bords de la pastille sortent nets, sans marches d'escalier. Le JPEG garde
  // toutes les couleurs (4:4:4) : en mode allégé, le blanc du texte bavait
  // sur la photo et les lettres paraissaient floues.
  const S = 2;
  const x = (n: number) => n * S;
  const png = await new ImageResponse(
    (
      <div style={{ width: x(W), height: x(H), display: "flex", position: "relative", background: FOND, fontFamily: "Inter" }}>
        {image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image.src} width={x(W)} height={x(H)} alt=""
            style={{ position: "absolute", top: 0, left: 0, width: x(W), height: x(H), objectFit: "cover", objectPosition: image.position }} />
        )}
        {/* Voile : léger en haut pour le logo, dense en bas pour le texte. */}
        {image && (
          <div style={{ position: "absolute", top: 0, left: 0, width: x(W), height: x(H), display: "flex",
            background: "linear-gradient(180deg, rgba(10,12,16,0.72) 0%, rgba(10,12,16,0.25) 28%, rgba(10,12,16,0.45) 52%, rgba(10,12,16,0.94) 100%)" }} />
        )}

        <div style={{ position: "absolute", top: 0, left: 0, width: x(W), height: x(H), display: "flex", flexDirection: "column", justifyContent: "space-between", padding: `${x(56)}px ${x(72)}px ${x(60)}px` }}>
          <svg width={x(250)} height={x(67)} viewBox="0 0 5168 1384" fill="#ffffff">
            {traces.map((d, i) => <path key={i} d={d} />)}
          </svg>

          <div style={{ display: "flex", flexDirection: "column" }}>
            {petitTitre && <div style={{ fontSize: x(30), fontWeight: 600, color: "rgba(255,255,255,0.9)", marginBottom: x(14) }}>{petitTitre}</div>}
            <div style={{ fontSize: x(taille), fontWeight: 700, color: "#ffffff", lineHeight: 1.08, letterSpacing: `${x(-2)}px`, maxWidth: x(1056) }}>{t}</div>
            {ligne && <div style={{ fontSize: x(30), color: "rgba(255,255,255,0.85)", marginTop: x(20) }}>{ligne}</div>}
            {pastille && (
              <div style={{ display: "flex", marginTop: x(28) }}>
                <div style={{ display: "flex", fontSize: x(27), fontWeight: 600, color: FOND, background: "#ffffff", borderRadius: 999, padding: `${x(12)}px ${x(26)}px` }}>{pastille}</div>
              </div>
            )}
          </div>
        </div>
      </div>
    ),
    {
      width: x(W), height: x(H),
      fonts: ([400, 600, 700] as const).map((weight, i) => ({ name: "Inter", data: polices[i] as Buffer, weight, style: "normal" as const })),
    },
  ).arrayBuffer();

  const jpeg = await sharp(Buffer.from(png)).resize(W, H, { kernel: "lanczos3" })
    .jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: "4:4:4" }).toBuffer();
  return new Response(new Uint8Array(jpeg), { headers: ENTETES_CARTE });
}
