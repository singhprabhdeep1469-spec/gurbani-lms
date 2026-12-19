import { auth } from "@/server/auth";
import { db } from "@/server/db";

/** GDPR Art. 15/20 & DPDP s.11: give the user a copy of their data. */
export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response("Unauthorized", { status: 401 });

  const data = await db.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true, name: true, email: true, locale: true, timezone: true, createdAt: true, adultConfirmedAt: true,
      accounts: { select: { providerId: true, createdAt: true } }, // never export tokens
      roles: { select: { role: true, sangatId: true, createdAt: true } },
      consents: { select: { kind: true, version: true, grantedAt: true, withdrawnAt: true } },
      enrollments: { select: { courseId: true, enrolledAt: true, completedAt: true } },
      lessonProgress: { select: { lessonId: true, startedAt: true, completedAt: true } },
      activityDays: { select: { day: true } },
      quizAttempts: { select: { blockId: true, answers: true, score: true, submittedAt: true } },
      submissions: { select: { blockId: true, kind: true, text: true, status: true, feedback: true, createdAt: true, audio: { select: { id: true, mimeType: true, expiresAt: true } } } },
      reviewStates: { select: { cardId: true, dueAt: true, repetitions: true } },
      sehajPaaths: { select: { startedAt: true, completedAt: true, readings: { select: { ang: true, readAt: true } } } },
      certificates: { select: { courseId: true, verificationCode: true, nameOnCertificate: true, issuedAt: true, revokedAt: true } },
    },
  });

  return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), data }, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="my-data.json"`,
      "Cache-Control": "no-store",
    },
  });
}
