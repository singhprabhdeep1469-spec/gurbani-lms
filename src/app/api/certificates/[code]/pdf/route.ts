import { normalizeCode } from "@/lib/certificates";
import { canRenderPdf, renderCertificatePdf } from "@/server/certificate-pdf";
import { certificateByCode } from "@/server/certificates";

export async function GET(_req: Request, ctx: RouteContext<"/api/certificates/[code]/pdf">) {
  const code = normalizeCode((await ctx.params).code);
  const cert = code ? await certificateByCode(code) : null;
  if (!cert) return new Response("Not found", { status: 404 });
  if (cert.revokedAt) return new Response("This certificate has been revoked.", { status: 410 });
  if (!(await canRenderPdf(cert))) {
    return new Response("PDF is not available for this name yet; use Print on the certificate page.", { status: 422 });
  }
  const bytes = await renderCertificatePdf(cert);
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="certificate-${cert.verificationCode}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
