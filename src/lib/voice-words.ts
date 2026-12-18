/* Spoken words → app commands. Pure, so it can be unit-tested. */
export type VoiceCmd =
  | { kind: 'move'; dir: 'up' | 'down' | 'left' | 'right' }
  | { kind: 'action'; name: 'undo' | 'hint' | 'pause' | 'resume' | 'restart' | 'ready' | 'next' }
  | { kind: 'nav'; href: string | 'back'; label: string };

/** Words people say, and the words speech engines often hear instead. */
const MOVES: Record<string, 'up' | 'down' | 'left' | 'right'> = {
  up: 'up', top: 'up', upper: 'up', op: 'up', app: 'up',
  down: 'down', dawn: 'down', bottom: 'down', don: 'down',
  left: 'left', lift: 'left', laughed: 'left', lefty: 'left',
  right: 'right', write: 'right', rite: 'right', ride: 'right', bright: 'right', alright: 'right',
};
const ACTIONS: Record<string, Extract<VoiceCmd, { kind: 'action' }>['name']> = {
  undo: 'undo', hint: 'hint', help: 'hint', pause: 'pause', stop: 'pause', resume: 'resume', continue: 'resume',
  restart: 'restart', again: 'restart', ready: 'ready', start: 'ready', go: 'ready', next: 'next',
};
/** Screens: first matching word wins. Two-word names are checked first. */
const NAV_PHRASES: Array<[string, string, string]> = [
  ['time attack', '/play/time/', 'Time Attack'], ['level journey', '/campaign/', 'Level Journey'], ['big boards', '/play/sizes/', 'Big boards'],
];
const NAV_WORDS: Record<string, [string, string]> = {
  home: ['/', 'Home'], play: ['/play/', 'Play'], games: ['/play/', 'Play'], modes: ['/play/', 'Play'],
  settings: ['/settings/', 'Settings'], shop: ['/shop/', 'Shop'], store: ['/shop/', 'Shop'],
  ranks: ['/rankings/', 'Ranks'], rankings: ['/rankings/', 'Ranks'], leaderboard: ['/rankings/', 'Ranks'],
  profile: ['/profile/', 'Profile'], campaign: ['/campaign/', 'Level Journey'], journey: ['/campaign/', 'Level Journey'],
  stats: ['/stats/', 'Stats'], friends: ['/friends/', 'Friends'], achievements: ['/achievements/', 'Achievements'],
  tournaments: ['/tournaments/', 'Tournaments'], tournament: ['/tournaments/', 'Tournaments'],
  classic: ['/game/?m=classic', 'Classic'], survival: ['/play/survival/', 'Survival'], daily: ['/game/?m=daily', 'Daily'],
  battle: ['/battle/', 'Multiplayer'], multiplayer: ['/battle/', 'Multiplayer'], academy: ['/academy/', 'Academy'],
  back: ['back', 'Back'],
};

const words = (t: string) => t.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);

/** Every command in a phrase, in the order spoken. */
export function interpret(text: string): VoiceCmd[] {
  const low = ' ' + words(text).join(' ') + ' ';
  const out: { at: number; cmd: VoiceCmd }[] = [];
  const used = new Set<number>();
  for (const [phrase, href, label] of NAV_PHRASES) {
    let i = low.indexOf(' ' + phrase + ' ');
    while (i >= 0) { out.push({ at: i, cmd: { kind: 'nav', href, label } }); for (let k = i; k < i + phrase.length + 1; k++) used.add(k); i = low.indexOf(' ' + phrase + ' ', i + 1); }
  }
  let pos = 0;
  for (const w of words(text)) {
    const at = low.indexOf(' ' + w + ' ', pos); pos = at + w.length + 1;
    if (used.has(at + 1)) continue;
    if (MOVES[w]) out.push({ at, cmd: { kind: 'move', dir: MOVES[w] } });
    else if (ACTIONS[w]) out.push({ at, cmd: { kind: 'action', name: ACTIONS[w] } });
    else if (NAV_WORDS[w]) out.push({ at, cmd: { kind: 'nav', href: NAV_WORDS[w][0], label: NAV_WORDS[w][1] } });
  }
  return out.sort((a, b) => a.at - b.at).map((o) => o.cmd);
}

