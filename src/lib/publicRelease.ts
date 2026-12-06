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

