const ID = /^[\w-]{11}$/;

export const isYoutubeId = (v: string) => ID.test(v);

/** The video id in a pasted YouTube link (watch, youtu.be, Shorts, live or embed), or null if it is not one. */
export function youtubeId(link: string): string | null {
  const s = link.trim();
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m)\./, "");
  const [first, second] = u.pathname.split("/").filter(Boolean);
  let id: string | null | undefined;
  if (host === "youtu.be") id = first;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = first === "watch" ? u.searchParams.get("v") : ["shorts", "live", "embed"].includes(first) ? second : null;
  }
  return id && ID.test(id) ? id : null;
}

export const youtubeWatchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
