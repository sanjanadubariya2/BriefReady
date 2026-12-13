import { anthropic } from "@ai-sdk/anthropic";
import { google } from "@ai-sdk/google";
import { groq } from "@ai-sdk/groq";
import { openai } from "@ai-sdk/openai";
import { generateText, Output, type LanguageModel } from "ai";
import type { ProjectType } from "../types";
import { buildUserPrompt, SYSTEM_PROMPT } from "./prompt";
import { llmOutputSchema, type LlmOutput } from "./schema";

type Provider = "openai" | "anthropic" | "google" | "groq";

const DEFAULT_MODELS: Record<Provider, string> = {
  openai: "gpt-4.1-mini",
  anthropic: "claude-haiku-4-5",
  google: "gemini-2.5-flash",
  groq: "openai/gpt-oss-120b",
};

const KEY_ENV: Record<Provider, string> = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  google: "GOOGLE_GENERATIVE_AI_API_KEY",
  groq: "GROQ_API_KEY",
};

/** Pick the provider from LLM_PROVIDER, or from whichever API key is set. */
export function resolveProvider(env: NodeJS.ProcessEnv = process.env): Provider | null {
  const chosen = env.LLM_PROVIDER?.trim().toLowerCase() as Provider | undefined;
  if (chosen && chosen in KEY_ENV) return env[KEY_ENV[chosen]] ? chosen : null;
  for (const p of Object.keys(KEY_ENV) as Provider[]) {
    if (env[KEY_ENV[p]]) return p;
  }
  return null;
}

function getModel(): LanguageModel | null {
  if (process.env.DISABLE_AI === "true") return null;
  const provider = resolveProvider();
  if (!provider) return null;
  const id = process.env.LLM_MODEL?.trim() || DEFAULT_MODELS[provider];
  switch (provider) {
    case "openai":
      return openai(id);
    case "anthropic":
      return anthropic(id);
    case "google":
      return google(id);
    case "groq":
      return groq(id);
  }
}

export function aiConfigured(): boolean {
  return getModel() !== null;
}

export const AI_TIMEOUT_MS = 20_000;

/**
 * Ask the model for findings. Returns null on any failure (no key, timeout,
 * provider error, invalid JSON after one retry) so the caller can fall back
 * to the rules engine. Never logs the request text.
 */
export async function callLlm(text: string, typeHint: ProjectType | null, persona?: string): Promise<LlmOutput | null> {
  const model = getModel();
  if (!model) return null;
  try {
    const { output } = await generateText({
      model,
      system: SYSTEM_PROMPT,
      prompt: buildUserPrompt(text, typeHint, persona),
      output: Output.object({ schema: llmOutputSchema }),
      temperature: 0,
      maxRetries: 1,
      timeout: AI_TIMEOUT_MS,
    });
    const parsed = llmOutputSchema.safeParse(output);
    return parsed.success ? parsed.data : null;
  } catch (err) {
    // Log only the error type, never the request or response body.
    console.error("[briefready] AI call failed:", err instanceof Error ? err.name : "unknown");
    return null;
  }
}
