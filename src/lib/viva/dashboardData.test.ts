import { test } from "node:test";
import assert from "node:assert/strict";
import { buildClassReport, flagSummary, followUpOutcome, practicePlan, topicResults, verdictOf } from "./dashboardData";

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

test("struggling topics name the students below the threshold", () => {
  const s = (id: string, user: string) => ({ session_id: id, user_id: user, status: "completed", overall_score: 50, started_at: "2026-12-01T10:00:00Z", completed_at: "2026-12-01T10:10:00Z" }) as never;
  const a = (session: string, user: string, ok: boolean) => ({ id: Math.random().toString(), session_id: session, user_id: user, topic: "LIGHT", is_correct: ok });
  // u1 0 of 2, u2 2 of 3: the class is at 40%, only u1 is under 60%
  const c = buildClassReport(
    [s("s1", "u1"), s("s2", "u2")],
    [a("s1", "u1", false), a("s1", "u1", false), a("s2", "u2", true), a("s2", "u2", true), a("s2", "u2", false)],
  );
  assert.equal(c.struggling.length, 1);
  assert.equal(c.struggling[0].students, 2);
  assert.deepEqual(c.struggling[0].weak, ["u1"]);
});

test("flag summary counts flags per student, most first", () => {
  const sessions = [
    { session_id: "a", user_id: "u1" },
    { session_id: "b", user_id: "u1" },
    { session_id: "c", user_id: "u2" },
  ];
  const r = flagSummary(sessions, {
    a: [{ kind: "tab_hidden", at: "2026-12-01T10:00:00Z" }],
    c: [
      { kind: "paste", at: "2026-12-02T10:00:00Z" },
      { kind: "tab_hidden", at: "2026-12-03T10:00:00Z" },
    ],
    zz: [{ kind: "paste", at: "2026-12-04T10:00:00Z" }], // not in the list: ignored
  });
  assert.deepEqual(r.map((x) => [x.userId, x.total, x.flaggedVivas, x.vivas]), [
    ["u2", 2, 1, 1],
    ["u1", 1, 1, 2],
  ]);
  assert.deepEqual(r[0].kinds, { paste: 1, tab_hidden: 1 });
  assert.equal(r[0].last, "2026-12-03T10:00:00Z");
});

test("practice plan keeps the weakest topics still in the bank, with their chapters", () => {
  const bank = [
    { chapter_no: 1, topics: ["REDOX", "DISPLACEMENT"] },
    { chapter_no: 3, topics: ["LIGHT"] },
  ];
  assert.deepEqual(practicePlan(["LIGHT", "GONE", "REDOX", "DISPLACEMENT"], bank, 2), { topics: ["LIGHT", "REDOX"], chapters: [1, 3] });
  assert.deepEqual(practicePlan(["GONE"], bank), { topics: [], chapters: [] });
});
