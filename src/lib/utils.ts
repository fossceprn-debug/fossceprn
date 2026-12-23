import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface TextHyperlinkSegment {
  type: "text" | "link";
  content: string;
  href?: string;
}

/**
 * Normalizes a user-supplied URL and ensures only safe protocols or internal routes are allowed.
 */
export function normalizeAnnouncementHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/")) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/.*)?$/.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return null;
}

/**
 * Splits announcement text containing `[Label](https://...)` or raw `https://...` URLs
 * into renderable text and hyperlink segments.
 */
export function splitTextWithHyperlinks(text: string): TextHyperlinkSegment[] {
  if (!text) return [];
  const pattern = /(\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)|https?:\/\/[^\s<>()]+)/gi;
  const segments: TextHyperlinkSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", content: text.slice(lastIndex, match.index) });
    }
    if (match[2] && match[3]) {
      const safeHref = normalizeAnnouncementHref(match[3]);
      if (safeHref) {
        segments.push({ type: "link", content: match[2], href: safeHref });
      } else {
        segments.push({ type: "text", content: match[0] });
      }
    } else {
      const safeHref = normalizeAnnouncementHref(match[0]);
      if (safeHref) {
        segments.push({ type: "link", content: match[0], href: safeHref });
      } else {
        segments.push({ type: "text", content: match[0] });
      }
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({ type: "text", content: text.slice(lastIndex) });
  }

  return segments;
}

export function formatDate(dateString: string | null | undefined): string {
  if (!dateString) return "Date TBA";
  try {
    const d = new Date(dateString);
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  } catch {
    return dateString;
  }
}
