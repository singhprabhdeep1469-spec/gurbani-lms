import "server-only";
import { can } from "@/lib/auth/rbac";
import { eligibility, generateVerificationCode, validateCertificateName } from "@/lib/certificates";
import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { completedLessonIds } from "./progress";
import type { CurrentUser } from "./session";

/**
 * Course-completion certificates. A certificate records that a learner finished a course
 * on this platform; it is not a religious qualification and carries no Gurbani.
 */

export class CertificateError extends Error {
  constructor(public code: "not-available" | "not-eligible" | "bad-name" | "no-consent" | "revoked") {
    super(code);
  }
}

/** Public base URL used in verification links (the same one magic links use). */
export function siteUrl(): string {
  return (process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

export const verifyUrl = (code: string) => `${siteUrl()}/verify/${code}`;

/** Everything the learner's certificate page needs. Null if the course is not published. */
export async function certificateStatus(userId: string, courseId: string) {
  const course = await db.course.findUnique({
    where: { id: courseId },
    select: {
      id: true, slug: true, title: true, status: true,
      modules: {
        orderBy: { position: "asc" },
        select: {
          lessons: {
            orderBy: { position: "asc" },
            select: {
              id: true, title: true,
              // Only quizzes that have questions count (an empty quiz can't be passed).
              blocks: { where: { type: "QUIZ", questions: { some: {} } }, select: { id: true, data: true } },
            },
          },
        },
      },
    },
  });
  if (!course) return null;
  // A taken-down course: an issued certificate stays viewable and printable; no new ones.
  if (course.status !== "PUBLISHED") {
    if (course.status !== "ARCHIVED") return null;
    const existing = await db.certificate.findUnique({ where: { userId_courseId: { userId, courseId } }, select: { id: true } });
    if (!existing) return null;
  }

  const lessons = course.modules.flatMap((m) => m.lessons);
  const quizBlocks = lessons.flatMap((l) => l.blocks.map((b) => ({ blockId: b.id, lessonId: l.id, data: b.data })));
  const [completed, bests, certificate] = await Promise.all([
    completedLessonIds(userId, courseId),
    db.quizAttempt.groupBy({
      by: ["blockId"],
      where: { userId, blockId: { in: quizBlocks.map((q) => q.blockId) } },
      _max: { score: true },
    }),
    db.certificate.findUnique({ where: { userId_courseId: { userId, courseId } } }),
  ]);
  const best = new Map(bests.map((b) => [b.blockId, b._max.score]));
  const result = eligibility({
    lessonIds: lessons.map((l) => l.id),
    completed,
    quizzes: quizBlocks.map((q) => ({ blockId: q.blockId, lessonId: q.lessonId, best: best.get(q.blockId) ?? null })),
  });
  return { course, lessons, certificate, ...result };
}

/**
 * Issues the learner's certificate. Idempotent: a second call returns the existing one
 * (the printed name is fixed once issued, so a verification link never changes meaning).
 */
export async function issueCertificate(userId: string, courseId: string, rawName: string, acknowledgedPublic: boolean) {
  const status = await certificateStatus(userId, courseId);
  if (!status) throw new CertificateError("not-available");
  if (status.certificate) {
    if (status.certificate.revokedAt) throw new CertificateError("revoked");
    return status.certificate;
  }
  if (!status.eligible) throw new CertificateError("not-eligible");
  if (!acknowledgedPublic) throw new CertificateError("no-consent");
  const name = validateCertificateName(rawName);
  if (!name.ok) throw new CertificateError("bad-name");

  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        const cert = await tx.certificate.create({
          data: { userId, courseId, nameOnCertificate: name.name, verificationCode: generateVerificationCode() },
        });
        await tx.auditLog.create({
          data: { actorId: userId, action: "certificate.issue", entity: "certificate", entityId: cert.id, meta: { courseId } },
        });
        return cert;
      });
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
      // Either a concurrent double-submit (return the winner) or a code collision (retry).
      const existing = await db.certificate.findUnique({ where: { userId_courseId: { userId, courseId } } });
      if (existing) return existing;
      if (attempt >= 3) throw e;
    }
  }
}

/** Public lookup for the verification page and PDF. Never exposes the learner's email or id. */
export async function certificateByCode(code: string) {
  return db.certificate.findUnique({
    where: { verificationCode: code },
    select: {
      verificationCode: true, nameOnCertificate: true, issuedAt: true, revokedAt: true,
      course: { select: { title: true, slug: true } },
    },
  });
}

export type PublicCertificate = NonNullable<Awaited<ReturnType<typeof certificateByCode>>>;

/** Course owners and super admins may see and revoke a course's certificates. */
async function manageableCourse(user: CurrentUser, courseId: string) {
  const course = await db.course.findUnique({ where: { id: courseId }, select: { id: true, ownerId: true, title: true } });
  if (!course) return null;
  return course.ownerId === user.id || can(user.grants, "course.editAny") ? course : null;
}

export async function certificatesForCourse(user: CurrentUser, courseId: string) {
  const course = await manageableCourse(user, courseId);
  if (!course) return null;
  const certificates = await db.certificate.findMany({
    where: { courseId },
    orderBy: { issuedAt: "desc" },
    select: { id: true, nameOnCertificate: true, verificationCode: true, issuedAt: true, revokedAt: true, revokedReason: true },
  });
  return { course, certificates };
}

/** Revokes a certificate (e.g. issued in error). The reason is kept private; the public page only says "revoked". */
export async function revokeCertificate(user: CurrentUser, certificateId: string, reason: string) {
  const cert = await db.certificate.findUnique({ where: { id: certificateId }, select: { id: true, courseId: true, revokedAt: true } });
  if (!cert || !(await manageableCourse(user, cert.courseId))) return null;
  if (cert.revokedAt) return cert;
  const trimmed = reason.trim().slice(0, 500);
  if (!trimmed) throw new CertificateError("bad-name");
  const [updated] = await db.$transaction([
    db.certificate.update({ where: { id: cert.id }, data: { revokedAt: new Date(), revokedReason: trimmed } }),
    db.auditLog.create({
      data: { actorId: user.id, action: "certificate.revoke", entity: "certificate", entityId: cert.id, meta: { reason: trimmed } },
    }),
  ]);
  return updated;
}

/** For the dashboard: course id → issued certificate code (not revoked). */
export async function myCertificates(userId: string) {
  const certs = await db.certificate.findMany({ where: { userId, revokedAt: null }, select: { courseId: true, verificationCode: true } });
  return new Map(certs.map((c) => [c.courseId, c.verificationCode]));
}

/** For the dashboard: issued certificates whose course has been taken down. */
export async function certificatesForUnavailableCourses(userId: string) {
  return db.certificate.findMany({
    where: { userId, revokedAt: null, course: { status: { not: "PUBLISHED" } } },
    orderBy: { issuedAt: "desc" },
    select: { courseId: true, course: { select: { title: true } } },
  });
}
