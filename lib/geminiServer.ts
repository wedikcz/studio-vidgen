import { callOpenWeightJson, parseJsonObject } from './openWeightServer';

export { parseJsonObject };

export async function callPollinationsJson<T>(
  systemPrompt: string,
  userPrompt: string,
  timeoutMs: number = 15000,
  preferredModelId?: string
): Promise<T> {
  const result = await callOpenWeightJson<T>(systemPrompt, userPrompt, {
    timeoutMs,
    preferredModelId,
  });
  return result.data;
}
