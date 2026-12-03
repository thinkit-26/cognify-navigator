// Picks a balanced, non-repeating question set for a viva (ported from the old Python backend).
//
// Questions sharing a `concept` are variants of one idea and never appear in the same viva. Every
// selected topic gets a question before any topic gets a second one. Length is adaptive: 2 per
// topic, at least 8 and at most 20, but never fewer than the number of topics and never more than
// the number of unique concepts.

export const QUESTIONS_PER_TOPIC = 2;
export const MIN_QUESTIONS = 8;
export const MAX_QUESTIONS = 20;

export interface BankQuestion {
  id: number;
  chapter_no: number;
  topic: string;
  concept: string | null;
}

export function adaptiveQuestionLimit(topicCount: number, uniqueConcepts: number): number {
  if (topicCount <= 0 || uniqueConcepts <= 0) return 0;
  const target = Math.max(MIN_QUESTIONS, Math.min(MAX_QUESTIONS, QUESTIONS_PER_TOPIC * topicCount));
  return Math.min(uniqueConcepts, Math.max(topicCount, target));
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function selectQuestions<Q extends BankQuestion>(
  questions: Q[],
  chapters: number[],
  topics: string[],
  limit?: number,
  rand: () => number = Math.random,
): Q[] {
  if (limit !== undefined && limit <= 0) return [];
  const chapterSet = new Set(chapters);
  const topicSet = new Set(topics);

  // topic -> concept -> variants
  const buckets = new Map<string, Map<string, Q[]>>();
  for (const q of questions) {
    if (!chapterSet.has(q.chapter_no) || !topicSet.has(q.topic)) continue;
    const key = `${q.chapter_no}\u0000${q.topic}`;
    const concept = q.concept || `question:${q.id}`;
    const concepts = buckets.get(key) ?? new Map<string, Q[]>();
    buckets.set(key, concepts);
    concepts.set(concept, [...(concepts.get(concept) ?? []), q]);
  }
  if (!buckets.size) return [];

  const topicCount = buckets.size;
  const uniqueConcepts = [...buckets.values()].reduce((n, c) => n + c.size, 0);
  const target =
    limit === undefined
      ? adaptiveQuestionLimit(topicCount, uniqueConcepts)
      : Math.max(Math.max(1, Math.min(limit, uniqueConcepts)), Math.min(topicCount, uniqueConcepts));
  if (target <= 0) return [];

  // One shuffled queue of concept groups per topic; at most one question from each group.
  const queues = new Map<string, Q[][]>();
  for (const [key, concepts] of buckets) {
    const groups = shuffle([...concepts.values()].map((g) => shuffle([...g], rand)), rand);
    queues.set(key, groups);
  }
  const cursors = new Map([...queues.keys()].map((k) => [k, 0]));
  const keys = [...queues.keys()];
  const selected: Q[] = [];

  // Pass 1 covers every topic; later passes add depth round-robin, one new concept per topic.
  for (let added = true; selected.length < target && added; ) {
    added = false;
    for (const key of shuffle([...keys], rand)) {
      if (selected.length >= target) break;
      const at = cursors.get(key)!;
      const groups = queues.get(key)!;
      if (at < groups.length) {
        selected.push(groups[at][0]);
        cursors.set(key, at + 1);
        added = true;
      }
    }
  }

  // A random order keeps repeat attempts from feeling like the same paper.
  return shuffle(selected, rand);
}
