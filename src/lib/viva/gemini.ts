// Gemini REST calls for server functions only. The key (GEMINI_API_KEY, a Cloudflare secret) is read
// per request and never reaches the browser.

export const GEMINI_MODEL = "gemini-3.5-flash";
const RETRY_STATUSES = new Set([429, 503]);

interface Options {
  systemInstruction?: string;
  /** Tries in all; busy answers (429/503) wait 3 s, 6 s… before the next. */
  attempts?: number;
  /** Per try, so a stuck call cannot hold a student's answer forever. */
  timeoutMs?: number;
}

export const geminiConfigured = () => !!process.env.GEMINI_API_KEY;

/** One Gemini call that must answer in the given JSON shape. */
export async function askGemini<T>(parts: unknown[], schema: unknown, opts: Options = {}): Promise<T> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set on the server.");
  // GEMINI_API_BASE exists so tests can point this at a stand-in; production leaves it unset.
  const base = process.env.GEMINI_API_BASE || "https://generativelanguage.googleapis.com";
  const attempts = opts.attempts ?? 3;
  const body = JSON.stringify({
    ...(opts.systemInstruction ? { systemInstruction: { parts: [{ text: opts.systemInstruction }] } } : {}),
    contents: [{ parts }],
    generationConfig: { responseMimeType: "application/json", responseSchema: schema },
  });

  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${base}/v1beta/models/${GEMINI_MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body,
      signal: opts.timeoutMs ? AbortSignal.timeout(opts.timeoutMs) : undefined,
    });
    if (res.ok) {
      const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      return JSON.parse(json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "") as T;
    }
    if (!RETRY_STATUSES.has(res.status) || attempt >= attempts) throw new Error(`Gemini answered ${res.status}.`);
    await new Promise((r) => setTimeout(r, 3000 * 2 ** (attempt - 1)));
  }
}
