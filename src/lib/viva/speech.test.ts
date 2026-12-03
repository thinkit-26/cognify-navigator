import { test } from "node:test";
import assert from "node:assert/strict";
import { pickVoice } from "./speech";

const v = (name: string, lang: string) => ({ name, lang });

test("prefers natural, then Google, then enhanced voices, never novelty ones", () => {
  const voices = [v("Zarvox", "en-US"), v("Samantha", "en-US"), v("Daniel (Enhanced)", "en-GB"), v("Google UK English Female", "en-GB")];
  assert.equal(pickVoice(voices)?.name, "Google UK English Female");
  assert.equal(pickVoice([...voices, v("Microsoft Neerja Online (Natural)", "en-IN")])?.name, "Microsoft Neerja Online (Natural)");
  assert.equal(pickVoice([v("Albert", "en-US"), v("Bad News", "en-US")]), null);
});

test("picks only the paper's language and prefers Indian English among equals", () => {
  assert.equal(pickVoice([v("Amelie", "fr-FR"), v("Rishi", "en_IN"), v("Alex", "en-US")])?.name, "Rishi");
  assert.equal(pickVoice([v("Amelie", "fr-FR")]), null);
});
