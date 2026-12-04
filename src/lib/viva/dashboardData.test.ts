import { test } from "node:test";
import assert from "node:assert/strict";
import { followUpOutcome, topicResults, verdictOf } from "./dashboardData";

test("verdict comes from is_correct, then any marks at all", () => {
  assert.equal(verdictOf({ is_correct: true, score: 10 }), "correct");
  assert.equal(verdictOf({ is_correct: false, score: 5 }), "partly");
  assert.equal(verdictOf({ is_correct: false, score: 0 }), "incorrect");
  assert.equal(verdictOf({ is_correct: null, score: null }), "incorrect");
});

test("follow-up outcome says whether the reply changed the mark", () => {
  assert.match(followUpOutcome({ score_before_follow_up: 5, follow_up_answer: "because", score: 10 }), /raised the mark from 5 to 10/);
  assert.match(followUpOutcome({ score_before_follow_up: null, follow_up_answer: "not sure", score: 5 }), /stayed at 5\/10/);
  assert.match(followUpOutcome({ follow_up_answer: "  ", score: 5 }), /No reply/);
});

test("topic results group marks per topic, weakest first", () => {
  const r = topicResults([
    { topic: "A", score: 10 },
    { topic: "B", score: 0 },
    { topic: "A", score: 5 },
    { topic: null, score: 10 },
  ]);
  assert.deepEqual(r, [
    { topic: "B", asked: 1, pct: 0 },
    { topic: "A", asked: 2, pct: 75 },
    { topic: "Other", asked: 1, pct: 100 },
  ]);
});
