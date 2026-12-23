import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const siteOrigin = "https://foss.ieprn.co.in";
const publicDir = path.join(root, "public");
const distDir = path.join(root, "dist");
const pages = JSON.parse(await readFile(path.join(root, "src", "seo-pages.json"), "utf8"));
const env = { ...loadEnv("production", root, "VITE_"), ...process.env };

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function setHtmlMeta(html, attribute, key, value) {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matcher = new RegExp(`<meta\\s+${attribute}="${escapedKey}"[^>]*>`, "i");
  const tag = `<meta ${attribute}="${key}" content="${escapeHtml(value)}" />`;
  return matcher.test(html) ? html.replace(matcher, tag) : html.replace("</head>", `  ${tag}\n  </head>`);
}

function withSeo(template, { title, description, canonicalPath, image }) {
  const canonicalUrl = new URL(canonicalPath, siteOrigin).toString();
  const imageUrl = image || `${siteOrigin}/FOSS%20Club%20%E2%80%94%20Logo%20%282%29.png`;
  let html = template.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);
  const metadata = [
    ["name", "description", description],
    ["name", "robots", "index,follow"],
    ["property", "og:type", "website"],
    ["property", "og:site_name", "FOSS CEPrn"],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:image", imageUrl],
    ["property", "og:url", canonicalUrl],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description],
    ["name", "twitter:image", imageUrl],
  ];
  for (const [attribute, key, value] of metadata) {
    html = setHtmlMeta(html, attribute, key, value);
  }

  const canonicalTag = `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`;
  const canonicalMatcher = /<link\s+rel="canonical"[^>]*>/i;
  html = canonicalMatcher.test(html)
    ? html.replace(canonicalMatcher, canonicalTag)
    : html.replace("</head>", `  ${canonicalTag}\n  </head>`);
  return html;
}

async function loadPublishedEvents() {
  const supabaseUrl = env.VITE_SUPABASE_URL;
  const anonKey = env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    console.warn("SEO sitemap: Supabase environment is unavailable; event detail URLs are omitted.");
    return [];
  }

  try {
    const endpoint = new URL("/rest/v1/events", supabaseUrl);
    endpoint.searchParams.set("select", "id,slug,title,description,cover_image");
    endpoint.searchParams.set("publication_status", "eq.published");
    const response = await fetch(endpoint, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      console.warn(`SEO sitemap: Supabase returned HTTP ${response.status}; event detail URLs are omitted.`);
      return [];
    }

    const rows = await response.json();
    return rows.filter((event) => {
      const identifier = String(event.slug || event.id || "");
      return identifier.length > 0 && /^[a-zA-Z0-9_-]+$/.test(identifier);
    });
  } catch (error) {
    console.warn("SEO sitemap: Could not fetch published events; event detail URLs are omitted.", error.message);
    return [];
  }
}

const events = await loadPublishedEvents();
const sitemapPaths = Object.keys(pages).map((pathname) => ({
  pathname,
  title: pages[pathname].title,
  description: pages[pathname].description,
  image: null,
}));

for (const event of events) {
  const identifier = String(event.slug || event.id);
  const pathname = `/events/${encodeURIComponent(identifier)}`;
  const description = String(event.description || `Event details and registration information for ${event.title} from FOSS CEPrn.`)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
  const image = /^https?:\/\//i.test(String(event.cover_image || "")) ? event.cover_image : null;
  sitemapPaths.push({
    pathname,
    title: `${event.title} | FOSS CEPrn`,
    description,
    image,
  });
}

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapPaths
  .map(({ pathname }) => `  <url><loc>${escapeXml(new URL(pathname, siteOrigin).toString())}</loc></url>`)
  .join("\n")}\n</urlset>\n`;
const robots = `User-agent: *\nDisallow: /admin\nDisallow: /login\nDisallow: /execom/login\nDisallow: /execom/dashboard\nDisallow: /faculty\nSitemap: ${siteOrigin}/sitemap.xml\n`;

await writeFile(path.join(publicDir, "sitemap.xml"), sitemap, "utf8");
await writeFile(path.join(publicDir, "robots.txt"), robots, "utf8");
await mkdir(distDir, { recursive: true });
await writeFile(path.join(distDir, "sitemap.xml"), sitemap, "utf8");
await writeFile(path.join(distDir, "robots.txt"), robots, "utf8");

const template = await readFile(path.join(distDir, "index.html"), "utf8");
for (const page of sitemapPaths) {
  const outputPath = page.pathname === "/"
    ? path.join(distDir, "index.html")
    : path.join(distDir, ...page.pathname.split("/").filter(Boolean), "index.html");
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(
    outputPath,
    withSeo(template, {
      ...page,
      canonicalPath: page.pathname,
    }),
    "utf8"
  );
}

console.info(`SEO files generated: ${sitemapPaths.length} canonical URLs.`);
