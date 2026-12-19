import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { Term } from "@/lib/quiz";
import { db } from "./db";
import { GURBANI_TAG } from "./gurbani";

export interface ResolvedTerm {
  text: string;
  /** Set when the term is a word from a sourced Gurbani line. */
  gurbani?: { ang: number; attribution: string };
}

export const termKey = (t: { lineId: string; wordIndex: number }) => `${t.lineId}#${t.wordIndex}`;

/** Splits a sourced line into words (spaces only — the text itself is never altered). */
export function wordsOf(gurmukhi: string): string[] {
  return gurmukhi.split(/\s+/).filter(Boolean);
}

/** Words from verified sourced lines, keyed "lineId#wordIndex". Missing refs are absent. */
export async function resolveLineWords(refs: { lineId: string; wordIndex: number }[]) {
  "use cache";
  cacheTag(GURBANI_TAG);
  cacheLife("days");
  const lines = await db.gurbaniLine.findMany({
    where: { id: { in: [...new Set(refs.map((r) => r.lineId))] }, source: { licenseStatus: "VERIFIED_ALLOWED" } },
    select: { id: true, gurmukhi: true, ang: true, source: { select: { attribution: true } } },
  });
  const byId = new Map(lines.map((l) => [l.id, l]));
  const out: Record<string, ResolvedTerm> = {};
  for (const r of refs) {
    const line = byId.get(r.lineId);
    const word = line ? wordsOf(line.gurmukhi)[r.wordIndex] : undefined;
    if (line && word) out[termKey(r)] = { text: word, gurbani: { ang: line.ang, attribution: line.source.attribution } };
  }
  return out;
}

export function resolveTerm(t: Term, resolved: Record<string, ResolvedTerm>): ResolvedTerm | null {
  return "text" in t ? { text: t.text } : resolved[termKey(t)] ?? null;
}

/** Validates line references at authoring time: verified line and a real word index. */
export async function invalidLineRefs(terms: Term[]): Promise<string[]> {
  const refs = terms.filter((t): t is { lineId: string; wordIndex: number } => "lineId" in t);
  if (refs.length === 0) return [];
  const resolved = await resolveLineWords(refs);
  return refs.filter((r) => !resolved[termKey(r)]).map((r) => `@${r.lineId}#${r.wordIndex}`);
}
