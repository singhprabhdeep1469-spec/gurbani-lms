/**
 * Curriculum path templates. Teachers copy a template and write the lessons.
 *
 * These are TEACHING OUTLINES ONLY: they contain no Gurbani. Every placeholder note
 * starts with [TEMPLATE] and must be replaced before a course can be submitted.
 * Module lists are a starting point for the review panel to correct. Practice differs
 * between traditions (e.g. which banis are in Nitnem), so reviewers decide.
 */
export interface TemplateDef {
  slug: string;
  title: string;
  summary: string;
  level: "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
  modules: { title: string; notes: string }[];
}

export const TEMPLATES: TemplateDef[] = [
  {
    slug: "template-foundations",
    title: "Foundations: Gurmukhi, Mool Mantar and Japji Sahib",
    summary: "Learn to read Gurmukhi script, then the Mool Mantar and the opening of Japji Sahib with meanings.",
    level: "BEGINNER",
    modules: [
      { title: "Gurmukhi script: Painti Akhri (the 35 letters)", notes: "Introduce the letters in rows, with audio for each. Practise recognition before writing." },
      { title: "Laga matra (vowel signs)", notes: "Introduce each vowel sign with simple words. Add matching practice." },
      { title: "Reading Gurbani respectfully", notes: "Explain satkar: covering the head, clean hands, careful pronunciation, and asking a Giani when unsure." },
      { title: "Mool Mantar", notes: "Add the Mool Mantar as a Gurbani passage from the library. Teach word by word with a reviewed commentary." },
      { title: "Japji Sahib: structure and Pauris", notes: "Explain the structure, then one lesson per Pauri with a Gurbani passage, meanings and pronunciation audio." },
    ],
  },
  {
    slug: "template-nitnem",
    title: "Nitnem Banis with meanings",
    summary: "The daily prayers: what each bani is, when it is read, and its meaning.",
    level: "BEGINNER",
    modules: [
      { title: "What is Nitnem?", notes: "Explain daily practice. Reviewers: confirm the banis and their order for your sangat's practice (Sikh Rehat Maryada and some traditions differ)." },
      { title: "Japji Sahib", notes: "Overview and selected passages with meanings." },
      { title: "Jaap Sahib", notes: "Overview and selected passages with meanings." },
      { title: "Tav Prasad Savaiye", notes: "Overview and selected passages with meanings." },
      { title: "Chaupai Sahib", notes: "Overview and selected passages with meanings." },
      { title: "Anand Sahib", notes: "Overview and selected passages with meanings." },
      { title: "Rehras Sahib", notes: "Overview and selected passages with meanings." },
      { title: "Kirtan Sohila", notes: "Overview and selected passages with meanings." },
    ],
  },
  {
    slug: "template-structure",
    title: "The structure of Sri Guru Granth Sahib Ji",
    summary: "How the Granth is organised: Angs, Raags, authors and how authorship is shown.",
    level: "INTERMEDIATE",
    modules: [
      { title: "Overview and navigating by Ang", notes: "Explain the opening section, the Raag sections and the closing section." },
      { title: "The Raag system", notes: "How bani is arranged by Raag. Link to the Raag & Kirtan path." },
      { title: "Bani of the Gurus and the Mahala headings", notes: "How headings show authorship." },
      { title: "Bhagat Bani", notes: "Introduce the Bhagats whose bani is included, and why." },
      { title: "Bhatt Bani and other contributors", notes: "Introduce the Bhatts and other contributors." },
    ],
  },
  {
    slug: "template-core-concepts",
    title: "Core concepts in Gurbani",
    summary: "Naam, Hukam, Sewa, Simran, Haumai, Kirat and Sangat, each grounded in specific passages.",
    level: "INTERMEDIATE",
    modules: ["Naam", "Hukam", "Sewa", "Simran", "Haumai", "Kirat", "Sangat"].map((c) => ({
      title: c,
      notes: `Ground every point about ${c} in Gurbani passages from the library (with Ang). Label interpretation as commentary.`,
    })),
  },
  {
    slug: "template-raag-kirtan",
    title: "Raag and Kirtan basics",
    summary: "What a Raag is, rhythm, listening to kirtan, and singing a simple shabad.",
    level: "BEGINNER",
    modules: [
      { title: "What is a Raag?", notes: "Mood, time of day and season, with audio examples (licensed)." },
      { title: "Rhythm (taal) basics", notes: "Introduce common taals with audio." },
      { title: "Listening to Kirtan", notes: "Guided listening. Use only recordings with permission." },
      { title: "Singing a simple shabad", notes: "Step-by-step with a teacher's recording." },
    ],
  },
  {
    slug: "template-sehaj-paath",
    title: "Sehaj Paath: guided reading of the full Granth",
    summary: "Read Sri Guru Granth Sahib Ji at your own pace with a tracker and pronunciation support.",
    level: "INTERMEDIATE",
    modules: [
      { title: "Preparing for Sehaj Paath", notes: "Respect, practice and planning. Reviewers: confirm the maryada guidance for starting and completing a paath for your sangat." },
      { title: "Reading plan and Ang tracker", notes: "How to use the tracker and choose a daily pace." },
      { title: "Pronunciation support", notes: "Link to Santhiya practice. Encourage asking a Giani." },
      { title: "Completing the Paath", notes: "Guidance on completion (reviewers to confirm)." },
    ],
  },
  {
    slug: "template-teacher-training",
    title: "Teacher training",
    summary: "For teachers and Gianis using the platform: teaching with respect, lesson design, Santhiya and safeguarding.",
    level: "ADVANCED",
    modules: [
      { title: "Teaching Gurbani with respect", notes: "Satkar, sourcing, and labelling commentary." },
      { title: "Designing lessons for different ages", notes: "Children, teens, adults, elders, and non-Punjabi speakers." },
      { title: "Teaching pronunciation (Santhiya)", notes: "Giving feedback on recordings." },
      { title: "Using this platform", notes: "Course builder, review process, sourcing rules." },
      { title: "Safeguarding and child safety", notes: "Your sangat's safeguarding policy, reporting and online conduct." },
    ],
  },
];
