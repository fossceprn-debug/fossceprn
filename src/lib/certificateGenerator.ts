// ============================================================================
// FOSS CEPRN — CERTIFICATE GENERATOR
// A4 LANDSCAPE | PROFESSIONAL DESIGN | PDF + PNG
//
// DESIGN:
// - Professional modern certificate
// - College crest + FOSS CEPRN logo
// - Improved title and participant spacing
// - Larger event and appreciation text
// - Subtle watermark background
// - QR verification card
// - Four evenly balanced signatures
// - Abiya Daniel positioned as Event Lead (fourth)
// - Matching PDF + PNG
// - Selectable PDF text
// - Google Drive sync
// ============================================================================

import jsPDF from "jspdf";
import QRCode from "qrcode";
import JSZip from "jszip";
import type { EventItem, EventRegistration } from "@/types";
import { syncCertificateToDrive } from "./driveSync";

import {
  crestLogoBase64,
  sigCommunityLeadBase64,
  sigFaculty1Base64,
  sigFaculty2Base64,
  sigPrincipalBase64,
  fossClubLogoBase64,
} from "./certificateAssets";

// ============================================================================
// TYPES
// ============================================================================

export interface CertificateOptions {
  event: EventItem;
  attendee: EventRegistration;
}

export interface GeneratedCertificate {
  certificateId: string;
  pngDataUrl: string;
  pdfBlob: Blob;
  filename: string;
  pdfBase64: string;
}

/**
 * Standard certificate filename formatting:
 * PARTICIPANT NAME_ FOSS_CEPRN_CERTIFICATEDID
 */
export function formatCertificateFilename(attendeeName: string, certificateId: string): string {
  const cleanName = (attendeeName || "PARTICIPANT")
    .trim()
    .replace(/[<>:"/\\|?*]/g, "")
    .replace(/\s+/g, "_")
    .toUpperCase();
  const cleanId = (certificateId || "CERT").trim();
  return `${cleanName}_FOSS_CEPRN_${cleanId}.pdf`;
}

// ============================================================================
// PREMIUM GREEN CERTIFICATE DESIGN
// A4 LANDSCAPE — 297 x 210 mm
// ============================================================================

const PAGE_W = 297;
const PAGE_H = 210;
const SCALE = 10;

const GREEN = "#087A50";
const MID_GREEN = "#159665";
const BRIGHT_GREEN = "#169968";
const CORNER_GREEN = "#07945D";
const OUTLINE_GREEN = "#A8D6BD";
const INNER_LINE_GREEN = "#8FC5A8";
const SIDEBAR_BG = "#F3FAF5";
const SIDEBAR_BORDER = "#16865B";
const NAME_GREEN = "#086D49";
const BLACK = "#26382F";
const DARK = "#34483C";
const SUBTEXT = "#52665A";
const GRAY = "#78877E";
const MUTED_GRAY = "#82978A";
const WHITE = "#FFFFFF";

// ============================================================================
// SIGNATURES — ORDER
// ============================================================================

const SIGNATURES = [
  {
    src: sigCommunityLeadBase64,
    name: "Ms. ABIYA DANIEL",
    role: "COMMUNITY LEAD",
  },
  {
    src: sigFaculty1Base64,
    name: "Ms. ANJU VENUGOPAL",
    role: "FACULTY COORDINATOR",
  },
  {
    src: sigFaculty2Base64,
    name: "Ms. SHAFEENA M B",
    role: "FACULTY COORDINATOR",
  },
  {
    src: sigPrincipalBase64,
    name: "Dr BEJOY ABRAHAM",
    role: "PRINCIPAL",
  },
];

// ============================================================================
// DATE FORMAT
// ============================================================================

export function formatCertificateDate(
  dateString: string | null | undefined
): string {
  if (!dateString) return "Date TBA";

  try {
    const date = new Date(dateString);

    if (isNaN(date.getTime())) return dateString;

    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  } catch {
    return dateString;
  }
}

// ============================================================================
// IMAGE HELPERS
// ============================================================================

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Unable to load image"));
    img.src = src;
  });
}

function containSize(
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number
) {
  if (!sourceWidth || !sourceHeight) {
    return {
      width: targetWidth,
      height: targetHeight,
    };
  }

  const scale = Math.min(
    targetWidth / sourceWidth,
    targetHeight / sourceHeight
  );

  return {
    width: sourceWidth * scale,
    height: sourceHeight * scale,
  };
}

async function prepareCleanImageForPdf(src: string): Promise<string> {
  if (typeof document === "undefined") return src;
  try {
    const img = await loadImage(src);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return src;
    // Fill pure white background to prevent any black background transparency bug in jsPDF
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    return canvas.toDataURL("image/jpeg", 0.95);
  } catch {
    return src;
  }
}

async function addPdfImage(
  doc: jsPDF,
  src: string,
  x: number,
  y: number,
  width: number,
  height: number
) {
  try {
    const cleanSrc = await prepareCleanImageForPdf(src);
    const img = await loadImage(cleanSrc);

    const size = containSize(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      width,
      height
    );

    const finalX = x + (width - size.width) / 2;
    const finalY = y + (height - size.height) / 2;

    doc.addImage(
      cleanSrc,
      "JPEG",
      finalX,
      finalY,
      size.width,
      size.height
    );
  } catch (error) {
    console.warn("Certificate image failed:", error);
  }
}

function drawCanvasImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const size = containSize(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    width,
    height
  );

  ctx.drawImage(
    img,
    x + (width - size.width) / 2,
    y + (height - size.height) / 2,
    size.width,
    size.height
  );
}

// ============================================================================
// SIGNATURE CLEANUP
// ============================================================================

async function prepareSignature(src: string): Promise<string> {
  try {
    const img = await loadImage(src);

    const canvas = document.createElement("canvas");

    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;

    const ctx = canvas.getContext("2d");

    if (!ctx) return src;

    ctx.drawImage(img, 0, 0);

    const imageData = ctx.getImageData(
      0,
      0,
      canvas.width,
      canvas.height
    );

    const data = imageData.data;

    let minX = canvas.width;
    let minY = canvas.height;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;

        if (data[i + 3] === 0) continue;

        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];

        const brightness =
          0.299 * r +
          0.587 * g +
          0.114 * b;

        // Remove white scanned paper.
        if (brightness > 245) {
          data[i + 3] = 0;
          continue;
        }

        const opacity = Math.max(
          0,
          Math.min(1, (245 - brightness) / 180)
        );

        data[i + 3] = Math.round(
          data[i + 3] * opacity
        );

        // Signature ink color.
        data[i] = 22;
        data[i + 1] = 35;
        data[i + 2] = 48;

        if (data[i + 3] > 10) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);

    if (maxX < minX || maxY < minY) {
      return src;
    }

    const padding = Math.max(
      4,
      Math.round(Math.min(canvas.width, canvas.height) * 0.04)
    );

    const cropX = Math.max(0, minX - padding);
    const cropY = Math.max(0, minY - padding);

    const cropW = Math.min(
      canvas.width - cropX,
      maxX - minX + padding * 2
    );

    const cropH = Math.min(
      canvas.height - cropY,
      maxY - minY + padding * 2
    );

    const output = document.createElement("canvas");

    output.width = cropW;
    output.height = cropH;

    const outputCtx = output.getContext("2d");

    if (!outputCtx) return src;

    outputCtx.drawImage(
      canvas,
      cropX,
      cropY,
      cropW,
      cropH,
      0,
      0,
      cropW,
      cropH
    );

    return output.toDataURL("image/png");
  } catch (error) {
    console.warn("Signature processing failed:", error);
    return src;
  }
}

// ============================================================================
// PDF TEXT HELPERS
// ============================================================================

function fitText(
  doc: jsPDF,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number
) {
  let size = startSize;

  doc.setFontSize(size);

  while (
    doc.getTextWidth(text) > maxWidth &&
    size > minSize
  ) {
    size -= 0.5;
    doc.setFontSize(size);
  }

  return size;
}

function drawWrappedPdfText(
  doc: jsPDF,
  text: string,
  centerX: number,
  y: number,
  width: number,
  fontSize: number,
  lineHeight: number
) {
  doc.setFontSize(fontSize);

  const lines = doc.splitTextToSize(text, width);

  doc.text(lines, centerX, y, {
    align: "center",
  });

  return y + lines.length * lineHeight;
}

let cachedInterFontsPromise: Promise<{ regular: string; bold: string; black: string }> | null = null;

async function registerInterFonts(doc: jsPDF) {
  async function loadFont(url: string): Promise<string> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Unable to load font: ${url}`);
    }
    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = "";
    bytes.forEach((byte) => {
      binary += String.fromCharCode(byte);
    });
    return btoa(binary);
  }

  if (!cachedInterFontsPromise) {
    cachedInterFontsPromise = Promise.all([
      loadFont("/fonts/Inter-Regular.ttf"),
      loadFont("/fonts/Inter-Bold.ttf"),
      loadFont("/fonts/Inter-Black.ttf"),
    ])
      .then(([regular, bold, black]) => ({ regular, bold, black }))
      .catch((err) => {
        cachedInterFontsPromise = null;
        throw err;
      });
  }

  const { regular, bold, black } = await cachedInterFontsPromise;

  doc.addFileToVFS("Inter-Regular.ttf", regular);
  doc.addFileToVFS("Inter-Bold.ttf", bold);
  doc.addFileToVFS("Inter-Black.ttf", black);

  doc.addFont("Inter-Regular.ttf", "Inter", "normal");
  doc.addFont("Inter-Bold.ttf", "Inter", "bold");
  doc.addFont("Inter-Black.ttf", "InterBlack", "normal");
}

// ============================================================================
// LAYOUT CONSTANTS (1122x794 HTML -> 297x210mm A4 LANDSCAPE)
// ============================================================================

const SIDEBAR_X = 1.32;
const SIDEBAR_W = 67.5;
const SIDEBAR_RIGHT = SIDEBAR_X + SIDEBAR_W; // 68.82mm
const SIDEBAR_CENTER_X = SIDEBAR_X + SIDEBAR_W / 2; // 35.07mm

const MAIN_LEFT = 86;
const MAIN_RIGHT = 278.5;
const MAIN_CONTENT_W = MAIN_RIGHT - MAIN_LEFT; // 192.5mm
const MAIN_CENTER_X = (SIDEBAR_RIGHT + (PAGE_W - SIDEBAR_X)) / 2; // 182.25mm

// ============================================================================
// PDF BACKGROUND
// ============================================================================

function drawPdfBackgroundDesign(doc: jsPDF) {
  // Subtle concentric rings matching .certificate::after
  const cx = 216.3;
  const cy = 91.3;

  doc.setDrawColor(244, 249, 246);
  doc.setLineWidth(0.55);
  doc.circle(cx, cy, 51.6);

  doc.setDrawColor(248, 252, 249);
  doc.setLineWidth(0.5);
  doc.circle(cx, cy, 58.2);

  doc.setDrawColor(250, 253, 251);
  doc.setLineWidth(0.45);
  doc.circle(cx, cy, 64.8);
}

// ============================================================================
// PDF FRAME
// ============================================================================

function drawPdfFrame(doc: jsPDF) {
  // Pure white page
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, PAGE_W, PAGE_H, "F");

  // Left sidebar background (#f3faf5)
  doc.setFillColor(243, 250, 245);
  doc.rect(SIDEBAR_X, SIDEBAR_X, SIDEBAR_W, PAGE_H - SIDEBAR_X * 2, "F");

  // Background watermark circles in main panel
  drawPdfBackgroundDesign(doc);

  // Sidebar separator line (2px solid #16865b)
  doc.setDrawColor(22, 134, 91);
  doc.setLineWidth(0.53);
  doc.line(SIDEBAR_RIGHT, SIDEBAR_X, SIDEBAR_RIGHT, PAGE_H - SIDEBAR_X);

  // Outer frame (5px solid #087a50)
  doc.setDrawColor(8, 122, 80);
  doc.setLineWidth(1.32);
  doc.rect(0.66, 0.66, PAGE_W - 1.32, PAGE_H - 1.32);

  // Inner outline (2px solid #a8d6bd, offset -11px -> 2.91mm)
  doc.setDrawColor(168, 214, 189);
  doc.setLineWidth(0.53);
  doc.rect(2.91, 2.91, PAGE_W - 5.82, PAGE_H - 5.82);

  // Inner hairline border (inset 12px -> 3.18mm, 1px solid #8fc5a8)
  doc.setDrawColor(143, 197, 168);
  doc.setLineWidth(0.26);
  doc.rect(3.18, 3.18, PAGE_W - 6.36, PAGE_H - 6.36);

  // Corner brackets (75px -> 19.85mm, inset 13px -> 3.44mm, 4px -> 1.06mm #07945d)
  const inset = 3.44;
  const len = 19.85;
  doc.setDrawColor(7, 148, 93);
  doc.setLineWidth(1.06);

  // Top-left
  doc.line(inset, inset, inset + len, inset);
  doc.line(inset, inset, inset, inset + len);
  // Top-right
  doc.line(PAGE_W - inset, inset, PAGE_W - inset - len, inset);
  doc.line(PAGE_W - inset, inset, PAGE_W - inset, inset + len);
  // Bottom-left
  doc.line(inset, PAGE_H - inset, inset + len, PAGE_H - inset);
  doc.line(inset, PAGE_H - inset, inset, PAGE_H - inset - len);
  // Bottom-right
  doc.line(PAGE_W - inset, PAGE_H - inset, PAGE_W - inset - len, PAGE_H - inset);
  doc.line(PAGE_W - inset, PAGE_H - inset, PAGE_W - inset, PAGE_H - inset - len);
}

// ============================================================================
// PDF HEADER
// ============================================================================

async function drawPdfHeader(doc: jsPDF) {
  // Dual logos centered side-by-side (enlarged and optically balanced)
  const crestW = 27;
  const fossW = 42;
  const logoH = 21;
  const logoGap = 7;
  const totalLogosW = crestW + logoGap + fossW;
  const startX = MAIN_CENTER_X - totalLogosW / 2;

  await addPdfImage(doc, crestLogoBase64, startX, 10, crestW, logoH);
  await addPdfImage(doc, fossClubLogoBase64, startX + crestW + logoGap, 10, fossW, logoH);

  // Organization label
  doc.setFont("InterBlack", "normal");
  doc.setFontSize(9.2);
  doc.setTextColor(8, 122, 80);
  doc.text(
    "FOSS CEPRN | COLLEGE OF ENGINEERING PERUMON",
    MAIN_CENTER_X,
    37,
    { align: "center" }
  );

  // Header divider line with center circle dot
  doc.setDrawColor(22, 153, 104);
  doc.setLineWidth(0.58);
  doc.line(MAIN_LEFT, 42, MAIN_RIGHT, 42);

  doc.setFillColor(22, 153, 104);
  doc.circle(MAIN_CENTER_X, 42, 1.3, "F");
}

// ============================================================================
// PDF SIDEBAR
// ============================================================================

function drawPdfSidebar(
  doc: jsPDF,
  formattedDate: string,
  certId: string,
  qrDataUrl: string
) {
  const textX = SIDEBAR_X + 7.4; // 8.72mm
  const textW = SIDEBAR_W - 14.8; // 52.7mm

  // Completion Date
  doc.setFont("Inter", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(8, 122, 80);
  doc.text("COMPLETION DATE", textX, 42.5);

  doc.setFont("Inter", "normal");
  doc.setFontSize(9.8);
  doc.setTextColor(38, 56, 47);
  const dateLines = doc.splitTextToSize(formattedDate, textW);
  doc.text(dateLines, textX, 49.5, { lineHeightFactor: 1.35 });

  // Certificate ID
  doc.setFont("Inter", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(8, 122, 80);
  doc.text("CERTIFICATE ID", textX, 65.5);

  doc.setFont("Inter", "bold");
  doc.setFontSize(8.6);
  doc.setTextColor(38, 56, 47);
  const idLines = doc.splitTextToSize(certId, textW);
  doc.text(idLines, textX, 72.5, { lineHeightFactor: 1.35 });

  // QR Card directly below Certificate ID
  if (qrDataUrl) {
    const cardW = 43.7;
    const cardH = 48.5;
    const cardX = SIDEBAR_CENTER_X - cardW / 2;
    const cardY = 85;
    const qrSize = 33.1;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(21, 150, 101);
    doc.setLineWidth(0.53);
    doc.roundedRect(cardX, cardY, cardW, cardH, 3.2, 3.2, "FD");

    doc.addImage(
      qrDataUrl,
      "PNG",
      SIDEBAR_CENTER_X - qrSize / 2,
      cardY + 4,
      qrSize,
      qrSize
    );

    doc.setFont("Inter", "bold");
    doc.setFontSize(8);
    doc.setTextColor(8, 122, 80);
    doc.text("SCAN TO VERIFY", SIDEBAR_CENTER_X, cardY + 43.5, { align: "center" });
  }

  // Sidebar footer
  doc.setFont("Inter", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(8, 122, 80);
  doc.text("FOSS CEPRN", SIDEBAR_CENTER_X, 190, { align: "center" });

  doc.setFont("Inter", "normal");
  doc.setFontSize(7.4);
  doc.setTextColor(130, 151, 138);
  doc.text("College of Engineering Perumon", SIDEBAR_CENTER_X, 195.5, { align: "center" });
}

// ============================================================================
// PDF MAIN CONTENT
// ============================================================================

function drawPdfMainContent(
  doc: jsPDF,
  attendeeName: string,
  eventTitle: string,
  formattedDate: string
) {
  // Single-line heavy black title
  doc.setFont("InterBlack", "normal");
  doc.setTextColor(8, 122, 80);
  fitText(doc, "CERTIFICATE OF PARTICIPATION", MAIN_CONTENT_W, 27.5, 17);
  doc.text("CERTIFICATE OF PARTICIPATION", MAIN_CENTER_X, 58.5, { align: "center" });

  // Subtitle
  doc.setFont("Inter", "bold");
  doc.setFontSize(10.2);
  doc.setTextColor(115, 130, 121);
  doc.text("THIS CERTIFICATE IS PROUDLY PRESENTED TO", MAIN_CENTER_X, 69.5, { align: "center" });

  // Participant name (900 Black weight, extra prominent)
  doc.setFont("InterBlack", "normal");
  doc.setTextColor(8, 109, 73);
  fitText(doc, attendeeName, MAIN_CONTENT_W, 28, 15);
  doc.text(attendeeName, MAIN_CENTER_X, 85, { align: "center" });

  // Name underline (fixed centered bar)
  const lineHalf = 34;
  doc.setDrawColor(20, 150, 102);
  doc.setLineWidth(0.9);
  doc.line(MAIN_CENTER_X - lineHalf, 90, MAIN_CENTER_X + lineHalf, 90);

  // Description
  doc.setFont("Inter", "bold");
  doc.setFontSize(11.8);
  doc.setTextColor(52, 72, 60);
  doc.text("IN RECOGNITION OF THEIR ACTIVE PARTICIPATION IN", MAIN_CENTER_X, 100, { align: "center" });

  // Event title (900 Black weight)
  doc.setFont("InterBlack", "normal");
  doc.setTextColor(8, 122, 80);
  fitText(doc, eventTitle, MAIN_CONTENT_W, 19.5, 12);
  const eventLines = doc.splitTextToSize(eventTitle, MAIN_CONTENT_W);
  doc.text(eventLines, MAIN_CENTER_X, 110.5, { align: "center", lineHeightFactor: 1.25 });

  // Organization and date sentence
  const eventBottom = 110.5 + eventLines.length * 7.2;
  doc.setFont("Inter", "bold");
  doc.setFontSize(10.4);
  doc.setTextColor(82, 102, 90);
  const description = `Organized by FOSS CEPRN, College of Engineering Perumon, conducted on ${formattedDate}.`;
  const descriptionLines = doc.splitTextToSize(description, 178);
  const orgY = Math.min(127.5, eventBottom + 2.5);
  doc.text(descriptionLines, MAIN_CENTER_X, orgY, { align: "center", lineHeightFactor: 1.35 });

  // Appreciation text
  const orgBottom = orgY + descriptionLines.length * 5;
  doc.setFont("Inter", "normal");
  doc.setFontSize(9.8);
  doc.setTextColor(113, 128, 119);
  const appLines = doc.splitTextToSize(
    "With appreciation for their enthusiasm, learning and contribution to the open-source community.",
    175
  );
  doc.text(appLines, MAIN_CENTER_X, Math.min(139, orgBottom + 3.5), {
    align: "center",
    lineHeightFactor: 1.35,
  });
}

// ============================================================================
// PDF SIGNATURES
// ============================================================================

async function drawPdfSignatures(
  doc: jsPDF,
  preparedSignatures: string[]
) {
  const centers = [107.6, 157.4, 207.2, 257.0];
  const imageY = 152.5;
  const imageH = 12.7;
  const lineY = 166.5;

  for (let i = 0; i < SIGNATURES.length; i++) {
    const signature = SIGNATURES[i];
    const center = centers[i];

    await addPdfImage(
      doc,
      preparedSignatures[i] || signature.src,
      center - 19,
      imageY,
      38,
      imageH
    );

    doc.setDrawColor(133, 149, 139);
    doc.setLineWidth(0.26);
    doc.line(center - 21.6, lineY, center + 21.6, lineY);

    doc.setFont("Inter", "bold");
    doc.setFontSize(8);
    doc.setTextColor(38, 56, 47);
    fitText(doc, signature.name, 42, 8, 5.5);
    doc.text(signature.name, center, 171.5, { align: "center" });

    doc.setFont("Inter", "normal");
    doc.setFontSize(6.6);
    doc.setTextColor(130, 144, 135);
    fitText(doc, signature.role, 42, 6.6, 4.8);
    doc.text(signature.role, center, 176.2, { align: "center" });
  }

  // Footer divider & text
  doc.setDrawColor(22, 153, 104);
  doc.setLineWidth(0.53);
  doc.line(MAIN_LEFT, 185, MAIN_RIGHT, 185);

  doc.setFont("Inter", "normal");
  doc.setFontSize(7.4);
  doc.setTextColor(137, 150, 142);
  doc.text("FOSS CEPRN • College of Engineering Perumon", MAIN_CENTER_X, 191, {
    align: "center",
  });
}

// ============================================================================
// CANVAS BACKGROUND
// ============================================================================

function drawCanvasBackgroundDesign(ctx: CanvasRenderingContext2D) {
  const cx = 216.3;
  const cy = 91.3;

  ctx.strokeStyle = "rgba(0, 120, 75, 0.045)";
  ctx.lineWidth = 0.55;
  ctx.beginPath();
  ctx.arc(cx, cy, 51.6, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(0, 120, 75, 0.025)";
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 58.2, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(0, 120, 75, 0.018)";
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  ctx.arc(cx, cy, 64.8, 0, Math.PI * 2);
  ctx.stroke();
}

// ============================================================================
// CANVAS FRAME
// ============================================================================

function drawCanvasFrame(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // Sidebar background (#f3faf5)
  ctx.fillStyle = SIDEBAR_BG;
  ctx.fillRect(SIDEBAR_X, SIDEBAR_X, SIDEBAR_W, PAGE_H - SIDEBAR_X * 2);

  drawCanvasBackgroundDesign(ctx);

  // Sidebar separator (2px #16865b)
  ctx.strokeStyle = SIDEBAR_BORDER;
  ctx.lineWidth = 0.53;
  ctx.beginPath();
  ctx.moveTo(SIDEBAR_RIGHT, SIDEBAR_X);
  ctx.lineTo(SIDEBAR_RIGHT, PAGE_H - SIDEBAR_X);
  ctx.stroke();

  // Outer border (5px #087a50)
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 1.32;
  ctx.strokeRect(0.66, 0.66, PAGE_W - 1.32, PAGE_H - 1.32);

  // Inner outline (#a8d6bd)
  ctx.strokeStyle = OUTLINE_GREEN;
  ctx.lineWidth = 0.53;
  ctx.strokeRect(2.91, 2.91, PAGE_W - 5.82, PAGE_H - 5.82);

  // Inner hairline border (#8fc5a8)
  ctx.strokeStyle = INNER_LINE_GREEN;
  ctx.lineWidth = 0.26;
  ctx.strokeRect(3.18, 3.18, PAGE_W - 6.36, PAGE_H - 6.36);

  // Corner brackets (#07945d)
  const inset = 3.44;
  const len = 19.85;
  ctx.strokeStyle = CORNER_GREEN;
  ctx.lineWidth = 1.06;

  // Top-left
  ctx.beginPath();
  ctx.moveTo(inset + len, inset);
  ctx.lineTo(inset, inset);
  ctx.lineTo(inset, inset + len);
  ctx.stroke();

  // Top-right
  ctx.beginPath();
  ctx.moveTo(PAGE_W - inset - len, inset);
  ctx.lineTo(PAGE_W - inset, inset);
  ctx.lineTo(PAGE_W - inset, inset + len);
  ctx.stroke();

  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(inset + len, PAGE_H - inset);
  ctx.lineTo(inset, PAGE_H - inset);
  ctx.lineTo(inset, PAGE_H - inset - len);
  ctx.stroke();

  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(PAGE_W - inset - len, PAGE_H - inset);
  ctx.lineTo(PAGE_W - inset, PAGE_H - inset);
  ctx.lineTo(PAGE_W - inset, PAGE_H - inset - len);
  ctx.stroke();
}

// ============================================================================
// CANVAS TEXT HELPERS
// ============================================================================

function canvasFitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  initialSize: number,
  minimumSize: number,
  family = "Arial",
  weight = "bold"
) {
  let size = initialSize;

  while (size > minimumSize) {
    ctx.font = `${weight} ${size}px ${family}`;

    if (ctx.measureText(text).width <= maxWidth) {
      break;
    }

    size -= 0.2;
  }

  ctx.font = `${weight} ${size}px ${family}`;

  return size;
}

function canvasWrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);

  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const test = current
      ? `${current} ${word}`
      : word;

    if (
      ctx.measureText(test).width > maxWidth &&
      current
    ) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }

  if (current) lines.push(current);

  return lines;
}

// ============================================================================
// CANVAS HEADER
// ============================================================================

async function drawCanvasHeader(ctx: CanvasRenderingContext2D) {
  await document.fonts.ready;

  const crest = await loadImage(crestLogoBase64);
  const foss = await loadImage(fossClubLogoBase64);

  const crestW = 27;
  const fossW = 42;
  const logoH = 21;
  const logoGap = 7;
  const totalLogosW = crestW + logoGap + fossW;
  const startX = MAIN_CENTER_X - totalLogosW / 2;

  drawCanvasImage(ctx, crest, startX, 10, crestW, logoH);
  drawCanvasImage(ctx, foss, startX + crestW + logoGap, 10, fossW, logoH);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = GREEN;
  ctx.font = "900 3.25px Inter";

  ctx.fillText(
    "FOSS CEPRN | COLLEGE OF ENGINEERING PERUMON",
    MAIN_CENTER_X,
    37
  );

  ctx.strokeStyle = BRIGHT_GREEN;
  ctx.lineWidth = 0.58;
  ctx.beginPath();
  ctx.moveTo(MAIN_LEFT, 42);
  ctx.lineTo(MAIN_RIGHT, 42);
  ctx.stroke();

  ctx.fillStyle = BRIGHT_GREEN;
  ctx.beginPath();
  ctx.arc(MAIN_CENTER_X, 42, 1.3, 0, Math.PI * 2);
  ctx.fill();
}

// ============================================================================
// CANVAS SIDEBAR
// ============================================================================

async function drawCanvasSidebar(
  ctx: CanvasRenderingContext2D,
  formattedDate: string,
  certId: string,
  qrDataUrl: string
) {
  const textX = SIDEBAR_X + 7.4;
  const textW = SIDEBAR_W - 14.8;

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  // Date heading.
  ctx.fillStyle = GREEN;
  ctx.font = "bold 3.1px Inter";
  ctx.fillText("COMPLETION DATE", textX, 42.5);

  // Date value.
  ctx.fillStyle = BLACK;
  ctx.font = "3.45px Inter";
  const dateLines = canvasWrap(ctx, formattedDate, textW);
  dateLines.forEach((line, i) => {
    ctx.fillText(line, textX, 49.5 + i * 4.2);
  });

  // Certificate ID heading.
  ctx.fillStyle = GREEN;
  ctx.font = "bold 3.1px Inter";
  ctx.fillText("CERTIFICATE ID", textX, 65.5);

  // Certificate ID.
  ctx.fillStyle = BLACK;
  ctx.font = "bold 3.05px Inter";
  const idLines = canvasWrap(ctx, certId, textW);
  idLines.forEach((line, i) => {
    ctx.fillText(line, textX, 72.5 + i * 4.0);
  });

  // QR card.
  if (qrDataUrl) {
    const qr = await loadImage(qrDataUrl);
    const cardW = 43.7;
    const cardH = 48.5;
    const cardX = SIDEBAR_CENTER_X - cardW / 2;
    const cardY = 85;
    const qrSize = 33.1;

    ctx.fillStyle = WHITE;
    ctx.strokeStyle = MID_GREEN;
    ctx.lineWidth = 0.53;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 3.2);
    ctx.fill();
    ctx.stroke();

    ctx.drawImage(qr, SIDEBAR_CENTER_X - qrSize / 2, cardY + 4, qrSize, qrSize);

    ctx.textAlign = "center";
    ctx.fillStyle = GREEN;
    ctx.font = "bold 2.8px Inter";
    ctx.fillText("SCAN TO VERIFY", SIDEBAR_CENTER_X, cardY + 43.5);
  }

  // Sidebar footer.
  ctx.textAlign = "center";
  ctx.fillStyle = GREEN;
  ctx.font = "bold 3.1px Inter";
  ctx.fillText("FOSS CEPRN", SIDEBAR_CENTER_X, 190);

  ctx.fillStyle = MUTED_GRAY;
  ctx.font = "2.6px Inter";
  ctx.fillText("College of Engineering Perumon", SIDEBAR_CENTER_X, 195.5);
}

// ============================================================================
// CANVAS MAIN CONTENT
// ============================================================================

function drawCanvasMainContent(
  ctx: CanvasRenderingContext2D,
  attendeeName: string,
  eventTitle: string,
  formattedDate: string
) {
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Main heading (single centered line, 900 Black weight).
  ctx.fillStyle = GREEN;
  canvasFitFont(
    ctx,
    "CERTIFICATE OF PARTICIPATION",
    MAIN_CONTENT_W,
    9.7,
    6,
    "Inter",
    "900"
  );
  ctx.fillText("CERTIFICATE OF PARTICIPATION", MAIN_CENTER_X, 58.5);

  // Subtitle.
  ctx.fillStyle = GRAY;
  ctx.font = "bold 3.6px Inter";
  ctx.fillText("THIS CERTIFICATE IS PROUDLY PRESENTED TO", MAIN_CENTER_X, 69.5);

  // Recipient (900 Black weight).
  ctx.fillStyle = NAME_GREEN;
  canvasFitFont(
    ctx,
    attendeeName,
    MAIN_CONTENT_W,
    9.8,
    5.3,
    "Inter",
    "900"
  );
  ctx.fillText(attendeeName, MAIN_CENTER_X, 85);

  // Centered name underline.
  const lineHalf = 34;
  ctx.strokeStyle = "#149666";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(MAIN_CENTER_X - lineHalf, 90);
  ctx.lineTo(MAIN_CENTER_X + lineHalf, 90);
  ctx.stroke();

  // Description.
  ctx.fillStyle = DARK;
  ctx.font = "bold 4.15px Inter";
  ctx.fillText(
    "IN RECOGNITION OF THEIR ACTIVE PARTICIPATION IN",
    MAIN_CENTER_X,
    100
  );

  // Event title (900 Black weight).
  ctx.fillStyle = GREEN;
  canvasFitFont(
    ctx,
    eventTitle,
    MAIN_CONTENT_W,
    6.85,
    4.2,
    "Inter",
    "900"
  );
  const eventLines = canvasWrap(ctx, eventTitle, MAIN_CONTENT_W);
  const eventY = 110.5;
  const eventLineHeight = 7.2;
  eventLines.forEach((line, i) => {
    ctx.fillText(line, MAIN_CENTER_X, eventY + i * eventLineHeight);
  });

  // Organization sentence.
  const eventBottom = eventY + eventLines.length * eventLineHeight;
  ctx.fillStyle = SUBTEXT;
  ctx.font = "bold 3.65px Inter";
  const description = `Organized by FOSS CEPRN, College of Engineering Perumon, conducted on ${formattedDate}.`;
  const descriptionLines = canvasWrap(ctx, description, 178);
  const orgY = Math.min(127.5, eventBottom + 2.5);
  descriptionLines.forEach((line, i) => {
    ctx.fillText(line, MAIN_CENTER_X, orgY + i * 5);
  });

  // Appreciation.
  const orgBottom = orgY + descriptionLines.length * 5;
  ctx.fillStyle = "#718077";
  ctx.font = "italic 3.45px Inter";
  const appLines = canvasWrap(
    ctx,
    "With appreciation for their enthusiasm, learning and contribution to the open-source community.",
    175
  );
  const appY = Math.min(139, orgBottom + 3.5);
  appLines.forEach((line, i) => {
    ctx.fillText(line, MAIN_CENTER_X, appY + i * 4.6);
  });
}

// ============================================================================
// CANVAS SIGNATURES
// ============================================================================

async function drawCanvasSignatures(
  ctx: CanvasRenderingContext2D,
  preparedSignatures: string[]
) {
  const centers = [107.6, 157.4, 207.2, 257.0];
  const imageY = 152.5;
  const imageH = 12.7;
  const lineY = 166.5;

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  for (let i = 0; i < SIGNATURES.length; i++) {
    const signature = SIGNATURES[i];
    const center = centers[i];

    try {
      const img = await loadImage(preparedSignatures[i] || signature.src);
      drawCanvasImage(ctx, img, center - 19, imageY, 38, imageH);
    } catch (error) {
      console.warn("Signature image failed:", error);
    }

    // Signature line.
    ctx.strokeStyle = "#85958B";
    ctx.lineWidth = 0.26;
    ctx.beginPath();
    ctx.moveTo(center - 21.6, lineY);
    ctx.lineTo(center + 21.6, lineY);
    ctx.stroke();

    // Name.
    ctx.fillStyle = BLACK;
    canvasFitFont(ctx, signature.name, 42, 2.8, 1.9, "Inter", "bold");
    ctx.fillText(signature.name, center, 171.5);

    // Role.
    ctx.fillStyle = "#829087";
    canvasFitFont(ctx, signature.role, 42, 2.35, 1.7, "Inter", "normal");
    ctx.fillText(signature.role, center, 176.2);
  }

  // Footer.
  ctx.strokeStyle = BRIGHT_GREEN;
  ctx.lineWidth = 0.53;
  ctx.beginPath();
  ctx.moveTo(MAIN_LEFT, 185);
  ctx.lineTo(MAIN_RIGHT, 185);
  ctx.stroke();

  ctx.fillStyle = "#89968E";
  ctx.font = "2.6px Inter";
  ctx.fillText(
    "FOSS CEPRN • College of Engineering Perumon",
    MAIN_CENTER_X,
    191
  );
}

// ============================================================================
// PNG GENERATOR
// ============================================================================

async function generateCertificatePng(params: {
  attendeeName: string;
  eventTitle: string;
  formattedDate: string;
  certId: string;
  qrDataUrl: string;
  preparedSignatures: string[];
}): Promise<string> {
  const {
    attendeeName,
    eventTitle,
    formattedDate,
    certId,
    qrDataUrl,
    preparedSignatures,
  } = params;

  const canvas = document.createElement("canvas");

  canvas.width = PAGE_W * SCALE;
  canvas.height = PAGE_H * SCALE;

  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Canvas is not available");
  }

  ctx.scale(SCALE, SCALE);

  // Ensure Inter (400, 700, 900) is loaded.
  await document.fonts.load("400 12px Inter");
  await document.fonts.load("700 12px Inter");
  await document.fonts.load("900 12px Inter");
  await document.fonts.ready;

  // Frame.
  drawCanvasFrame(ctx);

  // Header.
  await drawCanvasHeader(ctx);

  // Sidebar including QR.
  await drawCanvasSidebar(
    ctx,
    formattedDate,
    certId,
    qrDataUrl
  );

  // Main content.
  drawCanvasMainContent(
    ctx,
    attendeeName,
    eventTitle,
    formattedDate
  );

  // Signatures.
  await drawCanvasSignatures(
    ctx,
    preparedSignatures
  );

  return canvas.toDataURL("image/png");
}

// ============================================================================
// MAIN GENERATOR
// ============================================================================

export async function generateAttendeeCertificate(
  options: CertificateOptions
): Promise<GeneratedCertificate> {
  const { event, attendee } = options;

  // Must be checked in.
  if (!attendee.checked_in) {
    throw new Error(
      `Cannot generate certificate: ${attendee.full_name} is not marked as checked-in/present.`
    );
  }

  // Certificate ID.
  const certId =
    attendee.certificate_id ||
    `CEPRN-CERT-${(
      attendee.ticket_code ||
      attendee.id.substring(0, 8)
    ).toUpperCase()}`;

  const attendeeName = attendee.full_name
    .trim()
    .toUpperCase();

  const formattedDate = formatCertificateDate(
    event.start_date || new Date().toISOString()
  );

  // Verification URL.
  const baseUrl =
    typeof window !== "undefined" &&
      window.location.origin
      ? window.location.origin
      : "https://fossceprn.org";

  const verifyUrl =
    `${baseUrl}/verify-certificate?id=${encodeURIComponent(certId)}` +
    `&name=${encodeURIComponent(attendee.full_name)}` +
    `&email=${encodeURIComponent(attendee.email)}` +
    `&event=${encodeURIComponent(event.title)}` +
    `&date=${encodeURIComponent(formattedDate)}` +
    `&status=VALID`;

  // QR generation.
  let qrDataUrl = "";

  try {
    qrDataUrl = await QRCode.toDataURL(
      verifyUrl,
      {
        width: 800,
        margin: 2,
        color: {
          dark: "#064e3b",
          light: "#ffffff",
        },
        errorCorrectionLevel: "H",
      }
    );
  } catch (error) {
    console.warn("QR generation failed:", error);
  }

  // Prepare signatures.
  const preparedSignatures = await Promise.all(
    SIGNATURES.map((signature) =>
      prepareSignature(signature.src)
    )
  );

  // ==========================================================================
  // PDF
  // ==========================================================================

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  // Register Inter fonts.
  await registerInterFonts(doc);

  // Draw certificate.
  drawPdfFrame(doc);
  await drawPdfHeader(doc);

  // Left sidebar with QR below Certificate ID.
  drawPdfSidebar(
    doc,
    formattedDate,
    certId,
    qrDataUrl
  );

  // Main certificate content.
  drawPdfMainContent(
    doc,
    attendeeName,
    event.title,
    formattedDate
  );

  // Four signatures.
  await drawPdfSignatures(
    doc,
    preparedSignatures
  );

  // ==========================================================================
  // OUTPUT
  // ==========================================================================

  const filename = formatCertificateFilename(attendee.full_name, certId);

  const pdfBlob = doc.output("blob");

  const pdfBase64 = doc
    .output("datauristring")
    .split(",")[1];

  // ==========================================================================
  // PNG
  // ==========================================================================

  const pngDataUrl = await generateCertificatePng({
    attendeeName,
    eventTitle: event.title,
    formattedDate,
    certId,
    qrDataUrl,
    preparedSignatures,
  });

  // ==========================================================================
  // GOOGLE DRIVE SYNC
  // ==========================================================================

  if (event.certificate_drive_link) {
    try {
      await syncCertificateToDrive({
        eventId: event.id,
        eventTitle: event.title,
        driveLink: event.certificate_drive_link,
        certificateId: certId,
        attendeeName: attendee.full_name,
        attendeeEmail: attendee.email,
        filename,
        pdfBlob,
        pdfBase64,
      });
    } catch (driveError) {
      console.warn(
        "Certificate Google Drive sync failed:",
        driveError
      );
    }
  }

  // ==========================================================================
  // RETURN
  // ==========================================================================

  return {
    certificateId: certId,
    pngDataUrl,
    pdfBlob,
    filename,
    pdfBase64,
  };
}

// ============================================================================
// BATCH CERTIFICATES ZIP ARCHIVE GENERATOR
// ============================================================================

export async function generateAllCertificatesZip(
  event: EventItem,
  attendees: EventRegistration[],
  onProgress?: (current: number, total: number, currentName: string) => void
): Promise<{ zipBlob: Blob; filename: string; count: number }> {
  const zip = new JSZip();
  const folder = zip.folder(`${event.slug || "event"}-certificates`) || zip;
  const attendedList = attendees.filter((a) => a.checked_in);
  const total = attendedList.length;

  for (let i = 0; i < total; i++) {
    const attendee = attendedList[i];
    if (onProgress) {
      onProgress(i + 1, total, attendee.full_name);
    }
    const cert = await generateAttendeeCertificate({
      event,
      attendee,
    });
    folder.file(cert.filename, cert.pdfBlob);
  }

  const zipBlob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  const filename = `${event.slug || "event"}-certificates-all-${total}.zip`;

  return {
    zipBlob,
    filename,
    count: total,
  };
}
