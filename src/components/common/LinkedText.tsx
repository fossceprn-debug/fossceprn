import React from "react";
import { Link } from "react-router-dom";
import { splitTextWithHyperlinks } from "@/lib/utils";

interface LinkedTextProps {
  text: string;
  linkClassName?: string;
}

/**
 * Renders plain text with inline markdown `[label](url)` and raw `https://...` hyperlinks.
 */
export const LinkedText: React.FC<LinkedTextProps> = ({
  text,
  linkClassName = "underline font-semibold text-emerald-700 hover:text-emerald-800 break-all",
}) => {
  const segments = splitTextWithHyperlinks(text || "");
  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.type !== "link" || !seg.href) {
          return <React.Fragment key={idx}>{seg.content}</React.Fragment>;
        }
        if (seg.href.startsWith("/")) {
          return (
            <Link key={idx} to={seg.href} className={linkClassName}>
              {seg.content}
            </Link>
          );
        }
        return (
          <a
            key={idx}
            href={seg.href}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClassName}
          >
            {seg.content}
          </a>
        );
      })}
    </>
  );
};
