import "server-only";
import { randomUUID } from "node:crypto";
import {
  detectAudioType, expiryFrom, extensionFor, MAX_RECORDING_BYTES, MAX_RECORDINGS_PER_DAY, MAX_REFERENCE_BYTES, VOICE_NOTICE_VERSION,
} from "@/lib/audio";
import { can } from "@/lib/auth/rbac";
import { canEditCourse } from "@/lib/course-rules";
import { db } from "./db";
import { enroll, touchActivity } from "./progress";
import type { CurrentUser } from "./session";
import { storage } from "./storage";

/**
 * Audio for recitation practice.
 * - Reference recordings: uploaded by a course's teacher; public once a course using them is published.
 * - Learner recordings: sent only when the learner chooses; visible to the learner and the
 *   course's teacher (or a platform admin); deleted after RECORDING_RETENTION_DAYS, when the
 *   learner deletes them, or with the account. Never used to train anything.
 */

export class AudioError extends Error {
  constructor(public code: "forbidden" | "not-found" | "too-large" | "not-audio" | "empty" | "no-consent" | "no-rights" | "too-many" | "bad-reciter") {
    super(code);
  }
}

async function readUpload(file: unknown, maxBytes: number) {
  if (!(file instanceof Blob) || file.size === 0) throw new AudioError("empty");
  if (file.size > maxBytes) throw new AudioError("too-large");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectAudioType(bytes);
  if (!mime) throw new AudioError("not-audio");
  return { bytes, mime };
}

async function store(prefix: string, upload: { bytes: Uint8Array; mime: keyof typeof extensionFor }) {
  const key = `${prefix}/${randomUUID()}.${extensionFor[upload.mime]}`;
  await storage().put(key, upload.bytes, upload.mime);
  return key;
}

/** Deletes asset rows and their stored files. Files first: a leftover row is harmless, a leftover file is not. */
export async function deleteAudioAssets(ids: string[]) {
  if (ids.length === 0) return 0;
  const assets = await db.audioAsset.findMany({ where: { id: { in: ids } }, select: { id: true, storageKey: true } });
  for (const a of assets) await storage().delete(a.storageKey);
  await db.audioAsset.deleteMany({ where: { id: { in: assets.map((a) => a.id) } } });
  return assets.length;
}

// ───────────── Reference recordings (teachers) ─────────────

export async function saveReference(user: CurrentUser, lessonId: string, file: unknown, reciter: string, rightsConfirmed: boolean) {
  const lesson = await db.lesson.findUnique({
    where: { id: lessonId },
    select: { module: { select: { course: { select: { id: true, ownerId: true, status: true, isTemplate: true } } } } },
  });
  if (!lesson || !canEditCourse(user.grants, user.id, lesson.module.course)) throw new AudioError("forbidden");
  if (!rightsConfirmed) throw new AudioError("no-rights");
  const name = reciter.trim();
  if (name.length < 2 || name.length > 120) throw new AudioError("bad-reciter");
  const upload = await readUpload(file, MAX_REFERENCE_BYTES);
  const storageKey = await store("reference", upload);
  try {
    return await db.audioAsset.create({
      data: {
        kind: "LESSON", storageKey, mimeType: upload.mime, sizeBytes: upload.bytes.length,
        uploadedById: user.id, reciter: name, rightsConfirmedAt: new Date(),
      },
      select: { id: true, reciter: true },
    });
  } catch (e) {
    await storage().delete(storageKey);
    throw e;
  }
}

// ───────────── Learner recordings ─────────────

export async function hasVoiceConsent(userId: string) {
  return !!(await db.consentRecord.findFirst({
    where: { userId, kind: "VOICE_RECORDING", version: VOICE_NOTICE_VERSION, withdrawnAt: null },
    select: { id: true },
  }));
}

async function recitationBlock(blockId: string) {
  const block = await db.lessonBlock.findUnique({
    where: { id: blockId },
    select: { type: true, lesson: { select: { module: { select: { course: { select: { id: true, status: true } } } } } } },
  });
  if (!block || block.type !== "RECITATION" || block.lesson.module.course.status !== "PUBLISHED") throw new AudioError("not-found");
  return { courseId: block.lesson.module.course.id };
}

/** Deletes a learner's earlier takes for a block that the teacher hasn't answered yet. */
async function removeUnreviewedTakes(userId: string, blockId: string) {
  const old = await db.submission.findMany({
    where: { userId, blockId, kind: "RECITATION", status: "SUBMITTED" },
    select: { id: true, audioId: true },
  });
  await deleteAudioAssets(old.flatMap((s) => (s.audioId ? [s.audioId] : [])));
  await db.submission.deleteMany({ where: { id: { in: old.map((s) => s.id) } } });
}

export async function saveRecitation(userId: string, blockId: string, file: unknown, consentGiven: boolean, timeZone?: string | null) {
  const { courseId } = await recitationBlock(blockId);
  if (!(await hasVoiceConsent(userId))) {
    if (!consentGiven) throw new AudioError("no-consent");
    await db.consentRecord.create({ data: { userId, kind: "VOICE_RECORDING", version: VOICE_NOTICE_VERSION } });
  }
  const today = await db.audioAsset.count({
    where: { uploadedById: userId, kind: "SUBMISSION", createdAt: { gte: new Date(Date.now() - 86_400_000) } },
  });
  if (today >= MAX_RECORDINGS_PER_DAY) throw new AudioError("too-many");

  const upload = await readUpload(file, MAX_RECORDING_BYTES);
  await removeUnreviewedTakes(userId, blockId);
  const storageKey = await store(`recordings/${userId.toLowerCase().replace(/[^a-z0-9]/g, "")}`, upload);
  try {
    await db.$transaction(async (tx) => {
      const asset = await tx.audioAsset.create({
        data: { kind: "SUBMISSION", storageKey, mimeType: upload.mime, sizeBytes: upload.bytes.length, uploadedById: userId, expiresAt: expiryFrom(new Date()) },
      });
      await tx.submission.create({ data: { userId, blockId, kind: "RECITATION", audioId: asset.id } });
    });
  } catch (e) {
    await storage().delete(storageKey);
    throw e;
  }
  await enroll(userId, courseId);
  await touchActivity(userId, timeZone);
}

export function latestRecitation(userId: string, blockId: string) {
  return db.submission.findFirst({
    where: { userId, blockId, kind: "RECITATION" },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true, feedback: true, createdAt: true, audio: { select: { id: true, expiresAt: true } } },
  });
}

/** The learner deletes their own recording (the teacher's written feedback goes with it). */
export async function deleteMyRecitation(userId: string, submissionId: string) {
  const sub = await db.submission.findFirst({ where: { id: submissionId, userId, kind: "RECITATION" }, select: { id: true, audioId: true } });
  if (!sub) throw new AudioError("not-found");
  if (sub.audioId) await deleteAudioAssets([sub.audioId]);
  await db.submission.delete({ where: { id: sub.id } });
}

/** For account deletion: every recording the user made, file and row. */
export async function deleteUserRecordings(userId: string) {
  const assets = await db.audioAsset.findMany({ where: { uploadedById: userId, kind: "SUBMISSION" }, select: { id: true } });
  return deleteAudioAssets(assets.map((a) => a.id));
}

/**
 * For account deletion: reference recordings the user uploaded that no remaining course uses.
 * (Ones still used by a kept, published course stay with that course.)
 */
export async function deleteUnusedReferences(userId: string) {
  const assets = await db.audioAsset.findMany({ where: { uploadedById: userId, kind: "LESSON" }, select: { id: true } });
  const unused: string[] = [];
  for (const a of assets) if ((await coursesUsingReference(a.id)).length === 0) unused.push(a.id);
  return deleteAudioAssets(unused);
}

// ───────────── Serving ─────────────

/** Courses whose recitation blocks use this reference recording. */
function coursesUsingReference(audioId: string) {
  return db.course.findMany({
    where: { modules: { some: { lessons: { some: { blocks: { some: { type: "RECITATION", data: { path: ["referenceAudioId"], equals: audioId } } } } } } } },
    select: { status: true, ownerId: true },
  });
}

/**
 * Who may hear a recording. Returns the asset and whether it may be cached publicly,
 * or null (answer 404 so private recordings are not discoverable).
 */
export async function audioForRequest(user: CurrentUser | null, id: string) {
  const asset = await db.audioAsset.findUnique({
    where: { id },
    select: { id: true, kind: true, storageKey: true, mimeType: true, uploadedById: true, expiresAt: true },
  });
  if (!asset || (asset.expiresAt && asset.expiresAt <= new Date())) return null;

  if (asset.kind === "LESSON") {
    const courses = await coursesUsingReference(asset.id);
    if (courses.some((c) => c.status === "PUBLISHED")) return { asset, isPublic: true };
    if (!user) return null;
    const allowed =
      asset.uploadedById === user.id ||
      courses.some((c) => c.ownerId === user.id) ||
      can(user.grants, "course.editAny") ||
      (can(user.grants, "course.review") && courses.length > 0);
    return allowed ? { asset, isPublic: false } : null;
  }

  if (asset.kind === "SUBMISSION") {
    if (!user) return null;
    if (asset.uploadedById === user.id || can(user.grants, "course.editAny")) return { asset, isPublic: false };
    const teaches = await db.submission.findFirst({
      where: { audioId: asset.id, block: { lesson: { module: { course: { ownerId: user.id } } } } },
      select: { id: true },
    });
    return teaches ? { asset, isPublic: false } : null;
  }
  return null;
}

// ───────────── Retention ─────────────

/** Deletes expired learner recordings and reference uploads that no block uses (after a day's grace). */
export async function purgeAudio(now = new Date()) {
  const expired = await db.audioAsset.findMany({ where: { kind: "SUBMISSION", expiresAt: { lte: now } }, select: { id: true } });
  const candidates = await db.audioAsset.findMany({
    where: { kind: "LESSON", createdAt: { lt: new Date(now.getTime() - 86_400_000) } },
    select: { id: true },
  });
  const orphans: string[] = [];
  for (const c of candidates) if ((await coursesUsingReference(c.id)).length === 0) orphans.push(c.id);
  return { expired: await deleteAudioAssets(expired.map((a) => a.id)), orphans: await deleteAudioAssets(orphans) };
}
