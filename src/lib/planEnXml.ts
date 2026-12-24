import type { MetadataRoute } from "next";

const echapper = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Le plan au format sitemaps.org, avec les langues et les images. Ni fréquence ni priorité : Google les ignore. */
export function planEnXml(entrees: MetadataRoute.Sitemap): string {
  const lignes = entrees.map(e => {
    const l = [`<loc>${echapper(e.url)}</loc>`];
    for (const [langue, url] of Object.entries(e.alternates?.languages ?? {})) {
      l.push(`<xhtml:link rel="alternate" hreflang="${langue}" href="${echapper(String(url))}" />`);
    }
    for (const i of e.images ?? []) l.push(`<image:image><image:loc>${echapper(i)}</image:loc></image:image>`);
    if (e.lastModified) l.push(`<lastmod>${new Date(e.lastModified).toISOString()}</lastmod>`);
    return `<url>${l.join("")}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${lignes.join("\n")}
</urlset>
`;
}
