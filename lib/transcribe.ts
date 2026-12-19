import "server-only";
import { google } from "@ai-sdk/google";
import { groq } from "@ai-sdk/groq";
import { openai } from "@ai-sdk/openai";
import { transcribe, type TranscriptionModel } from "ai";
import { cleanTranscript } from "./audio";

// Speech to text for the live call assistant. Uses whichever AI key is already set:
// Gemini (default), Groq (Whisper) or OpenAI. Anthropic has no speech model.

type SttProvider = "google" | "groq" | "openai";

const KEY_ENV: Record<SttProvider, string> = {
  google: "GOOGLE_GENERATIVE_AI_API_KEY",
  groq: "GROQ_API_KEY",
  openai: "OPENAI_API_KEY",
};

const DEFAULT_MODELS: Record<SttProvider, string> = {
  google: "gemini-3.5-transcribe",
  groq: "whisper-large-v3-turbo",
  openai: "gpt-4o-mini-transcribe",
};

export function sttProvider(env: NodeJS.ProcessEnv = process.env): SttProvider | null {
  if (env.DISABLE_AI === "true") return null;
  const chosen = (env.TRANSCRIBE_PROVIDER ?? env.LLM_PROVIDER)?.trim().toLowerCase() as SttProvider | undefined;
  if (chosen && chosen in KEY_ENV && env[KEY_ENV[chosen]]) return chosen;
  for (const p of Object.keys(KEY_ENV) as SttProvider[]) if (env[KEY_ENV[p]]) return p;
  return null;
}

function model(): TranscriptionModel | null {
  const p = sttProvider();
  if (!p) return null;
  const id = process.env.TRANSCRIBE_MODEL?.trim() || DEFAULT_MODELS[p];
  return p === "google" ? google.transcription(id) : p === "groq" ? groq.transcription(id) : openai.transcription(id);
}

export const transcriptionConfigured = () => model() !== null;

export async function transcribeChunk(audio: Uint8Array, signal?: AbortSignal): Promise<string | null> {
  const m = model();
  if (!m) return null;
  try {
    const r = await transcribe({ model: m, audio, maxRetries: 1, abortSignal: signal });
    return cleanTranscript(r.text);
  } catch (err) {
    // Never log audio or text; only the error type.
    console.error("[briefready] transcription failed:", err instanceof Error ? err.name : "unknown");
    return null;
  }
}
