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
  sigCommunityLeadBase64,
  sigFaculty1Base64,
  sigFaculty2Base64,
  sigPrincipalBase64,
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

const GREEN = "#15965E";
const DARK_GREEN = "#075C3C";
const BRIGHT_GREEN = "#25B978";
const MINT = "#E9F5EE";
const BLACK = "#18251F";
const DARK = "#35443B";
const GRAY = "#78857D";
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

let cachedInterFontsPromise: Promise<{ regular: string; bold: string }> | null = null;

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
    ]).then(([regular, bold]) => ({ regular, bold })).catch((err) => {
      cachedInterFontsPromise = null;
      throw err;
    });
  }

  const { regular, bold } = await cachedInterFontsPromise;

  doc.addFileToVFS("Inter-Regular.ttf", regular);
  doc.addFileToVFS("Inter-Bold.ttf", bold);

  doc.addFont("Inter-Regular.ttf", "Inter", "normal");
  doc.addFont("Inter-Bold.ttf", "Inter", "bold");
}

// ============================================================================
// PDF BACKGROUND
// ============================================================================

function drawPdfBackgroundDesign(doc: jsPDF) {
  // Large, subtle decorative watermark circles.
  doc.setDrawColor(241, 247, 243);
  doc.setLineWidth(0.8);

  [65, 55, 45].forEach((radius) => {
    doc.circle(190, 105, radius);
  });

  // Soft diagonal watermark lines.
  doc.setDrawColor(245, 249, 246);
  doc.setLineWidth(0.4);

  for (let i = 0; i < 10; i++) {
    doc.line(95 + i * 8, 15, 125 + i * 8, 45);
  }

  // Subtle bottom-right dots.
  doc.setFillColor(226, 241, 232);

  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 6; c++) {
      doc.circle(270 + c * 4, 180 + r * 4, 0.8, "F");
    }
  }
}

// ============================================================================
// PDF FRAME
// ============================================================================

function drawPdfFrame(doc: jsPDF) {
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, PAGE_W, PAGE_H, "F");

  drawPdfBackgroundDesign(doc);

  // Outer green border.
  doc.setDrawColor(0, 105, 67);
  doc.setLineWidth(0.8);
  doc.rect(7, 7, 283, 196);

  // Left sidebar background.
  doc.setFillColor(245, 250, 246);
  doc.rect(8, 8, 65, 194, "F");

  // Sidebar separator.
  doc.setDrawColor(0, 105, 67);
  doc.setLineWidth(0.5);
  doc.line(73, 13, 73, 197);

  // Green top accent.
  doc.setFillColor(0, 150, 94);
  doc.rect(8, 8, 282, 2.5, "F");

  // Sidebar decorative accent.
  doc.setFillColor(0, 150, 94);
  doc.rect(8, 8, 3, 194, "F");
}

// ============================================================================
// PDF HEADER
// ============================================================================

async function drawPdfHeader(doc: jsPDF) {
  const centerX = 185;

  doc.setFont("Inter", "bold");
  doc.setFontSize(8);
  doc.setTextColor(0, 105, 67);

  doc.text(
    "FOSS CEPRN | COLLEGE OF ENGINEERING PERUMON",
    centerX,
    27,
    { align: "center" }
  );

  // Small decorative divider.
  doc.setDrawColor(37, 185, 120);
  doc.setLineWidth(0.7);
  doc.line(110, 33, 260, 33);

  doc.setFillColor(37, 185, 120);
  doc.circle(centerX, 33, 1, "F");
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
  const centerX = 40;

  // Date.
  doc.setFont("Inter", "bold");
  doc.setFontSize(7);
  doc.setTextColor(0, 105, 67);
  doc.text("COMPLETION DATE", 18, 53);

  doc.setFont("Inter", "normal");
  doc.setFontSize(8);
  doc.setTextColor(35, 45, 39);
  const dateLines = doc.splitTextToSize(formattedDate, 48);
  doc.text(dateLines, 18, 60);

  // Certificate ID.
  doc.setFont("Inter", "bold");
  doc.setFontSize(7);
  doc.setTextColor(0, 105, 67);
  doc.text("CERTIFICATE ID", 18, 82);

  doc.setFont("Inter", "bold");
  doc.setFontSize(7);
  doc.setTextColor(35, 45, 39);
  const idLines = doc.splitTextToSize(certId, 48);
  doc.text(idLines, 18, 90);

  // QR card directly below Certificate ID.
  if (qrDataUrl) {
    const x = 19;
    const y = 104;
    const size = 42;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(0, 150, 94);
    doc.setLineWidth(0.6);
    doc.roundedRect(x, y, size, size + 13, 2, 2, "FD");

    doc.addImage(
      qrDataUrl,
      "PNG",
      x + 6,
      y + 4,
      30,
      30
    );

    doc.setFont("Inter", "bold");
    doc.setFontSize(6);
    doc.setTextColor(0, 105, 67);
    doc.text(
      "SCAN TO VERIFY",
      centerX,
      y + 38,
      { align: "center" }
    );
  }

  // Sidebar footer.
  doc.setFont("Inter", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(0, 105, 67);
  doc.text(
    "FOSS CEPRN",
    centerX,
    183,
    { align: "center" }
  );

  doc.setFont("Inter", "normal");
  doc.setFontSize(5.5);
  doc.setTextColor(100, 110, 103);
  doc.text(
    "College of Engineering Perumon",
    centerX,
    188,
    { align: "center" }
  );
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
  const contentX = 91;
  const contentWidth = 178;

  // Certificate heading.
  doc.setFont("Inter", "bold");
  doc.setFontSize(23);
  doc.setTextColor(0, 105, 67);
  doc.text(
    "CERTIFICATE OF",
    contentX,
    57
  );

  doc.setTextColor(21, 150, 94);
  doc.text(
    "PARTICIPATION",
    contentX,
    68
  );

  // Subtitle.
  doc.setFont("Inter", "normal");
  doc.setFontSize(9);
  doc.setTextColor(105, 115, 108);
  doc.text(
    "THIS CERTIFICATE IS PROUDLY PRESENTED TO",
    contentX,
    84
  );

  // Participant name.
  doc.setFont("Inter", "bold");
  doc.setTextColor(7, 92, 60);
  fitText(doc, attendeeName, contentWidth, 23, 13);
  doc.text(attendeeName, contentX, 101);

  // Name underline.
  const nameWidth = Math.min(
    doc.getTextWidth(attendeeName),
    contentWidth
  );
  doc.setDrawColor(0, 150, 94);
  doc.setLineWidth(0.6);
  doc.line(
    contentX,
    106,
    contentX + nameWidth,
    106
  );

  // Description.
  doc.setFont("Inter", "normal");
  doc.setFontSize(9);
  doc.setTextColor(55, 65, 59);
  doc.text(
    "IN RECOGNITION OF THEIR ACTIVE PARTICIPATION IN",
    contentX,
    119
  );

  // Event title.
  doc.setFont("Inter", "bold");
  doc.setTextColor(0, 115, 75);
  let eventFont = 14;
  fitText(doc, eventTitle, contentWidth, eventFont, 9);
  eventFont = doc.getFontSize();
  doc.setFontSize(eventFont);

  const eventLines = doc.splitTextToSize(
    eventTitle,
    contentWidth
  );
  doc.text(eventLines, contentX, 130);

  // Organization and date description.
  const eventBottom = 130 + eventLines.length * 5;
  doc.setFont("Inter", "normal");
  doc.setFontSize(8);
  doc.setTextColor(85, 95, 88);

  const description =
    `Organized by FOSS CEPRN, College of Engineering Perumon, conducted on ${formattedDate}.`;
  const descriptionLines = doc.splitTextToSize(
    description,
    contentWidth
  );
  doc.text(
    descriptionLines,
    contentX,
    eventBottom + 5
  );

  // Appreciation text.
  doc.setFont("Inter", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(110, 120, 112);
  doc.text(
    "With appreciation for their enthusiasm, learning and contribution to the open-source community.",
    contentX,
    151,
    { maxWidth: contentWidth }
  );
}

// ============================================================================
// PDF SIGNATURES
// ============================================================================

async function drawPdfSignatures(
  doc: jsPDF,
  preparedSignatures: string[]
) {
  const centers = [105, 157, 209, 261];
  const imageY = 157;
  const imageH = 15;
  const lineY = 174;

  for (let i = 0; i < SIGNATURES.length; i++) {
    const signature = SIGNATURES[i];
    const center = centers[i];

    await addPdfImage(
      doc,
      preparedSignatures[i] || signature.src,
      center - 17,
      imageY,
      34,
      imageH
    );

    doc.setDrawColor(100, 120, 108);
    doc.setLineWidth(0.35);
    doc.line(center - 21, lineY, center + 21, lineY);

    doc.setFont("Inter", "bold");
    doc.setFontSize(6.5);
    doc.setTextColor(25, 40, 30);
    fitText(doc, signature.name, 45, 6.5, 5);
    doc.text(
      signature.name,
      center,
      179,
      { align: "center" }
    );

    doc.setFont("Inter", "normal");
    doc.setFontSize(5.5);
    doc.setTextColor(95, 105, 98);
    fitText(doc, signature.role, 45, 5.5, 4.5);
    doc.text(
      signature.role,
      center,
      184,
      { align: "center" }
    );
  }

  // Bottom divider.
  doc.setDrawColor(0, 150, 94);
  doc.setLineWidth(0.35);
  doc.line(88, 191, 280, 191);

  doc.setFont("Inter", "normal");
  doc.setFontSize(6);
  doc.setTextColor(110, 120, 112);
  doc.text(
    "FOSS CEPRN • College of Engineering Perumon",
    184,
    196,
    { align: "center" }
  );
}

// ============================================================================
// CANVAS BACKGROUND
// ============================================================================

function drawCanvasBackgroundDesign(ctx: CanvasRenderingContext2D) {
  ctx.strokeStyle = "#F1F7F3";
  ctx.lineWidth = 0.8;

  [65, 55, 45].forEach((radius) => {
    ctx.beginPath();
    ctx.arc(190, 105, radius, 0, Math.PI * 2);
    ctx.stroke();
  });

  ctx.fillStyle = "#E2F1E8";

  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 6; c++) {
      ctx.beginPath();
      ctx.arc(270 + c * 4, 180 + r * 4, 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ============================================================================
// CANVAS FRAME
// ============================================================================

function drawCanvasFrame(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  drawCanvasBackgroundDesign(ctx);

  // Outer border.
  ctx.strokeStyle = DARK_GREEN;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(7, 7, 283, 196);

  // Sidebar.
  ctx.fillStyle = "#F5FAF6";
  ctx.fillRect(8, 8, 65, 194);

  // Sidebar separator.
  ctx.strokeStyle = DARK_GREEN;
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(73, 13);
  ctx.lineTo(73, 197);
  ctx.stroke();

  // Top green accent.
  ctx.fillStyle = GREEN;
  ctx.fillRect(8, 8, 282, 2.5);

  // Left green accent.
  ctx.fillRect(8, 8, 3, 194);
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
  const centerX = 183;

  await document.fonts.ready;

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = DARK_GREEN;
  ctx.font = "bold 2.8px Inter";

  ctx.fillText(
    "FOSS CEPRN | COLLEGE OF ENGINEERING PERUMON",
    centerX,
    27
  );

  ctx.strokeStyle = BRIGHT_GREEN;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(110, 33);
  ctx.lineTo(260, 33);
  ctx.stroke();

  ctx.fillStyle = BRIGHT_GREEN;
  ctx.beginPath();
  ctx.arc(centerX, 33, 1, 0, Math.PI * 2);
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
  const centerX = 40;

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  // Date heading.
  ctx.fillStyle = DARK_GREEN;
  ctx.font = "bold 2.5px Inter";
  ctx.fillText("COMPLETION DATE", 18, 53);

  // Date value.
  ctx.fillStyle = BLACK;
  ctx.font = "2.8px Inter";
  const dateLines = canvasWrap(ctx, formattedDate, 48);
  dateLines.forEach((line, i) => {
    ctx.fillText(line, 18, 60 + i * 3.5);
  });

  // Certificate ID heading.
  ctx.fillStyle = DARK_GREEN;
  ctx.font = "bold 2.5px Inter";
  ctx.fillText("CERTIFICATE ID", 18, 82);

  // Certificate ID.
  ctx.fillStyle = BLACK;
  ctx.font = "bold 2.5px Inter";
  const idLines = canvasWrap(ctx, certId, 48);
  idLines.forEach((line, i) => {
    ctx.fillText(line, 18, 90 + i * 3.5);
  });

  // QR card.
  if (qrDataUrl) {
    const qr = await loadImage(qrDataUrl);
    const x = 19;
    const y = 104;
    const size = 42;

    ctx.fillStyle = WHITE;
    ctx.strokeStyle = GREEN;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.roundRect(x, y, size, size + 13, 2);
    ctx.fill();
    ctx.stroke();

    ctx.drawImage(qr, x + 6, y + 4, 30, 30);

    ctx.textAlign = "center";
    ctx.fillStyle = DARK_GREEN;
    ctx.font = "bold 2px Inter";
    ctx.fillText(
      "SCAN TO VERIFY",
      centerX,
      y + 38
    );
  }

  // Sidebar footer.
  ctx.textAlign = "center";
  ctx.fillStyle = DARK_GREEN;
  ctx.font = "bold 2.5px Inter";
  ctx.fillText("FOSS CEPRN", centerX, 183);

  ctx.fillStyle = GRAY;
  ctx.font = "2px Inter";
  ctx.fillText(
    "College of Engineering Perumon",
    centerX,
    188
  );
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
  const contentX = 91;
  const contentWidth = 178;

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  // Main heading.
  ctx.fillStyle = DARK_GREEN;
  ctx.font = "bold 8px Inter";
  ctx.fillText("CERTIFICATE OF", contentX, 57);

  ctx.fillStyle = GREEN;
  ctx.fillText("PARTICIPATION", contentX, 68);

  // Subtitle.
  ctx.fillStyle = GRAY;
  ctx.font = "3px Inter";
  ctx.fillText(
    "THIS CERTIFICATE IS PROUDLY PRESENTED TO",
    contentX,
    84
  );

  // Recipient.
  ctx.fillStyle = DARK_GREEN;
  canvasFitFont(
    ctx,
    attendeeName,
    contentWidth,
    7.5,
    4,
    "Inter",
    "bold"
  );
  ctx.fillText(attendeeName, contentX, 101);

  // Underline.
  const nameWidth = Math.min(
    ctx.measureText(attendeeName).width,
    contentWidth
  );
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(contentX, 106);
  ctx.lineTo(contentX + nameWidth, 106);
  ctx.stroke();

  // Description.
  ctx.fillStyle = DARK;
  ctx.font = "2.9px Inter";
  ctx.fillText(
    "IN RECOGNITION OF THEIR ACTIVE PARTICIPATION IN",
    contentX,
    119
  );

  // Event title.
  ctx.fillStyle = GREEN;
  let eventFont = 4.8;
  canvasFitFont(
    ctx,
    eventTitle,
    contentWidth,
    eventFont,
    3.2,
    "Inter",
    "bold"
  );

  const eventLines = canvasWrap(
    ctx,
    eventTitle,
    contentWidth
  );

  const eventY = 130;
  const eventLineHeight = 5;

  eventLines.forEach((line, i) => {
    ctx.fillText(
      line,
      contentX,
      eventY + i * eventLineHeight
    );
  });

  // Event description.
  ctx.fillStyle = DARK;
  ctx.font = "2.6px Inter";

  const description =
    `Organized by FOSS CEPRN, College of Engineering Perumon, conducted on ${formattedDate}.`;
  const descriptionLines = canvasWrap(
    ctx,
    description,
    contentWidth
  );

  const descriptionY =
    eventY + eventLines.length * eventLineHeight + 5;

  descriptionLines.forEach((line, i) => {
    ctx.fillText(
      line,
      contentX,
      descriptionY + i * 3.5
    );
  });

  // Appreciation.
  ctx.fillStyle = GRAY;
  ctx.font = "italic 2.5px Inter";
  ctx.fillText(
    "With appreciation for their enthusiasm, learning and contribution to the open-source community.",
    contentX,
    151
  );
}

// ============================================================================
// CANVAS SIGNATURES
// ============================================================================

async function drawCanvasSignatures(
  ctx: CanvasRenderingContext2D,
  preparedSignatures: string[]
) {
  const centers = [105, 157, 209, 261];
  const imageY = 157;
  const imageH = 15;
  const lineY = 174;

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  for (let i = 0; i < SIGNATURES.length; i++) {
    const signature = SIGNATURES[i];
    const center = centers[i];

    try {
      const img = await loadImage(
        preparedSignatures[i] || signature.src
      );
      drawCanvasImage(
        ctx,
        img,
        center - 17,
        imageY,
        34,
        imageH
      );
    } catch (error) {
      console.warn("Signature image failed:", error);
    }

    // Signature line.
    ctx.strokeStyle = "#64756A";
    ctx.lineWidth = 0.35;
    ctx.beginPath();
    ctx.moveTo(center - 21, lineY);
    ctx.lineTo(center + 21, lineY);
    ctx.stroke();

    // Name.
    ctx.fillStyle = BLACK;
    canvasFitFont(
      ctx,
      signature.name,
      45,
      2.3,
      1.7,
      "Inter",
      "bold"
    );
    ctx.fillText(signature.name, center, 179);

    // Designation.
    ctx.fillStyle = GRAY;
    canvasFitFont(
      ctx,
      signature.role,
      45,
      2,
      1.5,
      "Inter",
      "normal"
    );
    ctx.fillText(signature.role, center, 184);
  }

  // Footer.
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.moveTo(88, 191);
  ctx.lineTo(280, 191);
  ctx.stroke();

  ctx.fillStyle = GRAY;
  ctx.font = "2px Inter";
  ctx.fillText(
    "FOSS CEPRN • College of Engineering Perumon",
    184,
    196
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

  // Ensure Inter is loaded.
  await document.fonts.load("400 12px Inter");
  await document.fonts.load("700 12px Inter");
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
