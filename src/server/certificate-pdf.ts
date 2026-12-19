import "server-only";
import fontkit from "@pdf-lib/fontkit";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import QRCode from "qrcode";
import { pdfCanRender } from "@/lib/certificates";
import { pickText } from "@/lib/localized";
import type { PublicCertificate } from "./certificates";
import { verifyUrl } from "./certificates";

const FONT_DIR = path.join(process.cwd(), "assets", "fonts");

/**
 * pdf-lib does not shape text, so complex scripts (Gurmukhi, Devanagari, Shahmukhi) would be
 * drawn with misplaced vowel signs. We refuse rather than print a malformed name; the HTML
 * certificate page (shaped by the browser) is the fallback.
 */
export async function canRenderPdf(cert: PublicCertificate): Promise<boolean> {
  const regular = fontkit.create(await readFile(path.join(FONT_DIR, "NotoSans_400Regular.ttf")));
  const bold = fontkit.create(await readFile(path.join(FONT_DIR, "NotoSans_700Bold.ttf")));
  const has = (f: typeof regular) => (cp: number) => (f as unknown as { hasGlyphForCodePoint(cp: number): boolean }).hasGlyphForCodePoint(cp);
  return pdfCanRender(cert.nameOnCertificate, has(bold)) && pdfCanRender(pickText(cert.course.title, "en").text, has(bold)) && pdfCanRender("Certificate", has(regular));
}

function centered(page: ReturnType<PDFDocument["addPage"]>, text: string, y: number, font: PDFFont, size: number, color = rgb(0.1, 0.1, 0.12)) {
  // Shrink long lines to fit within the margins.
  const maxWidth = page.getWidth() - 140;
  let s = size;
  while (font.widthOfTextAtSize(text, s) > maxWidth && s > 10) s -= 1;
  page.drawText(text, { x: (page.getWidth() - font.widthOfTextAtSize(text, s)) / 2, y, size: s, font, color });
}

export async function renderCertificatePdf(cert: PublicCertificate): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [regularBytes, boldBytes] = await Promise.all([
    readFile(path.join(FONT_DIR, "NotoSans_400Regular.ttf")),
    readFile(path.join(FONT_DIR, "NotoSans_700Bold.ttf")),
  ]);
  const regular = await pdf.embedFont(regularBytes, { subset: false });
  const bold = await pdf.embedFont(boldBytes, { subset: false });
  const url = verifyUrl(cert.verificationCode);
  const courseTitle = pickText(cert.course.title, "en").text;
  const date = cert.issuedAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  pdf.setTitle(`Certificate of completion – ${courseTitle}`);
  pdf.setSubject(`Verify at ${url}`);
  pdf.setCreator("Gurbani LMS");

  const page = pdf.addPage([842, 595]); // A4 landscape
  const { width, height } = page.getSize();
  const accent = rgb(0.13, 0.27, 0.55);
  page.drawRectangle({ x: 24, y: 24, width: width - 48, height: height - 48, borderColor: accent, borderWidth: 2 });
  page.drawRectangle({ x: 32, y: 32, width: width - 64, height: height - 64, borderColor: accent, borderWidth: 0.5 });

  centered(page, "Certificate of completion", height - 120, bold, 30, accent);
  centered(page, "This records that", height - 180, regular, 14);
  centered(page, cert.nameOnCertificate, height - 225, bold, 28);
  centered(page, "completed the course", height - 265, regular, 14);
  centered(page, courseTitle, height - 305, bold, 20);
  centered(page, `on ${date}`, height - 340, regular, 14);
  centered(page, "This certificate records course completion on this learning platform. It is not a religious qualification.", 120, regular, 9, rgb(0.35, 0.35, 0.4));

  const qrPng = await QRCode.toBuffer(url, { margin: 1, width: 240, errorCorrectionLevel: "M" });
  const qr = await pdf.embedPng(qrPng);
  page.drawImage(qr, { x: width - 150, y: 48, width: 96, height: 96 });
  page.drawText(`Verification code: ${cert.verificationCode}`, { x: 56, y: 72, size: 10, font: regular });
  page.drawText(`Verify: ${url}`, { x: 56, y: 56, size: 10, font: regular, color: accent });

  return pdf.save();
}
