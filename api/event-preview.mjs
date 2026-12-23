import { readFile } from "node:fs/promises";
import path from "node:path";

const SITE_ORIGIN = "https://foss.ieprn.co.in";
const DEFAULT_IMAGE = `${SITE_ORIGIN}/og-foss-ceprn.png`;
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || "https://fngwxkuihlkfsiskicue.supabase.co";
const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_lwF0J4SQl7-aO0_PiGF9tg_4kG4dI6N";

let templatePromise;

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function setMeta(html, attribute, key, value) {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matcher = new RegExp(`<meta\\s+${attribute}="${escapedKey}"[^>]*>`, "i");
  const tag = `<meta ${attribute}="${key}" content="${escapeHtml(value)}" />`;
  return matcher.test(html) ? html.replace(matcher, () => tag) : html.replace("</head>", `  ${tag}\n  </head>`);
}

function setCanonical(html, url) {
  const tag = `<link rel="canonical" href="${escapeHtml(url)}" />`;
  const matcher = /<link\s+rel="canonical"[^>]*>/i;
  return matcher.test(html) ? html.replace(matcher, () => tag) : html.replace("</head>", `  ${tag}\n  </head>`);
}

function eventDescription(event) {
  const description = String(event.description || `Event details and registration information for ${event.title} from FOSS CEPrn.`)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return description.length > 180 ? `${description.slice(0, 177).trimEnd()}...` : description;
}

function eventImage(value) {
  try {
    const url = new URL(String(value || ""), SITE_ORIGIN);
    return url.protocol === "https:" ? url.toString() : DEFAULT_IMAGE;
  } catch {
    return DEFAULT_IMAGE;
  }
}

function withEventSeo(template, event, requestedSlug) {
  const identifier = String(event.slug || event.id || requestedSlug);
  const canonicalUrl = `${SITE_ORIGIN}/events/${encodeURIComponent(identifier)}`;
  const title = `${String(event.title || "Event")} | FOSS CEPrn`;
  const description = eventDescription(event);
  const image = eventImage(event.cover_image);
  let html = template.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${escapeHtml(title)}</title>`);
  const metadata = [
    ["name", "description", description],
    ["name", "robots", "index,follow"],
    ["property", "og:type", "article"],
    ["property", "og:site_name", "FOSS CEPrn"],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:image", image],
    ["property", "og:image:secure_url", image],
    ["property", "og:image:alt", String(event.title || "FOSS CEPrn event")],
    ["property", "og:url", canonicalUrl],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description],
    ["name", "twitter:image", image],
    ["name", "twitter:image:alt", String(event.title || "FOSS CEPrn event")],
  ];
  for (const [attribute, key, value] of metadata) {
    html = setMeta(html, attribute, key, value);
  }
  return setCanonical(html, canonicalUrl);
}

async function loadTemplate() {
  if (!templatePromise) {
    templatePromise = readFile(path.join(process.cwd(), "dist", "index.html"), "utf8").catch((error) => {
      templatePromise = undefined;
      throw error;
    });
  }
  return templatePromise;
}

async function loadPublishedEvent(slug) {
  const endpoint = new URL("/rest/v1/events", SUPABASE_URL);
  endpoint.searchParams.set("select", "id,slug,title,description,cover_image");
  endpoint.searchParams.set("publication_status", "eq.published");
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slug)) {
    endpoint.searchParams.set("or", `(id.eq.${slug},slug.eq.${slug})`);
  } else {
    endpoint.searchParams.set("slug", `eq.${slug}`);
  }

  const response = await fetch(endpoint, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) {
    throw new Error(`Supabase event lookup returned HTTP ${response.status}`);
  }

  const [event] = await response.json();
  return event || null;
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    res.statusCode = 405;
    res.end("Method not allowed");
    return;
  }

  const rawSlug = Array.isArray(req.query?.slug) ? req.query.slug[0] : req.query?.slug;
  const slug = typeof rawSlug === "string" ? rawSlug : "";
  if (!/^[a-zA-Z0-9_-]{1,160}$/.test(slug)) {
    res.statusCode = 400;
    res.end("Invalid event identifier");
    return;
  }

  try {
    const [template, event] = await Promise.all([loadTemplate(), loadPublishedEvent(slug)]);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=60, stale-while-revalidate=300");
    res.setHeader("X-Content-Type-Options", "nosniff");

    if (!event) {
      res.statusCode = 404;
      res.end(req.method === "HEAD" ? undefined : template);
      return;
    }

    const html = withEventSeo(template, event, slug);
    res.statusCode = 200;
    res.end(req.method === "HEAD" ? undefined : html);
  } catch (error) {
    console.error("[event-preview] Failed to generate event preview:", error);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.statusCode = 503;
    res.end("Event preview is temporarily unavailable");
  }
}
