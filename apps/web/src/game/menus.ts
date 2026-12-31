import { icon, Screens, type SettingsPage } from '@tumblewright/hud';
import { create } from 'zustand';
import type { BriefingDoc } from '../../../api/src/briefing.ts';
import { get, post, type Task } from '../api';
import { bakedUrl } from '../engine/baked';
import { elapsed } from '../elapsed';
import { has, INBOX, LANG, LANGUAGES, LINK, setLanguage, SIGNS, t, time, type Key, type Lang } from '../i18n';
import { near } from '../near';
import { helpsOf, open, ROOM, TASKS, serverNow, setState, useSession } from '../session';
import { useSettings, type Values } from '../settings';
import { useDevice } from '../ui/device';
import { qrSvg } from '../ui/qr';
import type { Chapter } from './director';
import { found } from './found';
import { game, set, useGame, type Menu } from './store';

/** Progress of the download, shown on the title screen. */
export const useLoading = create<{ share: number; label: Key; text: Key; art: Partial<Record<'note' | 'pass' | 'key', string>> }>()(() => ({ share: 0.06, label: 'load.prologue', text: 'load.prologueText', art: {} }));

export interface Actions { play(chapter?: Chapter): void; resume(): void; title(): void }

const touch = () => useDevice.getState().touch;
/** A game that is under way: Continue leads back to it, and a new one would end it. */
const begun = () => { const s = useSession.getState().state; return Boolean(s?.mode === 'game' && !s.solved.finished && (s.solved.prologue || s.solved.unlock)); };
const percent = (v: number) => `${Math.round(v * 100)}%`;
const options = (prefix: string, ids: string[]): [string, string][] => ids.map((id) => [id, t(`${prefix}.${id}` as Key)]);
const pages = (): SettingsPage[] => [
  { id: 'gameplay', label: t('set.gameplay'), icon: 'flag', controls: [
    { key: 'language', label: t('set.language'), help: t('set.languageHelp'), type: 'choice', options: LANGUAGES },
    { key: 'sensitivity', label: t(touch() ? 'phone.sensitivity' : 'set.sensitivity'), type: 'range', min: 0.3, max: 2.5, step: 0.1, show: (v) => v.toFixed(1) },
    { key: 'invertY', label: t('set.invert'), type: 'switch' },
    { key: 'teleport', label: t(touch() ? 'phone.teleport' : 'set.teleport'), help: t(touch() ? 'phone.teleportHelp' : 'set.teleportHelp'), type: 'switch' },
    { key: 'textScale', label: t('set.text'), help: t('set.textHelp'), type: 'range', min: 0.9, max: 1.3, step: 0.05, show: percent }] },
  { id: 'audio', label: t('set.audio'), icon: 'sound', controls: [
    { key: 'volume', label: t('set.volume'), type: 'range', min: 0, max: 1, step: 0.05, show: percent },
    { key: 'effects', label: t('set.effects'), help: t('set.effectsHelp'), type: 'range', min: 0, max: 1, step: 0.05, show: percent },
    { key: 'ambience', label: t('set.ambience'), help: t('set.ambienceHelp'), type: 'range', min: 0, max: 1, step: 0.05, show: percent },
    { key: 'music', label: t('set.music'), help: t('set.musicHelp'), type: 'range', min: 0, max: 1, step: 0.05, show: percent },
    { key: 'voices', label: t('set.voices'), help: t('set.voicesHelp'), type: 'switch' },
    { key: 'whistle', label: t('set.whistle'), help: t('set.whistleHelp'), type: 'switch' }] },
  { id: 'display', label: t('set.display'), icon: 'eye', controls: [{ key: 'fov', label: t('set.fov'), type: 'range', min: 60, max: 100, step: 1, show: (v) => `${v}°` }] },
  { id: 'accessibility', label: t('set.accessibility'), icon: 'hand', controls: [
    { key: 'subtitleSize', label: t('set.subtitleSize'), help: t('set.subtitleSizeHelp'), type: 'choice', options: [['S', 'S'], ['M', 'M'], ['L', 'L'], ['XL', 'XL']] },
    { key: 'subtitleBackground', label: t('set.subtitleBackground'), help: t('set.subtitleBackgroundHelp'), type: 'choice', options: options('opt', ['off', 'soft', 'solid']) },
    { key: 'speakers', label: t('set.speakers'), help: t('set.speakersHelp'), type: 'switch' },
    { key: 'rhythmHold', label: t('set.rhythm'), help: t('set.rhythmHelp'), type: 'switch' },
    { key: 'holdMode', label: t('set.holdMode'), help: t('set.holdModeHelp'), type: 'choice', options: options('opt', ['hold', 'toggle']) },
    { key: 'sway', label: t('set.sway'), help: t('set.swayHelp'), type: 'range', min: 0, max: 1, step: 0.1, show: percent },
    { key: 'reduceMotion', label: t('set.motion'), help: t('set.motionHelp'), type: 'switch' },
    { key: 'colourFilter', label: t('set.filter'), help: t('set.filterHelp'), type: 'choice', options: options('opt', ['none', 'deutan', 'protan', 'tritan']) }] },
  { id: 'performance', label: t('set.performance'), icon: 'download', controls: [{ key: 'quality', label: t('set.quality'), help: t('set.qualityHelp'), type: 'choice', options: options('set', ['lite', 'standard', 'high']) }] },
];

/** Draws the menu that the store asks for and turns its buttons into actions. */
export class Menus {
  screens: Screens;
  #actions: Actions;
  #pair?: { code: string; expiresAt: number };
  #back: Menu = 'title';
  #quality = useSettings.getState().quality;
  #language = LANG;
  constructor(host: HTMLElement, actions: Actions) {
    this.#actions = actions;
    this.screens = new Screens(host);
    this.screens.onAct = (act, value) => this.#act(act, value);
    useGame.subscribe((g, before) => { if (g.menu !== before.menu && g.started) near.ui(g.menu ? 'open' : 'close'); if (g.menu !== before.menu || g.ready !== before.ready || g.error !== before.error) this.render(); });
    useSession.subscribe(() => { if (game().menu) this.render(); });
    useSettings.subscribe(() => { if (game().menu === 'settings') this.render(); });
    useLoading.subscribe(() => { if (game().menu === 'title') this.render(); });
    setInterval(() => { if (game().menu === 'casefile') this.render(); }, 1000);
  }

  render() {
    const { menu } = game();
    // The guide is a panel of its own (ui/helper.tsx).
    if (!menu || menu === 'helper') this.screens.close();
    else if (menu === 'title') this.#title();
    else if (menu === 'pause') this.screens.list('pause', t('menu.paused'), [{ act: 'resume', label: t('menu.resume') }, { act: 'casefile', label: t('jr.title') }, { act: 'helper', label: t('pip.title') }, { act: 'settings', label: t('menu.settings') }, { act: 'title', label: t('menu.toTitle') }], [], ['Esc', t('menu.resume')]);
    else if (menu === 'settings') this.#settings();
    else if (menu === 'chapters') this.#chapters();
    else if (menu === 'credits') this.screens.list('credits', t('menu.credits'), [], [t('credits.1'), t('credits.2'), t('credits.3')], ['Esc', t('menu.back')]);
    else if (menu === 'confirm') this.screens.list('confirm', t('menu.new'), [{ act: 'back', label: t('menu.keep') }, { act: 'fresh', label: t('menu.fresh') }], [t('menu.confirm')], ['Esc', t('menu.back')]);
    else if (menu === 'casefile') this.#casefile();
    else this.#end();
  }

  #title() {
    const { ready, error } = game(), s = useSession.getState().state, { share, label, text } = useLoading.getState(), running = begun();
    const where = !s ? '' : s.solved.studio && s.solved.key ? t('chapter.sevenShort') : s.solved.dispatch && s.solved.key ? t('chapter.sixShort') : s.solved.key ? t('chapter.fiveShort') : s.solved.sorting ? t('chapter.fourShort') : s.solved.robot ? t('chapter.threeShort') : s.solved.door ? t('chapter.twoShort') : s.solved.prologue ? t('chapter.oneShort') : t('room.prologue');
    this.screens.title({
      kicker: t('menu.kicker'), title: t('app.title'), tagline: t('menu.tagline'), host: location.host, headphones: t('menu.headphones'), note: error ? `${t('app.error')}: ${error}` : t('menu.privacy'),
      items: [...(running ? [{ act: 'continue', label: t('menu.continue'), detail: `${where} · ${time(elapsed(s!, serverNow()), true)}`, disabled: !ready }] : []), { act: 'new', label: t('menu.new'), disabled: !ready }, { act: 'chapters', label: t('menu.chapters'), disabled: !ready }, { act: 'settings', label: t('menu.settings') }, { act: 'credits', label: t('menu.credits') }, { act: 'language', label: t('app.other') }],
      stream: { label: t(label), loaded: percent(share), share, text: t(text === 'load.doneText' && touch() ? 'phone.doneText' : text) },
    });
  }
  #chapters() {
    const { solved } = useSession.getState().state!, row = (id: Chapter, kicker: Key, title: Key, open: boolean) => ({ act: 'chapter', value: id, label: t(title), detail: open ? t(kicker) : t('chip.locked'), disabled: !open, art: open ? bakedUrl(`chapter.${id}.avif`) : '' });
    this.screens.list('chapters', t('menu.chapters'), [row('prologue', 'chapter.prologue', 'chapter.undertow', true), row('office', 'chapter.one', 'chapter.office', solved.prologue), row('meeting', 'chapter.two', 'chapter.meeting', solved.door), row('sorting', 'chapter.three', 'chapter.sorting', solved.robot), row('suite', 'chapter.four', 'chapter.suite', solved.sorting), row('dispatch', 'chapter.five', 'chapter.dispatch', solved.key), row('studio', 'chapter.six', 'chapter.studio', solved.key && solved.dispatch), row('canteen', 'chapter.seven', 'chapter.canteen', solved.key && solved.studio), row('street', 'chapter.epilogue', 'chapter.street', solved.key && solved.canteen)], [], ['Esc', t('menu.back')]);
  }
  #settings() {
    this.screens.settings({
      title: t('menu.settings'), back: t('menu.back'), pages: pages(), values: { ...useSettings.getState(), language: this.#language }, preview: { label: t('set.preview'), who: t('sign.name').split(' ')[LANG === 'hu' ? 1 : 0], text: t('set.previewText') },
      presets: { label: t('set.download'), note: t('set.downloadNote'), key: 'quality', list: (['lite', 'standard', 'high'] as const).map((id) => ({ id, name: t(`set.${id}`), note: t(id === 'lite' && touch() ? 'phone.liteNote' : `set.${id}Note`), size: t(`set.${id}Size`) })) },
    });
  }

  #renewPair() { this.#pair = { code: '', expiresAt: serverNow() + 5000 }; void post<{ code: string; expiresAt: number }>('/pair').then((p) => { this.#pair = p; this.render(); }, () => {}); }
  /** The papers on the desk of the director, fetched once for every game. */
  #pile?: { of: number; docs: BriefingDoc[] };
  /** Everything that the player has read or can read by now, in the order in which it turns up. */
  #documents() {
    const s = useSession.getState().state!, { solved } = s, line = (key: Key) => t(key).split('|')[1], read = found(), noted = Boolean(localStorage.getItem(`tw-note-${s.createdAt}`)) || solved.unlock;
    if (s.briefing && this.#pile?.of !== s.createdAt) { const of = s.createdAt; this.#pile = { of, docs: [] }; void get<{ docs: BriefingDoc[] }>('/briefing/pile').then(({ docs }) => { this.#pile = { of, docs }; this.render(); }, () => { this.#pile = undefined; }); }
    return [
      ...(solved.voicemail ? [{ id: 'voicemail', title: t('doc.voicemail'), from: t('doc.voicemailFrom'), text: `${line('say.voicemail1')}\n${line('say.voicemail2')}` }] : []),
      ...(noted ? [{ id: 'note', title: t('inspect.note'), from: t('doc.noteFrom'), text: SIGNS.transcript(s.note) }] : []),
      ...read.flatMap((id) => (id === 'notebook' ? [{ id, title: t('doc.notebook'), from: t('doc.notebookFrom'), text: line('say.notebook') }] : id === 'locker' ? [{ id, title: t('doc.locker'), from: t('doc.lockerFrom'), text: SIGNS.locker.join('\n') }]
        : has(`found.${id}`) ? [{ id, title: t(`found.${id}` as Key), from: t('doc.found'), text: t(`found.${id}Text` as Key) }] : [])),
      ...(solved.unlock ? INBOX.map((m, i) => ({ id: `mail${i}`, title: m.subject, from: t('doc.mail', { who: m.from.split('@')[0] }), text: m.body })) : []),
      ...(s.briefing ? this.#pile!.docs.map((d) => ({ id: d.id, title: d.subject ?? d.title, from: t('doc.pile', { day: d.date }), ...(d.rows ? { rows: [d.columns!, ...d.rows] } : { text: d.pages?.join('\n\n') ?? d.text ?? '' }) })) : []),
    ];
  }
  #casefile() {
    const s = useSession.getState().state!, { solved, hints } = s, now = serverNow(), { hasKey } = game(), { art } = useLoading.getState(), seen = Boolean(localStorage.getItem(`tw-note-${s.createdAt}`)) || solved.unlock;
    if (!this.#pair || now > this.#pair.expiresAt) this.#renewPair();
    const code = this.#pair?.code ? `${this.#pair.code.slice(0, 3)}-${this.#pair.code.slice(3)}` : '···-···', key = hasKey || solved.key, image = (src: string | undefined, name: 'note' | 'badge' | 'key') => (src ? `<img src="${src}" alt="">` : icon(name, '1.3em'));
    const open: Record<Task, boolean> = { unlock: solved.prologue && !solved.unlock, helpdesk: solved.unlock && !solved.pin, email: solved.unlock && !solved.badge, door: (solved.pin || solved.badge) && !solved.door, robot: solved.door && !solved.robot, sorting: solved.robot && !solved.sorting, briefing: solved.sorting && !solved.report, dispatch: solved.key && !solved.dispatch, studio: solved.key && solved.dispatch && !solved.studio, canteen: solved.key && solved.studio && !solved.canteen };
    const step = (text: Key, done: boolean, active: boolean) => ({ text: t(text), state: done ? 'done' as const : active ? 'now' as const : 'todo' as const });
    const chapter = (kicker: Key, title: Key, done: boolean, active: boolean, seconds: number, steps: ReturnType<typeof step>[]) => ({ kicker: t(kicker), title: t(title), state: done ? 'done' as const : active ? 'now' as const : 'locked' as const, status: done ? time(seconds, true) : t(active ? 'chip.active' : 'chip.locked'), steps: active ? steps : [] });
    const cards = [
      ...(seen ? [{ kind: 'evidence' as const, kicker: t('evidence.n', { n: '01' }), title: t('inspect.note'), detail: SIGNS.transcript(s.note), strong: true, art: image(art.note, 'note') }] : []),
      ...(solved.voicemail ? [{ kind: 'evidence' as const, kicker: t('evidence.n', { n: seen ? '02' : '01' }), title: t('evidence.voicemail'), detail: t('evidence.voicemailText'), art: `<div class="wave">${Array.from({ length: 20 }, (_, i) => `<i class="on" style="height:${Math.round(25 + 75 * Math.abs(Math.sin(i * 1.7)))}%"></i>`).join('')}</div>` }] : []),
      ...(solved.pin ? [{ kind: 'item' as const, kicker: t('item.kicker'), title: t('item.pin'), detail: `${t('item.pinCard')} · ${s.fact!.date}`, art: s.pin!.replace(/(..)(?=.)/g, '$1 ') }] : []),
      ...(solved.badgePicked ? [{ kind: 'item' as const, kicker: t('item.kicker'), title: t('item.pass'), detail: t('item.passDetail'), art: image(art.pass, 'badge') }] : []),
      ...(key ? [{ kind: 'item' as const, kicker: t('item.kicker'), title: t('item.key'), detail: t('item.keyDetail'), art: image(art.key, 'key') }] : []),
    ];
    const documents = this.#documents(), opened = TASKS.reduce((n, x) => n + hints[x].texts.length, 0), active = TASKS.filter((x) => open[x] && hints[x].total > 0), { left, total } = helpsOf(hints);
    this.screens.casefile({
      title: t('jr.title'), heading: t('jr.objectives'), elapsed: [t('jr.elapsed'), time(elapsed(s, now), true)], close: ['Tab', t('jr.close')], side: t('jr.evidenceItems'), empty: t('jr.empty'),
      tabs: [{ id: 'objectives', label: t('jr.objectives'), icon: 'flag' }, { id: 'evidence', label: t('jr.evidence'), icon: 'note', count: String(cards.filter((c) => c.kind === 'evidence').length) }, { id: 'documents', label: t('jr.documents'), icon: 'copy', count: String(documents.length) }, { id: 'items', label: t('jr.items'), icon: 'badge', count: String(cards.filter((c) => c.kind === 'item').length) }, { id: 'hints', label: t('jr.hints'), icon: 'bulb', count: String(opened) }],
      chapters: [
        chapter('chapter.prologue', 'chapter.undertow', solved.prologue, !solved.prologue, s.parts.prologue, [step('step.float', false, true), step('step.swim', false, false), step('step.force', false, false)]),
        chapter('chapter.oneNumber', 'chapter.office', solved.door, solved.prologue && !solved.door, s.parts.chapter1, [step('task.unlock', solved.unlock, true), step('task.helpdesk', solved.pin, solved.unlock), step('task.email', solved.badge, solved.unlock), step('task.door', solved.door, solved.pin || solved.badge)]),
        chapter('chapter.twoNumber', 'chapter.meeting', solved.robot, solved.door && !solved.robot, s.parts.chapter2, [step('task.robot', false, true)]),
        chapter('chapter.threeNumber', 'chapter.sorting', solved.sorting, solved.robot && !solved.sorting, s.parts.chapter3, [step('step.teach', Boolean(s.sorting?.attempts), true), step('task.sorting', false, Boolean(s.sorting?.attempts))]),
        chapter('chapter.fourNumber', 'chapter.suite', key, solved.sorting && !key, s.parts.chapter4, [step('step.results', Boolean(s.briefing?.ready), true), step('task.briefing', solved.report, Boolean(s.briefing?.ready)), step('step.takeKey', false, solved.report)]),
        chapter('chapter.fiveNumber', 'chapter.dispatch', solved.dispatch, key && !solved.dispatch, s.parts.chapter5, [step('step.enterDispatch', Boolean(s.dispatch), true), step('step.sort', Boolean(s.dispatch?.attempts), Boolean(s.dispatch)), step('step.night', false, Boolean(s.dispatch?.attempts))]),
        chapter('chapter.sixNumber', 'chapter.studio', solved.studio, key && solved.dispatch && !solved.studio, s.parts.chapter6, [step('step.enterStudio', Boolean(s.studio), true), step('step.firstPoster', Boolean(s.studio?.commissions[0].done), Boolean(s.studio)), step('step.posters', false, Boolean(s.studio?.commissions[0].done))]),
        chapter('chapter.sevenNumber', 'chapter.canteen', solved.canteen, key && solved.studio && !solved.canteen, s.parts.chapter7, [step('step.enterCanteen', Boolean(s.canteen), true), step('step.firstWord', Boolean(s.canteen?.cards[0].done), Boolean(s.canteen)), step('step.words', false, Boolean(s.canteen?.cards[0].done))]),
        chapter('chapter.epilogue', 'chapter.street', solved.finished, key && solved.canteen && !solved.finished, 0, [step('step.lobby', false, true), step('step.outside', false, false)]),
      ],
      cards, documents, none: t('doc.none'),
      hints: active.map((x) => { const h = hints[x], wait = h.nextAt ? (h.nextAt - now) / 1000 : 0; return { task: x, heading: t(`task.${x}`), texts: h.texts, button: h.nextAt !== undefined && wait <= 0 ? t(x === 'robot' ? 'hint.next' : 'help.use') : undefined, wait: h.nextAt === undefined ? t('hint.none') : t('hint.in', { t: time(wait) }), cost: ROOM.includes(x) ? t('help.left', { n: left, total }) : t('hint.cost') }; }),
      pair: { kicker: t('jr.device'), text: t('jr.deviceText'), code, note: t('jr.valid'), qr: qrSvg(`${location.origin}${solved.studio ? '/canteen/' : solved.dispatch ? '/studio/' : solved.report ? '/dispatch/' : solved.sorting ? '/briefing/' : solved.robot ? '/sorting/' : solved.door ? '/robot/' : '/prompt-injection/'}?pair=${this.#pair?.code ?? ''}${LINK}`) },
    });
  }

  #end() {
    const s = useSession.getState().state!, { parts } = s, total = Math.max(1, parts.prologue + parts.chapter1 + parts.chapter2 + parts.chapter3 + parts.chapter4 + parts.chapter5 + parts.chapter6 + parts.chapter7);
    this.screens.end({
      kicker: t('end.over'), title: t('end.title'), subtitle: t('end.subtitle'), heading: t('end.saw'), lessons: [t('end.l1'), t('end.l2'), t('end.l3'), t('end.l5'), t('end.l4'), t('end.l6'), t('end.l7'), t('end.l8')], bonus: [s.bonus && t('end.bonus'), s.briefing?.star && t('end.star')].filter(Boolean).join(' · ') || undefined,
      stats: [[t('end.time'), time(s.elapsed, true)], [t('end.hints'), String(s.hintsOpened)], [t('end.rank'), s.rank, true]], buttons: [t('end.again'), t('end.share'), t('menu.toTitle')],
      parts: [{ label: t('chapter.prologue'), time: time(parts.prologue, true), share: parts.prologue / total, tone: 'bone' }, { label: t('chapter.oneNumber'), time: time(parts.chapter1, true), share: parts.chapter1 / total, tone: 'brass' }, { label: t('chapter.twoNumber'), time: time(parts.chapter2, true), share: parts.chapter2 / total, tone: 'signal' }, { label: t('chapter.threeNumber'), time: time(parts.chapter3, true), share: parts.chapter3 / total, tone: 'green' }, { label: t('chapter.fourNumber'), time: time(parts.chapter4, true), share: parts.chapter4 / total, tone: 'brass' }, { label: t('chapter.fiveNumber'), time: time(parts.chapter5, true), share: parts.chapter5 / total, tone: 'signal' }, { label: t('chapter.sixNumber'), time: time(parts.chapter6, true), share: parts.chapter6 / total, tone: 'green' }, { label: t('chapter.sevenNumber'), time: time(parts.chapter7, true), share: parts.chapter7 / total, tone: 'brass' }],
    });
  }

  #act(act: string, value?: unknown) {
    const { menu } = game(), go = (m: Menu) => { this.#back = menu; set({ menu: m }); };
    switch (act) {
      case 'continue': this.#actions.play(); break;
      case 'new': if (begun()) go('confirm'); else void this.#restart(); break;
      case 'fresh': void this.#restart(); break;
      case 'resume': this.#actions.resume(); break;
      case 'settings': case 'chapters': case 'credits': go(act); break;
      case 'casefile': case 'helper': set({ menu: act }); break;
      case 'chapter': this.#actions.play(value as Chapter); break;
      case 'title': this.#actions.title(); break;
      case 'back': this.escape(); break;
      case 'hint': void post('/hint', { task: value as Task }).then((r) => setState(r.state), () => {}); break;
      case 'share': void this.#share(); break;
      case 'language': setLanguage(LANG === 'en' ? 'hu' : 'en'); break;
      case 'set': { const { key, value: v } = value as { key: string; value: unknown }; if (key === 'language') { this.#language = v as Lang; this.render(); break; } useSettings.getState().set({ [key]: v } as Partial<Values>); break; }
    }
  }
  /** Esc or the back button: one level up. Returns false when the menu has to stay. */
  escape() {
    const { menu, started } = game();
    if (menu === 'settings' || menu === 'chapters' || menu === 'credits' || menu === 'confirm') {
      const { quality } = useSettings.getState();
      // A new preset rebuilds the renderer, so the page starts again at the checkpoint.
      if (this.#language !== LANG) { setLanguage(this.#language); return; }
      if (quality !== this.#quality) { this.#quality = quality; location.reload(); return; }
      set({ menu: started && this.#back === 'title' ? 'pause' : this.#back });
    } else if (menu === 'casefile' || menu === 'helper' || menu === 'pause') this.#actions.resume();
  }
  async #share() {
    const s = useSession.getState().state!, text = t('end.shareText', { t: time(s.elapsed, true), r: s.rank, h: s.hintsOpened, u: location.origin });
    try { await navigator.clipboard.writeText(text); this.screens.host.querySelector('[data-act="share"]')?.replaceChildren(t('end.copied')); } catch { prompt(t('end.share'), text); }
  }
  /** A new session needs a new note, PIN and course. A fresh session that was not used yet can start at once. */
  async #restart() {
    const s = useSession.getState().state;
    if (s?.mode === 'game' && !s.solved.prologue && !s.solved.unlock && !game().started) { this.#actions.play('prologue'); return; }
    await open('game', true);
    for (const k of ['tw-notes', 'tw-code']) localStorage.removeItem(k);
    sessionStorage.setItem('tw-autostart', '1');
    location.reload();
  }
}
