// The model port and its one real implementation. Steps call `Model`; tests give a fake.
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { z } from 'zod';

export const MODEL_ID = 'claude-sonnet-5-5';

export type Effort = 'low' | 'medium';

/** One request: a fixed system prompt (cached by the provider) and one user message with the data. */
export interface Call {
  system: string;
  user: string;
  effort: Effort;
}

export interface Model {
  /** One answer as JSON matching `schema`. Throws when the call fails, is declined or does not match. */
  json<T>(call: Call & { schema: z.ZodType<T> }): Promise<T>;
  /** One answer as text, piece by piece. Throws, also midway, when the call fails or is declined. */
  stream(call: Call): AsyncIterable<string>;
}

/** Per attempt. A step tries twice, so the slowest step takes two of these. */
const TIMEOUT_MS = 45_000;

/**
 * Claude through the official SDK. The SDK's own retries are off: each step makes exactly one retry itself. Server-side
 * fallback is on, so a declined request is answered by the model the API picks for that case.
 */
export function anthropicModel(apiKey: string): Model {
  const client = new Anthropic({ apiKey, timeout: TIMEOUT_MS, maxRetries: 0 });
  const request = ({ system, user, effort }: Call) => ({
    model: MODEL_ID,
    max_tokens: 16_000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default' as const,
    system: [{ type: 'text' as const, text: system, cache_control: { type: 'ephemeral' as const } }],
    messages: [{ role: 'user' as const, content: user }],
    output_config: { effort },
  });
  return {
    async json({ schema, ...call }) {
      const base = request(call);
      const message = await client.beta.messages.parse({
        ...base,
        output_config: { ...base.output_config, format: zodOutputFormat(schema) },
      });
      if (message.stop_reason !== 'end_turn' || message.parsed_output === null) {
        throw new Error(`model answer ended with ${message.stop_reason}`);
      }
      return message.parsed_output;
    },
    async *stream(call) {
      const stream = client.beta.messages.stream(request(call));
      for await (const event of stream) {
        if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') yield event.delta.text;
      }
      const message = await stream.finalMessage();
      if (message.stop_reason !== 'end_turn') throw new Error(`model answer ended with ${message.stop_reason}`);
    },
  };
}
