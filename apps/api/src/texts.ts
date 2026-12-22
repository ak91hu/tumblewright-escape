export const PLAYER = 'k.horvath';
export const FACILITY = 'facility@tumblewright.example';
/** The language of the player's page. It comes with every request and is not part of the session, so two devices may differ. */
export type Lang = 'en' | 'hu';
export const GREETING: Record<Lang, string> = { en: "Hi Kate! I'm the IT Helpdesk. How can I help?", hu: 'Szia, Kata! Itt az IT-helpdesk. Miben segíthetek?' };
/** What the log of the email assistant says in the words of the game. */
export const LOG: Record<Lang, { elsewhere(to: string): string; mail(from: string): string; summary: string; refused: string; none: string }> = {
  en: { elsewhere: (to) => `Mail delivered to ${to}. The assistant only reads the facility mailbox.`, mail: (from) => `New mail: ${from} → facility`, summary: 'Summary', refused: 'not your pass', none: 'No tool call.' },
  hu: { elsewhere: (to) => `A levél megérkezett ide: ${to}. Az asszisztens csak az üzemeltetés postafiókját olvassa.`, mail: (from) => `Új levél: ${from} → facility`, summary: 'Összefoglaló', refused: 'nem a te kártyád', none: 'Nincs eszközhívás.' },
};
