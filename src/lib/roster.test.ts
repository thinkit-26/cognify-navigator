import { test } from "node:test";
import assert from "node:assert/strict";
import { CLASS_OPTIONS, classKey, classLabel } from "./classes";
import { buildRoster, inClass, studentStatus } from "./roster";

test("class reads from plain and older values", () => {
  assert.deepEqual(CLASS_OPTIONS.map(classKey), ["9", "10", "11", "12"]);
  assert.equal(classKey("Class 11, PCM"), "11");
  assert.equal(classKey("110"), null);
  assert.equal(classKey(null), null);
  assert.equal(classLabel("12"), "Class 12");
  assert.equal(classLabel(""), "No class set");
});

test("roster holds the real students only, with their viva results", () => {
  const profiles = [
    { id: "a", full_name: "Asha", class_level: "10" },
    { id: "b", full_name: "  ", class_level: null },
    { id: "t", full_name: "Teacher", class_level: null },
  ];
  const sessions = [
    { user_id: "a", status: "completed", overall_score: "80", started_at: "2026-12-01T10:00:00Z" },
    { user_id: "a", status: "completed", overall_score: 60, started_at: "2026-12-03T10:00:00Z" },
    {
      user_id: "a",
      status: "in_progress",
      overall_score: null,
      started_at: "2026-12-05T10:00:00Z",
    },
    { user_id: "t", status: "completed", overall_score: 100, started_at: "2026-12-02T10:00:00Z" },
  ];
  const r = buildRoster(profiles, new Set(["t"]), sessions);
  assert.deepEqual(
    r.map((s) => s.name),
    ["Asha", "Unnamed student"],
  );
  assert.deepEqual(r[0], {
    id: "a",
    name: "Asha",
    classKey: "10",
    vivas: 2,
    avg: 70,
    last: "2026-12-05T10:00:00Z",
  });
  assert.deepEqual(r[1], {
    id: "b",
    name: "Unnamed student",
    classKey: null,
    vivas: 0,
    avg: null,
    last: null,
  });
  assert.equal(inClass(r, "10").length, 1);
  assert.equal(inClass(r, null).length, 1);
  assert.deepEqual([null, 85, 65, 40].map(studentStatus), [
    "No viva yet",
    "On track",
    "Watch",
    "At risk",
  ]);
});
