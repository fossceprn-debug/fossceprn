import type { EventItem, RegistrationQuestion } from "@/types";
import type { DutyLeaveStudent } from "./dutyLeaveGenerator";

export const PUBLIC_RELEASE_QUESTION_ID = "__public_release__";

export interface DutyLeavePublicSnapshot {
  eventTitle: string;
  eventDate: string;
  subject: string;
  period: string;
  students: DutyLeaveStudent[];
  pushedAt: string;
  pushedBy?: string;
}

export type CertificateTypeKey =
  | "participation"
  | "appreciation"
  | "volunteering"
  | "coordination"
  | "achievement"
  | "completion";

export const CERTIFICATE_TYPE_PRESETS: Array<{
  id: CertificateTypeKey;
  label: string;
  titleText: string;
  subtitleText: string;
  recognitionText: string;
}> = [
  {
    id: "participation",
    label: "Participation",
    titleText: "CERTIFICATE OF PARTICIPATION",
    subtitleText: "THIS CERTIFICATE IS PROUDLY PRESENTED TO",
    recognitionText: "IN RECOGNITION OF THEIR ACTIVE PARTICIPATION IN",
  },
  {
    id: "appreciation",
    label: "Appreciation",
    titleText: "CERTIFICATE OF APPRECIATION",
    subtitleText: "THIS CERTIFICATE IS PROUDLY PRESENTED TO",
    recognitionText: "IN APPRECIATION OF THEIR VALUABLE CONTRIBUTION TO",
  },
  {
    id: "volunteering",
    label: "Volunteering",
    titleText: "CERTIFICATE OF VOLUNTEERING",
    subtitleText: "THIS CERTIFICATE IS PROUDLY PRESENTED TO",
    recognitionText: "IN RECOGNITION OF THEIR DEDICATED VOLUNTEER SERVICE FOR",
  },
  {
    id: "coordination",
    label: "Coordinator",
    titleText: "CERTIFICATE OF COORDINATION",
    subtitleText: "THIS CERTIFICATE IS PROUDLY PRESENTED TO",
    recognitionText: "IN RECOGNITION OF THEIR LEADERSHIP & COORDINATION OF",
  },
  {
    id: "achievement",
    label: "Achievement",
    titleText: "CERTIFICATE OF ACHIEVEMENT",
    subtitleText: "THIS CERTIFICATE IS PROUDLY PRESENTED TO",
    recognitionText: "IN RECOGNITION OF THEIR OUTSTANDING ACHIEVEMENT IN",
  },
  {
    id: "completion",
    label: "Completion",
    titleText: "CERTIFICATE OF COMPLETION",
    subtitleText: "THIS CERTIFICATE IS PROUDLY PRESENTED TO",
    recognitionText: "FOR SUCCESSFULLY COMPLETING ALL SESSIONS OF",
  },
];

export interface CertificateSpecialRecipient {
  id: string;
  fullName: string;
  roleLabel: "Volunteer" | "Coordinator" | "Speaker" | "Organizer" | "Custom";
  certificateType: CertificateTypeKey;
  email?: string;
  departmentClass?: string;
  certificateId?: string;
}

export type CertificateTemplateId =
  | "modern-sidebar"
  | "ribbon-modern"
  | "classic-navy-gold"
  | "emerald-heritage"
  | "custom-html";

export const CERTIFICATE_TEMPLATE_OPTIONS: Array<{
  id: CertificateTemplateId;
  badge: string;
  name: string;
  description: string;
  defaultColors: Pick<
    CertificateThemeConfig,
    "primaryColor" | "darkColor" | "accentColor" | "borderColor" | "paperBgColor"
  >;
}> = [
  {
    id: "modern-sidebar",
    badge: "Template 1",
    name: "Geometric Emerald Sidebar",
    description: "Deep left credential panel with QR card, geometric corners & double borders.",
    defaultColors: {
      primaryColor: "#00683B",
      darkColor: "#004D30",
      accentColor: "#00994B",
      borderColor: "#008A46",
      paperBgColor: "#FAFBF4",
    },
  },
  {
    id: "ribbon-modern",
    badge: "Template 2",
    name: "Diagonal Ribbon Showcase",
    description: "Dual-corner geometric vectors, dot patterns, ribbon banner & diamond name line.",
    defaultColors: {
      primaryColor: "#075E31",
      darkColor: "#002B17",
      accentColor: "#159B41",
      borderColor: "#148C40",
      paperBgColor: "#FAFBFA",
    },
  },
  {
    id: "classic-navy-gold",
    badge: "Template 3",
    name: "Classic Formal Double-Border",
    description: "Symmetric framed corners with metallic diagonal bands, ornament & serif heading.",
    defaultColors: {
      primaryColor: "#172C49",
      darkColor: "#101E35",
      accentColor: "#B39452",
      borderColor: "#967337",
      paperBgColor: "#FFFEFA",
    },
  },
  {
    id: "emerald-heritage",
    badge: "Template 4",
    name: "Heritage Diamond Lattice",
    description: "Angled pattern corners, gold diagonal stripe framing & classic typography.",
    defaultColors: {
      primaryColor: "#103E32",
      darkColor: "#092C24",
      accentColor: "#B79B65",
      borderColor: "#A8874C",
      paperBgColor: "#FFFFFF",
    },
  },
  {
    id: "custom-html",
    badge: "HTML",
    name: "Custom HTML Template",
    description: "Paste any A4 HTML/CSS/SVG certificate code or upload an .html file.",
    defaultColors: {
      primaryColor: "#00683B",
      darkColor: "#004D30",
      accentColor: "#00994B",
      borderColor: "#008A46",
      paperBgColor: "#FFFFFF",
    },
  },
];

export const CUSTOM_HTML_STARTER_TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1122px;
    height: 794px;
    background: {{PAPER_BG_COLOR}};
    font-family: "Inter", Arial, sans-serif;
    color: #18251F;
  }
  .certificate {
    position: relative;
    width: 1122px;
    height: 794px;
    background: {{PAPER_BG_COLOR}};
    border: 6px solid {{PRIMARY_COLOR}};
    padding: 36px 52px;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    overflow: hidden;
  }
  .inner-frame {
    position: absolute;
    inset: 12px;
    border: 1.5px solid {{ACCENT_COLOR}};
    pointer-events: none;
  }
  .logos {
    display: flex;
    align-items: center;
    gap: 24px;
    margin-bottom: 10px;
  }
  .logos img { height: 64px; object-fit: contain; }
  .org {
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 1.5px;
    color: {{PRIMARY_COLOR}};
  }
  .title {
    margin-top: 22px;
    font-size: 38px;
    font-weight: 900;
    color: {{DARK_COLOR}};
    letter-spacing: 1px;
  }
  .sub {
    margin-top: 16px;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 2px;
    color: #64748B;
  }
  .name {
    margin-top: 14px;
    font-size: 36px;
    font-weight: 900;
    color: {{PRIMARY_COLOR}};
    border-bottom: 3px solid {{ACCENT_COLOR}};
    padding: 0 28px 8px;
  }
  .desc {
    margin-top: 18px;
    max-width: 820px;
    font-size: 17px;
    line-height: 1.55;
    color: #334155;
  }
  .signatures {
    margin-top: auto;
    width: 100%;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 24px;
    padding-bottom: 14px;
  }
  .sig img { height: 48px; object-fit: contain; margin: 0 auto; display: block; }
  .sig-line { height: 1.5px; background: {{BORDER_COLOR}}; margin: 4px 0 8px; }
  .sig-name { font-size: 12px; font-weight: 800; color: #0F172A; }
  .sig-role { font-size: 10px; color: #64748B; margin-top: 2px; }
  .verify-bar {
    display: flex;
    align-items: center;
    gap: 14px;
    background: #FFFFFF;
    border: 2px solid {{ACCENT_COLOR}};
    border-radius: 10px;
    padding: 6px 14px;
    margin-top: 8px;
  }
  .verify-bar img { width: 58px; height: 58px; object-fit: contain; }
  .verify-meta { text-align: left; font-size: 11px; line-height: 1.45; }
  .verify-meta strong { color: {{PRIMARY_COLOR}}; display: block; }
</style>
</head>
<body>
  <div class="certificate">
    <div class="inner-frame"></div>
    <div class="logos">
      <img src="{{COLLEGE_LOGO}}" alt="College Logo" />
      <img src="{{FOSS_LOGO}}" alt="FOSS CEPRN" />
    </div>
    <div class="org">FOSS CEPRN • COLLEGE OF ENGINEERING PERUMON</div>
    <div class="title">{{CERTIFICATE_TITLE}}</div>
    <div class="sub">{{SUBTITLE}}</div>
    <div class="name">{{ATTENDEE_NAME}}</div>
    <p class="desc">
      {{RECOGNITION_TEXT}} <strong>{{EVENT_TITLE}}</strong>, organized by FOSS CEPRN,
      College of Engineering Perumon, held on <strong>{{EVENT_DATE}}</strong>.
    </p>
    <div class="signatures">
      <div class="sig">
        <img src="{{SIG_1}}" alt="Signature 1" />
        <div class="sig-line"></div>
        <div class="sig-name">Ms. ABIYA DANIEL</div>
        <div class="sig-role">COMMUNITY LEAD</div>
      </div>
      <div class="sig">
        <img src="{{SIG_2}}" alt="Signature 2" />
        <div class="sig-line"></div>
        <div class="sig-name">Ms. ANJU VENUGOPAL</div>
        <div class="sig-role">FACULTY COORDINATOR</div>
      </div>
      <div class="sig">
        <img src="{{SIG_3}}" alt="Signature 3" />
        <div class="sig-line"></div>
        <div class="sig-name">Ms. SHAFEENA M B</div>
        <div class="sig-role">FACULTY COORDINATOR</div>
      </div>
      <div class="sig">
        <img src="{{SIG_4}}" alt="Signature 4" />
        <div class="sig-line"></div>
        <div class="sig-name">Dr BEJOY ABRAHAM</div>
        <div class="sig-role">PRINCIPAL</div>
      </div>
    </div>
    <div class="verify-bar">
      <img src="{{QR_CODE}}" alt="Verify QR" />
      <div class="verify-meta">
        <strong>SCAN TO VERIFY CERTIFICATE</strong>
        <div>Certificate ID: <b>{{CERT_ID}}</b></div>
        <div>Issued: {{EVENT_DATE}}</div>
      </div>
    </div>
  </div>
</body>
</html>`;

export interface CertificateThemeConfig {
  templateId?: CertificateTemplateId;
  presetId?: string;
  certificateType?: CertificateTypeKey | "custom";
  primaryColor: string;
  darkColor: string;
  accentColor: string;
  borderColor: string;
  paperBgColor: string;
  titleText?: string;
  subtitleText?: string;
  recognitionText?: string;
  customHtmlTemplate?: string;
}

export const DEFAULT_CERTIFICATE_THEME: CertificateThemeConfig = {
  templateId: "modern-sidebar",
  presetId: "foss-emerald",
  certificateType: "participation",
  primaryColor: "#00683B",
  darkColor: "#004D30",
  accentColor: "#00994B",
  borderColor: "#008A46",
  paperBgColor: "#FAFBF4",
  titleText: "CERTIFICATE OF PARTICIPATION",
  subtitleText: "THIS CERTIFICATE IS PROUDLY PRESENTED TO",
  recognitionText: "IN RECOGNITION OF THEIR ACTIVE PARTICIPATION IN",
};

export const CERTIFICATE_THEME_PRESETS: Array<{
  id: string;
  name: string;
  theme: CertificateThemeConfig;
}> = [
  {
    id: "foss-emerald",
    name: "FOSS Emerald Green (Default)",
    theme: { ...DEFAULT_CERTIFICATE_THEME },
  },
  {
    id: "royal-navy",
    name: "Royal Navy Blue",
    theme: {
      presetId: "royal-navy",
      primaryColor: "#1E3A8A",
      darkColor: "#172554",
      accentColor: "#2563EB",
      borderColor: "#1D4ED8",
      paperBgColor: "#F8FAFC",
    },
  },
  {
    id: "deep-teal",
    name: "Ocean Teal",
    theme: {
      presetId: "deep-teal",
      primaryColor: "#0F766E",
      darkColor: "#134E4A",
      accentColor: "#14B8A6",
      borderColor: "#0D9488",
      paperBgColor: "#F4FBF9",
    },
  },
  {
    id: "crimson-gold",
    name: "Crimson Heritage",
    theme: {
      presetId: "crimson-gold",
      primaryColor: "#991B1B",
      darkColor: "#7F1D1D",
      accentColor: "#DC2626",
      borderColor: "#B91C1C",
      paperBgColor: "#FDF9F6",
    },
  },
  {
    id: "royal-purple",
    name: "Imperial Indigo",
    theme: {
      presetId: "royal-purple",
      primaryColor: "#5B21B6",
      darkColor: "#3B0764",
      accentColor: "#7C3AED",
      borderColor: "#6D28D9",
      paperBgColor: "#FAF8FD",
    },
  },
  {
    id: "obsidian-gold",
    name: "Obsidian & Amber",
    theme: {
      presetId: "obsidian-gold",
      primaryColor: "#27272A",
      darkColor: "#18181B",
      accentColor: "#D97706",
      borderColor: "#B45309",
      paperBgColor: "#FCFBF7",
    },
  },
];

export interface PublicReleaseConfig {
  certificatesPublished: boolean;
  dutyLeavePublished: boolean;
  dutyLeaveSnapshot?: DutyLeavePublicSnapshot | null;
  certificatesPushedAt?: string | null;
  certificatesPushedBy?: string | null;
  dutyLeaveSubmittedToAdmin?: boolean;
  dutyLeaveSubmittedAt?: string | null;
  dutyLeaveSubmittedBy?: string | null;
  certificatesSubmittedToAdmin?: boolean;
  certificatesSubmittedAt?: string | null;
  certificatesSubmittedBy?: string | null;
  certificateTheme?: CertificateThemeConfig | null;
  specialCertificateRecipients?: CertificateSpecialRecipient[] | null;
}

const DEFAULT_PUBLIC_RELEASE: PublicReleaseConfig = {
  certificatesPublished: false,
  dutyLeavePublished: false,
  dutyLeaveSnapshot: null,
  certificatesPushedAt: null,
  certificatesPushedBy: null,
  dutyLeaveSubmittedToAdmin: false,
  dutyLeaveSubmittedAt: null,
  dutyLeaveSubmittedBy: null,
  certificatesSubmittedToAdmin: false,
  certificatesSubmittedAt: null,
  certificatesSubmittedBy: null,
  certificateTheme: null,
  specialCertificateRecipients: [],
};

/**
 * Extracts public visibility & approved Duty Leave snapshot from an EventItem.
 * Stored inside registration_questions as a hidden metadata entry (`__public_release__`)
 * so it persists reliably in Supabase across all devices without requiring DB schema changes.
 */
export function extractPublicReleaseConfig(
  evt?: Partial<EventItem> | null
): PublicReleaseConfig {
  if (!evt) return { ...DEFAULT_PUBLIC_RELEASE };
  const questions = Array.isArray(evt.registration_questions)
    ? evt.registration_questions
    : [];
  const metaEntry = questions.find(
    (q: any) => q && q.id === PUBLIC_RELEASE_QUESTION_ID
  );
  if (!metaEntry) return { ...DEFAULT_PUBLIC_RELEASE };

  const rawJson = metaEntry.help_text || (metaEntry as any).question || "";
  if (!rawJson) return { ...DEFAULT_PUBLIC_RELEASE };

  try {
    const parsed = JSON.parse(rawJson);
    return {
      certificatesPublished: Boolean(parsed.certificatesPublished),
      dutyLeavePublished: Boolean(parsed.dutyLeavePublished),
      dutyLeaveSnapshot: parsed.dutyLeaveSnapshot || null,
      certificatesPushedAt: parsed.certificatesPushedAt || null,
      certificatesPushedBy: parsed.certificatesPushedBy || null,
      dutyLeaveSubmittedToAdmin: Boolean(parsed.dutyLeaveSubmittedToAdmin),
      dutyLeaveSubmittedAt: parsed.dutyLeaveSubmittedAt || null,
      dutyLeaveSubmittedBy: parsed.dutyLeaveSubmittedBy || null,
      certificatesSubmittedToAdmin: Boolean(parsed.certificatesSubmittedToAdmin),
      certificatesSubmittedAt: parsed.certificatesSubmittedAt || null,
      certificatesSubmittedBy: parsed.certificatesSubmittedBy || null,
      certificateTheme: parsed.certificateTheme || null,
      specialCertificateRecipients: Array.isArray(parsed.specialCertificateRecipients)
        ? parsed.specialCertificateRecipients
        : [],
    };
  } catch {
    return { ...DEFAULT_PUBLIC_RELEASE };
  }
}

/**
 * Merges an updated PublicReleaseConfig into an existing registration_questions array,
 * preserving all user-defined questions and __whatsapp_link__ metadata.
 */
export function mergePublicReleaseIntoQuestions(
  existingQuestions: RegistrationQuestion[] | null | undefined,
  nextConfig: PublicReleaseConfig
): RegistrationQuestion[] {
  const base = Array.isArray(existingQuestions)
    ? existingQuestions.filter((q: any) => q && q.id !== PUBLIC_RELEASE_QUESTION_ID)
    : [];

  base.push({
    id: PUBLIC_RELEASE_QUESTION_ID,
    label: PUBLIC_RELEASE_QUESTION_ID,
    type: "text",
    required: false,
    help_text: JSON.stringify(nextConfig),
  });

  return base;
}

/**
 * Strips internal system metadata entries (ids starting with `__`) from registration_questions
 * before displaying or exporting user-facing custom questions.
 */
export function filterUserQuestions(
  questions: RegistrationQuestion[] | null | undefined
): RegistrationQuestion[] {
  if (!Array.isArray(questions)) return [];
  return questions.filter((q) => q && !String(q.id || "").startsWith("__"));
}

