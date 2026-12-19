import { expect, test, type Page } from "@playwright/test";
import { cleanup, insertQuizLine, publishCourseByTitle, QUIZ_LINE, removeQuizLine } from "./fixtures";
import { grantRoleCli, signUpAndOnboard } from "./helpers";

const run = String(Date.now());
const prefix = `e2e-qz-${run}`;
const courseTitle = `Quiz course ${run}`;

test.beforeAll(insertQuizLine);
test.afterAll(async () => {
  await cleanup("e2e-qz-");
  await removeQuizLine();
});

const flash = (p: Page) => p.getByTestId("flash").filter({ visible: true });
const formFor = (p: Page, type: string) =>
  p.locator("form").filter({ has: p.locator(`input[name="type"][value="${type}"]`) }).last();

test("quizzes, reflections with feedback, and vocabulary practice", async ({ browser }) => {
  // ── Teacher authors a quiz, a reflection and vocabulary ──
  const teacher = await (await browser.newContext()).newPage();
  const teacherEmail = `${prefix}-teacher@example.test`;
  await signUpAndOnboard(teacher, teacherEmail);
  grantRoleCli(teacherEmail, "TEACHER");
  await teacher.goto("/teach");
  await teacher.getByLabel("Title (English)", { exact: true }).fill(courseTitle);
  await teacher.getByRole("button", { name: "Create course" }).click();
  await teacher.getByLabel("Module title (English)", { exact: true }).fill("Module");
  await teacher.getByRole("button", { name: "Add module" }).click();
  await teacher.getByTestId("module").getByLabel("Lesson title (English)").fill("Quiz lesson");
  await teacher.getByRole("button", { name: "Add lesson" }).click();

  await teacher.getByText("Add content: Quiz").click();
  await formFor(teacher, "QUIZ").getByLabel("Quiz title (English)").fill("Check your understanding");
  await formFor(teacher, "QUIZ").getByRole("button", { name: "Add content" }).click();
  await expect(flash(teacher)).toHaveText("Saved.");

  // A quiz with no questions cannot be submitted for review.
  await teacher.getByRole("link", { name: courseTitle }).click();
  await teacher.getByRole("button", { name: "Submit for review" }).click();
  await expect(flash(teacher)).toContainText("quiz with no questions");
  await teacher.getByRole("link", { name: /1\.1 Quiz lesson/ }).click();

  await teacher.getByText("Add multiple-choice question").first().click();
  await teacher.getByLabel("Question (English)").first().fill("Which option is the right one?");
  await teacher.getByLabel("Options (English), one per line").fill("Alpha\nBeta\nGamma");
  await teacher.getByLabel("Number of the correct option").fill("2");
  await teacher.getByLabel(/Explanation shown after answering/).fill("Beta is right because of the explanation.");
  await teacher.getByRole("button", { name: "Add multiple-choice question" }).click();
  await expect(flash(teacher)).toHaveText("Saved.");

  const addMatching = async (pairs: string) => {
    await teacher.getByText("Add matching question").first().click();
    const form = teacher.locator("form").filter({ has: teacher.getByLabel(/Pairs, one per line/) });
    await form.getByLabel("Question (English)").fill("Match each item to its meaning");
    await form.getByLabel(/Pairs, one per line/).fill(pairs);
    await form.getByRole("button", { name: "Add matching question" }).click();
  };
  await addMatching(`ਕ = kakka\n@${QUIZ_LINE.lineId}#9 = no such word`);
  await expect(flash(teacher)).toContainText("not in the verified Gurbani library");
  await addMatching(`ਕ = kakka\nਖ = khakha\n@${QUIZ_LINE.lineId}#1 = the second word`);
  await expect(flash(teacher)).toHaveText("Saved.");
  await expect(teacher.getByTestId("answer-key-question")).toHaveCount(2);
  await expect(teacher.getByText("betaword").first()).toBeVisible(); // resolved from the sourced line

  await teacher.getByText("Add content: Assignment").click();
  await formFor(teacher, "ASSIGNMENT").getByLabel("Reflection question (English)").fill("What did you learn today?");
  await formFor(teacher, "ASSIGNMENT").getByRole("button", { name: "Add content" }).click();
  await expect(flash(teacher)).toHaveText("Saved.");

  await teacher.getByRole("link", { name: courseTitle }).click();
  await teacher.getByRole("link", { name: "Vocabulary (0)" }).click();
  await teacher.getByLabel(/One per line: term = meaning/).fill(`ਕ = kakka\n@${QUIZ_LINE.lineId}#2 = the third word`);
  await teacher.getByRole("button", { name: "Add words" }).click();
  await expect(teacher.getByTestId("vocab-card")).toHaveCount(2);
  await expect(teacher.getByTestId("vocab-card").filter({ hasText: `from Gurbani, Ang ${QUIZ_LINE.ang}` })).toHaveCount(1);
  await publishCourseByTitle(courseTitle);

  // ── Learner ──
  const learner = await (await browser.newContext()).newPage();
  // Published directly in the DB (skipping the cache refresh the review action does),
  // so open the course by URL rather than via the cached catalog list.
  await learner.goto(`/courses/quiz-course-${run}`);
  await learner.getByRole("link", { name: "Start" }).click();
  await expect(learner.getByText("Sign in to check your answers")).toBeVisible();
  // Answers and explanations are not in the page before an attempt.
  const html = await learner.content();
  expect(html).not.toContain("Beta is right because");
  expect(html).not.toContain("Answer key");
  const lessonUrl = learner.url();

  await signUpAndOnboard(learner, `${prefix}-learner@example.test`);
  await learner.goto(lessonUrl);
  await learner.getByRole("radio", { name: "Alpha", exact: true }).check();
  await learner.getByLabel("Choose the meaning: ਕ").selectOption({ label: "kakka" });
  await learner.getByLabel("Choose the meaning: ਖ").selectOption({ label: "khakha" });
  await learner.getByLabel("Choose the meaning: betaword").selectOption({ label: "the second word" });
  await learner.getByRole("button", { name: "Check my answers" }).click();
  const result = learner.getByTestId("quiz-result").filter({ visible: true });
  await expect(result).toContainText("Your score: 50%");
  await expect(result).toContainText("Answer: Beta");
  await expect(result).toContainText("Beta is right because");

  await learner.getByRole("radio", { name: "Beta", exact: true }).check();
  await learner.getByLabel("Choose the meaning: ਕ").selectOption({ label: "kakka" });
  await learner.getByLabel("Choose the meaning: ਖ").selectOption({ label: "khakha" });
  await learner.getByLabel("Choose the meaning: betaword").selectOption({ label: "the second word" });
  await learner.getByRole("button", { name: "Check my answers" }).click();
  await expect(result).toContainText("Your score: 100%");
  await expect(result).toContainText("Best: 100% · 2 attempts");

  await learner.getByLabel("Your reflection").fill("I learned to be patient.");
  await learner.getByRole("button", { name: "Send to my teacher" }).click();
  await expect(learner.getByTestId("reflection").filter({ visible: true })).toContainText("I learned to be patient.");

  // ── Teacher replies privately ──
  await teacher.goto("/teach/submissions");
  const sub = teacher.getByTestId("submission").filter({ hasText: "I learned to be patient." });
  await sub.getByLabel("Your feedback").fill("Lovely reflection, thank you.");
  await sub.getByRole("button", { name: "Send feedback" }).click();
  await expect(teacher.getByTestId("submission").filter({ hasText: "I learned to be patient." })).toHaveCount(0);
  await learner.goto(lessonUrl);
  await expect(learner.getByTestId("feedback").filter({ visible: true })).toContainText("Lovely reflection, thank you.");

  // ── Vocabulary practice (taking the quiz added the course to "My learning") ──
  await learner.goto("/dashboard");
  await expect(learner.getByTestId("enrolled-course")).toContainText(courseTitle);
  await expect(learner.getByTestId("practice-card")).toContainText("2 words to practise");
  await learner.goto("/practice");
  await expect(learner.getByTestId("practice-remaining")).toHaveText("2 to practise now");
  for (const remaining of [2, 1]) {
    await expect(learner.getByTestId("practice-remaining")).toHaveText(`${remaining} to practise now`);
    await expect(learner.getByTestId("practice-meaning")).toBeHidden(); // each card starts hidden
    await learner.getByText("Show meaning").click();
    await expect(learner.getByTestId("practice-meaning")).toBeVisible();
    await learner.getByRole("button", { name: /^Good/ }).click();
  }
  await expect(learner.getByTestId("practice-done")).toHaveText("All done for now. Well done.");
  await expect(learner.getByText(/Next practice:/)).toBeVisible();
});

test("other teachers cannot read a learner's reflections", async ({ page }) => {
  const email = `${prefix}-otherteacher@example.test`;
  await signUpAndOnboard(page, email);
  grantRoleCli(email, "TEACHER");
  await page.goto("/teach/submissions");
  await expect(page.getByText("Nothing is waiting for feedback.")).toBeVisible();
});
