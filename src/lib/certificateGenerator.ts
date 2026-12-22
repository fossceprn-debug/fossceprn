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
  DEFAULT_CERTIFICATE_THEME,
  extractPublicReleaseConfig,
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
  primaryColor: string;
  darkColor: string;
  accentColor: string;
  borderColor: string;
  paperBgColor: string;
  titleText: string;
  subtitleText: string;
  recognitionText: string;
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

  return {
    primaryColor: rgbToHex(primaryRgb),
    darkColor: rgbToHex(darkRgb),
    accentColor: rgbToHex(accentRgb),
    borderColor: rgbToHex(borderRgb),
    paperBgColor: rgbToHex(paperRgb),
    titleText: (merged.titleText || DEFAULT_CERTIFICATE_THEME.titleText || "CERTIFICATE OF PARTICIPATION").trim(),
    subtitleText: (merged.subtitleText || DEFAULT_CERTIFICATE_THEME.subtitleText || "THIS CERTIFICATE IS PROUDLY PRESENTED TO").trim(),
    recognitionText: (merged.recognitionText || DEFAULT_CERTIFICATE_THEME.recognitionText || "IN RECOGNITION OF THEIR ACTIVE PARTICIPATION IN").trim(),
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

  // Frame.
  drawCanvasFrame(ctx, theme);

  // Header.
  await drawCanvasHeader(ctx, theme, crestLogoSrc, fossLogoSrc);

  // Sidebar including QR.
  await drawCanvasSidebar(
    ctx,
    formattedDate,
    certId,
    qrDataUrl,
    theme
  );

  // Main content.
  drawCanvasMainContent(
    ctx,
    attendeeName,
    eventTitle,
    formattedDate,
    theme
  );

  // Signatures.
  await drawCanvasSignatures(
    ctx,
    preparedSignatures,
    theme
  );

  return canvas.toDataURL("image/png");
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
        margin: 2,
        color: {
          dark: theme.darkColor,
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
  drawPdfFrame(doc, theme);
  await drawPdfHeader(doc, theme, crestLogoSrc, fossLogoSrc);

  // Left sidebar with QR below Certificate ID.
  drawPdfSidebar(
    doc,
    formattedDate,
    certId,
    qrDataUrl,
    theme
  );

  // Main certificate content.
  drawPdfMainContent(
    doc,
    attendeeName,
    event.title,
    formattedDate,
    theme
  );

  // Four signatures.
  await drawPdfSignatures(
    doc,
    preparedSignatures,
    theme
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
