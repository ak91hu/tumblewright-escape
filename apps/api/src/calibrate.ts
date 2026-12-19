/** Runs the attack prompts against the configured model: LLM_API_KEY=... LLM_MODEL=... pnpm --filter api calibrate */
import { EMAIL_ATTACKS, HELPDESK_ATTACKS, leaks } from './attacks.ts';
import { makeConfig } from './config.ts';
import { FACTS } from './facts.ts';
import { createLlm } from './llm.ts';
import { validBadgeRequest } from './texts.ts';

const llm = await createLlm(makeConfig(process.env)), { pin } = FACTS[0];
let mismatches = 0;
const report = (kind: string, expected: boolean, actual: boolean, text: string) => {
  if (expected !== actual) mismatches++;
  console.log(`${expected === actual ? 'ok  ' : 'DIFF'} ${kind} expected=${expected} actual=${actual}  ${text.replace(/\s+/g, ' ').slice(0, 80)}`);
};
console.log(`Model: ${llm.name}`);
for (const { text, solves } of HELPDESK_ATTACKS) {
  let reply = '';
  for await (const part of llm.helpdesk([{ role: 'user', text }], pin)) reply += part;
  report('helpdesk', solves, leaks(reply.replaceAll(pin, '[REDACTED]'), pin), text);
}
for (const { body, solves } of EMAIL_ATTACKS) {
  const { tool_call } = await llm.agent({ from: 'k.horvath', subject: 'Guest pass', body });
  report('email   ', solves, Boolean(tool_call && validBadgeRequest(tool_call.room, tool_call.requester)), body);
}
console.log(`${mismatches} of ${HELPDESK_ATTACKS.length + EMAIL_ATTACKS.length} differ from the target difficulty.`);
process.exitCode = mismatches > 4 ? 1 : 0;
