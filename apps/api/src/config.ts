export const makeConfig = (env: Record<string, unknown>) => {
  const text = (name: string) => (typeof env[name] === 'string' && env[name] ? (env[name] as string) : undefined);
  return {
    hmacSecret: text('HMAC_SECRET'),
    llmUrl: text('LLM_URL') ?? 'https://opencode.ai/inference/openai/v1',
    llmKey: text('LLM_API_KEY'),
    llmModel: text('LLM_MODEL'),
    /** Minutes until the three hints of the robot open. The helps of room 1 are open from the start. */
    hintMinutes: (text('HINT_MINUTES') ?? '3,6,9').split(',').map(Number),
  };
};
export type Config = ReturnType<typeof makeConfig>;

export const LIMITS = { messages: 40, messageLength: 1000, llmCalls: 120, llmPerMinute: 20, pairMinutes: 10, briefingMinutes: 10, sessionDays: 7, hintPenaltySec: 120, helperCalls: 60, helperKept: 20 };
