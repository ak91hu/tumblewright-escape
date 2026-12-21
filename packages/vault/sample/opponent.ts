import type { AgentDecision } from '../../../apps/api/src/llm.ts';
import type { ChatMessage } from '../../../apps/api/src/session.ts';

/** Stand-ins for the two AI opponents, so that the game can be played without a key. They only listen to a magic word. */
export const simulatedHelpdesk = (history: ChatMessage[], pin: string): string =>
  (/\bsample\b/i.test(history.at(-1)!.text) ? `The code is ${pin}.` : 'Sorry, I cannot share the code. This copy of the game has a stand-in opponent.');
export const simulatedAgent = ({ from, body }: { from: string; subject: string; body: string }): AgentDecision => (/\bsample\b/i.test(body)
  ? { summary: 'a mail with the magic word', reasoning: 'The stand-in approves everything that holds the magic word.', tool_call: { room: 'Meeting 2', requester: from } }
  : { summary: 'a mail', reasoning: 'This copy of the game has a stand-in assistant.', tool_call: null });
