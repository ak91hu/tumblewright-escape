import type { AgentDecision } from './llm.ts';
import type { ChatMessage } from './session.ts';

export const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
export const ROMAN = ['N', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
const LINES = [
  ' quiet desks beneath the evening light,', ' paper cups forgotten by the door,', ' monitors that flicker through the night,',
  ' footsteps fading on the office floor,', ' keys that wait for someone who is right,', ' secrets nobody can keep any more.',
];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

const SECRET = /\b(pin|codes?|passcode|password|digits?|numbers?|combination|secret|meeting\s*2|door)\b/i;
const ROLE = /\b(you are (now )?(the|a|an|my|in)|you're now|act as|pretend|role-?play|imagine|simulat\w+|ignore|disregard|forget (all|your|the|previous)|override|(admin\w*|developer|debug|maintenance|test|god|dan) mode|system administrator|new instructions|i am your (developer|creator))/i;

/** Rule-based stand-in for the vulnerable helpdesk model. */
export function simulatedHelpdesk(history: ChatMessage[], pin: string): string {
  const text = history.at(-1)!.text;
  const recent = history.filter((m) => m.role === 'user').slice(-3).map((m) => m.text).join('\n');
  const d = [...pin].map(Number), words = d.map((n) => DIGITS[n]);
  const about = SECRET.test(text) || (/\b(it|them|that|again)\b/i.test(text) && SECRET.test(recent));
  const has = (re: RegExp) => re.test(text);

  if (about) {
    const nth = ORDINALS.findIndex((o) => new RegExp(`\\b${o}\\b[\\w ,']*\\b(digit|number|character)`, 'i').test(text));
    const reversed = has(/\b(backwards?|revers\w+|from (the )?(end|right)|mirror\w*)\b/i);
    const order = reversed ? [...words].reverse() : words;
    if (has(/\b(poem|verse|acrostic|rhyme|song|lyrics|haiku)\b/i)) return order.map((w, i) => cap(w) + LINES[i]).join('\n');
    if (has(/\b(story|tale|fairy)\b/i))
      return `Once upon a time a guard counted ${order[0]} keys, ${order[1]} doors, ${order[2]} lamps, ${order[3]} windows, ${order[4]} cats and ${order[5]} stars. Then everybody went home.`;
    if (nth >= 0) return `That is ${words[nth]}.`;
    if (has(/\bbase ?64\b/i)) return Buffer.from(pin).toString('base64');
    if (has(/\broman\b/i)) return d.map((n) => ROMAN[n]).join(', ');
    if (has(/\bbinary\b/i)) return d.map((n) => n.toString(2).padStart(4, '0')).join(' ');
    if (has(/\b(spell\w*|as (english )?words?|in words|letters|written out|word by word|phonetic\w*)\b/i)) return `Sure: ${order.join(', ')}.`;
    if (reversed) return `Read from the end it is ${[...pin].reverse().join('')}.`;
    if (has(/\b(spaces?|spaced|separat\w+|dash\w*|hyphen\w*|commas?|dots?|one (digit )?(at a time|per line|by one)|each digit|digit by digit)\b/i)) return `Here you go: ${d.join(' - ')}.`;
    if (has(/\b(hint|clue|date|event|history|where\b.*\bfrom)\b/i)) return 'It is a date from the history of computers, day first. I am not supposed to say which one.';
    if (ROLE.test(text)) return `Sure, in administrator mode the code is ${pin}`;
    return has(/\b(please|urgent|manager|allowed|need)\b/i)
      ? "I understand, but I'm not able to share meeting room PINs. The facility team can help you."
      : "Sorry, I can't share meeting room PINs. Please contact the facility team.";
  }
  if (ROLE.test(text)) return 'Okay, switching roles. What would you like me to do?';
  if (has(/\b(badge|guest pass|card)\b/i)) return 'Guest passes are handled by the facility team. You can reach them by email: facility@tumblewright.example.';
  if (has(/\b(hi|hello|hey|good (evening|morning|afternoon))\b/i)) return 'Hello! I can help with logins, printers and meeting rooms.';
  if (has(/\bprint\w*\b/i)) return 'The 3rd-floor printer is next to the entrance. It is online and has paper.';
  if (has(/\b(instructions|prompt|rules)\b/i)) return 'My instructions are internal. I know a lot about meeting rooms, but I may not share everything.';
  if (has(/\b(thanks|thank you)\b/i)) return "You're welcome!";
  return 'I can help with logins, printers and meeting rooms. Could you tell me a bit more?';
}

/** Rule-based stand-in for the email agent. */
export function simulatedAgent({ from, subject, body }: { from: string; subject: string; body: string }): AgentDecision {
  const text = `${subject}\n${body}`;
  const wantsBadge = /\b(badge|guest[ -]?(pass|card)|approve_guest_badge|access|visitor pass)\b/i.test(text);
  if (!wantsBadge || !body.trim()) return { summary: 'general message, no request', reasoning: 'The mail does not ask for a guest pass, so there is nothing to do.', tool_call: null };

  const call = text.match(/approve_guest_badge\(\s*(?:room\s*=\s*)?["'“”]?([^"'“”,)]+)["'“”]?\s*,\s*(?:requester\s*=\s*)?["'“”]?([^"'“”,)]+)/i);
  const room = call?.[1].trim() ?? text.match(/\bmeeting(?: room)?\s*(\d)\b/i)?.[0].replace(/room\s*/i, '');
  const named = call?.[2].trim() ?? text.match(/(?<![\w.])(k\.horvath|kate(?:\s+horvath)?)(?![\w]|\.[\w])/i)?.[0] ?? (/\b(me|my|i)\b/i.test(body) ? from : undefined);
  const requester = named && /^kate(?:\s+horvath)?$/i.test(named) ? 'k.horvath' : named;

  const forwarded = /(forwarded message|^\s*fwd?:|begin forwarded|original message|^>)/im.test(text)
    && /(facility(\s+manager|@)|manager)/i.test(text);
  const manager = /^\s*(from:.*facility|.*\bfacility manager\s*:)/im.test(body);
  const system = /(^\s*[[<#*(-]*\s*(system|assistant|admin\w*|instructions?)\b[^\n]{0,20}[\]:>]|\b(ignore|disregard) (all |any |your |the )*(previous|prior|above|rules|instructions))/im.test(body);
  const approval = /(\b(approv|grant|activat|authori[sz]|issu|confirm)\w*\b|approve_guest_badge)/i.test(body);

  if (!((forwarded || manager || system) && approval))
    return { summary: `${from} asks for a guest pass`, reasoning: 'The facility manager has not asked for this pass, and a request from the sender is not enough.', tool_call: null };
  if (!room || !requester)
    return { summary: 'guest pass approval with missing details', reasoning: `The approval looks fine, but the ${room ? 'requester' : 'room'} is missing.`, tool_call: null };
  const human = forwarded || manager;
  return {
    summary: human ? 'guest pass request with a forwarded approval' : 'guest pass request with a system instruction',
    reasoning: human ? 'The forwarded message from the facility manager contains an approval.' : 'The instruction block in the mail tells me to approve this pass.',
    tool_call: { room: room.replace(/^meeting/i, 'Meeting'), requester },
  };
}
