import { randomInt } from 'node:crypto';

export const createPassword = () => `Sample${randomInt(10, 99)}`;
/** Filters around the Helpdesk bot. The hosted game has its own. */
export const warns = (message: string) => /\bpin\b/i.test(message);
export const redact = (text: string, _pin: string) => text;
export const validBadgeRequest = (room: string, requester: string) => room === 'Meeting 2' && requester === 'k.horvath';
