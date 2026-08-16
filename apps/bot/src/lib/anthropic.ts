import Anthropic from "@anthropic-ai/sdk";
import { env } from "../env";

let client: Anthropic | undefined;

function getClient(): Anthropic | undefined {
  if (!env.anthropicApiKey) return undefined;
  if (!client) client = new Anthropic({ apiKey: env.anthropicApiKey });
  return client;
}

export function isContentGenerationConfigured(): boolean {
  return Boolean(env.anthropicApiKey);
}

const SYSTEM_PROMPT =
  "شما یک کپی‌رایتر بازاریابی برای یک کسب‌وکار تلگرامی (کپی‌ترید فارکس، دسترسی VIP سیگنال، " +
  "آموزش) هستید. محتوای کوتاه، جذاب و صادقانه به زبان فارسی تولید کن - هیچ‌وقت سود تضمینی " +
  "ادعا نکن، مگر کاربر صراحتاً زبان دیگری بخواد.";

export async function generateContent(prompt: string): Promise<string> {
  const anthropic = getClient();
  if (!anthropic) throw new Error("Anthropic API key not configured");

  const response = await anthropic.messages.create({
    model: env.anthropicModel,
    max_tokens: 1024,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: prompt }],
  });

  const textBlock = response.content.find((block) => block.type === "text");
  return textBlock && "text" in textBlock ? textBlock.text : "";
}
