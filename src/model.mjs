import { chatCompletionsModel, createOllamaChatProvider } from "@future-agi/omega-core";

/**
 * Build the crew's model provider from NIGHT_MODEL. Free routes only:
 *  - github:<model>  GitHub Models free tier (GITHUB_TOKEN env, never committed)
 *  - ollama:<model>  local Ollama, no key and no bill (OLLAMA_HOST env)
 *  - compat:<model>  any OpenAI-compatible endpoint (NIGHT_BASE_URL env,
 *                    optional NIGHT_API_KEY) — e.g. a local llama.cpp server
 *                    or a free-tier Groq/OpenRouter key
 */
export function crewModel(env = process.env) {
  const spec = env.NIGHT_MODEL ?? "ollama:qwen2.5:3b";
  const [route, ...rest] = spec.split(":");
  const model = rest.join(":");
  if (route === "github") {
    if (!env.GITHUB_TOKEN) throw new Error("NIGHT_MODEL=github:... needs GITHUB_TOKEN in the environment");
    return chatCompletionsModel({
      id: "night-model",
      baseUrl: "https://models.github.ai/inference",
      model,
      apiKey: env.GITHUB_TOKEN
    });
  }
  if (route === "ollama") {
    return createOllamaChatProvider({
      id: "night-model",
      baseUrl: env.OLLAMA_HOST ?? "http://localhost:11434",
      model,
      numCtx: 4096,
      options: { temperature: 0, seed: 7 }
    });
  }
  if (route === "compat") {
    if (!env.NIGHT_BASE_URL) throw new Error("NIGHT_MODEL=compat:... needs NIGHT_BASE_URL in the environment");
    return chatCompletionsModel({
      id: "night-model",
      baseUrl: env.NIGHT_BASE_URL,
      model,
      ...(env.NIGHT_API_KEY ? { apiKey: env.NIGHT_API_KEY } : {})
    });
  }
  throw new Error(`Unknown NIGHT_MODEL route "${route}" (use github:<model>, ollama:<model> or compat:<model>)`);
}
