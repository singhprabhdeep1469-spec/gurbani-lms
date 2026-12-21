"use server";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ContentKind, Level } from "@/generated/prisma/enums";
import { ALLOWED_KINDS, AUTHORABLE_BLOCK_TYPES, parseBlock, parseLineIds, type AuthorableBlockType } from "@/lib/blocks";
import { canRevise, canSubmitForReview, reviewReadinessProblems } from "@/lib/course-rules";
import { localizedFromForm, requiredLocalizedTextSchema, localizedTextSchema, slugify } from "@/lib/localized";
import { CATALOG_TAG, courseTag } from "@/server/catalog";
import {
  copyCourse, courseIdOfBlock, courseIdOfLesson, courseIdOfModule, getCourseTree, moveItem,
  nextPosition, openSubmitterId, requireEditableCourse, uniqueCourseSlug, verifiedLineIds,
} from "@/server/courses";
import { db } from "@/server/db";
import { lineRefs, matchingPairsSchema, parseMcqOptions, parsePairs } from "@/lib/quiz";
import { ProgressError } from "@/server/progress";
import { giveFeedback } from "@/server/submissions";
import { invalidLineRefs } from "@/server/terms";
import { addVocab } from "@/server/vocab";
import { requirePermission, requireUser } from "@/server/session";

const LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;
const str = (form: FormData, key: string) => String(form.get(key) ?? "");
const coursePath = (id: string) => `/teach/courses/${id}`;
const lessonPath = (id: string) => `/teach/lessons/${id}`;

function back(path: string, msg: string, detail?: string): never {
  const q = new URLSearchParams({ msg });
  if (detail) q.set("detail", detail.slice(0, 300));
  redirect(`${path}?${q}`);
}

function audit(actorId: string, action: string, entity: string, entityId: string, meta?: object) {
  return db.auditLog.create({ data: { actorId, action, entity, entityId, meta: meta ?? undefined } });
}

// ───────────── Courses ─────────────

export async function createCourse(form: FormData) {
  const user = await requirePermission("course.create");
  const title = requiredLocalizedTextSchema.safeParse(localizedFromForm(form, "title"));
  const summary = localizedTextSchema.safeParse(localizedFromForm(form, "summary"));
  if (!title.success || !summary.success) back("/teach", "invalid", "English title is required");
  const course = await db.course.create({
    data: { slug: await uniqueCourseSlug(title.data.en!), title: title.data, summary: summary.data, ownerId: user.id },
  });
  await audit(user.id, "course.create", "course", course.id);
  redirect(coursePath(course.id));
}

export async function copyTemplate(form: FormData) {
  const user = await requirePermission("course.create");
  const template = await db.course.findFirst({ where: { id: str(form, "templateId"), isTemplate: true } });
  if (!template) back("/teach", "invalid");
  const course = await copyCourse(template.id, user.id);
  await audit(user.id, "course.copy", "course", course.id, { from: template.id });
  redirect(coursePath(course.id));
}

export async function updateCourse(form: FormData) {
  const user = await requireUser();
  const course = await requireEditableCourse(user, str(form, "courseId"));
  const title = requiredLocalizedTextSchema.safeParse(localizedFromForm(form, "title"));
  const summary = localizedTextSchema.safeParse(localizedFromForm(form, "summary"));
  const level = z.enum(LEVELS).safeParse(str(form, "level"));
  if (!title.success || !summary.success || !level.success) back(coursePath(course.id), "invalid", "English title is required");
  await db.course.update({
    where: { id: course.id },
    data: { title: title.data, summary: summary.data, level: level.data as Level },
  });
  back(coursePath(course.id), "saved");
}

export async function submitForReview(form: FormData) {
  const user = await requireUser();
  const tree = await getCourseTree(str(form, "courseId"));
  if (!tree) back("/teach", "invalid");
  if (!canSubmitForReview(user.grants, user.id, tree)) back(coursePath(tree.id), "locked");

  const problems = reviewReadinessProblems(tree);
  const lineIds = tree.modules.flatMap((m) =>
    m.lessons.flatMap((l) => l.blocks.flatMap((b) => (b.type === "SHABAD" ? (b.data as { lineIds: string[] }).lineIds : []))),
  );
  const verified = await verifiedLineIds(lineIds);
  const missing = lineIds.filter((id) => !verified.has(id));
  if (missing.length) problems.push(`Unverified Gurbani lines: ${missing.join(", ")}`);
  if (problems.length) back(coursePath(tree.id), "not-ready", problems.join(" "));

  await db.$transaction([
    db.course.update({ where: { id: tree.id }, data: { status: "IN_REVIEW" } }),
    db.reviewRequest.create({ data: { courseId: tree.id, submittedById: user.id } }),
    audit(user.id, "course.submit", "course", tree.id),
  ]);
  back(coursePath(tree.id), "submitted");
}

export async function withdrawFromReview(form: FormData) {
  const user = await requireUser();
  const course = await db.course.findUnique({ where: { id: str(form, "courseId") } });
  // The owner, or whoever submitted it (e.g. an admin revising a course whose author left).
  if (!course || course.status !== "IN_REVIEW" || (course.ownerId !== user.id && (await openSubmitterId(course.id)) !== user.id)) {
    back("/teach", "locked");
  }
  await db.$transaction([
    db.course.update({ where: { id: course.id }, data: { status: "DRAFT" } }),
    db.reviewRequest.updateMany({
      where: { courseId: course.id, decidedAt: null },
      data: { decision: "DRAFT", notes: "Withdrawn by author", decidedAt: new Date() },
    }),
    audit(user.id, "course.withdraw", "course", course.id),
  ]);
  back(coursePath(course.id), "saved");
}

export async function reviseCourse(form: FormData) {
  const user = await requireUser();
  const course = await db.course.findUnique({ where: { id: str(form, "courseId") } });
  if (!course || !canRevise(user.grants, user.id, course)) back("/teach", "locked");
  await db.$transaction([
    db.course.update({ where: { id: course.id }, data: { status: "DRAFT", publishedAt: null } }),
    audit(user.id, "course.revise", "course", course.id),
  ]);
  updateTag(CATALOG_TAG);
  updateTag(courseTag(course.id));
  back(coursePath(course.id), "saved");
}

// ───────────── Modules ─────────────

export async function addModule(form: FormData) {
  const user = await requireUser();
  const course = await requireEditableCourse(user, str(form, "courseId"));
  const title = requiredLocalizedTextSchema.safeParse(localizedFromForm(form, "title"));
  if (!title.success) back(coursePath(course.id), "invalid", "English title is required");
  await db.module.create({
    data: { courseId: course.id, title: title.data, position: await nextPosition("module", { courseId: course.id }) },
  });
  back(coursePath(course.id), "saved");
}

export async function updateModule(form: FormData) {
  const user = await requireUser();
  const id = str(form, "moduleId");
  const course = await requireEditableCourse(user, await courseIdOfModule(id));
  const title = requiredLocalizedTextSchema.safeParse(localizedFromForm(form, "title"));
  if (!title.success) back(coursePath(course.id), "invalid", "English title is required");
  await db.module.update({ where: { id }, data: { title: title.data } });
  back(coursePath(course.id), "saved");
}

export async function deleteModule(form: FormData) {
  const user = await requireUser();
  const id = str(form, "moduleId");
  const course = await requireEditableCourse(user, await courseIdOfModule(id));
  await db.module.delete({ where: { id } });
  back(coursePath(course.id), "saved");
}

export async function moveModule(form: FormData) {
  const user = await requireUser();
  const id = str(form, "moduleId");
  const course = await requireEditableCourse(user, await courseIdOfModule(id));
  await moveItem("module", id, str(form, "direction") === "up" ? "up" : "down");
  redirect(coursePath(course.id));
}

// ───────────── Lessons ─────────────

export async function addLesson(form: FormData) {
  const user = await requireUser();
  const moduleId = str(form, "moduleId");
  const course = await requireEditableCourse(user, await courseIdOfModule(moduleId));
  const title = requiredLocalizedTextSchema.safeParse(localizedFromForm(form, "title"));
  if (!title.success) back(coursePath(course.id), "invalid", "English title is required");
  const position = await nextPosition("lesson", { moduleId });
  const lesson = await db.lesson.create({
    data: { moduleId, title: title.data, position, slug: `${slugify(title.data.en!)}-${position}` },
  });
  redirect(lessonPath(lesson.id));
}

export async function updateLesson(form: FormData) {
  const user = await requireUser();
  const id = str(form, "lessonId");
  await requireEditableCourse(user, await courseIdOfLesson(id));
  const title = requiredLocalizedTextSchema.safeParse(localizedFromForm(form, "title"));
  const minutes = z.coerce.number().int().min(1).max(240).safeParse(str(form, "estimatedMinutes"));
  if (!title.success || !minutes.success) back(lessonPath(id), "invalid", "English title and 1–240 minutes are required");
  await db.lesson.update({ where: { id }, data: { title: title.data, estimatedMinutes: minutes.data } });
  back(lessonPath(id), "saved");
}

export async function deleteLesson(form: FormData) {
  const user = await requireUser();
  const id = str(form, "lessonId");
  const course = await requireEditableCourse(user, await courseIdOfLesson(id));
  await db.lesson.delete({ where: { id } });
  back(coursePath(course.id), "saved");
}

export async function moveLesson(form: FormData) {
  const user = await requireUser();
  const id = str(form, "lessonId");
  const course = await requireEditableCourse(user, await courseIdOfLesson(id));
  await moveItem("lesson", id, str(form, "direction") === "up" ? "up" : "down");
  redirect(coursePath(course.id));
}

// ───────────── Blocks ─────────────

function blockDataFromForm(type: AuthorableBlockType, form: FormData): unknown {
  switch (type) {
    case "TEXT":
      return { body: localizedFromForm(form, "body") };
    case "SHABAD":
      return { lineIds: parseLineIds(str(form, "lineIds")) };
    case "QUIZ":
      return { title: localizedFromForm(form, "quizTitle") };
    case "ASSIGNMENT":
      return { prompt: localizedFromForm(form, "assignmentPrompt") };
    case "RECITATION": {
      const instructions = localizedFromForm(form, "recInstructions");
      const lineIds = parseLineIds(str(form, "lineIds"));
      return {
        title: localizedFromForm(form, "recTitle"),
        ...(instructions.en || instructions.pa ? { instructions } : {}),
        ...(str(form, "practiceText") ? { practiceText: str(form, "practiceText") } : {}),
        ...(lineIds.length ? { lineIds } : {}),
        ...(str(form, "referenceAudioId") ? { referenceAudioId: str(form, "referenceAudioId"), reciter: "pending" } : {}),
      };
    }
    case "AUDIO":
    case "VIDEO":
      return {
        url: str(form, "url"),
        title: localizedFromForm(form, "mediaTitle"),
        transcript: localizedFromForm(form, "transcript"),
        ...(type === "VIDEO" && str(form, "captionsUrl") ? { captionsUrl: str(form, "captionsUrl") } : {}),
      };
  }
}

async function validatedBlock(form: FormData, returnTo: string) {
  const type = z.enum(AUTHORABLE_BLOCK_TYPES).safeParse(str(form, "type"));
  if (!type.success) back(returnTo, "invalid", "Unknown block type");
  // Types with a single allowed label (Gurbani passage, quiz, assignment) get it automatically.
  const allowed = ALLOWED_KINDS[type.data];
  const kind = (allowed.length === 1 ? allowed[0] : str(form, "contentKind")) as ContentKind;
  const parsed = parseBlock(type.data, kind, blockDataFromForm(type.data, form));
  if (!parsed.ok) back(returnTo, "invalid", parsed.error);
  if (type.data === "RECITATION") {
    const d = parsed.data as { referenceAudioId?: string; reciter?: string };
    if (d.referenceAudioId) {
      // The reciter's name always comes from the upload record, never from the form.
      const asset = await db.audioAsset.findUnique({ where: { id: d.referenceAudioId }, select: { kind: true, reciter: true, uploadedById: true } });
      // A recording whose uploader deleted their account has no name any more (see deleteUserAccount).
      if (asset?.kind !== "LESSON" || (!asset.reciter && asset.uploadedById)) back(returnTo, "invalid", "Reference recording not found");
      if (asset.reciter) d.reciter = asset.reciter;
      else delete d.reciter;
    }
  }
  if (type.data === "SHABAD" || type.data === "RECITATION") {
    const ids = (parsed.data as { lineIds?: string[] }).lineIds ?? [];
    const verified = await verifiedLineIds(ids);
    const missing = ids.filter((id) => !verified.has(id));
    if (missing.length) back(returnTo, "unknown-lines", missing.join(", "));
  }
  return { type: type.data, kind, data: parsed.data };
}

export async function addBlock(form: FormData) {
  const user = await requireUser();
  const lessonId = str(form, "lessonId");
  await requireEditableCourse(user, await courseIdOfLesson(lessonId));
  const block = await validatedBlock(form, lessonPath(lessonId));
  await db.lessonBlock.create({
    data: {
      lessonId,
      type: block.type,
      contentKind: block.kind,
      data: block.data,
      position: await nextPosition("lessonBlock", { lessonId }),
    },
  });
  back(lessonPath(lessonId), "saved");
}

export async function updateBlock(form: FormData) {
  const user = await requireUser();
  const id = str(form, "blockId");
  const { courseId, lessonId } = await courseIdOfBlock(id);
  await requireEditableCourse(user, courseId);
  const existing = await db.lessonBlock.findUniqueOrThrow({ where: { id } });
  form.set("type", existing.type);
  const block = await validatedBlock(form, lessonPath(lessonId));
  await db.lessonBlock.update({ where: { id }, data: { contentKind: block.kind, data: block.data } });
  back(lessonPath(lessonId), "saved");
}

export async function deleteBlock(form: FormData) {
  const user = await requireUser();
  const id = str(form, "blockId");
  const { courseId, lessonId } = await courseIdOfBlock(id);
  await requireEditableCourse(user, courseId);
  await db.lessonBlock.delete({ where: { id } });
  back(lessonPath(lessonId), "saved");
}

export async function moveBlock(form: FormData) {
  const user = await requireUser();
  const id = str(form, "blockId");
  const { courseId, lessonId } = await courseIdOfBlock(id);
  await requireEditableCourse(user, courseId);
  await moveItem("lessonBlock", id, str(form, "direction") === "up" ? "up" : "down");
  redirect(lessonPath(lessonId));
}

// ───────────── Quiz questions ─────────────

async function editableQuizBlock(form: FormData) {
  const user = await requireUser();
  const blockId = str(form, "blockId");
  const { courseId, lessonId } = await courseIdOfBlock(blockId);
  await requireEditableCourse(user, courseId);
  const block = await db.lessonBlock.findUniqueOrThrow({ where: { id: blockId }, select: { type: true } });
  if (block.type !== "QUIZ") back(lessonPath(lessonId), "invalid", "Not a quiz");
  return { blockId, lessonId };
}

export async function addMcqQuestion(form: FormData) {
  const { blockId, lessonId } = await editableQuizBlock(form);
  const prompt = requiredLocalizedTextSchema.safeParse(localizedFromForm(form, "prompt"));
  if (!prompt.success) back(lessonPath(lessonId), "invalid", "English question is required");
  const opts = parseMcqOptions(str(form, "options_en"), str(form, "options_pa"), str(form, "correct"));
  if (!opts.ok) back(lessonPath(lessonId), "invalid", opts.error);
  const explanation = localizedTextSchema.parse(localizedFromForm(form, "explanation"));
  await db.quizQuestion.create({
    data: {
      blockId, type: "MCQ", prompt: prompt.data, options: opts.options, answer: opts.answer,
      explanation: Object.keys(explanation).length ? explanation : undefined,
      position: await nextPosition("quizQuestion", { blockId }),
    },
  });
  back(lessonPath(lessonId), "saved");
}

export async function addMatchingQuestion(form: FormData) {
  const { blockId, lessonId } = await editableQuizBlock(form);
  const prompt = requiredLocalizedTextSchema.safeParse(localizedFromForm(form, "prompt"));
  if (!prompt.success) back(lessonPath(lessonId), "invalid", "English question is required");
  const parsed = parsePairs(str(form, "pairs"), { min: 2, max: 10 });
  if (!parsed.ok) back(lessonPath(lessonId), "invalid", parsed.error);
  const bad = await invalidLineRefs(lineRefs(parsed.pairs.map((p) => p.left)));
  if (bad.length) back(lessonPath(lessonId), "unknown-lines", bad.join(", "));
  const pairs = matchingPairsSchema.parse(parsed.pairs.map((p, i) => ({ id: `p${i + 1}`, ...p })));
  await db.quizQuestion.create({
    data: { blockId, type: "MATCHING", prompt: prompt.data, options: pairs, position: await nextPosition("quizQuestion", { blockId }) },
  });
  back(lessonPath(lessonId), "saved");
}

export async function deleteQuestion(form: FormData) {
  const user = await requireUser();
  const q = await db.quizQuestion.findUnique({ where: { id: str(form, "questionId") }, select: { id: true, blockId: true } });
  if (!q) back("/teach", "invalid");
  const { courseId, lessonId } = await courseIdOfBlock(q.blockId);
  await requireEditableCourse(user, courseId);
  await db.quizQuestion.delete({ where: { id: q.id } });
  back(lessonPath(lessonId), "saved");
}

// ───────────── Vocabulary ─────────────

const vocabPath = (courseId: string) => `/teach/courses/${courseId}/vocab`;

export async function addVocabulary(form: FormData) {
  const user = await requireUser();
  const course = await requireEditableCourse(user, str(form, "courseId"));
  try {
    await addVocab(course.id, str(form, "lines"));
  } catch (e) {
    if (e instanceof ProgressError) back(vocabPath(course.id), "invalid", e.message);
    throw e;
  }
  back(vocabPath(course.id), "saved");
}

export async function deleteVocabulary(form: FormData) {
  const user = await requireUser();
  const card = await db.vocabCard.findUnique({ where: { id: str(form, "cardId") }, select: { id: true, courseId: true } });
  if (!card) back("/teach", "invalid");
  await requireEditableCourse(user, card.courseId);
  await db.vocabCard.delete({ where: { id: card.id } });
  back(vocabPath(card.courseId), "saved");
}

// ───────────── Reflections feedback ─────────────

export async function sendFeedback(form: FormData) {
  const user = await requirePermission("submission.review");
  try {
    await giveFeedback(user, str(form, "submissionId"), str(form, "feedback"));
  } catch (e) {
    if (e instanceof ProgressError) back("/teach/submissions", "invalid", e.message);
    throw e;
  }
  back("/teach/submissions", "saved");
}
