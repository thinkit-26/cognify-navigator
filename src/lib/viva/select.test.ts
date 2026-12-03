import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adaptiveQuestionLimit, selectQuestions, type BankQuestion } from "./select";

// The 81-question bank the viva started with (also seeded into viva_questions).
const BANK: BankQuestion[] = JSON.parse(readFileSync("Oral_bot/backend/data/filtered_question_bank.json", "utf8"));

const topicsFor = (ch: number) => [...new Set(BANK.filter((q) => q.chapter_no === ch).map((q) => q.topic))].sort();
const allChapters = () => [...new Set(BANK.map((q) => q.chapter_no))].sort((a, b) => a - b);
const allTopics = () => [...new Set(BANK.map((q) => q.topic))].sort();

function seeded(seed: number) {
  // mulberry32
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const select = (chapters: number[], topics: string[], limit?: number, seed = 7) =>
  selectQuestions(BANK, chapters, topics, limit, seeded(seed));

function noRepeats(selected: BankQuestion[]) {
  assert.equal(new Set(selected.map((q) => q.concept)).size, selected.length);
  assert.equal(new Set(selected.map((q) => q.id)).size, selected.length);
}

test("adaptive length examples", () => {
  assert.equal(adaptiveQuestionLimit(0, 0), 0);
  assert.equal(adaptiveQuestionLimit(1, 6), 6);
  assert.equal(adaptiveQuestionLimit(1, 11), 8);
  assert.equal(adaptiveQuestionLimit(5, 13), 10);
  assert.equal(adaptiveQuestionLimit(6, 28), 12);
  assert.equal(adaptiveQuestionLimit(15, 59), 20);
  assert.equal(adaptiveQuestionLimit(25, 100), 25);
});

test("a chapter's topics are all covered, with no repeated concept", () => {
  for (const ch of [1, 2]) {
    const picked = select([ch], topicsFor(ch));
    assert.equal(picked.length, 10);
    assert.deepEqual(new Set(picked.map((q) => q.topic)), new Set(topicsFor(ch)));
    noRepeats(picked);
  }
});

test("all chapters: 20 questions covering every topic", () => {
  const picked = select(allChapters(), allTopics());
  assert.equal(picked.length, 20);
  assert.deepEqual(new Set(picked.map((q) => q.topic)), new Set(allTopics()));
  noRepeats(picked);
});

test("small and single topics", () => {
  assert.equal(select([4], topicsFor(4)).length, 6); // capped by its concepts
  const one = select([2], ["RESISTANCE & RESISTIVITY"]);
  assert.equal(one.length, 8); // the minimum
  noRepeats(one);
});

test("an explicit limit cannot drop a selected topic", () => {
  const picked = select([1], topicsFor(1), 1);
  assert.deepEqual(new Set(picked.map((q) => q.topic)), new Set(topicsFor(1)));
});

test("unknown selection is empty; a seed reproduces the same paper", () => {
  assert.deepEqual(select([99], ["not a topic"]), []);
  assert.deepEqual(select([1], topicsFor(1), undefined, 42).map((q) => q.id), select([1], topicsFor(1), undefined, 42).map((q) => q.id));
  for (const ch of allChapters()) noRepeats(select([ch], topicsFor(ch)));
});
