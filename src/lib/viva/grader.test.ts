import { test } from "node:test";
import assert from "node:assert/strict";
import { GENERIC_FOLLOW_UP, keywordGrade, keywords, safeFollowUp, tokens, keyTerms } from "./grader";

const Q = "What is a balanced chemical equation?";
const KEY = "A balanced chemical equation has an equal number of atoms of each element on both the reactant and product sides.";

test("tokens keep Hindi vowel signs", () => {
  assert.deepEqual(tokens("प्रकाश-संश्लेषण!"), ["प्रकाश", "संश्लेषण"]);
});

test("keywords skip question words and marking notes", () => {
  const ks = keywords("Sun and gas (any two) give heat", "What gives heat?");
  assert.ok(ks.includes("sun") && ks.includes("gas") && !ks.includes("any") && !ks.includes("heat"));
});

test("keyword grader", () => {
  assert.equal(keywordGrade("Name an insect.", "ant", "this is an important thing").status, "incorrect"); // whole words only
  assert.equal(keywordGrade(Q, KEY, "atoms equal").status, "incorrect"); // under 3 words
  const sentence = "It is an equation where the number of atoms of each element is equal on the reactant side and the product side.";
  assert.equal(keywordGrade(Q, KEY, sentence).status, "correct");
  assert.equal(keywordGrade(Q, KEY, "equal number atoms element reactant product sides").status, "partially_correct"); // a list
});

test("a follow-up that leaks the key is replaced", () => {
  const said = "it has the same atoms";
  assert.equal(safeFollowUp("Where are the reactant atoms?", Q, KEY, said), GENERIC_FOLLOW_UP);
  assert.equal(safeFollowUp("Why must the atoms stay the same?", Q, KEY, said), "Why must the atoms stay the same?");
  assert.equal(safeFollowUp("", Q, KEY, said), GENERIC_FOLLOW_UP);
  assert.equal(safeFollowUp("Can you tell me why?", Q, KEY + " It does not tell us.", said), "Can you tell me why?");
});

test("key terms keep the subject words of a question, once each", () => {
  assert.deepEqual(keyTerms("Why is the leaf heated in alcohol? Explain the following terms with one example."), ["leaf", "heated", "alcohol"]);
  assert.deepEqual(keyTerms("What criteria do we use to decide whether something is alive?"), ["criteria", "decide", "whether", "something", "alive"]);
  assert.equal(keyTerms("chlorophyll ".repeat(50)).length, 1);
});
