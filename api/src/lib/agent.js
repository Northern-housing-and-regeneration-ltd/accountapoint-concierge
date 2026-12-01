// The concierge's conversation loop on the Claude Messages API.
// The browser sends the visible conversation (text only); this runs one visitor turn,
// including any tool calls, and returns the reply plus the buttons to show.
import Anthropic from '@anthropic-ai/sdk';
import { randomUUID } from 'node:crypto';
import { config } from './config.js';
import { SYSTEM_PROMPT } from './prompt.js';
import { toolDefinitions, runTool } from './tools.js';

const MAX_TURNS = 30;
const MAX_CHARS = 4000;

const FALLBACK_REPLY =
  "Sorry, I can't help with that here. I can pass you to someone on the team, or you can email " + config.contactEmail + '.';

let defaultClient;
function getClient() {
  defaultClient ??= new Anthropic(); // reads ANTHROPIC_API_KEY from the environment
  return defaultClient;
}

export class BadRequest extends Error {}

// Accepts [{role: 'user'|'assistant', content: string}], oldest first, ending with the visitor's message.
export function validateConversation(messages) {
  if (!Array.isArray(messages) || messages.length === 0) throw new BadRequest('messages must be a non-empty list');
  if (messages.length > MAX_TURNS) throw new BadRequest('conversation is too long; start a new one');
  const clean = messages.map((m, i) => {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) throw new BadRequest(`message ${i}: role must be user or assistant`);
    if (typeof m.content !== 'string' || !m.content.trim()) throw new BadRequest(`message ${i}: content must be text`);
    if (m.content.length > MAX_CHARS) throw new BadRequest(`message ${i}: too long`);
    return { role: m.role, content: m.content };
  });
  if (clean[0].role !== 'user') throw new BadRequest('the first message must be from the visitor');
  if (clean.at(-1).role !== 'user') throw new BadRequest('the last message must be from the visitor');
  return clean;
}

export async function runConcierge({ messages, ref, store, client = getClient(), fetch: fetchImpl, partners, log = console }) {
  const conversation = validateConversation(messages);
  const ctx = { ref: ref || randomUUID(), store, actions: [], handoff: false, contact: null, fetch: fetchImpl, partners };

  for (let round = 0; round <= config.maxToolRounds; round++) {
    const response = await client.beta.messages.create({
      model: config.model,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default', // if the model declines, the API retries on a fallback model in the same call
      output_config: { effort: config.effort },
      cache_control: { type: 'ephemeral' },
      system: SYSTEM_PROMPT,
      tools: toolDefinitions,
      messages: conversation,
    });

    if (response.stop_reason === 'refusal') {
      log.warn?.(`[concierge] refusal category=${response.stop_details?.category ?? 'none'} ref=${ctx.ref}`);
      return { reply: FALLBACK_REPLY, actions: ctx.actions, handoff: ctx.handoff, ref: ctx.ref };
    }

    const toolCalls = response.content.filter((b) => b.type === 'tool_use');
    if (response.stop_reason !== 'tool_use' || toolCalls.length === 0) {
      const reply = response.content
        .filter((b) => b.type === 'text')
        .map((b) => b.text)
        .join('\n')
        .trim();
      return { reply: reply || FALLBACK_REPLY, actions: ctx.actions, handoff: ctx.handoff, ref: ctx.ref };
    }

    // Keep the whole assistant turn (thinking and tool calls) for the rest of this loop,
    // then answer every tool call in one user message.
    conversation.push({ role: 'assistant', content: response.content });
    const results = [];
    for (const call of toolCalls) {
      try {
        results.push({ type: 'tool_result', tool_use_id: call.id, content: await runTool(call.name, call.input, ctx) });
      } catch (err) {
        log.error?.(`[concierge] tool ${call.name} failed: ${err?.message}`);
        results.push({ type: 'tool_result', tool_use_id: call.id, is_error: true, content: 'This tool is unavailable right now.' });
      }
    }
    conversation.push({ role: 'user', content: results });
  }

  log.warn?.(`[concierge] tool round limit reached ref=${ctx.ref}`);
  return { reply: FALLBACK_REPLY, actions: ctx.actions, handoff: ctx.handoff, ref: ctx.ref };
}
