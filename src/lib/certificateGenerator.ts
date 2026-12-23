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
import html2canvas from "html2canvas";
import QRCode from "qrcode";
import JSZip from "jszip";
import type { EventItem, EventRegistration } from "@/types";
import { syncCertificateToDrive } from "./driveSync";
import {
  CUSTOM_HTML_STARTER_TEMPLATE,
  DEFAULT_CERTIFICATE_THEME,
  extractPublicReleaseConfig,
  type CertificateTemplateId,
  type CertificateThemeConfig,
} from "./publicRelease";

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
  themeOverride?: Partial<CertificateThemeConfig> | null;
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
// PREMIUM GREEN CERTIFICATE DESIGN (MATCHING SVG GEOMETRIC EDITION)
// A4 LANDSCAPE — 297 x 210 mm
// ============================================================================

const PAGE_W = 297;
const PAGE_H = 210;
const SCALE = 10;

// SVG Reference ViewBox (1536 x 1024) -> A4 Landscape (297 x 210)
const SX = PAGE_W / 1536;
const SY = PAGE_H / 1024;
const SU = (SX + SY) / 2;
const sx = (v: number) => v * SX;
const sy = (v: number) => v * SY;
const su = (v: number) => v * SU;

const BORDER_BLACK = "#191919";
const BLACK = "#191919";
const DARK = "#2D3C34";
const SUBTEXT = "#4A5B52";
const GRAY = "#6A7A71";
const WHITE = "#FFFFFF";

interface ResolvedCertTheme {
  templateId: CertificateTemplateId;
  primaryColor: string;
  darkColor: string;
  accentColor: string;
  borderColor: string;
  paperBgColor: string;
  titleText: string;
  subtitleText: string;
  recognitionText: string;
  customHtmlTemplate: string;
  primaryRgb: [number, number, number];
  darkRgb: [number, number, number];
  accentRgb: [number, number, number];
  borderRgb: [number, number, number];
  paperRgb: [number, number, number];
  panelTexPrimaryRgb: [number, number, number];
  panelTexSecondaryRgb: [number, number, number];
  sidebarLabelRgb: [number, number, number];
  sidebarMutedRgb: [number, number, number];
  sidebarLabelHex: string;
  sidebarMutedHex: string;
}

function ensureDarkQrInk(rgb: [number, number, number], fallbackHex = "#0F172A"): string {
  const luminance = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  return luminance > 0.45 ? fallbackHex : rgbToHex(rgb);
}

function parseHexRgb(
  hex: string | undefined,
  fallback: [number, number, number]
): [number, number, number] {
  if (!hex || typeof hex !== "string") return fallback;
  const clean = hex.trim().replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function rgbToHex(rgb: [number, number, number]): string {
  return (
    "#" +
    rgb.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")
  );
}

function resolveCertTheme(
  override?: Partial<CertificateThemeConfig> | null
): ResolvedCertTheme {
  const merged = {
    ...DEFAULT_CERTIFICATE_THEME,
    ...(override || {}),
  };
  const primaryRgb = parseHexRgb(merged.primaryColor, [0, 104, 59]);
  const darkRgb = parseHexRgb(merged.darkColor, [0, 77, 48]);
  const accentRgb = parseHexRgb(merged.accentColor, [0, 153, 75]);
  const borderRgb = parseHexRgb(merged.borderColor, [0, 138, 70]);
  const paperRgb = parseHexRgb(merged.paperBgColor, [250, 251, 244]);

  const panelMid = mixRgb(primaryRgb, darkRgb, 0.35);
  const panelTexPrimaryRgb = mixRgb(panelMid, accentRgb, 0.16);
  const panelTexSecondaryRgb = mixRgb(panelMid, accentRgb, 0.13);
  const sidebarLabelRgb = mixRgb(accentRgb, [255, 255, 255], 0.65);
  const sidebarMutedRgb = mixRgb(accentRgb, [255, 255, 255], 0.78);

  const templateId: CertificateTemplateId =
    merged.templateId === "ribbon-modern" ||
    merged.templateId === "classic-navy-gold" ||
    merged.templateId === "emerald-heritage" ||
    merged.templateId === "custom-html"
      ? merged.templateId
      : "modern-sidebar";

  return {
    templateId,
    primaryColor: rgbToHex(primaryRgb),
    darkColor: rgbToHex(darkRgb),
    accentColor: rgbToHex(accentRgb),
    borderColor: rgbToHex(borderRgb),
    paperBgColor: rgbToHex(paperRgb),
    titleText: (merged.titleText || DEFAULT_CERTIFICATE_THEME.titleText || "CERTIFICATE OF PARTICIPATION").trim(),
    subtitleText: (merged.subtitleText || DEFAULT_CERTIFICATE_THEME.subtitleText || "THIS CERTIFICATE IS PROUDLY PRESENTED TO").trim(),
    recognitionText: (merged.recognitionText || DEFAULT_CERTIFICATE_THEME.recognitionText || "IN RECOGNITION OF THEIR ACTIVE PARTICIPATION IN").trim(),
    customHtmlTemplate: merged.customHtmlTemplate || "",
    primaryRgb,
    darkRgb,
    accentRgb,
    borderRgb,
    paperRgb,
    panelTexPrimaryRgb,
    panelTexSecondaryRgb,
    sidebarLabelRgb,
    sidebarMutedRgb,
    sidebarLabelHex: rgbToHex(sidebarLabelRgb),
    sidebarMutedHex: rgbToHex(sidebarMutedRgb),
  };
}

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

const transparentLogoCache = new Map<string, string>();

async function prepareTransparentLogo(src: string): Promise<string> {
  if (typeof document === "undefined") return src;
  const cached = transparentLogoCache.get(src);
  if (cached) return cached;

  try {
    const img = await loadImage(src);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return src;
    ctx.drawImage(img, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    // Key out solid white/near-white logo backgrounds while keeping original logo colors crisp
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const maxChannel = Math.max(r, g, b);
      const minChannel = Math.min(r, g, b);
      const saturation = maxChannel - minChannel;

      if (minChannel > 238 && saturation < 20) {
        data[i + 3] = 0;
      } else if (minChannel > 215 && saturation < 24) {
        const factor = Math.max(0, Math.min(1, (242 - minChannel) / 27));
        data[i + 3] = Math.round(data[i + 3] * factor);
      }
    }

    ctx.putImageData(imageData, 0, 0);
    const out = canvas.toDataURL("image/png");
    transparentLogoCache.set(src, out);
    return out;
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
    const img = await loadImage(src);

    const size = containSize(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      width,
      height
    );

    const finalX = x + (width - size.width) / 2;
    const finalY = y + (height - size.height) / 2;

    doc.addImage(
      src,
      "PNG",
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
// LAYOUT CONSTANTS (1536x1024 SVG REFERENCE -> 297x210mm A4 LANDSCAPE)
// ============================================================================

const SIDEBAR_X = 0;
const SIDEBAR_W = sx(320); // ~61.88mm
const SIDEBAR_RIGHT = SIDEBAR_W;
const SIDEBAR_CENTER_X = SIDEBAR_W / 2; // ~30.94mm

const MAIN_LEFT = 98;
const MAIN_RIGHT = 266;
const MAIN_CONTENT_W = MAIN_RIGHT - MAIN_LEFT; // 168mm
const MAIN_CENTER_X = 182; // Optically centered between left green panel (61.9) and right double border (293.1)

// ============================================================================
// PDF GEOMETRIC DRAWING HELPERS
// ============================================================================

function drawPdfPolyline(doc: jsPDF, pts: [number, number][]) {
  const deltas: [number, number][] = [];
  for (let i = 1; i < pts.length; i++) {
    deltas.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]);
  }
  doc.lines(deltas, pts[0][0], pts[0][1], [1, 1], "S", false);
}

function drawPdfDiamond(
  doc: jsPDF,
  cx: number,
  cy: number,
  r: number,
  style: "F" | "S" | "FD"
) {
  doc.lines(
    [
      [r, r],
      [-r, r],
      [-r, -r],
    ],
    cx,
    cy - r,
    [1, 1],
    style,
    true
  );
}

function drawPdfLogoBlock(
  doc: jsPDF,
  x: number,
  y: number,
  scaleFactor: number,
  isBlack: boolean,
  theme: ResolvedCertTheme
) {
  const w = su(60) * scaleFactor;
  const h = su(55) * scaleFactor;
  const rx = su(11) * scaleFactor;

  if (isBlack) {
    doc.setFillColor(25, 25, 25); // #191919
  } else {
    doc.setFillColor(...theme.accentRgb);
  }
  doc.roundedRect(x, y, w, h, rx, rx, "F");

  doc.setFillColor(...theme.paperRgb);
  doc.circle(
    x + su(29) * scaleFactor,
    y + su(20) * scaleFactor,
    su(7) * scaleFactor,
    "F"
  );
}

function drawPdfLogoDiamond(
  doc: jsPDF,
  cx: number,
  cy: number,
  scaleFactor: number,
  theme: ResolvedCertTheme
) {
  doc.setFillColor(...theme.paperRgb);
  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(su(7) * scaleFactor);
  doc.setLineJoin("miter");
  drawPdfDiamond(doc, cx, cy, su(26) * scaleFactor, "FD");
}

// ============================================================================
// PDF BACKGROUND & FRAME
// ============================================================================

function drawPdfBackgroundDesign(doc: jsPDF, theme: ResolvedCertTheme) {
  // Subtle geometric chevron textures inside the dark left panel
  doc.setDrawColor(...theme.panelTexPrimaryRgb);
  doc.setLineWidth(su(13));
  doc.setLineCap("butt");
  doc.setLineJoin("miter");

  drawPdfPolyline(doc, [
    [0, sy(190)],
    [sx(70), sy(190)],
    [sx(115), sy(235)],
    [sx(70), sy(280)],
    [0, sy(280)],
  ]);
  drawPdfPolyline(doc, [
    [0, sy(325)],
    [sx(70), sy(325)],
    [sx(115), sy(370)],
    [sx(70), sy(415)],
    [0, sy(415)],
  ]);
  drawPdfPolyline(doc, [
    [0, sy(255)],
    [sx(70), sy(255)],
    [sx(110), sy(295)],
    [sx(70), sy(335)],
    [0, sy(335)],
  ]);

  // Central diamond texture on left panel
  doc.setDrawColor(...theme.panelTexSecondaryRgb);
  doc.setLineWidth(su(12));
  drawPdfPolyline(doc, [
    [sx(55), sy(267)],
    [sx(110), sy(322)],
    [sx(55), sy(377)],
    [0, sy(322)],
  ]);
}

function drawPdfFrame(doc: jsPDF, theme: ResolvedCertTheme) {
  // 1. Main warm paper background
  doc.setFillColor(...theme.paperRgb);
  doc.rect(0, 0, PAGE_W, PAGE_H, "F");

  // 2. Left deep panel gradient (primary -> dark)
  const strips = 24;
  const stripW = SIDEBAR_W / strips;
  for (let i = 0; i < strips; i++) {
    const t = i / (strips - 1);
    const [r, g, b] = mixRgb(theme.primaryRgb, theme.darkRgb, t);
    doc.setFillColor(r, g, b);
    doc.rect(i * stripW, 0, stripW + 0.15, PAGE_H, "F");
  }

  // Left panel geometric texture
  drawPdfBackgroundDesign(doc, theme);

  // Vertical crisp separation line (x = 320 -> SIDEBAR_RIGHT)
  doc.setDrawColor(235, 245, 240);
  doc.setLineWidth(su(3));
  doc.line(SIDEBAR_RIGHT, 0, SIDEBAR_RIGHT, PAGE_H);

  // 3. Main Double Borders (Theme Border Color + Black #191919)
  doc.setLineJoin("miter");
  doc.setLineCap("butt");

  // Top Colored & Black
  doc.setDrawColor(...theme.borderRgb);
  doc.setLineWidth(su(3));
  drawPdfPolyline(doc, [
    [sx(349), sy(37)],
    [sx(1343), sy(37)],
    [sx(1384), sy(77)],
    [sx(1416), sy(77)],
  ]);

  doc.setDrawColor(25, 25, 25);
  doc.setLineWidth(su(2));
  drawPdfPolyline(doc, [
    [sx(349), sy(49)],
    [sx(1338), sy(49)],
    [sx(1377), sy(87)],
    [sx(1416), sy(87)],
  ]);

  // Right Colored & Black
  doc.setDrawColor(...theme.borderRgb);
  doc.setLineWidth(su(3));
  drawPdfPolyline(doc, [
    [sx(1497), sy(146)],
    [sx(1516), sy(165)],
    [sx(1516), sy(925)],
    [sx(1472), sy(969)],
    [sx(545), sy(969)],
  ]);

  doc.setDrawColor(25, 25, 25);
  doc.setLineWidth(su(2));
  drawPdfPolyline(doc, [
    [sx(1509), sy(148)],
    [sx(1524), sy(164)],
    [sx(1524), sy(931)],
    [sx(1478), sy(977)],
    [sx(545), sy(977)],
  ]);

  // Bottom Left Step Colored & Black
  doc.setDrawColor(...theme.borderRgb);
  doc.setLineWidth(su(3));
  drawPdfPolyline(doc, [
    [sx(349), sy(980)],
    [sx(523), sy(980)],
    [sx(545), sy(969)],
  ]);

  doc.setDrawColor(25, 25, 25);
  doc.setLineWidth(su(2));
  drawPdfPolyline(doc, [
    [sx(349), sy(990)],
    [sx(520), sy(990)],
    [sx(545), sy(977)],
  ]);

  // 4. Top-Right Geometric Decoration (translate(1386, 9))
  drawPdfLogoBlock(doc, sx(1386), sy(9), 1, false, theme);
  drawPdfLogoBlock(doc, sx(1386 + 71), sy(9), 1, true, theme);
  drawPdfLogoBlock(doc, sx(1386 + 75), sy(9 + 77), 1, true, theme);
  drawPdfLogoDiamond(doc, sx(1386 + 60), sy(9 + 60), 1, theme);

  // 5. Right-Side Decorative Elements (x = 1509)
  doc.setFillColor(...theme.accentRgb);
  drawPdfDiamond(doc, sx(1509), sy(359), su(13), "F");

  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(su(6));
  drawPdfDiamond(doc, sx(1509), sy(407), su(17), "S");

  doc.setFillColor(25, 25, 25);
  drawPdfDiamond(doc, sx(1509), sy(454), su(22 / Math.SQRT2), "F");

  // 6. Bottom-Left Geometric Logo (translate(350, 825) scale(0.65))
  const blX = sx(350);
  const blY = sy(825);
  const blS = 0.65;
  drawPdfLogoBlock(doc, blX, blY, blS, false, theme);
  drawPdfLogoBlock(doc, blX + sx(72 * blS), blY + sy(24 * blS), blS, false, theme);
  drawPdfLogoDiamond(doc, blX + sx(66 * blS), blY + sy(65 * blS), blS, theme);
  drawPdfLogoBlock(doc, blX, blY + sy(98 * blS), blS, true, theme);
  drawPdfLogoBlock(doc, blX + sx(89 * blS), blY + sy(102 * blS), blS, true, theme);

  // 7. Bottom-Right Branding Details
  doc.setFillColor(...theme.primaryRgb);
  doc.roundedRect(sx(1388), sy(944), su(19), su(19), su(3), su(3), "F");
  doc.roundedRect(sx(1417), sy(944), su(19), su(19), su(3), su(3), "F");
}

// ============================================================================
// PDF HEADER
// ============================================================================

async function drawPdfHeader(
  doc: jsPDF,
  theme: ResolvedCertTheme,
  crestLogoSrc: string,
  fossLogoSrc: string
) {
  // Dual logos centered side-by-side (transparent backgrounds)
  const crestW = 27;
  const fossW = 42;
  const logoH = 21;
  const logoGap = 7;
  const totalLogosW = crestW + logoGap + fossW;
  const startX = MAIN_CENTER_X - totalLogosW / 2;

  await addPdfImage(doc, crestLogoSrc, startX, 13, crestW, logoH);
  await addPdfImage(doc, fossLogoSrc, startX + crestW + logoGap, 13, fossW, logoH);

  // Organization label
  doc.setFont("InterBlack", "normal");
  doc.setFontSize(9.0);
  doc.setTextColor(...theme.primaryRgb);
  doc.text(
    "FOSS CEPRN | COLLEGE OF ENGINEERING PERUMON",
    MAIN_CENTER_X,
    39.5,
    { align: "center" }
  );

  // Header divider line with center circle dot
  doc.setDrawColor(...theme.borderRgb);
  doc.setLineWidth(0.55);
  doc.line(MAIN_LEFT, 44, MAIN_RIGHT, 44);

  doc.setFillColor(...theme.accentRgb);
  doc.circle(MAIN_CENTER_X, 44, 1.3, "F");
}

// ============================================================================
// PDF SIDEBAR
// ============================================================================

function drawPdfSidebar(
  doc: jsPDF,
  formattedDate: string,
  certId: string,
  qrDataUrl: string,
  theme: ResolvedCertTheme
) {
  const textX = SIDEBAR_X + 7.2;
  const textW = SIDEBAR_W - 14.4;

  // Completion Date
  doc.setFont("Inter", "bold");
  doc.setFontSize(8.4);
  doc.setTextColor(...theme.sidebarLabelRgb);
  doc.text("COMPLETION DATE", textX, 30);

  doc.setFont("Inter", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  const dateLines = doc.splitTextToSize(formattedDate, textW);
  doc.text(dateLines, textX, 36.5, { lineHeightFactor: 1.35 });

  // Certificate ID
  doc.setFont("Inter", "bold");
  doc.setFontSize(8.4);
  doc.setTextColor(...theme.sidebarLabelRgb);
  doc.text("CERTIFICATE ID", textX, 53);

  doc.setFont("Inter", "bold");
  doc.setFontSize(8.3);
  doc.setTextColor(255, 255, 255);
  const idLines = doc.splitTextToSize(certId, textW);
  doc.text(idLines, textX, 59.5, { lineHeightFactor: 1.35 });

  // QR Card directly below Certificate ID (in reserved area)
  if (qrDataUrl) {
    const cardW = 42;
    const cardH = 47;
    const cardX = SIDEBAR_CENTER_X - cardW / 2;
    const cardY = 80;
    const qrSize = 32;

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...theme.accentRgb);
    doc.setLineWidth(0.55);
    doc.roundedRect(cardX, cardY, cardW, cardH, 3.0, 3.0, "FD");

    doc.addImage(
      qrDataUrl,
      "PNG",
      SIDEBAR_CENTER_X - qrSize / 2,
      cardY + 3.8,
      qrSize,
      qrSize
    );

    doc.setFont("Inter", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(...theme.primaryRgb);
    doc.text("SCAN TO VERIFY", SIDEBAR_CENTER_X, cardY + 42.2, { align: "center" });
  }

  // Sidebar footer
  doc.setFont("Inter", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(255, 255, 255);
  doc.text("FOSS CEPRN", SIDEBAR_CENTER_X, 186, { align: "center" });

  doc.setFont("Inter", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(...theme.sidebarMutedRgb);
  doc.text("College of Engineering Perumon", SIDEBAR_CENTER_X, 191.5, { align: "center" });
}

// ============================================================================
// PDF MAIN CONTENT
// ============================================================================

function drawPdfMainContent(
  doc: jsPDF,
  attendeeName: string,
  eventTitle: string,
  formattedDate: string,
  theme: ResolvedCertTheme
) {
  // Single-line heavy black title
  doc.setFont("InterBlack", "normal");
  doc.setTextColor(...theme.primaryRgb);
  fitText(doc, theme.titleText, MAIN_CONTENT_W, 26.5, 16);
  doc.text(theme.titleText, MAIN_CENTER_X, 59.5, { align: "center" });

  // Subtitle
  doc.setFont("Inter", "bold");
  doc.setFontSize(9.8);
  doc.setTextColor(106, 122, 113);
  doc.text(theme.subtitleText, MAIN_CENTER_X, 70, { align: "center" });

  // Participant name (900 Black weight)
  doc.setFont("InterBlack", "normal");
  doc.setTextColor(...theme.darkRgb);
  fitText(doc, attendeeName, MAIN_CONTENT_W, 27, 15);
  doc.text(attendeeName, MAIN_CENTER_X, 85.5, { align: "center" });

  // Name underline (fixed centered bar)
  const lineHalf = 34;
  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(0.85);
  doc.line(MAIN_CENTER_X - lineHalf, 90.5, MAIN_CENTER_X + lineHalf, 90.5);

  // Description
  doc.setFont("Inter", "bold");
  doc.setFontSize(11.2);
  doc.setTextColor(45, 60, 52);
  doc.text(theme.recognitionText, MAIN_CENTER_X, 100.5, { align: "center" });

  // Event title (900 Black weight)
  doc.setFont("InterBlack", "normal");
  doc.setTextColor(...theme.primaryRgb);
  fitText(doc, eventTitle, MAIN_CONTENT_W, 18.8, 12);
  const eventLines = doc.splitTextToSize(eventTitle, MAIN_CONTENT_W);
  doc.text(eventLines, MAIN_CENTER_X, 111, { align: "center", lineHeightFactor: 1.25 });

  // Organization and date sentence
  const eventBottom = 111 + eventLines.length * 7.0;
  doc.setFont("Inter", "bold");
  doc.setFontSize(10.0);
  doc.setTextColor(74, 91, 82);
  const description = `Organized by FOSS CEPRN, College of Engineering Perumon, conducted on ${formattedDate}.`;
  const descriptionLines = doc.splitTextToSize(description, 166);
  const orgY = Math.min(127.5, eventBottom + 2.5);
  doc.text(descriptionLines, MAIN_CENTER_X, orgY, { align: "center", lineHeightFactor: 1.35 });

  // Appreciation text
  const orgBottom = orgY + descriptionLines.length * 5;
  doc.setFont("Inter", "normal");
  doc.setFontSize(9.4);
  doc.setTextColor(106, 122, 113);
  const appLines = doc.splitTextToSize(
    "With appreciation for their enthusiasm, learning and contribution to the open-source community.",
    164
  );
  doc.text(appLines, MAIN_CENTER_X, Math.min(138.5, orgBottom + 3.2), {
    align: "center",
    lineHeightFactor: 1.35,
  });
}

// ============================================================================
// PDF SIGNATURES
// ============================================================================

async function drawPdfSignatures(
  doc: jsPDF,
  preparedSignatures: string[],
  theme: ResolvedCertTheme
) {
  const centers = [110.5, 158.0, 205.5, 253.0];
  const imageY = 149.5;
  const imageH = 12.7;
  const lineY = 163.5;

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

    doc.setDrawColor(122, 138, 128);
    doc.setLineWidth(0.28);
    doc.line(center - 19.5, lineY, center + 19.5, lineY);

    doc.setFont("Inter", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(25, 25, 25);
    fitText(doc, signature.name, 39, 7.8, 5.4);
    doc.text(signature.name, center, 168.5, { align: "center" });

    doc.setFont("Inter", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(106, 122, 113);
    fitText(doc, signature.role, 39, 6.5, 4.8);
    doc.text(signature.role, center, 173.0, { align: "center" });
  }

  // Footer divider & text
  doc.setDrawColor(...theme.borderRgb);
  doc.setLineWidth(0.5);
  doc.line(MAIN_LEFT, 181.5, MAIN_RIGHT, 181.5);

  doc.setFont("Inter", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(106, 122, 113);
  doc.text("FOSS CEPRN • College of Engineering Perumon", MAIN_CENTER_X, 187.5, {
    align: "center",
  });
}

// ============================================================================
// CANVAS GEOMETRIC DRAWING HELPERS
// ============================================================================

function drawCanvasPolyline(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][]
) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.stroke();
}

function drawCanvasDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  fillStyle?: string,
  strokeStyle?: string,
  lineWidth?: number
) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();

  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle && lineWidth) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawCanvasLogoBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scaleFactor: number,
  isBlack: boolean,
  theme: ResolvedCertTheme
) {
  const w = su(60) * scaleFactor;
  const h = su(55) * scaleFactor;
  const rx = su(11) * scaleFactor;

  ctx.fillStyle = isBlack ? BORDER_BLACK : theme.accentColor;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rx);
  ctx.fill();

  ctx.fillStyle = theme.paperBgColor;
  ctx.beginPath();
  ctx.arc(
    x + su(29) * scaleFactor,
    y + su(20) * scaleFactor,
    su(7) * scaleFactor,
    0,
    Math.PI * 2
  );
  ctx.fill();
}

function drawCanvasLogoDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scaleFactor: number,
  theme: ResolvedCertTheme
) {
  drawCanvasDiamond(
    ctx,
    cx,
    cy,
    su(26) * scaleFactor,
    theme.paperBgColor,
    theme.accentColor,
    su(7) * scaleFactor
  );
}

// ============================================================================
// CANVAS BACKGROUND & FRAME
// ============================================================================

function drawCanvasBackgroundDesign(
  ctx: CanvasRenderingContext2D,
  theme: ResolvedCertTheme
) {
  ctx.save();
  ctx.strokeStyle = theme.accentColor;
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = su(13);
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";

  drawCanvasPolyline(ctx, [
    [0, sy(190)],
    [sx(70), sy(190)],
    [sx(115), sy(235)],
    [sx(70), sy(280)],
    [0, sy(280)],
  ]);
  drawCanvasPolyline(ctx, [
    [0, sy(325)],
    [sx(70), sy(325)],
    [sx(115), sy(370)],
    [sx(70), sy(415)],
    [0, sy(415)],
  ]);
  drawCanvasPolyline(ctx, [
    [0, sy(255)],
    [sx(70), sy(255)],
    [sx(110), sy(295)],
    [sx(70), sy(335)],
    [0, sy(335)],
  ]);

  ctx.globalAlpha = 0.13;
  ctx.lineWidth = su(12);
  drawCanvasPolyline(ctx, [
    [sx(55), sy(267)],
    [sx(110), sy(322)],
    [sx(55), sy(377)],
    [0, sy(322)],
  ]);
  ctx.restore();
}

function drawCanvasFrame(
  ctx: CanvasRenderingContext2D,
  theme: ResolvedCertTheme
) {
  // 1. Main warm paper background
  ctx.fillStyle = theme.paperBgColor;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // 2. Left gradient panel (primary -> dark)
  const panelGrad = ctx.createLinearGradient(0, 0, SIDEBAR_W, 0);
  panelGrad.addColorStop(0, theme.primaryColor);
  panelGrad.addColorStop(1, theme.darkColor);
  ctx.fillStyle = panelGrad;
  ctx.fillRect(0, 0, SIDEBAR_W, PAGE_H);

  drawCanvasBackgroundDesign(ctx, theme);

  // Vertical crisp separation line
  ctx.save();
  ctx.strokeStyle = WHITE;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = su(3);
  ctx.beginPath();
  ctx.moveTo(SIDEBAR_RIGHT, 0);
  ctx.lineTo(SIDEBAR_RIGHT, PAGE_H);
  ctx.stroke();
  ctx.restore();

  // 3. Double borders
  ctx.lineJoin = "miter";
  ctx.lineCap = "butt";

  ctx.strokeStyle = theme.borderColor;
  ctx.lineWidth = su(3);
  drawCanvasPolyline(ctx, [
    [sx(349), sy(37)],
    [sx(1343), sy(37)],
    [sx(1384), sy(77)],
    [sx(1416), sy(77)],
  ]);

  ctx.strokeStyle = BORDER_BLACK;
  ctx.lineWidth = su(2);
  drawCanvasPolyline(ctx, [
    [sx(349), sy(49)],
    [sx(1338), sy(49)],
    [sx(1377), sy(87)],
    [sx(1416), sy(87)],
  ]);

  ctx.strokeStyle = theme.borderColor;
  ctx.lineWidth = su(3);
  drawCanvasPolyline(ctx, [
    [sx(1497), sy(146)],
    [sx(1516), sy(165)],
    [sx(1516), sy(925)],
    [sx(1472), sy(969)],
    [sx(545), sy(969)],
  ]);

  ctx.strokeStyle = BORDER_BLACK;
  ctx.lineWidth = su(2);
  drawCanvasPolyline(ctx, [
    [sx(1509), sy(148)],
    [sx(1524), sy(164)],
    [sx(1524), sy(931)],
    [sx(1478), sy(977)],
    [sx(545), sy(977)],
  ]);

  ctx.strokeStyle = theme.borderColor;
  ctx.lineWidth = su(3);
  drawCanvasPolyline(ctx, [
    [sx(349), sy(980)],
    [sx(523), sy(980)],
    [sx(545), sy(969)],
  ]);

  ctx.strokeStyle = BORDER_BLACK;
  ctx.lineWidth = su(2);
  drawCanvasPolyline(ctx, [
    [sx(349), sy(990)],
    [sx(520), sy(990)],
    [sx(545), sy(977)],
  ]);

  // 4. Top-Right Geometric Decoration
  drawCanvasLogoBlock(ctx, sx(1386), sy(9), 1, false, theme);
  drawCanvasLogoBlock(ctx, sx(1386 + 71), sy(9), 1, true, theme);
  drawCanvasLogoBlock(ctx, sx(1386 + 75), sy(9 + 77), 1, true, theme);
  drawCanvasLogoDiamond(ctx, sx(1386 + 60), sy(9 + 60), 1, theme);

  // 5. Right-Side Decorative Elements
  drawCanvasDiamond(ctx, sx(1509), sy(359), su(13), theme.accentColor);
  drawCanvasDiamond(ctx, sx(1509), sy(407), su(17), undefined, theme.accentColor, su(6));

  ctx.save();
  ctx.translate(sx(1509), sy(454));
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = BORDER_BLACK;
  const sqSide = su(22);
  ctx.beginPath();
  ctx.roundRect(-sqSide / 2, -sqSide / 2, sqSide, sqSide, su(3));
  ctx.fill();
  ctx.restore();

  // 6. Bottom-Left Geometric Logo
  const blX = sx(350);
  const blY = sy(825);
  const blS = 0.65;
  drawCanvasLogoBlock(ctx, blX, blY, blS, false, theme);
  drawCanvasLogoBlock(ctx, blX + sx(72 * blS), blY + sy(24 * blS), blS, false, theme);
  drawCanvasLogoDiamond(ctx, blX + sx(66 * blS), blY + sy(65 * blS), blS, theme);
  drawCanvasLogoBlock(ctx, blX, blY + sy(98 * blS), blS, true, theme);
  drawCanvasLogoBlock(ctx, blX + sx(89 * blS), blY + sy(102 * blS), blS, true, theme);

  // 7. Bottom-Right Branding Details
  ctx.fillStyle = theme.primaryColor;
  ctx.beginPath();
  ctx.roundRect(sx(1388), sy(944), su(19), su(19), su(3));
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(sx(1417), sy(944), su(19), su(19), su(3));
  ctx.fill();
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

async function drawCanvasHeader(
  ctx: CanvasRenderingContext2D,
  theme: ResolvedCertTheme,
  crestLogoSrc: string,
  fossLogoSrc: string
) {
  await document.fonts.ready;

  const crest = await loadImage(crestLogoSrc);
  const foss = await loadImage(fossLogoSrc);

  const crestW = 27;
  const fossW = 42;
  const logoH = 21;
  const logoGap = 7;
  const totalLogosW = crestW + logoGap + fossW;
  const startX = MAIN_CENTER_X - totalLogosW / 2;

  drawCanvasImage(ctx, crest, startX, 13, crestW, logoH);
  drawCanvasImage(ctx, foss, startX + crestW + logoGap, 13, fossW, logoH);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = theme.primaryColor;
  ctx.font = "900 3.18px Inter";

  ctx.fillText(
    "FOSS CEPRN | COLLEGE OF ENGINEERING PERUMON",
    MAIN_CENTER_X,
    39.5
  );

  ctx.strokeStyle = theme.borderColor;
  ctx.lineWidth = 0.55;
  ctx.beginPath();
  ctx.moveTo(MAIN_LEFT, 44);
  ctx.lineTo(MAIN_RIGHT, 44);
  ctx.stroke();

  ctx.fillStyle = theme.accentColor;
  ctx.beginPath();
  ctx.arc(MAIN_CENTER_X, 44, 1.3, 0, Math.PI * 2);
  ctx.fill();
}

// ============================================================================
// CANVAS SIDEBAR
// ============================================================================

async function drawCanvasSidebar(
  ctx: CanvasRenderingContext2D,
  formattedDate: string,
  certId: string,
  qrDataUrl: string,
  theme: ResolvedCertTheme
) {
  const textX = SIDEBAR_X + 7.2;
  const textW = SIDEBAR_W - 14.4;

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  // Date heading.
  ctx.fillStyle = theme.sidebarLabelHex;
  ctx.font = "bold 2.95px Inter";
  ctx.fillText("COMPLETION DATE", textX, 30);

  // Date value.
  ctx.fillStyle = WHITE;
  ctx.font = "3.35px Inter";
  const dateLines = canvasWrap(ctx, formattedDate, textW);
  dateLines.forEach((line, i) => {
    ctx.fillText(line, textX, 36.5 + i * 4.2);
  });

  // Certificate ID heading.
  ctx.fillStyle = theme.sidebarLabelHex;
  ctx.font = "bold 2.95px Inter";
  ctx.fillText("CERTIFICATE ID", textX, 53);

  // Certificate ID.
  ctx.fillStyle = WHITE;
  ctx.font = "bold 2.92px Inter";
  const idLines = canvasWrap(ctx, certId, textW);
  idLines.forEach((line, i) => {
    ctx.fillText(line, textX, 59.5 + i * 4.0);
  });

  // QR card.
  if (qrDataUrl) {
    const qr = await loadImage(qrDataUrl);
    const cardW = 42;
    const cardH = 47;
    const cardX = SIDEBAR_CENTER_X - cardW / 2;
    const cardY = 80;
    const qrSize = 32;

    ctx.fillStyle = WHITE;
    ctx.strokeStyle = theme.accentColor;
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 3.0);
    ctx.fill();
    ctx.stroke();

    ctx.drawImage(qr, SIDEBAR_CENTER_X - qrSize / 2, cardY + 3.8, qrSize, qrSize);

    ctx.textAlign = "center";
    ctx.fillStyle = theme.primaryColor;
    ctx.font = "bold 2.75px Inter";
    ctx.fillText("SCAN TO VERIFY", SIDEBAR_CENTER_X, cardY + 42.2);
  }

  // Sidebar footer.
  ctx.textAlign = "center";
  ctx.fillStyle = WHITE;
  ctx.font = "bold 3.1px Inter";
  ctx.fillText("FOSS CEPRN", SIDEBAR_CENTER_X, 186);

  ctx.fillStyle = theme.sidebarMutedHex;
  ctx.font = "2.54px Inter";
  ctx.fillText("College of Engineering Perumon", SIDEBAR_CENTER_X, 191.5);
}

// ============================================================================
// CANVAS MAIN CONTENT
// ============================================================================

function drawCanvasMainContent(
  ctx: CanvasRenderingContext2D,
  attendeeName: string,
  eventTitle: string,
  formattedDate: string,
  theme: ResolvedCertTheme
) {
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Main heading (single centered line, 900 Black weight).
  ctx.fillStyle = theme.primaryColor;
  canvasFitFont(
    ctx,
    theme.titleText,
    MAIN_CONTENT_W,
    9.35,
    5.6,
    "Inter",
    "900"
  );
  ctx.fillText(theme.titleText, MAIN_CENTER_X, 59.5);

  // Subtitle.
  ctx.fillStyle = GRAY;
  ctx.font = "bold 3.45px Inter";
  ctx.fillText(theme.subtitleText, MAIN_CENTER_X, 70);

  // Recipient (900 Black weight).
  ctx.fillStyle = theme.darkColor;
  canvasFitFont(
    ctx,
    attendeeName,
    MAIN_CONTENT_W,
    9.5,
    5.3,
    "Inter",
    "900"
  );
  ctx.fillText(attendeeName, MAIN_CENTER_X, 85.5);

  // Centered name underline.
  const lineHalf = 34;
  ctx.strokeStyle = theme.accentColor;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(MAIN_CENTER_X - lineHalf, 90.5);
  ctx.lineTo(MAIN_CENTER_X + lineHalf, 90.5);
  ctx.stroke();

  // Description.
  ctx.fillStyle = DARK;
  ctx.font = "bold 3.95px Inter";
  ctx.fillText(
    theme.recognitionText,
    MAIN_CENTER_X,
    100.5
  );

  // Event title (900 Black weight).
  ctx.fillStyle = theme.primaryColor;
  canvasFitFont(
    ctx,
    eventTitle,
    MAIN_CONTENT_W,
    6.6,
    4.2,
    "Inter",
    "900"
  );
  const eventLines = canvasWrap(ctx, eventTitle, MAIN_CONTENT_W);
  const eventY = 111;
  const eventLineHeight = 7.0;
  eventLines.forEach((line, i) => {
    ctx.fillText(line, MAIN_CENTER_X, eventY + i * eventLineHeight);
  });

  // Organization sentence.
  const eventBottom = eventY + eventLines.length * eventLineHeight;
  ctx.fillStyle = SUBTEXT;
  ctx.font = "bold 3.5px Inter";
  const description = `Organized by FOSS CEPRN, College of Engineering Perumon, conducted on ${formattedDate}.`;
  const descriptionLines = canvasWrap(ctx, description, 166);
  const orgY = Math.min(127.5, eventBottom + 2.5);
  descriptionLines.forEach((line, i) => {
    ctx.fillText(line, MAIN_CENTER_X, orgY + i * 5);
  });

  // Appreciation.
  const orgBottom = orgY + descriptionLines.length * 5;
  ctx.fillStyle = GRAY;
  ctx.font = "3.3px Inter";
  const appLines = canvasWrap(
    ctx,
    "With appreciation for their enthusiasm, learning and contribution to the open-source community.",
    164
  );
  const appY = Math.min(138.5, orgBottom + 3.2);
  appLines.forEach((line, i) => {
    ctx.fillText(line, MAIN_CENTER_X, appY + i * 4.6);
  });
}

// ============================================================================
// CANVAS SIGNATURES
// ============================================================================

async function drawCanvasSignatures(
  ctx: CanvasRenderingContext2D,
  preparedSignatures: string[],
  theme: ResolvedCertTheme
) {
  const centers = [110.5, 158.0, 205.5, 253.0];
  const imageY = 149.5;
  const imageH = 12.7;
  const lineY = 163.5;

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
    ctx.strokeStyle = "#7A8A80";
    ctx.lineWidth = 0.28;
    ctx.beginPath();
    ctx.moveTo(center - 19.5, lineY);
    ctx.lineTo(center + 19.5, lineY);
    ctx.stroke();

    // Name.
    ctx.fillStyle = BLACK;
    canvasFitFont(ctx, signature.name, 39, 2.75, 1.9, "Inter", "bold");
    ctx.fillText(signature.name, center, 168.5);

    // Role.
    ctx.fillStyle = GRAY;
    canvasFitFont(ctx, signature.role, 39, 2.3, 1.7, "Inter", "normal");
    ctx.fillText(signature.role, center, 173.0);
  }

  // Footer.
  ctx.strokeStyle = theme.borderColor;
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(MAIN_LEFT, 181.5);
  ctx.lineTo(MAIN_RIGHT, 181.5);
  ctx.stroke();

  ctx.fillStyle = GRAY;
  ctx.font = "2.54px Inter";
  ctx.fillText(
    "FOSS CEPRN • College of Engineering Perumon",
    MAIN_CENTER_X,
    187.5
  );
}

// ============================================================================
// EXTRA TEMPLATES (2, 3, 4) — SHARED HELPERS, PDF & CANVAS RENDERERS
// ============================================================================

function splitCertificateHeading(titleText: string): {
  mainWord: string;
  subLine: string;
} {
  const clean = (titleText || "CERTIFICATE OF PARTICIPATION").trim();
  const match = clean.match(/^CERTIFICATE\s+(OF\s+.+)$/i);
  if (match) {
    const rest = match[1].trim();
    const pretty = rest
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
    return { mainWord: "CERTIFICATE", subLine: pretty.replace(/^Of\s+/, "of ") };
  }
  return { mainWord: clean, subLine: "" };
}

function drawPdfPolygon(
  doc: jsPDF,
  pts: [number, number][],
  fillRgb?: [number, number, number] | null,
  strokeRgb?: [number, number, number] | null,
  lineWidth = 0.4
) {
  if (pts.length < 3) return;
  const deltas: [number, number][] = [];
  for (let i = 1; i < pts.length; i++) {
    deltas.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]);
  }
  const style =
    fillRgb && strokeRgb ? "FD" : fillRgb ? "F" : strokeRgb ? "S" : "S";
  if (fillRgb) doc.setFillColor(...fillRgb);
  if (strokeRgb) {
    doc.setDrawColor(...strokeRgb);
    doc.setLineWidth(lineWidth);
  }
  doc.lines(deltas, pts[0][0], pts[0][1], [1, 1], style, true);
}

function drawCanvasPolygonPath(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  fillStyle?: string | CanvasGradient,
  strokeStyle?: string | CanvasGradient,
  lineWidth = 0.4
) {
  if (pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawPdfCompactQrFooter(
  doc: jsPDF,
  certId: string,
  formattedDate: string,
  qrDataUrl: string,
  theme: ResolvedCertTheme,
  centerX: number,
  y: number
) {
  const pillW = 124;
  const pillH = 26.5;
  const startX = centerX - pillW / 2;

  // White card with high-contrast accent border
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(0.65);
  doc.roundedRect(startX, y, pillW, pillH, 2.6, 2.6, "FD");

  // Subtle top-left accent stripe inside card
  doc.setFillColor(...theme.primaryRgb);
  doc.rect(startX + 0.35, y + 2.2, 1.8, pillH - 4.4, "F");

  // Large high-visibility QR container
  const qrSize = 21.5;
  const qrX = startX + 4.5;
  const qrY = y + 2.5;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...mixRgb(theme.accentRgb, [215, 222, 218], 0.45));
  doc.setLineWidth(0.3);
  doc.roundedRect(qrX - 0.6, qrY - 0.6, qrSize + 1.2, qrSize + 1.2, 1.2, 1.2, "FD");
  if (qrDataUrl) {
    doc.addImage(qrDataUrl, "PNG", qrX, qrY, qrSize, qrSize);
  }

  const textX = qrX + qrSize + 5.2;

  // "SCAN TO VERIFY" pill tag
  doc.setFillColor(...mixRgb(theme.accentRgb, [255, 255, 255], 0.85));
  doc.roundedRect(textX, y + 3.2, 33, 4.6, 1.2, 1.2, "F");
  doc.setFont("Inter", "bold");
  doc.setFontSize(6.2);
  doc.setTextColor(...theme.primaryRgb);
  doc.text("SCAN TO VERIFY", textX + 16.5, y + 6.4, { align: "center" });

  doc.setFont("Inter", "bold");
  doc.setFontSize(7.4);
  doc.setTextColor(30, 41, 35);
  doc.text("VERIFIED FOSS CEPRN CERTIFICATE", textX, y + 12.2);

  doc.setFont("Inter", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(`ID: ${certId}`, textX, y + 17.4);

  doc.setFont("Inter", "normal");
  doc.setFontSize(6.5);
  doc.setTextColor(90, 102, 95);
  doc.text(`Issued: ${formattedDate} • fossceprn.org/verify-certificate`, textX, y + 22.3);
}

async function drawCanvasCompactQrFooter(
  ctx: CanvasRenderingContext2D,
  certId: string,
  formattedDate: string,
  qrDataUrl: string,
  theme: ResolvedCertTheme,
  centerX: number,
  y: number
) {
  const pillW = 124;
  const pillH = 26.5;
  const startX = centerX - pillW / 2;

  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = theme.accentColor;
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  ctx.roundRect(startX, y, pillW, pillH, 2.6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = theme.primaryColor;
  ctx.fillRect(startX + 0.35, y + 2.2, 1.8, pillH - 4.4);

  const qrSize = 21.5;
  const qrX = startX + 4.5;
  const qrY = y + 2.5;
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = rgbToHex(mixRgb(theme.accentRgb, [215, 222, 218], 0.45));
  ctx.lineWidth = 0.3;
  ctx.beginPath();
  ctx.roundRect(qrX - 0.6, qrY - 0.6, qrSize + 1.2, qrSize + 1.2, 1.2);
  ctx.fill();
  ctx.stroke();

  if (qrDataUrl) {
    try {
      const qr = await loadImage(qrDataUrl);
      ctx.drawImage(qr, qrX, qrY, qrSize, qrSize);
    } catch {}
  }

  const textX = qrX + qrSize + 5.2;

  ctx.fillStyle = rgbToHex(mixRgb(theme.accentRgb, [255, 255, 255], 0.85));
  ctx.beginPath();
  ctx.roundRect(textX, y + 3.2, 33, 4.6, 1.2);
  ctx.fill();

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = theme.primaryColor;
  ctx.font = "bold 2.15px Inter";
  ctx.fillText("SCAN TO VERIFY", textX + 16.5, y + 6.4);

  ctx.textAlign = "left";
  ctx.fillStyle = "#1E2923";
  ctx.font = "bold 2.55px Inter";
  ctx.fillText("VERIFIED FOSS CEPRN CERTIFICATE", textX, y + 12.2);

  ctx.fillStyle = "#0F172A";
  ctx.font = "bold 2.85px Inter";
  ctx.fillText(`ID: ${certId}`, textX, y + 17.4);

  ctx.fillStyle = "#5A665F";
  ctx.font = "2.2px Inter";
  ctx.fillText(`Issued: ${formattedDate} • fossceprn.org/verify-certificate`, textX, y + 22.3);
}

// ============================================================================
// TEMPLATE 2: DIAGONAL RIBBON SHOWCASE (1491 x 1055)
// ============================================================================

async function renderPdfTemplateRibbonModern(params: {
  doc: jsPDF;
  attendeeName: string;
  eventTitle: string;
  formattedDate: string;
  certId: string;
  qrDataUrl: string;
  preparedSignatures: string[];
  crestLogoSrc: string;
  fossLogoSrc: string;
  theme: ResolvedCertTheme;
}) {
  const {
    doc,
    attendeeName,
    eventTitle,
    formattedDate,
    certId,
    qrDataUrl,
    preparedSignatures,
    crestLogoSrc,
    fossLogoSrc,
    theme,
  } = params;

  const RX = PAGE_W / 1491;
  const RY = PAGE_H / 1055;
  const px = (v: number) => v * RX;
  const py = (v: number) => v * RY;

  const softOuter = mixRgb(theme.accentRgb, [238, 244, 240], 0.82);
  const softInner = mixRgb(theme.paperRgb, [243, 246, 243], 0.75);
  const paleTint = mixRgb(theme.accentRgb, [245, 250, 246], 0.78);
  const deepCorner = mixRgb(theme.darkRgb, [7, 29, 21], 0.55);

  // Paper background
  doc.setFillColor(...theme.paperRgb);
  doc.rect(0, 0, PAGE_W, PAGE_H, "F");

  // Soft diagonal triangles
  drawPdfPolygon(doc, [[0, 0], [px(465), 0], [0, py(465)]], softOuter);
  drawPdfPolygon(doc, [[0, 0], [px(410), 0], [0, py(410)]], softInner);
  drawPdfPolygon(doc, [[px(1491), 0], [px(1190), 0], [px(1491), py(300)]], paleTint);
  drawPdfPolygon(doc, [[px(1491), py(1055)], [px(900), py(1055)], [px(1491), py(464)]], softInner);
  drawPdfPolygon(doc, [[px(1491), py(1055)], [px(1030), py(1055)], [px(1491), py(594)]], paleTint);
  drawPdfPolygon(doc, [[0, py(1055)], [0, py(620)], [px(435), py(1055)]], paleTint);
  drawPdfPolygon(doc, [[0, py(1055)], [0, py(760)], [px(295), py(1055)]], softOuter);

  // Upper-left geometric corner
  drawPdfPolygon(
    doc,
    [[0, 0], [px(372), 0], [px(263), py(109)], [px(242), py(119)], [px(89), py(119)], [0, py(209)]],
    deepCorner
  );
  drawPdfPolygon(doc, [[0, 0], [px(121), 0], [0, py(121)]], theme.accentRgb);
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.75);
  drawPdfPolyline(doc, [
    [0, py(183)],
    [px(68), py(114)],
    [px(91), py(110)],
    [px(236), py(110)],
    [px(259), py(96)],
    [px(355), 0],
  ]);
  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(0.75);
  doc.line(0, py(240), px(87), py(153));

  // Lower-right geometric corner
  drawPdfPolygon(
    doc,
    [
      [px(1491), py(1055)],
      [px(1119), py(1055)],
      [px(1228), py(946)],
      [px(1248), py(936)],
      [px(1402), py(936)],
      [px(1491), py(846)],
    ],
    deepCorner
  );
  drawPdfPolygon(
    doc,
    [[px(1491), py(1055)], [px(1370), py(1055)], [px(1491), py(934)]],
    theme.accentRgb
  );
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.75);
  drawPdfPolyline(doc, [
    [px(1491), py(872)],
    [px(1424), py(940)],
    [px(1400), py(945)],
    [px(1255), py(945)],
    [px(1232), py(959)],
    [px(1136), py(1055)],
  ]);
  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(0.75);
  doc.line(px(1491), py(815), px(1404), py(902));

  // Dot patterns (upper-right & lower-left)
  doc.setFillColor(...theme.accentRgb);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      doc.circle(px(1370 + col * 26), py(70 + row * 26), 0.55, "F");
      doc.circle(px(43 + col * 26), py(890 + row * 26), 0.55, "F");
    }
  }

  // Logos centered at top with vertical divider
  const centerX = PAGE_W / 2;
  await addPdfImage(doc, crestLogoSrc, centerX - 36, 13.5, 28, 22);
  doc.setDrawColor(38, 52, 45);
  doc.setLineWidth(0.35);
  doc.line(centerX - 2.5, 14.5, centerX - 2.5, 34.5);
  await addPdfImage(doc, fossLogoSrc, centerX + 3, 14.5, 44, 20);

  // Club header & subheader with flanking lines
  doc.setFont("InterBlack", "normal");
  doc.setFontSize(12.2);
  doc.setTextColor(16, 22, 25);
  doc.text("FREE AND OPEN SOURCE SOFTWARE CLUB", centerX, 46.5, { align: "center" });

  doc.setFont("Inter", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(32, 44, 38);
  const subLabel = "FOSSCEPRN   |   COLLEGE OF ENGINEERING PERUMON";
  doc.text(subLabel, centerX, 53.5, { align: "center" });
  const subW = doc.getTextWidth(subLabel);
  doc.setDrawColor(...theme.borderRgb);
  doc.setLineWidth(0.45);
  doc.line(centerX - subW / 2 - 22, 52.3, centerX - subW / 2 - 4, 52.3);
  doc.line(centerX + subW / 2 + 4, 52.3, centerX + subW / 2 + 22, 52.3);

  // Hexagonal ribbon banner
  const rLeft = 28;
  const rRight = PAGE_W - 28;
  const rTop = 62;
  const rBot = 81;
  const rMidY = (rTop + rBot) / 2;
  const tip = 9;
  drawPdfPolygon(
    doc,
    [
      [rLeft + tip, rTop],
      [rRight - tip, rTop],
      [rRight, rMidY],
      [rRight - tip, rBot],
      [rLeft + tip, rBot],
      [rLeft, rMidY],
    ],
    theme.accentRgb
  );
  drawPdfPolygon(
    doc,
    [
      [rLeft + tip + 0.8, rTop + 1.1],
      [rRight - tip - 0.8, rTop + 1.1],
      [rRight - 1.3, rMidY],
      [rRight - tip - 0.8, rBot - 1.1],
      [rLeft + tip + 0.8, rBot - 1.1],
      [rLeft + 1.3, rMidY],
    ],
    theme.darkRgb
  );

  doc.setFont("InterBlack", "normal");
  doc.setTextColor(255, 255, 255);
  fitText(doc, theme.titleText, rRight - rLeft - 24, 18.5, 11);
  doc.text(theme.titleText, centerX, 73.8, { align: "center" });

  // Award subtitle
  doc.setFont("Inter", "bold");
  doc.setFontSize(8.8);
  doc.setTextColor(40, 52, 46);
  doc.text(theme.subtitleText, centerX, 91.5, { align: "center" });

  // Recipient name (Georgia serif style via Times bold-italic)
  doc.setFont("times", "bold");
  doc.setTextColor(...theme.primaryRgb);
  fitText(doc, attendeeName, 210, 24, 14);
  doc.text(attendeeName, centerX, 103.5, { align: "center" });

  // Diamond-tipped underline
  const lineStart = 42;
  const lineEnd = PAGE_W - 42;
  const lineY = 107.5;
  doc.setDrawColor(...theme.primaryRgb);
  doc.setLineWidth(0.5);
  doc.line(lineStart, lineY, lineEnd, lineY);
  drawPdfPolygon(
    doc,
    [
      [lineStart, lineY - 1.6],
      [lineStart + 1.6, lineY],
      [lineStart, lineY + 1.6],
      [lineStart - 1.6, lineY],
    ],
    theme.accentRgb
  );
  drawPdfPolygon(
    doc,
    [
      [lineEnd, lineY - 1.6],
      [lineEnd + 1.6, lineY],
      [lineEnd, lineY + 1.6],
      [lineEnd - 1.6, lineY],
    ],
    theme.accentRgb
  );

  // Description paragraph
  doc.setFont("Inter", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(32, 42, 38);
  const desc = `${theme.recognitionText.toLowerCase().replace(/^./, (c) => c.toUpperCase())} ${eventTitle}, organized by FOSS CEPRN, College of Engineering Perumon, on ${formattedDate}.`;
  const descLines = doc.splitTextToSize(desc, 224);
  doc.text(descLines, centerX, 116.5, { align: "center", lineHeightFactor: 1.38 });

  doc.setFont("Inter", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(75, 88, 80);
  doc.text(
    "With appreciation for their enthusiasm, learning and contribution to the open-source community.",
    centerX,
    129,
    { align: "center" }
  );

  // Signatures (4 evenly spaced)
  const sigCenters = [52, 115, 182, 245];
  const sigY = 136;
  const sigLineY = 150;
  for (let i = 0; i < SIGNATURES.length; i++) {
    const s = SIGNATURES[i];
    const cx = sigCenters[i];
    await addPdfImage(doc, preparedSignatures[i] || s.src, cx - 19, sigY, 38, 12.8);
    doc.setDrawColor(...theme.accentRgb);
    doc.setLineWidth(0.45);
    doc.line(cx - 21, sigLineY, cx + 21, sigLineY);
    doc.setFont("Inter", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(16, 22, 25);
    fitText(doc, s.name, 42, 7.5, 5.4);
    doc.text(s.name, cx, 155, { align: "center" });
    doc.setFont("Inter", "normal");
    doc.setFontSize(6.3);
    doc.setTextColor(80, 90, 84);
    fitText(doc, s.role, 42, 6.3, 4.8);
    doc.text(s.role, cx, 159.5, { align: "center" });
  }

  // Prominent verification card clear of lower corner artwork
  drawPdfCompactQrFooter(doc, certId, formattedDate, qrDataUrl, theme, centerX, 166.5);
}

async function renderCanvasTemplateRibbonModern(params: {
  ctx: CanvasRenderingContext2D;
  attendeeName: string;
  eventTitle: string;
  formattedDate: string;
  certId: string;
  qrDataUrl: string;
  preparedSignatures: string[];
  crestLogoSrc: string;
  fossLogoSrc: string;
  theme: ResolvedCertTheme;
}) {
  const {
    ctx,
    attendeeName,
    eventTitle,
    formattedDate,
    certId,
    qrDataUrl,
    preparedSignatures,
    crestLogoSrc,
    fossLogoSrc,
    theme,
  } = params;

  const RX = PAGE_W / 1491;
  const RY = PAGE_H / 1055;
  const px = (v: number) => v * RX;
  const py = (v: number) => v * RY;

  const softOuter = rgbToHex(mixRgb(theme.accentRgb, [238, 244, 240], 0.82));
  const softInner = rgbToHex(mixRgb(theme.paperRgb, [243, 246, 243], 0.75));
  const paleTint = rgbToHex(mixRgb(theme.accentRgb, [245, 250, 246], 0.78));
  const deepCorner = rgbToHex(mixRgb(theme.darkRgb, [7, 29, 21], 0.55));

  ctx.fillStyle = theme.paperBgColor;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  drawCanvasPolygonPath(ctx, [[0, 0], [px(465), 0], [0, py(465)]], softOuter);
  drawCanvasPolygonPath(ctx, [[0, 0], [px(410), 0], [0, py(410)]], softInner);
  drawCanvasPolygonPath(ctx, [[px(1491), 0], [px(1190), 0], [px(1491), py(300)]], paleTint);
  drawCanvasPolygonPath(ctx, [[px(1491), py(1055)], [px(900), py(1055)], [px(1491), py(464)]], softInner);
  drawCanvasPolygonPath(ctx, [[px(1491), py(1055)], [px(1030), py(1055)], [px(1491), py(594)]], paleTint);
  drawCanvasPolygonPath(ctx, [[0, py(1055)], [0, py(620)], [px(435), py(1055)]], paleTint);
  drawCanvasPolygonPath(ctx, [[0, py(1055)], [0, py(760)], [px(295), py(1055)]], softOuter);

  drawCanvasPolygonPath(
    ctx,
    [[0, 0], [px(372), 0], [px(263), py(109)], [px(242), py(119)], [px(89), py(119)], [0, py(209)]],
    deepCorner
  );
  drawCanvasPolygonPath(ctx, [[0, 0], [px(121), 0], [0, py(121)]], theme.accentColor);
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 0.75;
  drawCanvasPolyline(ctx, [
    [0, py(183)],
    [px(68), py(114)],
    [px(91), py(110)],
    [px(236), py(110)],
    [px(259), py(96)],
    [px(355), 0],
  ]);
  ctx.strokeStyle = theme.accentColor;
  drawCanvasPolyline(ctx, [[0, py(240)], [px(87), py(153)]]);

  drawCanvasPolygonPath(
    ctx,
    [
      [px(1491), py(1055)],
      [px(1119), py(1055)],
      [px(1228), py(946)],
      [px(1248), py(936)],
      [px(1402), py(936)],
      [px(1491), py(846)],
    ],
    deepCorner
  );
  drawCanvasPolygonPath(
    ctx,
    [[px(1491), py(1055)], [px(1370), py(1055)], [px(1491), py(934)]],
    theme.accentColor
  );
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 0.75;
  drawCanvasPolyline(ctx, [
    [px(1491), py(872)],
    [px(1424), py(940)],
    [px(1400), py(945)],
    [px(1255), py(945)],
    [px(1232), py(959)],
    [px(1136), py(1055)],
  ]);
  ctx.strokeStyle = theme.accentColor;
  drawCanvasPolyline(ctx, [[px(1491), py(815)], [px(1404), py(902)]]);

  // Dots
  ctx.fillStyle = theme.accentColor;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      ctx.beginPath();
      ctx.arc(px(1370 + col * 26), py(70 + row * 26), 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px(43 + col * 26), py(890 + row * 26), 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Logos
  const centerX = PAGE_W / 2;
  const crest = await loadImage(crestLogoSrc);
  const foss = await loadImage(fossLogoSrc);
  drawCanvasImage(ctx, crest, centerX - 36, 13.5, 28, 22);
  ctx.strokeStyle = "#26342D";
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  ctx.moveTo(centerX - 2.5, 14.5);
  ctx.lineTo(centerX - 2.5, 34.5);
  ctx.stroke();
  drawCanvasImage(ctx, foss, centerX + 3, 14.5, 44, 20);

  // Header text
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#101619";
  ctx.font = "900 4.3px Inter";
  ctx.fillText("FREE AND OPEN SOURCE SOFTWARE CLUB", centerX, 46.5);

  ctx.fillStyle = "#202C26";
  ctx.font = "bold 2.85px Inter";
  const subLabel = "FOSSCEPRN   |   COLLEGE OF ENGINEERING PERUMON";
  ctx.fillText(subLabel, centerX, 53.5);
  const subW = ctx.measureText(subLabel).width;
  ctx.strokeStyle = theme.borderColor;
  ctx.lineWidth = 0.45;
  drawCanvasPolyline(ctx, [[centerX - subW / 2 - 22, 52.3], [centerX - subW / 2 - 4, 52.3]]);
  drawCanvasPolyline(ctx, [[centerX + subW / 2 + 4, 52.3], [centerX + subW / 2 + 22, 52.3]]);

  // Ribbon banner
  const rLeft = 28;
  const rRight = PAGE_W - 28;
  const rTop = 62;
  const rBot = 81;
  const rMidY = (rTop + rBot) / 2;
  const tip = 9;
  drawCanvasPolygonPath(
    ctx,
    [
      [rLeft + tip, rTop],
      [rRight - tip, rTop],
      [rRight, rMidY],
      [rRight - tip, rBot],
      [rLeft + tip, rBot],
      [rLeft, rMidY],
    ],
    theme.accentColor
  );
  const rGrad = ctx.createLinearGradient(0, rTop, 0, rBot);
  rGrad.addColorStop(0, theme.darkColor);
  rGrad.addColorStop(1, theme.primaryColor);
  drawCanvasPolygonPath(
    ctx,
    [
      [rLeft + tip + 0.8, rTop + 1.1],
      [rRight - tip - 0.8, rTop + 1.1],
      [rRight - 1.3, rMidY],
      [rRight - tip - 0.8, rBot - 1.1],
      [rLeft + tip + 0.8, rBot - 1.1],
      [rLeft + 1.3, rMidY],
    ],
    rGrad
  );

  ctx.fillStyle = "#FFFFFF";
  canvasFitFont(ctx, theme.titleText, rRight - rLeft - 24, 6.4, 3.8, "Inter", "900");
  ctx.fillText(theme.titleText, centerX, 73.8);

  ctx.fillStyle = "#28342E";
  ctx.font = "bold 3.1px Inter";
  ctx.fillText(theme.subtitleText, centerX, 91.5);

  ctx.fillStyle = theme.primaryColor;
  canvasFitFont(ctx, attendeeName, 210, 8.4, 4.8, "Georgia, serif", "bold");
  ctx.fillText(attendeeName, centerX, 103.5);

  const lineStart = 42;
  const lineEnd = PAGE_W - 42;
  const lineY = 107.5;
  ctx.strokeStyle = theme.primaryColor;
  ctx.lineWidth = 0.5;
  drawCanvasPolyline(ctx, [[lineStart, lineY], [lineEnd, lineY]]);
  drawCanvasDiamond(ctx, lineStart, lineY, 1.6, theme.accentColor);
  drawCanvasDiamond(ctx, lineEnd, lineY, 1.6, theme.accentColor);

  ctx.fillStyle = "#202A26";
  ctx.font = "3.3px Inter";
  const desc = `${theme.recognitionText.toLowerCase().replace(/^./, (c) => c.toUpperCase())} ${eventTitle}, organized by FOSS CEPRN, College of Engineering Perumon, on ${formattedDate}.`;
  const descLines = canvasWrap(ctx, desc, 224);
  descLines.forEach((line, i) => {
    ctx.fillText(line, centerX, 116.5 + i * 4.5);
  });

  ctx.fillStyle = "#4B5850";
  ctx.font = "2.95px Inter";
  ctx.fillText(
    "With appreciation for their enthusiasm, learning and contribution to the open-source community.",
    centerX,
    129
  );

  // Signatures
  const sigCenters = [52, 115, 182, 245];
  const sigY = 136;
  const sigLineY = 150;
  for (let i = 0; i < SIGNATURES.length; i++) {
    const s = SIGNATURES[i];
    const cx = sigCenters[i];
    try {
      const img = await loadImage(preparedSignatures[i] || s.src);
      drawCanvasImage(ctx, img, cx - 19, sigY, 38, 12.8);
    } catch {}
    ctx.strokeStyle = theme.accentColor;
    ctx.lineWidth = 0.45;
    drawCanvasPolyline(ctx, [[cx - 21, sigLineY], [cx + 21, sigLineY]]);
    ctx.textAlign = "center";
    ctx.fillStyle = "#101619";
    canvasFitFont(ctx, s.name, 42, 2.6, 1.85, "Inter", "bold");
    ctx.fillText(s.name, cx, 155);
    ctx.fillStyle = "#505A54";
    canvasFitFont(ctx, s.role, 42, 2.15, 1.65, "Inter", "normal");
    ctx.fillText(s.role, cx, 159.5);
  }

  await drawCanvasCompactQrFooter(ctx, certId, formattedDate, qrDataUrl, theme, centerX, 166.5);
}

// ============================================================================
// TEMPLATE 3: CLASSIC FORMAL DOUBLE-BORDER (1122 x 794)
// ============================================================================

async function renderPdfTemplateClassicNavyGold(params: {
  doc: jsPDF;
  attendeeName: string;
  eventTitle: string;
  formattedDate: string;
  certId: string;
  qrDataUrl: string;
  preparedSignatures: string[];
  crestLogoSrc: string;
  fossLogoSrc: string;
  theme: ResolvedCertTheme;
}) {
  const {
    doc,
    attendeeName,
    eventTitle,
    formattedDate,
    certId,
    qrDataUrl,
    preparedSignatures,
    crestLogoSrc,
    fossLogoSrc,
    theme,
  } = params;

  const RX = PAGE_W / 1122;
  const RY = PAGE_H / 794;
  const px = (v: number) => v * RX;
  const py = (v: number) => v * RY;

  doc.setFillColor(...theme.paperRgb);
  doc.rect(0, 0, PAGE_W, PAGE_H, "F");

  // Outer & inner double frame borders
  doc.setDrawColor(...theme.primaryRgb);
  doc.setLineWidth(0.8);
  doc.rect(px(18), py(18), PAGE_W - px(36), PAGE_H - py(36));

  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(0.32);
  doc.rect(px(26), py(26), PAGE_W - px(52), PAGE_H - py(52));

  // Four symmetric ornate corner triangles
  const corners: Array<{ mx: (x: number) => number; my: (y: number) => number }> = [
    { mx: (x) => px(x), my: (y) => py(y) },
    { mx: (x) => PAGE_W - px(x), my: (y) => py(y) },
    { mx: (x) => px(x), my: (y) => PAGE_H - py(y) },
    { mx: (x) => PAGE_W - px(x), my: (y) => PAGE_H - py(y) },
  ];

  const lighterAccent = mixRgb(theme.accentRgb, [255, 255, 255], 0.35);
  for (const c of corners) {
    drawPdfPolygon(
      doc,
      [[c.mx(0), c.my(0)], [c.mx(180), c.my(0)], [c.mx(0), c.my(180)]],
      theme.primaryRgb
    );
    drawPdfPolygon(
      doc,
      [[c.mx(0), c.my(0)], [c.mx(116), c.my(0)], [c.mx(0), c.my(116)]],
      theme.darkRgb
    );
    doc.setDrawColor(...theme.accentRgb);
    doc.setLineWidth(1.55);
    doc.line(c.mx(0), c.my(166), c.mx(166), c.my(0));
    doc.setLineWidth(0.4);
    doc.line(c.mx(0), c.my(190), c.mx(190), c.my(0));
    doc.setDrawColor(...lighterAccent);
    doc.setLineWidth(0.4);
    drawPdfPolyline(doc, [[c.mx(34), c.my(115)], [c.mx(34), c.my(34)], [c.mx(115), c.my(34)]]);
    doc.setLineWidth(0.28);
    drawPdfPolyline(doc, [[c.mx(45), c.my(91)], [c.mx(45), c.my(45)], [c.mx(91), c.my(45)]]);
  }

  // Logos + Gold Divider
  const centerX = PAGE_W / 2;
  await addPdfImage(doc, crestLogoSrc, centerX - 31, 13, 24, 19);
  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(0.35);
  doc.line(centerX - 2, 14.5, centerX - 2, 30.5);
  await addPdfImage(doc, fossLogoSrc, centerX + 3, 13.5, 42, 18);

  // Institution & Club
  doc.setFont("times", "bold");
  doc.setFontSize(13.2);
  doc.setTextColor(...theme.primaryRgb);
  doc.text("COLLEGE OF ENGINEERING PERUMON", centerX, 39.5, { align: "center" });

  doc.setFont("Inter", "bold");
  doc.setFontSize(7.2);
  doc.setTextColor(81, 91, 104);
  doc.text("FREE AND OPEN SOURCE SOFTWARE CLUB", centerX, 45.2, { align: "center" });

  // Gold Ornament Divider
  const ornY = 50.5;
  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(0.35);
  doc.line(centerX - 55, ornY, centerX - 6, ornY);
  doc.line(centerX + 6, ornY, centerX + 55, ornY);
  drawPdfPolygon(
    doc,
    [[centerX, ornY - 2], [centerX + 3.2, ornY], [centerX, ornY + 2], [centerX - 3.2, ornY]],
    theme.accentRgb
  );
  doc.circle(centerX - 5.8, ornY, 0.55, "F");
  doc.circle(centerX + 5.8, ornY, 0.55, "F");

  // Main Serif Heading & Subline
  const heading = splitCertificateHeading(theme.titleText);
  doc.setFont("times", "bold");
  doc.setTextColor(...theme.primaryRgb);
  fitText(doc, heading.mainWord, 210, 31, 17);
  doc.text(heading.mainWord, centerX, 66.5, { align: "center" });

  if (heading.subLine) {
    doc.setFont("times", "normal");
    doc.setFontSize(14.5);
    doc.setTextColor(...theme.borderRgb);
    doc.text(heading.subLine.toUpperCase(), centerX, 75, { align: "center" });
  }

  // Awarded To + Name
  doc.setFont("Inter", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(83, 91, 102);
  doc.text(theme.subtitleText, centerX, 85, { align: "center" });

  doc.setFont("times", "bolditalic");
  doc.setTextColor(...theme.primaryRgb);
  fitText(doc, attendeeName, 195, 22, 13);
  doc.text(attendeeName, centerX, 97.5, { align: "center" });

  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(0.38);
  doc.line(centerX - 88, 101.2, centerX + 88, 101.2);

  // Formal serif description
  doc.setFont("times", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(48, 55, 68);
  const body = `${theme.recognitionText.toLowerCase().replace(/^./, (c) => c.toUpperCase())} ${eventTitle}, organized by FOSS CEPRN, College of Engineering Perumon, on ${formattedDate}, with appreciation for their dedication and enthusiasm.`;
  const bodyLines = doc.splitTextToSize(body, 212);
  doc.text(bodyLines, centerX, 109.5, { align: "center", lineHeightFactor: 1.4 });

  // Four Signatures
  const sigCenters = [58, 119, 178, 239];
  const sigY = 130;
  const sigLineY = 143.5;
  for (let i = 0; i < SIGNATURES.length; i++) {
    const s = SIGNATURES[i];
    const cx = sigCenters[i];
    await addPdfImage(doc, preparedSignatures[i] || s.src, cx - 17, sigY, 34, 12.2);
    doc.setDrawColor(...theme.accentRgb);
    doc.setLineWidth(0.3);
    doc.line(cx - 21, sigLineY, cx + 21, sigLineY);
    doc.setFont("Inter", "bold");
    doc.setFontSize(7.4);
    doc.setTextColor(...theme.primaryRgb);
    fitText(doc, s.name, 42, 7.4, 5.2);
    doc.text(s.name, cx, 148.5, { align: "center" });
    doc.setFont("Inter", "normal");
    doc.setFontSize(6.2);
    doc.setTextColor(83, 91, 102);
    fitText(doc, s.role, 42, 6.2, 4.6);
    doc.text(s.role, cx, 153, { align: "center" });
  }

  // Prominent QR Verification Card centered cleanly above bottom border
  drawPdfCompactQrFooter(doc, certId, formattedDate, qrDataUrl, theme, centerX, 161);
}

async function renderCanvasTemplateClassicNavyGold(params: {
  ctx: CanvasRenderingContext2D;
  attendeeName: string;
  eventTitle: string;
  formattedDate: string;
  certId: string;
  qrDataUrl: string;
  preparedSignatures: string[];
  crestLogoSrc: string;
  fossLogoSrc: string;
  theme: ResolvedCertTheme;
}) {
  const {
    ctx,
    attendeeName,
    eventTitle,
    formattedDate,
    certId,
    qrDataUrl,
    preparedSignatures,
    crestLogoSrc,
    fossLogoSrc,
    theme,
  } = params;

  const RX = PAGE_W / 1122;
  const RY = PAGE_H / 794;
  const px = (v: number) => v * RX;
  const py = (v: number) => v * RY;

  ctx.fillStyle = theme.paperBgColor;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  ctx.strokeStyle = theme.primaryColor;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(px(18), py(18), PAGE_W - px(36), PAGE_H - py(36));

  ctx.strokeStyle = theme.accentColor;
  ctx.lineWidth = 0.32;
  ctx.strokeRect(px(26), py(26), PAGE_W - px(52), PAGE_H - py(52));

  const corners: Array<{ mx: (x: number) => number; my: (y: number) => number }> = [
    { mx: (x) => px(x), my: (y) => py(y) },
    { mx: (x) => PAGE_W - px(x), my: (y) => py(y) },
    { mx: (x) => px(x), my: (y) => PAGE_H - py(y) },
    { mx: (x) => PAGE_W - px(x), my: (y) => PAGE_H - py(y) },
  ];

  const lighterAccent = rgbToHex(mixRgb(theme.accentRgb, [255, 255, 255], 0.35));
  for (const c of corners) {
    drawCanvasPolygonPath(
      ctx,
      [[c.mx(0), c.my(0)], [c.mx(180), c.my(0)], [c.mx(0), c.my(180)]],
      theme.primaryColor
    );
    drawCanvasPolygonPath(
      ctx,
      [[c.mx(0), c.my(0)], [c.mx(116), c.my(0)], [c.mx(0), c.my(116)]],
      theme.darkColor
    );
    ctx.strokeStyle = theme.accentColor;
    ctx.lineWidth = 1.55;
    drawCanvasPolyline(ctx, [[c.mx(0), c.my(166)], [c.mx(166), c.my(0)]]);
    ctx.lineWidth = 0.4;
    drawCanvasPolyline(ctx, [[c.mx(0), c.my(190)], [c.mx(190), c.my(0)]]);
    ctx.strokeStyle = lighterAccent;
    ctx.lineWidth = 0.4;
    drawCanvasPolyline(ctx, [[c.mx(34), c.my(115)], [c.mx(34), c.my(34)], [c.mx(115), c.my(34)]]);
    ctx.lineWidth = 0.28;
    drawCanvasPolyline(ctx, [[c.mx(45), c.my(91)], [c.mx(45), c.my(45)], [c.mx(91), c.my(45)]]);
  }

  const centerX = PAGE_W / 2;
  const crest = await loadImage(crestLogoSrc);
  const foss = await loadImage(fossLogoSrc);
  drawCanvasImage(ctx, crest, centerX - 31, 13, 24, 19);
  ctx.strokeStyle = theme.accentColor;
  ctx.lineWidth = 0.35;
  drawCanvasPolyline(ctx, [[centerX - 2, 14.5], [centerX - 2, 30.5]]);
  drawCanvasImage(ctx, foss, centerX + 3, 13.5, 42, 18);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = theme.primaryColor;
  ctx.font = "bold 4.6px Georgia, serif";
  ctx.fillText("COLLEGE OF ENGINEERING PERUMON", centerX, 39.5);

  ctx.fillStyle = "#515B68";
  ctx.font = "bold 2.5px Inter";
  ctx.fillText("FREE AND OPEN SOURCE SOFTWARE CLUB", centerX, 45.2);

  const ornY = 50.5;
  ctx.strokeStyle = theme.accentColor;
  ctx.lineWidth = 0.35;
  drawCanvasPolyline(ctx, [[centerX - 55, ornY], [centerX - 6, ornY]]);
  drawCanvasPolyline(ctx, [[centerX + 6, ornY], [centerX + 55, ornY]]);
  drawCanvasPolygonPath(
    ctx,
    [[centerX, ornY - 2], [centerX + 3.2, ornY], [centerX, ornY + 2], [centerX - 3.2, ornY]],
    theme.accentColor
  );
  ctx.fillStyle = theme.accentColor;
  ctx.beginPath();
  ctx.arc(centerX - 5.8, ornY, 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centerX + 5.8, ornY, 0.55, 0, Math.PI * 2);
  ctx.fill();

  const heading = splitCertificateHeading(theme.titleText);
  ctx.fillStyle = theme.primaryColor;
  canvasFitFont(ctx, heading.mainWord, 210, 10.9, 6, "Georgia, serif", "bold");
  ctx.fillText(heading.mainWord, centerX, 66.5);

  if (heading.subLine) {
    ctx.fillStyle = theme.borderColor;
    ctx.font = "5.1px Georgia, serif";
    ctx.fillText(heading.subLine.toUpperCase(), centerX, 75);
  }

  ctx.fillStyle = "#535B66";
  ctx.font = "2.75px Inter";
  ctx.fillText(theme.subtitleText, centerX, 85);

  ctx.fillStyle = theme.primaryColor;
  canvasFitFont(ctx, attendeeName, 195, 7.7, 4.5, "Georgia, serif", "italic bold");
  ctx.fillText(attendeeName, centerX, 97.5);

  ctx.strokeStyle = theme.accentColor;
  ctx.lineWidth = 0.38;
  drawCanvasPolyline(ctx, [[centerX - 88, 101.2], [centerX + 88, 101.2]]);

  ctx.fillStyle = "#303744";
  ctx.font = "3.7px Georgia, serif";
  const body = `${theme.recognitionText.toLowerCase().replace(/^./, (c) => c.toUpperCase())} ${eventTitle}, organized by FOSS CEPRN, College of Engineering Perumon, on ${formattedDate}, with appreciation for their dedication and enthusiasm.`;
  const bodyLines = canvasWrap(ctx, body, 212);
  bodyLines.forEach((line, i) => {
    ctx.fillText(line, centerX, 109.5 + i * 5.0);
  });

  const sigCenters = [58, 119, 178, 239];
  const sigY = 130;
  const sigLineY = 143.5;
  for (let i = 0; i < SIGNATURES.length; i++) {
    const s = SIGNATURES[i];
    const cx = sigCenters[i];
    try {
      const img = await loadImage(preparedSignatures[i] || s.src);
      drawCanvasImage(ctx, img, cx - 17, sigY, 34, 12.2);
    } catch {}
    ctx.strokeStyle = theme.accentColor;
    ctx.lineWidth = 0.3;
    drawCanvasPolyline(ctx, [[cx - 21, sigLineY], [cx + 21, sigLineY]]);
    ctx.textAlign = "center";
    ctx.fillStyle = theme.primaryColor;
    canvasFitFont(ctx, s.name, 42, 2.6, 1.85, "Inter", "bold");
    ctx.fillText(s.name, cx, 148.5);
    ctx.fillStyle = "#535B66";
    canvasFitFont(ctx, s.role, 42, 2.15, 1.65, "Inter", "normal");
    ctx.fillText(s.role, cx, 153);
  }

  await drawCanvasCompactQrFooter(ctx, certId, formattedDate, qrDataUrl, theme, centerX, 161);
}

// ============================================================================
// TEMPLATE 4: HERITAGE DIAMOND LATTICE (1491 x 1055)
// ============================================================================

async function renderPdfTemplateEmeraldHeritage(params: {
  doc: jsPDF;
  attendeeName: string;
  eventTitle: string;
  formattedDate: string;
  certId: string;
  qrDataUrl: string;
  preparedSignatures: string[];
  crestLogoSrc: string;
  fossLogoSrc: string;
  theme: ResolvedCertTheme;
}) {
  const {
    doc,
    attendeeName,
    eventTitle,
    formattedDate,
    certId,
    qrDataUrl,
    preparedSignatures,
    crestLogoSrc,
    fossLogoSrc,
    theme,
  } = params;

  const RX = PAGE_W / 1491;
  const RY = PAGE_H / 1055;
  const px = (v: number) => v * RX;
  const py = (v: number) => v * RY;

  doc.setFillColor(...theme.paperRgb);
  doc.rect(0, 0, PAGE_W, PAGE_H, "F");

  const softOuter = mixRgb(theme.primaryRgb, [237, 242, 238], 0.88);
  const softInner = mixRgb(theme.primaryRgb, [220, 231, 223], 0.78);
  const diamondLine = mixRgb(theme.darkRgb, [255, 255, 255], 0.25);

  // Upper-left & Lower-right deep gradient corner triangles
  drawPdfPolygon(doc, [[0, 0], [px(300), 0], [0, py(300)]], theme.darkRgb);
  drawPdfPolygon(doc, [[px(1491), py(1055)], [px(1191), py(1055)], [px(1491), py(755)]], theme.darkRgb);

  // Subtle diamond grid texture inside upper-left & lower-right corners
  doc.setDrawColor(...diamondLine);
  doc.setLineWidth(0.18);
  for (let gx = 0; gx < 210; gx += 24) {
    for (let gy = 0; gy < 210 - gx; gy += 24) {
      drawPdfPolygon(doc, [
        [px(gx + 12), py(gy)],
        [px(gx + 24), py(gy + 12)],
        [px(gx + 12), py(gy + 24)],
        [px(gx), py(gy + 12)],
      ]);
      const bx = 1491 - gx - 24;
      const by = 1055 - gy - 24;
      drawPdfPolygon(doc, [
        [px(bx + 12), py(by)],
        [px(bx + 24), py(by + 12)],
        [px(bx + 12), py(by + 24)],
        [px(bx), py(by + 12)],
      ]);
    }
  }

  // Thick diagonal metallic accent bands + secondary thin parallel lines
  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(1.8);
  doc.line(0, py(300), px(300), 0);
  doc.line(px(1191), py(1055), px(1491), py(755));
  doc.setLineWidth(0.42);
  doc.line(0, py(322), px(322), 0);
  doc.line(px(1169), py(1055), px(1491), py(733));

  // Upper-right & Lower-left soft corner accents
  drawPdfPolygon(doc, [[px(1300), 0], [px(1491), 0], [px(1491), py(191)]], softOuter);
  drawPdfPolygon(doc, [[px(1350), 0], [px(1491), 0], [px(1491), py(141)]], softInner);
  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(0.42);
  doc.line(px(1320), 0, px(1491), py(171));

  drawPdfPolygon(doc, [[0, py(1055)], [0, py(864)], [px(191), py(1055)]], softOuter);
  drawPdfPolygon(doc, [[0, py(1055)], [0, py(914)], [px(141), py(1055)]], softInner);
  doc.line(0, py(884), px(171), py(1055));

  // Inner thin accent frame
  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(0.3);
  doc.rect(px(26), py(26), PAGE_W - px(52), PAGE_H - py(52));

  // Centered Logos
  const centerX = PAGE_W / 2;
  await addPdfImage(doc, crestLogoSrc, centerX - 33, 13.5, 25, 21);
  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(0.35);
  doc.line(centerX - 2, 15, centerX - 2, 32.5);
  await addPdfImage(doc, fossLogoSrc, centerX + 3, 14, 44, 20);

  // Institution & Club
  doc.setFont("Inter", "bold");
  doc.setFontSize(11.4);
  doc.setTextColor(...theme.primaryRgb);
  doc.text("COLLEGE OF ENGINEERING PERUMON", centerX, 40.5, { align: "center" });

  doc.setFont("Inter", "normal");
  doc.setFontSize(7.4);
  doc.setTextColor(101, 115, 108);
  doc.text("FREE AND OPEN SOURCE SOFTWARE CLUB", centerX, 46, { align: "center" });

  // Center diamond ornament divider
  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(0.4);
  doc.line(centerX - 52, 51, centerX - 6, 51);
  doc.line(centerX + 6, 51, centerX + 52, 51);
  drawPdfPolygon(
    doc,
    [[centerX, 49.1], [centerX + 4.5, 51], [centerX, 52.9], [centerX - 4.5, 51]],
    theme.accentRgb
  );

  // Large serif CERTIFICATE + italic subtitle
  const heading = splitCertificateHeading(theme.titleText);
  doc.setFont("times", "bold");
  doc.setTextColor(...theme.primaryRgb);
  fitText(doc, heading.mainWord, 210, 32, 17);
  doc.text(heading.mainWord, centerX, 66.5, { align: "center" });

  if (heading.subLine) {
    doc.setFont("times", "italic");
    doc.setFontSize(15);
    doc.setTextColor(...theme.borderRgb);
    doc.text(heading.subLine, centerX, 74.8, { align: "center" });
  }

  // Awarded + Participant Name
  doc.setFont("Inter", "normal");
  doc.setFontSize(7.6);
  doc.setTextColor(102, 115, 108);
  doc.text(theme.subtitleText, centerX, 84.5, { align: "center" });

  doc.setFont("times", "bolditalic");
  doc.setTextColor(...theme.primaryRgb);
  fitText(doc, attendeeName, 195, 22, 13);
  doc.text(attendeeName, centerX, 97, { align: "center" });

  doc.setDrawColor(...theme.accentRgb);
  doc.setLineWidth(0.5);
  doc.line(centerX - 82, 101.2, centerX + 82, 101.2);

  // Serif description
  doc.setFont("times", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(53, 68, 62);
  const body = `${theme.recognitionText.toLowerCase().replace(/^./, (c) => c.toUpperCase())} ${eventTitle}, organized by FOSS CEPRN, College of Engineering Perumon, on ${formattedDate}, with appreciation for their enthusiasm and commitment.`;
  const bodyLines = doc.splitTextToSize(body, 210);
  doc.text(bodyLines, centerX, 109.5, { align: "center", lineHeightFactor: 1.4 });

  // Four Signatures
  const sigCenters = [58, 119, 178, 239];
  const sigY = 130;
  const sigLineY = 143.5;
  for (let i = 0; i < SIGNATURES.length; i++) {
    const s = SIGNATURES[i];
    const cx = sigCenters[i];
    await addPdfImage(doc, preparedSignatures[i] || s.src, cx - 17, sigY, 34, 12.2);
    doc.setDrawColor(...theme.accentRgb);
    doc.setLineWidth(0.32);
    doc.line(cx - 21, sigLineY, cx + 21, sigLineY);
    doc.setFont("Inter", "bold");
    doc.setFontSize(7.4);
    doc.setTextColor(...theme.primaryRgb);
    fitText(doc, s.name, 42, 7.4, 5.2);
    doc.text(s.name, cx, 148.5, { align: "center" });
    doc.setFont("Inter", "normal");
    doc.setFontSize(6.2);
    doc.setTextColor(104, 117, 110);
    fitText(doc, s.role, 42, 6.2, 4.6);
    doc.text(s.role, cx, 153, { align: "center" });
  }

  drawPdfCompactQrFooter(doc, certId, formattedDate, qrDataUrl, theme, centerX, 161);
}

async function renderCanvasTemplateEmeraldHeritage(params: {
  ctx: CanvasRenderingContext2D;
  attendeeName: string;
  eventTitle: string;
  formattedDate: string;
  certId: string;
  qrDataUrl: string;
  preparedSignatures: string[];
  crestLogoSrc: string;
  fossLogoSrc: string;
  theme: ResolvedCertTheme;
}) {
  const {
    ctx,
    attendeeName,
    eventTitle,
    formattedDate,
    certId,
    qrDataUrl,
    preparedSignatures,
    crestLogoSrc,
    fossLogoSrc,
    theme,
  } = params;

  const RX = PAGE_W / 1491;
  const RY = PAGE_H / 1055;
  const px = (v: number) => v * RX;
  const py = (v: number) => v * RY;

  ctx.fillStyle = theme.paperBgColor;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  const softOuter = rgbToHex(mixRgb(theme.primaryRgb, [237, 242, 238], 0.88));
  const softInner = rgbToHex(mixRgb(theme.primaryRgb, [220, 231, 223], 0.78));

  const grad = ctx.createLinearGradient(0, 0, px(300), py(300));
  grad.addColorStop(0, theme.darkColor);
  grad.addColorStop(1, theme.primaryColor);
  drawCanvasPolygonPath(ctx, [[0, 0], [px(300), 0], [0, py(300)]], grad);
  drawCanvasPolygonPath(ctx, [[px(1491), py(1055)], [px(1191), py(1055)], [px(1491), py(755)]], grad);

  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 0.2;
  for (let gx = 0; gx < 210; gx += 24) {
    for (let gy = 0; gy < 210 - gx; gy += 24) {
      drawCanvasPolygonPath(
        ctx,
        [
          [px(gx + 12), py(gy)],
          [px(gx + 24), py(gy + 12)],
          [px(gx + 12), py(gy + 24)],
          [px(gx), py(gy + 12)],
        ],
        undefined,
        "rgba(255,255,255,0.2)",
        0.2
      );
      const bx = 1491 - gx - 24;
      const by = 1055 - gy - 24;
      drawCanvasPolygonPath(
        ctx,
        [
          [px(bx + 12), py(by)],
          [px(bx + 24), py(by + 12)],
          [px(bx + 12), py(by + 24)],
          [px(bx), py(by + 12)],
        ],
        undefined,
        "rgba(255,255,255,0.2)",
        0.2
      );
    }
  }
  ctx.restore();

  ctx.strokeStyle = theme.accentColor;
  ctx.lineWidth = 1.8;
  drawCanvasPolyline(ctx, [[0, py(300)], [px(300), 0]]);
  drawCanvasPolyline(ctx, [[px(1191), py(1055)], [px(1491), py(755)]]);
  ctx.lineWidth = 0.42;
  drawCanvasPolyline(ctx, [[0, py(322)], [px(322), 0]]);
  drawCanvasPolyline(ctx, [[px(1169), py(1055)], [px(1491), py(733)]]);

  drawCanvasPolygonPath(ctx, [[px(1300), 0], [px(1491), 0], [px(1491), py(191)]], softOuter);
  drawCanvasPolygonPath(ctx, [[px(1350), 0], [px(1491), 0], [px(1491), py(141)]], softInner);
  ctx.strokeStyle = theme.accentColor;
  ctx.lineWidth = 0.42;
  drawCanvasPolyline(ctx, [[px(1320), 0], [px(1491), py(171)]]);

  drawCanvasPolygonPath(ctx, [[0, py(1055)], [0, py(864)], [px(191), py(1055)]], softOuter);
  drawCanvasPolygonPath(ctx, [[0, py(1055)], [0, py(914)], [px(141), py(1055)]], softInner);
  drawCanvasPolyline(ctx, [[0, py(884)], [px(171), py(1055)]]);

  ctx.strokeStyle = theme.accentColor;
  ctx.lineWidth = 0.3;
  ctx.strokeRect(px(26), py(26), PAGE_W - px(52), PAGE_H - py(52));

  const centerX = PAGE_W / 2;
  const crest = await loadImage(crestLogoSrc);
  const foss = await loadImage(fossLogoSrc);
  drawCanvasImage(ctx, crest, centerX - 33, 13.5, 25, 21);
  ctx.strokeStyle = theme.accentColor;
  ctx.lineWidth = 0.35;
  drawCanvasPolyline(ctx, [[centerX - 2, 15], [centerX - 2, 32.5]]);
  drawCanvasImage(ctx, foss, centerX + 3, 14, 44, 20);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = theme.primaryColor;
  ctx.font = "bold 4.0px Inter";
  ctx.fillText("COLLEGE OF ENGINEERING PERUMON", centerX, 40.5);

  ctx.fillStyle = "#65736C";
  ctx.font = "2.6px Inter";
  ctx.fillText("FREE AND OPEN SOURCE SOFTWARE CLUB", centerX, 46);

  ctx.strokeStyle = theme.accentColor;
  ctx.lineWidth = 0.4;
  drawCanvasPolyline(ctx, [[centerX - 52, 51], [centerX - 6, 51]]);
  drawCanvasPolyline(ctx, [[centerX + 6, 51], [centerX + 52, 51]]);
  drawCanvasPolygonPath(
    ctx,
    [[centerX, 49.1], [centerX + 4.5, 51], [centerX, 52.9], [centerX - 4.5, 51]],
    theme.accentColor
  );

  const heading = splitCertificateHeading(theme.titleText);
  ctx.fillStyle = theme.primaryColor;
  canvasFitFont(ctx, heading.mainWord, 210, 11.2, 6, "Georgia, serif", "bold");
  ctx.fillText(heading.mainWord, centerX, 66.5);

  if (heading.subLine) {
    ctx.fillStyle = theme.borderColor;
    ctx.font = "italic 5.3px Georgia, serif";
    ctx.fillText(heading.subLine, centerX, 74.8);
  }

  ctx.fillStyle = "#66736C";
  ctx.font = "2.65px Inter";
  ctx.fillText(theme.subtitleText, centerX, 84.5);

  ctx.fillStyle = theme.primaryColor;
  canvasFitFont(ctx, attendeeName, 195, 7.7, 4.5, "Georgia, serif", "italic bold");
  ctx.fillText(attendeeName, centerX, 97);

  ctx.strokeStyle = theme.accentColor;
  ctx.lineWidth = 0.5;
  drawCanvasPolyline(ctx, [[centerX - 82, 101.2], [centerX + 82, 101.2]]);

  ctx.fillStyle = "#35443E";
  ctx.font = "3.7px Georgia, serif";
  const body = `${theme.recognitionText.toLowerCase().replace(/^./, (c) => c.toUpperCase())} ${eventTitle}, organized by FOSS CEPRN, College of Engineering Perumon, on ${formattedDate}, with appreciation for their enthusiasm and commitment.`;
  const bodyLines = canvasWrap(ctx, body, 210);
  bodyLines.forEach((line, i) => {
    ctx.fillText(line, centerX, 109.5 + i * 5.0);
  });

  const sigCenters = [58, 119, 178, 239];
  const sigY = 130;
  const sigLineY = 143.5;
  for (let i = 0; i < SIGNATURES.length; i++) {
    const s = SIGNATURES[i];
    const cx = sigCenters[i];
    try {
      const img = await loadImage(preparedSignatures[i] || s.src);
      drawCanvasImage(ctx, img, cx - 17, sigY, 34, 12.2);
    } catch {}
    ctx.strokeStyle = theme.accentColor;
    ctx.lineWidth = 0.32;
    drawCanvasPolyline(ctx, [[cx - 21, sigLineY], [cx + 21, sigLineY]]);
    ctx.textAlign = "center";
    ctx.fillStyle = theme.primaryColor;
    canvasFitFont(ctx, s.name, 42, 2.6, 1.85, "Inter", "bold");
    ctx.fillText(s.name, cx, 148.5);
    ctx.fillStyle = "#68756E";
    canvasFitFont(ctx, s.role, 42, 2.15, 1.65, "Inter", "normal");
    ctx.fillText(s.role, cx, 153);
  }

  await drawCanvasCompactQrFooter(ctx, certId, formattedDate, qrDataUrl, theme, centerX, 161);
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
  crestLogoSrc: string;
  fossLogoSrc: string;
  theme: ResolvedCertTheme;
}): Promise<string> {
  const {
    attendeeName,
    eventTitle,
    formattedDate,
    certId,
    qrDataUrl,
    preparedSignatures,
    crestLogoSrc,
    fossLogoSrc,
    theme,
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

  if (theme.templateId === "ribbon-modern") {
    await renderCanvasTemplateRibbonModern({
      ctx,
      attendeeName,
      eventTitle,
      formattedDate,
      certId,
      qrDataUrl,
      preparedSignatures,
      crestLogoSrc,
      fossLogoSrc,
      theme,
    });
    return canvas.toDataURL("image/png");
  }

  if (theme.templateId === "classic-navy-gold") {
    await renderCanvasTemplateClassicNavyGold({
      ctx,
      attendeeName,
      eventTitle,
      formattedDate,
      certId,
      qrDataUrl,
      preparedSignatures,
      crestLogoSrc,
      fossLogoSrc,
      theme,
    });
    return canvas.toDataURL("image/png");
  }

  if (theme.templateId === "emerald-heritage") {
    await renderCanvasTemplateEmeraldHeritage({
      ctx,
      attendeeName,
      eventTitle,
      formattedDate,
      certId,
      qrDataUrl,
      preparedSignatures,
      crestLogoSrc,
      fossLogoSrc,
      theme,
    });
    return canvas.toDataURL("image/png");
  }

  // Default: Template 1 (Geometric Emerald Sidebar)
  drawCanvasFrame(ctx, theme);
  await drawCanvasHeader(ctx, theme, crestLogoSrc, fossLogoSrc);
  await drawCanvasSidebar(ctx, formattedDate, certId, qrDataUrl, theme);
  drawCanvasMainContent(ctx, attendeeName, eventTitle, formattedDate, theme);
  await drawCanvasSignatures(ctx, preparedSignatures, theme);

  return canvas.toDataURL("image/png");
}

const CUSTOM_CERTIFICATE_WIDTH = 1122;
const CUSTOM_CERTIFICATE_HEIGHT = 794;

function escapeCertificateHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

function sanitizeCertificateCss(css: string): string {
  return css
    .replace(/@import\b[^;]*(?:;|$)/gi, "")
    .replace(
      /url\(\s*(?!["']?data:image\/(?:png|jpe?g|gif|webp);base64,)[^)]*\)/gi,
      "none"
    )
    .replace(/(?:behavior|-moz-binding)\s*:[^;]+;?/gi, "");
}

function prepareCustomCertificateHtml(rawHtml: string): string {
  if (!rawHtml.trim()) {
    throw new Error("Custom certificate HTML template is empty.");
  }
  if (rawHtml.length > 2_000_000) {
    throw new Error("Custom certificate HTML template exceeds the 2 MB limit.");
  }

  const parsed = new DOMParser().parseFromString(rawHtml, "text/html");
  parsed
    .querySelectorAll(
      "script, iframe, object, embed, base, link, meta[http-equiv], audio, video, source, track"
    )
    .forEach((element) => element.remove());

  const safeDataImage =
    /^data:image\/(?:png|jpe?g|gif|webp);base64,/i;
  parsed.querySelectorAll("*").forEach((element) => {
    Array.from(element.attributes).forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();

      if (
        name.startsWith("on") ||
        name === "srcdoc" ||
        name === "srcset" ||
        name === "action" ||
        name === "formaction" ||
        name === "autofocus"
      ) {
        element.removeAttribute(attribute.name);
      } else if (name === "style") {
        element.setAttribute(attribute.name, sanitizeCertificateCss(value));
      } else if (name === "src" || name === "poster" || name === "xlink:href") {
        if (!safeDataImage.test(value) && !value.startsWith("#")) {
          element.removeAttribute(attribute.name);
        }
      } else if (name === "href") {
        const isAnchor = element.tagName.toLowerCase() === "a";
        const isSafeImage = safeDataImage.test(value);
        if (
          !isSafeImage &&
          !value.startsWith("#") &&
          !(isAnchor && /^https?:\/\//i.test(value))
        ) {
          element.removeAttribute(attribute.name);
        }
      }
    });
  });

  parsed.querySelectorAll("style").forEach((style) => {
    style.textContent = sanitizeCertificateCss(style.textContent || "");
  });

  const renderStyles = parsed.createElement("style");
  renderStyles.textContent = `
    html, body {
      width: ${CUSTOM_CERTIFICATE_WIDTH}px !important;
      height: ${CUSTOM_CERTIFICATE_HEIGHT}px !important;
      min-width: ${CUSTOM_CERTIFICATE_WIDTH}px !important;
      min-height: ${CUSTOM_CERTIFICATE_HEIGHT}px !important;
      max-width: ${CUSTOM_CERTIFICATE_WIDTH}px !important;
      max-height: ${CUSTOM_CERTIFICATE_HEIGHT}px !important;
      margin: 0 !important;
      overflow: hidden !important;
    }
    *, *::before, *::after {
      animation: none !important;
      transition: none !important;
      caret-color: transparent !important;
    }
  `;
  parsed.head.appendChild(renderStyles);

  return `<!doctype html>${parsed.documentElement.outerHTML}`;
}

async function renderCustomHtmlCertificate(params: {
  rawHtml: string;
  attendeeName: string;
  eventTitle: string;
  formattedDate: string;
  certId: string;
  qrDataUrl: string;
  verifyUrl: string;
  preparedSignatures: string[];
  crestLogoSrc: string;
  fossLogoSrc: string;
  theme: ResolvedCertTheme;
}): Promise<{ pngDataUrl: string }> {
  const {
    rawHtml,
    attendeeName,
    eventTitle,
    formattedDate,
    certId,
    qrDataUrl,
    verifyUrl,
    preparedSignatures,
    crestLogoSrc,
    fossLogoSrc,
    theme,
  } = params;

  const placeholders: Record<string, string> = {
    PAPER_BG_COLOR: theme.paperBgColor,
    PRIMARY_COLOR: theme.primaryColor,
    DARK_COLOR: theme.darkColor,
    ACCENT_COLOR: theme.accentColor,
    BORDER_COLOR: theme.borderColor,
    COLLEGE_LOGO: escapeCertificateHtml(crestLogoSrc),
    FOSS_LOGO: escapeCertificateHtml(fossLogoSrc),
    SIG_1: escapeCertificateHtml(preparedSignatures[0] || ""),
    SIG_2: escapeCertificateHtml(preparedSignatures[1] || ""),
    SIG_3: escapeCertificateHtml(preparedSignatures[2] || ""),
    SIG_4: escapeCertificateHtml(preparedSignatures[3] || ""),
    QR_CODE: escapeCertificateHtml(qrDataUrl),
    CERTIFICATE_TITLE: escapeCertificateHtml(theme.titleText),
    SUBTITLE: escapeCertificateHtml(theme.subtitleText),
    ATTENDEE_NAME: escapeCertificateHtml(attendeeName),
    RECOGNITION_TEXT: escapeCertificateHtml(theme.recognitionText),
    EVENT_TITLE: escapeCertificateHtml(eventTitle),
    EVENT_DATE: escapeCertificateHtml(formattedDate),
    CERT_ID: escapeCertificateHtml(certId),
    VERIFY_URL: escapeCertificateHtml(verifyUrl),
  };

  let html = rawHtml;
  Object.entries(placeholders).forEach(([name, value]) => {
    html = html.split(`{{${name}}}`).join(value);
  });

  const iframe = document.createElement("iframe");
  iframe.title = "Custom certificate rendering surface";
  iframe.setAttribute("sandbox", "allow-same-origin");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText =
    `position:fixed;left:-${CUSTOM_CERTIFICATE_WIDTH + 1}px;top:0;` +
    `width:${CUSTOM_CERTIFICATE_WIDTH}px;height:${CUSTOM_CERTIFICATE_HEIGHT}px;border:0;`;

  try {
    await new Promise<void>((resolve, reject) => {
      iframe.addEventListener("load", () => resolve(), { once: true });
      iframe.addEventListener(
        "error",
        () => reject(new Error("Unable to load the custom certificate template.")),
        { once: true }
      );
      iframe.srcdoc = prepareCustomCertificateHtml(html);
      document.body.appendChild(iframe);
    });

    const frameDocument = iframe.contentDocument;
    if (!frameDocument?.body) {
      throw new Error("Unable to access the custom certificate rendering document.");
    }

    if (frameDocument.fonts) {
      await frameDocument.fonts.ready;
    }

    await Promise.all(
      Array.from(frameDocument.images)
        .filter((image) => image.hasAttribute("src"))
        .map(
          (image) =>
            new Promise<void>((resolve, reject) => {
              const validateImage = () => {
                if (image.naturalWidth > 0) {
                  resolve();
                } else {
                  reject(
                    new Error(
                      `Unable to load custom certificate image${image.alt ? `: ${image.alt}` : "."}`
                    )
                  );
                }
              };

              if (image.complete) {
                validateImage();
              } else {
                image.addEventListener("load", validateImage, { once: true });
                image.addEventListener(
                  "error",
                  () =>
                    reject(
                      new Error(
                        `Unable to load custom certificate image${image.alt ? `: ${image.alt}` : "."}`
                      )
                    ),
                  { once: true }
                );
              }
            })
        )
    );

    const canvas = await html2canvas(frameDocument.body, {
      backgroundColor: theme.paperBgColor,
      allowTaint: false,
      useCORS: false,
      logging: false,
      scale: 2,
      width: CUSTOM_CERTIFICATE_WIDTH,
      height: CUSTOM_CERTIFICATE_HEIGHT,
      windowWidth: CUSTOM_CERTIFICATE_WIDTH,
      windowHeight: CUSTOM_CERTIFICATE_HEIGHT,
    });

    return { pngDataUrl: canvas.toDataURL("image/png") };
  } finally {
    iframe.remove();
  }
}

// ============================================================================
// MAIN GENERATOR
// ============================================================================

export async function generateAttendeeCertificate(
  options: CertificateOptions
): Promise<GeneratedCertificate> {
  const { event, attendee, themeOverride } = options;

  // Must be checked in.
  if (!attendee.checked_in) {
    throw new Error(
      `Cannot generate certificate: ${attendee.full_name} is not marked as checked-in/present.`
    );
  }

  const savedTheme = extractPublicReleaseConfig(event).certificateTheme;
  const theme = resolveCertTheme(themeOverride || savedTheme);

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
        margin: 1,
        color: {
          dark: ensureDarkQrInk(theme.darkRgb),
          light: "#ffffff",
        },
        errorCorrectionLevel: "H",
      }
    );
  } catch (error) {
    console.warn("QR generation failed:", error);
  }

  // Prepare transparent logos & transparent signatures (zero white background boxes).
  const [preparedSignatures, crestLogoSrc, fossLogoSrc] = await Promise.all([
    Promise.all(SIGNATURES.map((signature) => prepareSignature(signature.src))),
    prepareTransparentLogo(crestLogoBase64),
    prepareTransparentLogo(fossClubLogoBase64),
  ]);

  const filename = formatCertificateFilename(attendee.full_name, certId);

  // ==========================================================================
  // CUSTOM HTML CERTIFICATE RENDERER (PDF + PNG FROM SANITIZED HTML TEMPLATE)
  // ==========================================================================

  if (theme.templateId === "custom-html") {
    const customOut = await renderCustomHtmlCertificate({
      rawHtml: theme.customHtmlTemplate || CUSTOM_HTML_STARTER_TEMPLATE,
      attendeeName,
      eventTitle: event.title,
      formattedDate,
      certId,
      qrDataUrl,
      verifyUrl,
      preparedSignatures,
      crestLogoSrc,
      fossLogoSrc,
      theme,
    });

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
      compress: true,
    });
    doc.addImage(customOut.pngDataUrl, "PNG", 0, 0, PAGE_W, PAGE_H);

    const pdfBlob = doc.output("blob");
    const pdfBase64 = doc.output("datauristring").split(",")[1];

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
        console.warn("Certificate Google Drive sync failed:", driveError);
      }
    }

    return {
      certificateId: certId,
      pngDataUrl: customOut.pngDataUrl,
      pdfBlob,
      filename,
      pdfBase64,
    };
  }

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

  // Draw certificate using selected template.
  if (theme.templateId === "ribbon-modern") {
    await renderPdfTemplateRibbonModern({
      doc,
      attendeeName,
      eventTitle: event.title,
      formattedDate,
      certId,
      qrDataUrl,
      preparedSignatures,
      crestLogoSrc,
      fossLogoSrc,
      theme,
    });
  } else if (theme.templateId === "classic-navy-gold") {
    await renderPdfTemplateClassicNavyGold({
      doc,
      attendeeName,
      eventTitle: event.title,
      formattedDate,
      certId,
      qrDataUrl,
      preparedSignatures,
      crestLogoSrc,
      fossLogoSrc,
      theme,
    });
  } else if (theme.templateId === "emerald-heritage") {
    await renderPdfTemplateEmeraldHeritage({
      doc,
      attendeeName,
      eventTitle: event.title,
      formattedDate,
      certId,
      qrDataUrl,
      preparedSignatures,
      crestLogoSrc,
      fossLogoSrc,
      theme,
    });
  } else {
    drawPdfFrame(doc, theme);
    await drawPdfHeader(doc, theme, crestLogoSrc, fossLogoSrc);
    drawPdfSidebar(doc, formattedDate, certId, qrDataUrl, theme);
    drawPdfMainContent(doc, attendeeName, event.title, formattedDate, theme);
    await drawPdfSignatures(doc, preparedSignatures, theme);
  }

  // ==========================================================================
  // OUTPUT
  // ==========================================================================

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
    crestLogoSrc,
    fossLogoSrc,
    theme,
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
