import { useEffect } from "react";

export const SITE_ORIGIN = "https://foss.ieprn.co.in";
const DEFAULT_IMAGE = `${SITE_ORIGIN}/FOSS%20Club%20%E2%80%94%20Logo%20%282%29.png`;

function getSocialImage(image?: string | null) {
  if (!image) return DEFAULT_IMAGE;
  try {
    const url = new URL(image, SITE_ORIGIN);
    return ["http:", "https:"].includes(url.protocol) ? url.toString() : DEFAULT_IMAGE;
  } catch {
    return DEFAULT_IMAGE;
  }
}

interface SEOHeadProps {
  title: string;
  description: string;
  canonicalPath?: string;
  image?: string | null;
  indexable?: boolean;
  type?: "website" | "article";
}

function setMeta(attribute: "name" | "property", key: string, value: string) {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.content = value;
}

export function SEOHead({
  title,
  description,
  canonicalPath,
  image,
  indexable = true,
  type = "website",
}: SEOHeadProps) {
  useEffect(() => {
    const canonicalUrl = canonicalPath ? new URL(canonicalPath, SITE_ORIGIN).toString() : "";
    const imageUrl = getSocialImage(image);
    document.title = title;
    setMeta("name", "description", description);
    setMeta("name", "robots", indexable ? "index,follow" : "noindex,nofollow");
    setMeta("property", "og:type", type);
    setMeta("property", "og:site_name", "FOSS CEPrn");
    setMeta("property", "og:title", title);
    setMeta("property", "og:description", description);
    setMeta("property", "og:image", imageUrl);
    setMeta("property", "og:url", canonicalUrl || SITE_ORIGIN);
    setMeta("name", "twitter:card", "summary_large_image");
    setMeta("name", "twitter:title", title);
    setMeta("name", "twitter:description", description);
    setMeta("name", "twitter:image", imageUrl);

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonicalUrl) {
      if (!canonical) {
        canonical = document.createElement("link");
        canonical.rel = "canonical";
        document.head.appendChild(canonical);
      }
      canonical.href = canonicalUrl;
    } else {
      canonical?.remove();
    }
  }, [canonicalPath, description, image, indexable, title, type]);

  return null;
}
