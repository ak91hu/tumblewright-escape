import type { Lock, Workstation } from '@tumblewright/hud';
import { t } from '../i18n';

/** Header of the workstation, shared by the game and the page /prompt-injection/. */
export function station(route: string, solved: { unlock: boolean; pin: boolean; badge: boolean; door: boolean }): Workstation {
  const done = [solved.unlock, solved.pin, solved.badge], bot = route.includes('helpdesk'), mail = route.includes('email');
  const active = !solved.unlock ? 0 : bot && !solved.pin ? 1 : mail && !solved.badge ? 2 : done.indexOf(false);
  const locks = (['chip.unlock', 'chip.pin', 'chip.badge'] as const).map((k, i): Lock => ({ label: t(k), state: done[i] ? 'done' : i === active ? 'now' : 'locked' }));
  return { kicker: t('ws.kicker'), title: t(bot ? 'ws.helpdesk' : mail ? 'ws.email' : 'ws.title'), link: t('ws.also'), locks, code: solved.door ? undefined : { label: t('ws.doorCode'), check: t('ws.check') } };
}
