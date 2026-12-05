// ============================================================================
// FOSS CEPRN — CEP DUTY LEAVE FORM GENERATOR
// A4 Portrait | Exact College of Engineering Perumon Layout
// - Groups attended participants by Department, Semester (S1-S8), and Division
// - Supports departments: CSE, AI, ME, ECS, EC, EEE (and custom branches)
// - Paginates at 20 rows per A4 sheet
// - Auto-strikes out vacant rows on every sheet
// - Exports single-group PDF, combined multi-page PDF, HTML print view, & ZIP
// ============================================================================

import jsPDF from "jspdf";
import JSZip from "jszip";
import type { EventRegistration } from "@/types";

export const DUTY_LEAVE_DEPARTMENTS = ["CSE", "AI", "ME", "ECS", "EC", "EEE"] as const;
export const DUTY_LEAVE_SEMESTERS = ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8"] as const;

export const ROWS_PER_FORM = 20;

export interface DutyLeaveStudent {
  registrationId: string;
  name: string;
  email: string;
  department: string;
  semester: string;
  division: string;
  rollNo: string;
  rawClassSemester: string;
  customDateSubjectPeriod?: string;
  included: boolean;
}

export interface DutyLeaveGroup {
  key: string;
  department: string;
  semester: string;
  division: string;
  classLabel: string;
  students: DutyLeaveStudent[];
  pdfFilename: string;
}

export interface DutyLeaveFormConfig {
  eventTitle: string;
  eventDate: string;
  subject: string;
  period: string;
}

// ----------------------------------------------------------------------------
// PARSING & NORMALIZATION HELPERS
// ----------------------------------------------------------------------------

function sanitizeToken(val: string, fallback: string): string {
  const cleaned = (val || "")
    .trim()
    .replace(/[<>:"/\\|?*]+/g, "")
    .replace(/\s+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || fallback;
}

/**
 * Formats filename strictly following: Dept_sem_eventname (with optional _Div)
 */
export function formatDutyLeaveFilename(
  department: string,
  semester: string,
  division: string,
  eventTitle: string
): string {
  const deptPart = sanitizeToken(department, "DEPT");
  const semPart = sanitizeToken(semester, "SEM");
  const divPart = division.trim() ? `_${sanitizeToken(division, "")}` : "";
  const evtPart = sanitizeToken(eventTitle, "EVENT");
  return `${deptPart}_${semPart}${divPart}_${evtPart}.pdf`;
}

export function formatDutyLeaveZipFilename(eventTitle: string): string {
  return `Duty_Leave_${sanitizeToken(eventTitle, "Event")}.zip`;
}

export function formatDutyLeaveDate(dateString?: string | null): string {
  if (!dateString) return "";
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return dateString;
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  } catch {
    return dateString || "";
  }
}

export function normalizeSemester(raw: string): string {
  const text = (raw || "").trim();
  if (!text) return "";
  const match =
    text.match(/(?:^|[^a-zA-Z0-9])[sS]\s*([1-8])(?![0-9])/) ||
    text.match(/\bsem(?:ester)?\s*[-:.]?\s*([1-8])\b/i) ||
    text.match(/\b([1-8])(?:st|nd|rd|th)?\s*sem(?:ester)?\b/i);
  if (match?.[1]) {
    return `S${match[1]}`;
  }
  return "";
}

export function normalizeDepartment(raw: string): string {
  const text = (raw || "").trim();
  if (!text) return "";
  // Strip leading/embedded semester prefix like S5 from S5CSE before matching dept tokens
  const upper = text
    .replace(/(?:^|[^a-zA-Z0-9])[sS]\s*[1-8](?![0-9])/g, " ")
    .toUpperCase();

  // Order matters: match ECS before EC/CS, AI before CSE if CSE-AI/AIDS/AIML, EEE before EE/EC
  if (/\bECS\b/.test(upper) || /ELECTRONICS\s*(?:&|AND)\s*COMPUTER/.test(upper)) {
    return "ECS";
  }
  if (
    /\bAI(?:DS|ML)?\b/.test(upper) ||
    /AI\s*(?:&|AND)\s*(?:DS|ML)/.test(upper) ||
    /CSE[\s\-]*(?:\(?\s*AI|ARTIFICIAL)/.test(upper) ||
    /ARTIFICIAL\s*INTELLIGENCE/.test(upper)
  ) {
    return "AI";
  }
  if (/\bEEE\b/.test(upper) || /ELECTRICAL\s*(?:&|AND)?\s*ELECTRONICS?/.test(upper)) {
    return "EEE";
  }
  if (
    /\bECE?\b/.test(upper) ||
    /ELECTRONICS\s*(?:&|AND)\s*COMMUNICATION/.test(upper)
  ) {
    return "EC";
  }
  if (/\bCSE?\b/.test(upper) || /COMPUTER\s*SCIENCE/.test(upper)) {
    return "CSE";
  }
  if (/\bME(?:CH)?\b/.test(upper) || /MECHANICAL/.test(upper)) {
    return "ME";
  }
  // Handle joined suffix without spaces like "CSE1", "CSEA", "ECA", "MEB"
  const joinedMatch = upper.match(/\b(ECS|AIDS|AIML|AI|EEE|ECE|EC|CSE|CS|MECH|ME)[-_]?([A-D1-4])\b/);
  if (joinedMatch?.[1]) {
    const code = joinedMatch[1];
    if (code === "ECS") return "ECS";
    if (code === "AI" || code === "AIDS" || code === "AIML") return "AI";
    if (code === "EEE") return "EEE";
    if (code === "ECE" || code === "EC") return "EC";
    if (code === "CSE" || code === "CS") return "CSE";
    if (code === "MECH" || code === "ME") return "ME";
  }
  return "";
}

/**
 * Extracts Department, Semester, Division, and Roll No. from a registration record's
 * class_semester string and custom question responses.
 */
export function parseStudentFromRegistration(reg: EventRegistration): DutyLeaveStudent {
  const rawClass = (reg.class_semester || "").trim();
  const responses = reg.responses && typeof reg.responses === "object" ? reg.responses : {};

  let respRoll = "";
  let respDept = "";
  let respSem = "";
  let respDiv = "";

  for (const [key, val] of Object.entries(responses)) {
    if (val === null || val === undefined) continue;
    const strVal = String(val).trim();
    if (!strVal) continue;
    const k = key.toLowerCase();

    if (!respRoll && (/roll/.test(k) || /reg\s*no/.test(k) || /ktu/.test(k))) {
      respRoll = strVal;
    } else if (!respDiv && (/div/.test(k) || /batch/.test(k) || /section/.test(k))) {
      respDiv = strVal.replace(/^(?:div(?:ision)?|batch|sec(?:tion)?)\s*[:\-]?\s*/i, "").toUpperCase();
    } else if (!respDept && (/dept/.test(k) || /department/.test(k) || /branch/.test(k))) {
      respDept = normalizeDepartment(strVal) || strVal.toUpperCase();
    } else if (!respSem && (/sem/.test(k) || /semester/.test(k))) {
      respSem = normalizeSemester(strVal) || strVal.toUpperCase();
    }
  }

  // Extract semester & department from class_semester
  const semester = respSem || normalizeSemester(rawClass) || "Unassigned";
  const department = respDept || normalizeDepartment(rawClass) || "Unassigned";

  // Extract roll number from class_semester if not in responses
  let rollNo = respRoll;
  let working = rawClass;
  if (!rollNo) {
    const rollMatch = working.match(/\b(?:roll\s*(?:no\.?|number)?|r\.?\s*no\.?)\s*[:\-#]?\s*([A-Za-z0-9]+)\b/i);
    if (rollMatch?.[1]) {
      rollNo = rollMatch[1];
      working = working.replace(rollMatch[0], " ");
    }
  }

  // Extract division if not explicitly in responses
  let division = respDiv;
  if (!division && working) {
    const explicitDiv = working.match(/\b(?:div(?:ision)?|batch|sec(?:tion)?)\s*[:\-]?\s*([A-Za-z0-9]{1,3})\b/i);
    if (explicitDiv?.[1]) {
      division = explicitDiv[1].toUpperCase();
    } else {
      // Strip matched semester, department keywords, and common noise words, then check for single-letter division like A / B / C
      const stripped = working
        .replace(/(?:^|[^a-zA-Z0-9])[sS]\s*[1-8](?![0-9])/g, " ")
        .replace(/\bsem(?:ester)?\s*[-:.]?\s*[1-8]\b/gi, " ")
        .replace(/\b[1-8](?:st|nd|rd|th)?\s*sem(?:ester)?\b/gi, " ")
        .replace(/\b(ECS|AIDS|AIML|AI|EEE|ECE|EC|CSE|CS|MECH|ME)([-_]?[A-Da-d1-4])\b/gi, "$2")
        .replace(/electronics\s*(?:&|and)\s*computer(?:\s*science)?(?:\s*(?:&|and)?\s*engineering)?/gi, " ")
        .replace(/electronics\s*(?:&|and)\s*communication(?:\s*engineering)?/gi, " ")
        .replace(/electrical\s*(?:&|and)?\s*electronics?(?:\s*engineering)?/gi, " ")
        .replace(/computer\s*science(?:\s*(?:&|and)?\s*engineering)?/gi, " ")
        .replace(/artificial\s*intelligence(?:\s*(?:&|and)?\s*(?:data\s*science|machine\s*learning))?/gi, " ")
        .replace(/mechanical(?:\s*engineering)?/gi, " ")
        .replace(/\b(?:CSE|CS|AI|AIDS|AIML|MECH|ME|ECS|ECE|EC|EEE|CEPRN|B\.?TECH|TECH|ENGINEERING|BRANCH|DEPT|DEPARTMENT)\b/gi, " ")
        .replace(/[-_,./()&]+/g, " ")
        .trim();

      const tokens = stripped.split(/\s+/).filter(Boolean);
      const divToken = tokens.find((t) => /^[A-Da-d1-4]$/.test(t));
      if (divToken) {
        division = divToken.toUpperCase();
      }
    }
  }

  return {
    registrationId: reg.id,
    name: reg.full_name,
    email: reg.email,
    department,
    semester,
    division,
    rollNo,
    rawClassSemester: rawClass,
    included: true,
  };
}

export function buildClassDisplayLabel(
  department: string,
  semester: string,
  division: string
): string {
  const parts: string[] = [];
  if (semester && semester !== "Unassigned") parts.push(semester);
  if (department && department !== "Unassigned") parts.push(department);
  if (division.trim()) parts.push(division.trim().toUpperCase());
  return parts.join(" ") || "—";
}

export function buildDateSubjectPeriodText(
  config: DutyLeaveFormConfig,
  customOverride?: string
): string {
  if (customOverride && customOverride.trim()) return customOverride.trim();
  const parts: string[] = [];
  if (config.eventDate.trim()) parts.push(config.eventDate.trim());
  if (config.subject.trim()) parts.push(config.subject.trim());
  if (config.period.trim()) parts.push(config.period.trim());
  return parts.join(", ");
}

/**
 * Groups included students into separate forms by (department, semester, division).
 */
export function groupDutyLeaveStudents(
  students: DutyLeaveStudent[],
  eventTitle: string
): DutyLeaveGroup[] {
  const deptOrder = new Map<string, number>(
    DUTY_LEAVE_DEPARTMENTS.map((d, idx) => [d, idx])
  );
  const semOrder = new Map<string, number>(
    DUTY_LEAVE_SEMESTERS.map((s, idx) => [s, idx])
  );

  const map = new Map<string, DutyLeaveGroup>();

  for (const s of students) {
    if (!s.included) continue;
    const dept = (s.department || "Unassigned").trim() || "Unassigned";
    const sem = (s.semester || "Unassigned").trim() || "Unassigned";
    const div = (s.division || "").trim().toUpperCase();
    const key = `${dept}|${sem}|${div}`;

    if (!map.has(key)) {
      map.set(key, {
        key,
        department: dept,
        semester: sem,
        division: div,
        classLabel: buildClassDisplayLabel(dept, sem, div),
        students: [],
        pdfFilename: formatDutyLeaveFilename(dept, sem, div, eventTitle),
      });
    }
    map.get(key)!.students.push(s);
  }

  const groups = Array.from(map.values());

  // Sort students inside each group by roll number (numeric first), then name
  for (const g of groups) {
    g.students.sort((a, b) => {
      const ra = a.rollNo.trim();
      const rb = b.rollNo.trim();
      if (ra && rb) {
        const na = Number(ra);
        const nb = Number(rb);
        if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
        const cmp = ra.localeCompare(rb);
        if (cmp !== 0) return cmp;
      } else if (ra && !rb) {
        return -1;
      } else if (!ra && rb) {
        return 1;
      }
      return a.name.localeCompare(b.name);
    });
  }

  // Sort groups: Dept -> Semester -> Division
  groups.sort((a, b) => {
    const da = deptOrder.has(a.department) ? deptOrder.get(a.department)! : 99;
    const db = deptOrder.has(b.department) ? deptOrder.get(b.department)! : 99;
    if (da !== db) return da - db;
    const dCmp = a.department.localeCompare(b.department);
    if (dCmp !== 0) return dCmp;

    const sa = semOrder.has(a.semester) ? semOrder.get(a.semester)! : 99;
    const sb = semOrder.has(b.semester) ? semOrder.get(b.semester)! : 99;
    if (sa !== sb) return sa - sb;
    const sCmp = a.semester.localeCompare(b.semester);
    if (sCmp !== 0) return sCmp;

    return a.division.localeCompare(b.division);
  });

  return groups;
}

export function chunkArray<T>(items: T[], size: number): T[][] {
  if (items.length === 0) return [[]];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

// ----------------------------------------------------------------------------
// A4 PORTRAIT VECTOR PDF RENDERER (MATCHES CEP DUTY LEAVE HTML TEMPLATE)
// ----------------------------------------------------------------------------

function fitTextToWidth(
  doc: jsPDF,
  text: string,
  maxWidth: number,
  baseSize: number,
  minSize = 6.5
): { text: string; fontSize: number } {
  let fontSize = baseSize;
  doc.setFontSize(fontSize);
  while (fontSize > minSize && doc.getTextWidth(text) > maxWidth) {
    fontSize -= 0.5;
    doc.setFontSize(fontSize);
  }
  let output = text;
  if (doc.getTextWidth(output) > maxWidth) {
    while (output.length > 3 && doc.getTextWidth(`${output}...`) > maxWidth) {
      output = output.slice(0, -1);
    }
    output = `${output}...`;
  }
  return { text: output, fontSize };
}

/**
 * Draws one A4 portrait CEP Duty Leave Form page onto the provided jsPDF instance.
 */
export function drawDutyLeavePage(
  doc: jsPDF,
  studentsChunk: DutyLeaveStudent[],
  group: DutyLeaveGroup,
  config: DutyLeaveFormConfig
): void {
  const PAGE_W = 210;
  const LEFT = 9;
  const RIGHT = 9;
  const CONTENT_W = PAGE_W - LEFT - RIGHT; // 192mm

  // 1. Background Watermark (subtle light gray rotated -35deg in CSS = +35deg in jsPDF)
  doc.setFont("helvetica", "bold");
  doc.setTextColor(235, 235, 235);
  doc.setFontSize(48);
  doc.text("FOSS CEPRN", PAGE_W / 2, 165, { align: "center", angle: 35 });
  doc.setFontSize(17);
  doc.text("foss.ieprn.co.in", PAGE_W / 2 + 10, 182, { align: "center", angle: 35 });

  // 2. Digital Generation Label (top-left)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2);
  doc.setTextColor(85, 85, 85);
  doc.text("DIGITALLY GENERATED BY FOSS | foss.ieprn.co.in", LEFT, 7);

  // 3. College Name (top-right, bold italic Times)
  doc.setFont("times", "bolditalic");
  doc.setFontSize(11);
  doc.setTextColor(0, 0, 0);
  doc.text("College of Engineering Perumon", PAGE_W - RIGHT, 13.5, { align: "right" });

  // 4. Vision & Mission Box
  const vmX = LEFT;
  const vmY = 15.5;
  const vmW = CONTENT_W;
  const vmH = 44;

  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.55);
  doc.rect(vmX, vmY, vmW, vmH);

  const col1X = vmX + 3.5;
  const colW = (vmW - 14) / 2; // 89mm per column
  const col2X = vmX + vmW / 2 + 2.5;

  // VISION heading (centered + underlined)
  doc.setFont("times", "bold");
  doc.setFontSize(11.5);
  const visionCenterX = col1X + colW / 2;
  doc.text("VISION", visionCenterX, vmY + 5);
  const visionTW = doc.getTextWidth("VISION");
  doc.setLineWidth(0.3);
  doc.line(visionCenterX - visionTW / 2, vmY + 5.7, visionCenterX + visionTW / 2, vmY + 5.7);

  // VISION text
  doc.setFont("times", "normal");
  doc.setFontSize(10);
  const visionBody =
    '“A premier provider of global talent to excel in Technical education, Research and Development for moulding Engineers to lead competitive professional environs in the nation.”';
  const visionLines = doc.splitTextToSize(visionBody, colW);
  doc.text(visionLines, col1X, vmY + 9.8, { lineHeightFactor: 1.15 });

  // MISSION heading (centered + underlined)
  const missionTitleY = vmY + 26.5;
  doc.setFont("times", "bold");
  doc.setFontSize(11.5);
  doc.text("MISSION", visionCenterX, missionTitleY);
  const missionTW = doc.getTextWidth("MISSION");
  doc.line(visionCenterX - missionTW / 2, missionTitleY + 0.7, visionCenterX + missionTW / 2, missionTitleY + 0.7);

  // MISSION left column
  doc.setFont("times", "normal");
  doc.setFontSize(10);
  const missionLeftBody =
    "* To mould quality Engineers by providing them with the fundamental knowledge, analytical skills, creativity,";
  const missionLeftLines = doc.splitTextToSize(missionLeftBody, colW);
  doc.text(missionLeftLines, col1X, missionTitleY + 4.8, { lineHeightFactor: 1.15 });

  // MISSION right column (starts below VISION level just like .right-mission)
  const rightMissionStartY = vmY + 12.5;
  const missionRightP1 =
    'innovation, integrity and ethics to suit the needs of the society.”';
  const missionRightP1Lines = doc.splitTextToSize(missionRightP1, colW);
  doc.text(missionRightP1Lines, col2X, rightMissionStartY, { lineHeightFactor: 1.15 });

  const missionRightP2 =
    "* To prepare Engineers globally competent in Technical and Leadership skills to solve increasingly challenging Technological problems for the betterment of the community.";
  const missionRightP2Lines = doc.splitTextToSize(missionRightP2, colW);
  doc.text(missionRightP2Lines, col2X, rightMissionStartY + 11.5, { lineHeightFactor: 1.15 });

  // 5. Form Title: Request for Duty Leave
  const titleY = vmY + vmH + 8; // ~67.5mm
  doc.setFont("times", "bold");
  doc.setFontSize(16);
  doc.text("Request for Duty Leave", PAGE_W / 2, titleY, { align: "center" });
  const formTitleW = doc.getTextWidth("Request for Duty Leave");
  doc.setLineWidth(0.35);
  doc.line(PAGE_W / 2 - formTitleW / 2, titleY + 1, PAGE_W / 2 + formTitleW / 2, titleY + 1);

  // 6. Address
  const addrY = titleY + 7.5; // ~75mm
  doc.setFont("times", "bold");
  doc.setFontSize(12);
  doc.text("To", LEFT, addrY);
  doc.text("The Principal", LEFT, addrY + 4.8);
  doc.text("College of Engineering Perumon, Kollam", LEFT, addrY + 9.6);

  // 7. Nature of duty / programme attended (with auto-typed event name)
  const natureY = addrY + 16.5; // ~91.5mm
  doc.setFont("times", "normal");
  doc.setFontSize(11.5);
  const natureLabel = "Nature of duty/programme attended:";
  doc.text(natureLabel, LEFT, natureY);
  const labelW = doc.getTextWidth(natureLabel);
  const lineStartX = LEFT + labelW + 2;
  const lineEndX = PAGE_W - RIGHT;
  doc.setLineWidth(0.3);
  doc.line(lineStartX, natureY + 0.9, lineEndX, natureY + 0.9);

  if (config.eventTitle.trim()) {
    doc.setFont("times", "bold");
    const fitted = fitTextToWidth(doc, config.eventTitle.trim(), lineEndX - lineStartX - 4, 11, 8);
    doc.text(fitted.text, lineStartX + 2, natureY - 0.3);
  }

  // 8. 20-Row Student Table
  const tableX = LEFT;
  const tableY = natureY + 4.5; // ~96mm
  const colWidths = [
    CONTENT_W * 0.07, // Sl. No. (13.44mm)
    CONTENT_W * 0.29, // Name of student (s) (55.68mm)
    CONTENT_W * 0.11, // Class (21.12mm)
    CONTENT_W * 0.09, // Roll No. (17.28mm)
    CONTENT_W * 0.31, // Date, Subject and Period (59.52mm)
    CONTENT_W * 0.13, // Signature (24.96mm)
  ];
  const colX: number[] = [];
  let accX = tableX;
  for (const w of colWidths) {
    colX.push(accX);
    accX += w;
  }

  const headerH = 11;
  const rowH = 6.35; // 20 * 6.35 = 127mm
  const rowsStartY = tableY + headerH;
  const tableTotalH = headerH + ROWS_PER_FORM * rowH; // 138mm -> ends at ~234mm

  // Draw Table Header & Outer Grid
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.4);
  doc.rect(tableX, tableY, CONTENT_W, tableTotalH);

  // Vertical column borders
  for (let c = 1; c < colWidths.length; c++) {
    doc.line(colX[c], tableY, colX[c], tableY + tableTotalH);
  }

  // Header bottom border
  doc.line(tableX, rowsStartY, tableX + CONTENT_W, rowsStartY);

  // Header text
  doc.setFont("times", "bold");
  doc.setFontSize(10);
  const headers = [
    ["Sl.", "No."],
    ["Name of student (s)"],
    ["Class"],
    ["Roll", "No."],
    ["Date, Subject and Period"],
    ["Signature"],
  ];

  headers.forEach((lines, idx) => {
    const cx = colX[idx] + colWidths[idx] / 2;
    if (lines.length === 2) {
      doc.text(lines[0], cx, tableY + 4.5, { align: "center" });
      doc.text(lines[1], cx, tableY + 8.8, { align: "center" });
    } else {
      doc.text(lines[0], cx, tableY + 6.8, { align: "center" });
    }
  });

  // Draw 20 rows & populate student entries
  const classText = buildClassDisplayLabel(group.department, group.semester, group.division);

  for (let i = 0; i < ROWS_PER_FORM; i++) {
    const ry = rowsStartY + i * rowH;
    if (i > 0) {
      doc.setLineWidth(0.35);
      doc.line(tableX, ry, tableX + CONTENT_W, ry);
    }

    const cellMidY = ry + rowH * 0.68;

    // Column 0: Sl. No. (1..20)
    doc.setFont("times", "normal");
    doc.setFontSize(10);
    doc.text(String(i + 1), colX[0] + colWidths[0] / 2, cellMidY, { align: "center" });

    if (i < studentsChunk.length) {
      const student = studentsChunk[i];

      // Column 1: Name of student (s)
      const fittedName = fitTextToWidth(doc, student.name, colWidths[1] - 3, 9.8, 6.8);
      doc.setFont("times", "normal");
      doc.setFontSize(fittedName.fontSize);
      doc.text(fittedName.text, colX[1] + 1.5, cellMidY, { align: "left" });

      // Column 2: Class
      const studentClass = buildClassDisplayLabel(
        student.department,
        student.semester,
        student.division
      );
      const fittedClass = fitTextToWidth(
        doc,
        studentClass !== "—" ? studentClass : classText,
        colWidths[2] - 2,
        9.2,
        6.5
      );
      doc.setFontSize(fittedClass.fontSize);
      doc.text(fittedClass.text, colX[2] + colWidths[2] / 2, cellMidY, { align: "center" });

      // Column 3: Roll No.
      if (student.rollNo.trim()) {
        const fittedRoll = fitTextToWidth(doc, student.rollNo.trim(), colWidths[3] - 2, 9.5, 6.5);
        doc.setFontSize(fittedRoll.fontSize);
        doc.text(fittedRoll.text, colX[3] + colWidths[3] / 2, cellMidY, { align: "center" });
      }

      // Column 4: Date, Subject and Period
      const dspText = buildDateSubjectPeriodText(config, student.customDateSubjectPeriod);
      if (dspText) {
        const fittedDsp = fitTextToWidth(doc, dspText, colWidths[4] - 2.5, 9, 6);
        doc.setFontSize(fittedDsp.fontSize);
        doc.text(fittedDsp.text, colX[4] + colWidths[4] / 2, cellMidY, { align: "center" });
      }
    }
  }

  // 9. AUTO STRIKE OUT VACANT AREAS (rows from studentsChunk.length to 20)
  if (studentsChunk.length < ROWS_PER_FORM) {
    const vacantStartY = rowsStartY + studentsChunk.length * rowH;
    const vacantEndY = rowsStartY + ROWS_PER_FORM * rowH;
    const strikeLeftX = colX[1]; // Start at Name column (preserve Sl. No. column readability)
    const strikeRightX = tableX + CONTENT_W;

    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    // Single bold diagonal strike-out across the entire vacant block
    doc.line(strikeLeftX + 1.5, vacantStartY + 1, strikeRightX - 1.5, vacantEndY - 1);
  }

  // 10. Declaration
  const declY = tableY + tableTotalH + 4.5; // ~238.5mm
  doc.setFont("times", "bold");
  doc.setFontSize(9.8);
  const declText =
    "All the above students have obtained prior permission from me in order to attend the duty / programme specified above and duty leave may be granted to them.";
  const declLines = doc.splitTextToSize(declText, CONTENT_W);
  doc.text(declLines, LEFT, declY, { lineHeightFactor: 1.18 });

  // 11. Eligible Students Count Line
  const eligibleY = declY + 12.5; // ~251mm
  doc.setFont("times", "bold");
  doc.setFontSize(10.5);
  const eligPrefix = "No. of students Eligible for Duty Leave in this form: ";
  doc.text(eligPrefix, LEFT, eligibleY);
  const eligPrefixW = doc.getTextWidth(eligPrefix);
  const eligLineStartX = LEFT + eligPrefixW + 1;
  const eligLineW = 42;
  doc.setLineWidth(0.35);
  doc.line(eligLineStartX, eligibleY + 0.8, eligLineStartX + eligLineW, eligibleY + 0.8);

  // Fill exact count of students on this page
  doc.text(String(studentsChunk.length), eligLineStartX + eligLineW / 2, eligibleY - 0.3, {
    align: "center",
  });

  doc.text(" (strike out vacant rows)", eligLineStartX + eligLineW + 1.5, eligibleY);

  // 12. Signature Heading
  const sigHeadY = eligibleY + 7.5; // ~258.5mm
  doc.setFont("times", "bold");
  doc.setFontSize(10.5);
  doc.text("Date, Name & Signature of:", LEFT, sigHeadY);

  // 13. Signatures Row: Class Tutor | H.O.D. | Staff In charge
  const sigRowY = sigHeadY + 16; // ~274.5mm
  doc.text("Class Tutor", LEFT + 12, sigRowY, { align: "center" });
  doc.text("H.O.D.", PAGE_W / 2, sigRowY, { align: "center" });
  doc.text("Staff In charge", PAGE_W - RIGHT - 16, sigRowY, { align: "center" });

  // 14. PRINCIPAL
  const principalY = sigRowY + 11.5; // ~286mm
  doc.setFont("times", "bold");
  doc.setFontSize(11.5);
  doc.text("PRINCIPAL", PAGE_W - RIGHT, principalY, { align: "right" });
}

/**
 * Generates a PDF Blob for a single Department+Semester(+Division) group.
 * Automatically creates multiple 20-row A4 pages if the group has >20 students.
 */
export function generateDutyLeaveGroupPdfBlob(
  group: DutyLeaveGroup,
  config: DutyLeaveFormConfig
): Blob {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const chunks = chunkArray(group.students, ROWS_PER_FORM);
  chunks.forEach((chunk, index) => {
    if (index > 0) doc.addPage("a4", "portrait");
    drawDutyLeavePage(doc, chunk, group, config);
  });

  return doc.output("blob");
}

/**
 * Generates one combined multi-page PDF with separate pages for each Dept / Sem / Division.
 */
export function generateDutyLeaveCombinedPdfBlob(
  groups: DutyLeaveGroup[],
  config: DutyLeaveFormConfig
): Blob {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  let pageIndex = 0;
  for (const group of groups) {
    const chunks = chunkArray(group.students, ROWS_PER_FORM);
    for (const chunk of chunks) {
      if (pageIndex > 0) doc.addPage("a4", "portrait");
      drawDutyLeavePage(doc, chunk, group, config);
      pageIndex++;
    }
  }

  return doc.output("blob");
}

/**
 * Generates a ZIP archive containing one PDF per Dept + Semester (+ Division),
 * each named Dept_sem_eventname.pdf.
 */
export async function generateDutyLeaveZip(
  groups: DutyLeaveGroup[],
  config: DutyLeaveFormConfig
): Promise<{ zipBlob: Blob; zipFilename: string; fileCount: number }> {
  const zip = new JSZip();

  for (const group of groups) {
    const pdfBlob = generateDutyLeaveGroupPdfBlob(group, config);
    const filename = formatDutyLeaveFilename(
      group.department,
      group.semester,
      group.division,
      config.eventTitle
    );
    zip.file(filename, pdfBlob);
  }

  const zipBlob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  return {
    zipBlob,
    zipFilename: formatDutyLeaveZipFilename(config.eventTitle),
    fileCount: groups.length,
  };
}

// ----------------------------------------------------------------------------
// PRINTABLE HTML BUILDER (EXACT CEP DUTY LEAVE TEMPLATE)
// ----------------------------------------------------------------------------

function escapeHtml(text: string): string {
  return (text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildDutyLeavePageHtml(
  studentsChunk: DutyLeaveStudent[],
  group: DutyLeaveGroup,
  config: DutyLeaveFormConfig
): string {
  const classLabel = buildClassDisplayLabel(group.department, group.semester, group.division);

  const rowsHtml = Array.from({ length: ROWS_PER_FORM }, (_, idx) => {
    const student = studentsChunk[idx];
    if (!student) {
      return `
        <tr>
          <td>${idx + 1}</td>
          <td></td>
          <td></td>
          <td></td>
          <td></td>
          <td></td>
        </tr>`;
    }
    const studentClass = buildClassDisplayLabel(
      student.department,
      student.semester,
      student.division
    );
    const dsp = buildDateSubjectPeriodText(config, student.customDateSubjectPeriod);
    return `
      <tr>
        <td>${idx + 1}</td>
        <td style="text-align:left;padding-left:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(student.name)}</td>
        <td>${escapeHtml(studentClass !== "—" ? studentClass : classLabel)}</td>
        <td>${escapeHtml(student.rollNo)}</td>
        <td style="font-size:12px;">${escapeHtml(dsp)}</td>
        <td></td>
      </tr>`;
  }).join("");

  const vacantCount = ROWS_PER_FORM - studentsChunk.length;
  const strikeOverlayHtml =
    vacantCount > 0
      ? `<svg class="vacant-strike" style="top: calc(38px + ${studentsChunk.length} * 21px); height: calc(${vacantCount} * 21px);" viewBox="0 0 100 100" preserveAspectRatio="none">
           <line x1="0" y1="0" x2="100" y2="100" stroke="black" stroke-width="1.4" vector-effect="non-scaling-stroke" />
         </svg>`
      : "";

  return `
  <div class="page">
    <div class="digital-label">
      DIGITALLY GENERATED BY FOSS | foss.ieprn.co.in
    </div>

    <div class="college-name">
      College of Engineering Perumon
    </div>

    <div class="vision-mission">
      <div>
        <h3>VISION</h3>
        <p>
          “A premier provider of global talent to excel in
          Technical education, Research and Development
          for moulding Engineers to lead competitive
          professional environs in the nation.”
        </p>
        <h3 class="mission-title">MISSION</h3>
        <p>
          * To mould quality Engineers by providing them
          with the fundamental knowledge, analytical
          skills, creativity,
        </p>
      </div>
      <div class="right-mission">
        <p>
          innovation, integrity and ethics to suit the needs
          of the society.”
        </p>
        <p>
          * To prepare Engineers globally competent in
          Technical and Leadership skills to solve
          increasingly challenging Technological problems
          for the betterment of the community.
        </p>
      </div>
    </div>

    <h2 class="form-title">
      Request for Duty Leave
    </h2>

    <div class="address">
      To<br>
      The Principal<br>
      College of Engineering Perumon, Kollam
    </div>

    <div class="nature">
      Nature of duty/programme attended:
      <span class="nature-line">${escapeHtml(config.eventTitle)}</span>
    </div>

    <div class="table-wrap">
      <table>
        <colgroup>
          <col class="col-sl">
          <col class="col-name">
          <col class="col-class">
          <col class="col-roll">
          <col class="col-date-subject-period">
          <col class="col-sign">
        </colgroup>
        <thead>
          <tr>
            <th>Sl.<br>No.</th>
            <th>Name of student (s)</th>
            <th>Class</th>
            <th>Roll<br>No.</th>
            <th>Date, Subject and Period</th>
            <th>Signature</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
      ${strikeOverlayHtml}
    </div>

    <div class="declaration">
      All the above students have obtained prior permission
      from me in order to attend the duty / programme specified
      above and duty leave may be granted to them.
    </div>

    <div class="eligible">
      No. of students Eligible for Duty Leave in this form:
      <span class="eligible-line">${studentsChunk.length}</span>
      (strike out vacant rows)
    </div>

    <div class="signature-heading">
      Date, Name &amp; Signature of:
    </div>

    <div class="signatures">
      <div>Class Tutor</div>
      <div>H.O.D.</div>
      <div>Staff In charge</div>
    </div>

    <div class="principal">
      PRINCIPAL
    </div>
  </div>`;
}

/**
 * Builds the complete printable HTML document containing all requested group pages.
 */
export function buildDutyLeaveHtmlDocument(
  groups: DutyLeaveGroup[],
  config: DutyLeaveFormConfig
): string {
  const pagesHtml = groups
    .flatMap((group) =>
      chunkArray(group.students, ROWS_PER_FORM).map((chunk) =>
        buildDutyLeavePageHtml(chunk, group, config)
      )
    )
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>CEP Duty Leave Form | FOSS CEPRN</title>
<style>
* { box-sizing: border-box; }
body {
  margin: 0;
  padding: 20px;
  background: #e5e5e5;
  font-family: "Times New Roman", serif;
  color: #000;
}
.page {
  width: 210mm;
  height: 297mm;
  margin: 0 auto 20px;
  padding: 14mm 9mm 8mm;
  background: white;
  position: relative;
  overflow: hidden;
  page-break-after: always;
}
.page:last-child { page-break-after: auto; }
.digital-label {
  position: absolute;
  top: 5mm;
  left: 9mm;
  font-family: Arial, sans-serif;
  font-size: 8px;
  font-weight: bold;
  letter-spacing: 0.4px;
  color: #555;
}
.page::before {
  content: "FOSS CEPRN";
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%) rotate(-35deg);
  font-family: Arial, sans-serif;
  font-size: 68px;
  font-weight: 900;
  color: rgba(100, 100, 100, 0.075);
  white-space: nowrap;
  pointer-events: none;
  z-index: 0;
}
.page::after {
  content: "foss.ieprn.co.in";
  position: absolute;
  top: 60%;
  left: 50%;
  transform: translate(-50%, -50%) rotate(-35deg);
  font-family: Arial, sans-serif;
  font-size: 23px;
  font-weight: bold;
  color: rgba(100, 100, 100, 0.065);
  white-space: nowrap;
  pointer-events: none;
  z-index: 0;
}
.page > * { position: relative; z-index: 1; }
.college-name {
  text-align: right;
  font-weight: bold;
  font-style: italic;
  font-size: 14px;
  margin-bottom: 5px;
}
.vision-mission {
  border: 2px solid black;
  padding: 5px 10px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 15px;
  font-size: 14px;
  line-height: 1.15;
  text-align: justify;
}
.vision-mission h3 {
  text-align: center;
  text-decoration: underline;
  margin: 0 0 4px;
  font-size: 16px;
}
.vision-mission p { margin: 0 0 8px; }
.vision-mission .mission-title { margin-top: 8px; }
.right-mission { padding-top: 43px; }
.form-title {
  text-align: center;
  font-size: 21px;
  font-weight: bold;
  text-decoration: underline;
  margin: 9px 0 14px;
}
.address {
  font-size: 16px;
  line-height: 1.2;
  font-weight: bold;
  margin-bottom: 6px;
}
.nature {
  font-size: 15px;
  margin: 7px 0 10px;
}
.nature-line {
  display: inline-block;
  width: 65%;
  border-bottom: 1px solid black;
  font-weight: bold;
  padding-left: 6px;
}
.table-wrap { position: relative; width: 100%; }
table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  font-size: 14px;
}
th, td {
  border: 1.5px solid black;
  text-align: center;
  padding: 2px 3px;
}
th { font-weight: bold; height: 38px; }
td {
  height: 21px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.col-sl { width: 7%; }
.col-name { width: 29%; }
.col-class { width: 11%; }
.col-roll { width: 9%; }
.col-date-subject-period { width: 31%; }
.col-sign { width: 13%; }
.vacant-strike {
  position: absolute;
  left: 7%;
  width: 93%;
  pointer-events: none;
}
.declaration {
  font-size: 13px;
  font-weight: bold;
  text-align: justify;
  line-height: 1.15;
  margin-top: 5px;
}
.eligible {
  font-size: 14px;
  font-weight: bold;
  margin-top: 12px;
}
.eligible-line {
  display: inline-block;
  width: 25%;
  border-bottom: 1px solid black;
  text-align: center;
}
.signature-heading {
  font-size: 14px;
  font-weight: bold;
  margin-top: 13px;
}
.signatures {
  display: flex;
  justify-content: space-between;
  text-align: center;
  margin-top: 24px;
  font-size: 14px;
  font-weight: bold;
}
.principal {
  text-align: right;
  font-weight: bold;
  font-size: 15px;
  margin-top: 15px;
}
.print-button {
  display: block;
  margin: 0 auto 20px;
  padding: 12px 30px;
  border: none;
  border-radius: 5px;
  background: #202020;
  color: white;
  font-size: 15px;
  cursor: pointer;
}
@media print {
  @page { size: A4 portrait; margin: 0; }
  body {
    background: white;
    padding: 0;
    margin: 0;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .page {
    width: 210mm;
    height: 297mm;
    margin: 0;
    box-shadow: none;
  }
  .print-button { display: none; }
}
</style>
</head>
<body>
<button class="print-button" onclick="window.print()">Print / Save as PDF</button>
${pagesHtml}
</body>
</html>`;
}

