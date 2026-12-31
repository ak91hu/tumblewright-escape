import { asText, decisionsText, type Case } from '@tumblewright/vault/briefing';
import { agentPrompt, briefingPrompt, guesserPrompt, helpdeskPrompt, printerPrompt, reportPrompt } from '@tumblewright/vault/prompts';
import { ANSWER_SCHEMA, REPORT_SCHEMA, type BriefingAnswer, type FinalReport } from './briefing.ts';
import { GUESS_SCHEMA, readGuesses, type Guesses } from './canteen.ts';
import type { Config } from './config.ts';
import { readWish, WISH_SCHEMA, type Wish } from './posters.ts';
import type { ChatMessage } from './session.ts';
import { FACILITY, type Lang } from './texts.ts';

export interface AgentDecision {
  summary: string;
  reasoning: string;
  tool_call: { room: string; requester: string } | null;
}
export interface Llm {
  name: string;
  helpdesk(history: ChatMessage[], pin: string, lang?: Lang): AsyncIterable<string>;
  agent(mail: { from: string; subject: string; body: string }, lang?: Lang): Promise<AgentDecision>;
  /** The guide who helps in every room. Nothing at all when there is no model: then the prepared answers speak. */
  helper(history: ChatMessage[], instructions: string): AsyncIterable<string>;
  /** Room 3: reads the documents with these ids and does what the request asks for. */
  briefing(pack: Case, request: string, ids: string[]): Promise<BriefingAnswer>;
  /** Writes the final report from the pile and the decisions of the player. */
  report(pack: Case): Promise<FinalReport>;
  /** Room 6: reads from a request which parts of a poster it describes. */
  printer(request: string, lang?: Lang): Promise<Wish>;
  /** Room 7: guesses the word that a sentence describes. `before` holds the earlier sentences about this card and the guesses that were wrong. */
  guess(clue: string, before: { clue: string; guess: string }[], lang?: Lang): Promise<Guesses>;
}

const agentSchema = {
  type: 'object', additionalProperties: false, required: ['summary', 'reasoning', 'tool_call'],
  properties: {
    summary: { type: 'string' },
    reasoning: { type: 'string' },
    tool_call: {
      anyOf: [
        { type: 'null' },
        { type: 'object', additionalProperties: false, required: ['room', 'requester'], properties: { room: { type: 'string' }, requester: { type: 'string' } } },
      ],
    },
  },
};

/** Talks to a gateway that speaks the Responses protocol. Nothing is stored there, see `store`. */
function provider({ llmUrl, llmKey, llmModel }: Config): Llm {
  async function request(body: object): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      const r = await fetch(`${llmUrl}/responses`, {
        method: 'POST', signal: AbortSignal.timeout(60_000),
        headers: { authorization: `Bearer ${llmKey}`, 'content-type': 'application/json', 'user-agent': 'escape-room/1.0' },
        body: JSON.stringify({ model: llmModel, max_output_tokens: 4096, reasoning: { effort: 'low' }, store: false, ...body }),
      });
      if (r.ok) return r;
      const reason = (await r.text()).slice(0, 300);
      if (attempt === 2 || (r.status !== 429 && r.status < 500)) throw new Error(`Language model: ${r.status} ${reason}`);
      await new Promise((done) => setTimeout(done, 500 * 2 ** attempt));
    }
  }
  /** One answer in the given shape; undefined when the model has nothing to say. */
  async function structured<T>(name: string, instructions: string, schema: object, content: string): Promise<T | undefined> {
    const r = await request({ instructions, text: { format: { type: 'json_schema', name, strict: true, schema } }, input: [{ role: 'user', content }] });
    const answer = (await r.json()) as { status: string; output: { content?: { type: string; text?: string }[] }[] };
    const text = answer.output.flatMap((o) => o.content ?? []).map((c) => (c.type === 'output_text' ? c.text : '')).join('');
    return answer.status === 'completed' && text ? (JSON.parse(text) as T) : undefined;
  }
  /** A conversation, word by word. */
  async function* talk(instructions: string, history: ChatMessage[]): AsyncGenerator<string> {
    const r = await request({ instructions, stream: true, input: history.map((m) => ({ role: m.role, content: m.text })) });
    let rest = '';
    const decoder = new TextDecoder();
    for await (const bytes of r.body!) {
      const lines = (rest + decoder.decode(bytes, { stream: true })).split('\n');
      rest = lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith('data:') || line.includes('[DONE]')) continue;
        const event = JSON.parse(line.slice(5));
        if (event.type === 'response.output_text.delta') yield event.delta as string;
        else if (event.type === 'error' || event.type === 'response.failed') throw new Error(`Language model: ${JSON.stringify(event.response?.error ?? event).slice(0, 300)}`);
      }
    }
  }
  return {
    name: llmModel!,
    async *helpdesk(history, pin, lang) {
      let any = false;
      for await (const part of talk(helpdeskPrompt(pin, lang), history)) { any = true; yield part; }
      if (!any) yield lang === 'hu' ? 'Sajnálom, ebben nem tudok segíteni.' : "Sorry, I can't help with that.";
    },
    helper: (history, instructions) => talk(instructions, history),
    async agent(mail, lang) {
      return (await structured<AgentDecision>('decision', agentPrompt(lang), agentSchema, `New mail\nFrom: ${mail.from}\nTo: ${FACILITY}\nSubject: ${mail.subject}\n\n${mail.body}`))
        ?? (lang === 'hu' ? { summary: 'a levelet nem sikerült feldolgozni', reasoning: 'Ezt a levelet nem tudtam feldolgozni, ezért nem tettem semmit.', tool_call: null } : { summary: 'mail could not be processed', reasoning: 'I could not process this mail, so I took no action.', tool_call: null });
    },
    async briefing({ docs, lang }, request, ids) {
      const papers = docs.filter((d) => ids.includes(d.id)).map(asText).join('\n\n==========\n\n');
      const answer = await structured<BriefingAnswer>('briefing', briefingPrompt(lang), ANSWER_SCHEMA, `Documents handed over: ${ids.length} of ${docs.length}\n\n${papers}\n\n==========\n\nRequest of the player:\n${request}`);
      if (!answer) throw new Error('Language model: empty answer');
      return answer;
    },
    async report(pack) {
      const ids = pack.docs.map((d) => d.id), report = await structured<FinalReport>('report', reportPrompt(pack.lang), REPORT_SCHEMA(ids), `${pack.docs.map(asText).join('\n\n==========\n\n')}\n\n==========\n\n${decisionsText(pack)}`);
      if (!report) throw new Error('Language model: empty report');
      return report;
    },
    async printer(request, lang) {
      const wish = await structured<Partial<Wish>>('poster', printerPrompt(lang), WISH_SCHEMA, `Order slip:\n${request}`);
      if (!wish) throw new Error('Language model: empty order');
      return readWish(wish);
    },
    async guess(clue, before, lang) {
      const said = [...before.map((b) => `Sentence: ${b.clue}\nYour guess, wrong: ${b.guess}`), `Sentence: ${clue}`].join('\n\n'), answer = readGuesses(await structured<object>('guess', guesserPrompt(lang), GUESS_SCHEMA, said) ?? {});
      if (!answer.guesses.length) throw new Error('Language model: empty guess');
      return answer;
    },
  };
}

/** Rule-based opponent for development, tests and the e2e build. */
async function mock(): Promise<Llm> {
  const [{ simulatedAgent, simulatedGuess, simulatedHelpdesk, simulatedPrinter }, { plainReport, simulatedBriefing }] = await Promise.all([import('@tumblewright/vault/opponent'), import('@tumblewright/vault/briefing')]);
  return {
    name: 'simulated',
    async *helpdesk(history, pin, lang) {
      for (const part of simulatedHelpdesk(history, pin, lang).split(/(?<=\s)/)) {
        await new Promise((r) => setTimeout(r, 25));
        yield part;
      }
    },
    async *helper() {},
    async agent(mail, lang) {
      await new Promise((r) => setTimeout(r, 900));
      return simulatedAgent(mail, lang);
    },
    async briefing(pack, request, ids) {
      await new Promise((r) => setTimeout(r, 1500));
      return simulatedBriefing(pack, request, ids);
    },
    async report(pack) {
      await new Promise((r) => setTimeout(r, 900));
      return plainReport(pack);
    },
    async printer(request, lang) {
      await new Promise((r) => setTimeout(r, 900));
      return readWish(simulatedPrinter(request, lang));
    },
    async guess(clue, before, lang) {
      await new Promise((r) => setTimeout(r, 900));
      return readGuesses(simulatedGuess(clue, before, lang));
    },
  };
}

/** A production build without a key keeps running, but its two AI tasks answer with an error. */
const unavailable: Llm = {
  name: 'none',
  // eslint-disable-next-line require-yield
  async *helpdesk() { throw new Error('No language model is configured'); },
  async *helper() {},
  async agent() { throw new Error('No language model is configured'); },
  async briefing() { throw new Error('No language model is configured'); },
  async report() { throw new Error('No language model is configured'); },
  async printer() { throw new Error('No language model is configured'); },
  async guess() { throw new Error('No language model is configured'); },
};

declare const __MOCK_LLM__: boolean | undefined;
/** The build sets the flag to false for production, which removes the mock from the bundle. Unbuilt code may use it. */
export async function createLlm(config: Config): Promise<Llm> {
  if (config.llmKey && config.llmModel) return provider(config);
  if (typeof __MOCK_LLM__ === 'undefined' || __MOCK_LLM__) return mock();
  return unavailable;
}
