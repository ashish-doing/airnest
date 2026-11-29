'use strict';
const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

class LlmError extends Error {}

/**
 * Minimal Groq client (OpenAI-compatible chat completions). Tries the primary model,
 * then a smaller fallback model once. Never logs prompts or keys.
 */
function createLlm({ apiKey, model, fallbackModel, fetchFn = fetch, timeoutMs = 25000 }) {
  const enabled = Boolean(apiKey);

  async function callModel(name, { messages, json, maxTokens, temperature }) {
    const res = await fetchFn(ENDPOINT, {
      method: 'POST',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: name, messages, temperature, max_completion_tokens: maxTokens, ...(/gpt-oss/i.test(name) ? { reasoning_effort: 'low' } : {}),
        ...(json ? { response_format: { type: 'json_object' } } : {}),
      }),
    });
    if (!res.ok) { const b = await res.json().catch(() => ({})); throw new LlmError(`Groq ${name} responded ${res.status}: ${String((b.error && b.error.message) || "no detail").slice(0, 160)}`); }
    const data = await res.json();
    const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (typeof text !== 'string' || !text.trim()) throw new LlmError(`Empty completion from ${name} (finish_reason: ${data && data.choices && data.choices[0] && data.choices[0].finish_reason})`);
    return { text, model: name };
  }

  async function complete({ messages, json = false, maxTokens = 1100, temperature = 0.3 }) {
    if (!enabled) throw new LlmError('LLM not configured');
    const models = [model, fallbackModel].filter((m, i, arr) => m && arr.indexOf(m) === i);
    let lastError;
    for (const name of models) {
      try {
        return await callModel(name, { messages, json, maxTokens, temperature });
      } catch (err) {
        lastError = err; console.error(`[llm] ${err.message}`);
      }
    }
    throw lastError || new LlmError('LLM failed');
  }

  return { enabled, complete, model };
}

module.exports = { createLlm, LlmError };
