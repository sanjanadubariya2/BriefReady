import { looksLikeWav, MAX_CHUNK_BYTES } from "@/lib/audio";
import { checkLimit, clientId } from "@/lib/ratelimit";
import { getAuthedContext } from "@/lib/supabase/server";
import { transcribeChunk, transcriptionConfigured } from "@/lib/transcribe";

// POST /api/call/transcribe (multipart: audio = one WAV chunk of ~10 s)
// -> { text }. The audio is sent to the speech model and then dropped: never stored or logged.
export const maxDuration = 30;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export async function POST(req: Request) {
  if (!transcriptionConfigured()) {
    return json({ error: "unavailable", message: "Live transcription needs a Gemini, Groq or OpenAI key on the server." }, 503);
  }
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_CHUNK_BYTES + 4096) return json({ error: "too_large" }, 413);

  // Signed-in users get a longer daily allowance than guests.
  const ctx = await getAuthedContext();
  const key = ctx?.userId ?? clientId(req);
  for (const [name, max, windowSec] of [
    ["stt-m", 30, 60],
    ["stt-d", ctx ? 900 : 360, 86_400],
  ] as const) {
    const v = await checkLimit(name, key, max, windowSec);
    if (!v.ok) return json({ error: "rate_limited", retryAfter: v.retryAfter }, 429, { "Retry-After": String(v.retryAfter) });
  }

  let audio: Uint8Array;
  try {
    const form = await req.formData();
    const file = form.get("audio");
    if (!(file instanceof Blob) || file.size > MAX_CHUNK_BYTES) return json({ error: "invalid_input" }, 400);
    audio = new Uint8Array(await file.arrayBuffer());
  } catch {
    return json({ error: "invalid_input" }, 400);
  }
  if (!looksLikeWav(audio)) return json({ error: "invalid_input" }, 400);

  const text = await transcribeChunk(audio, req.signal);
  if (text === null) return json({ error: "transcription_failed" }, 502);
  return json({ text });
}

// GET /api/call/transcribe -> { available } so the call page can say up front whether it can transcribe.
export async function GET() {
  return json({ available: transcriptionConfigured() });
}
