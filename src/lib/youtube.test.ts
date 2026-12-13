import assert from "node:assert/strict";
import { test } from "node:test";
import { youtubeId } from "./youtube";

test("reads the id from the usual YouTube links", () => {
  for (const link of [
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=30s",
    "https://youtu.be/dQw4w9WgXcQ?si=abc",
    "youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube.com/live/dQw4w9WgXcQ",
    "  https://www.youtube.com/embed/dQw4w9WgXcQ  ",
  ])
    assert.equal(youtubeId(link), "dQw4w9WgXcQ", link);
});

test("rejects anything that is not a YouTube video", () => {
  for (const link of ["", "hello", "javascript:alert(1)", "https://evil.com/watch?v=dQw4w9WgXcQ", "https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ", "https://www.youtube.com/@channel", "https://youtu.be/short"])
    assert.equal(youtubeId(link), null, link);
});
