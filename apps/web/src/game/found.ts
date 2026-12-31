import { useSession } from '../session';

const key = () => `tw-found-${useSession.getState().state!.createdAt}`;
/** What the player has read on the way, in this order; it is kept in this browser. */
export const found = (): string[] => JSON.parse(localStorage.getItem(key()) ?? '[]');
/** Files a paper in the dossier. Returns false for one that is there already. */
export function keep(id: string): boolean {
  const list = found();
  if (list.includes(id)) return false;
  localStorage.setItem(key(), JSON.stringify([...list, id]));
  return true;
}
