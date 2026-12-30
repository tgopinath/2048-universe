/* Spoken words → app commands. Pure, so it can be unit-tested.
   Bare directions are "move" (tiles in a game, the highlight elsewhere). Verbs that take a
   name — click / tap / press / open / move to / go to / pay / buy — collect the words after them. */

export type Dir = 'up' | 'down' | 'left' | 'right';
export type VoiceCmd =
  | { kind: 'move'; dir: Dir }
  | { kind: 'action'; name: 'undo' | 'hint' | 'pause' | 'resume' | 'restart' | 'ready' | 'next' | 'previous' }
  | { kind: 'nav'; href: string | 'back'; label: string }
  | { kind: 'scroll'; dir: Dir | 'top' | 'bottom' }
  | { kind: 'click'; target?: string }
  | { kind: 'goto'; target: string }
  | { kind: 'pay'; target?: string }
  | { kind: 'confirm' };

/** Words people say, and the words speech engines often hear instead. */
const MOVES: Record<string, Dir> = {
  up: 'up', upper: 'up', op: 'up', app: 'up',
  down: 'down', dawn: 'down', don: 'down',
  left: 'left', lift: 'left', laughed: 'left', lefty: 'left',
  right: 'right', write: 'right', rite: 'right', ride: 'right', bright: 'right', alright: 'right',
};
const ACTIONS: Record<string, Extract<VoiceCmd, { kind: 'action' }>['name']> = {
  undo: 'undo', hint: 'hint', help: 'hint', pause: 'pause', stop: 'pause', resume: 'resume', continue: 'resume',
  restart: 'restart', again: 'restart', ready: 'ready', start: 'ready', next: 'next', previous: 'previous', prev: 'previous',
};
const CLICK = new Set(['click', 'tap', 'press', 'select', 'choose', 'open', 'hit', 'touch']);
const OK = new Set(['ok', 'okay', 'enter', 'select', 'click', 'tap', 'press']);
const PAY = new Set(['pay', 'buy', 'purchase', 'unlock', 'get']);
const CONFIRM = new Set(['yes', 'confirm', 'sure', 'yeah', 'yep']);
const FILLER = new Set(['the', 'a', 'an', 'on', 'button', 'tab', 'option', 'please', 'item', 'card', 'menu', 'icon', 'it', 'this', 'that']);
/** Screens: two-word names first. */
const NAV_PHRASES: Array<[string, string, string]> = [
  ['time attack', '/play/time/', 'Time Attack'], ['level journey', '/campaign/', 'Level Journey'], ['big boards', '/play/sizes/', 'Big boards'],
];
const NAV_WORDS: Record<string, [string, string]> = {
  home: ['/play/', 'Play'], play: ['/play/', 'Play'], games: ['/play/', 'Play'], modes: ['/play/', 'Play'],
  settings: ['/settings/', 'Settings'], shop: ['/shop/', 'Shop'], store: ['/shop/', 'Shop'],
  ranks: ['/rankings/', 'Ranks'], rankings: ['/rankings/', 'Ranks'], leaderboard: ['/rankings/', 'Ranks'],
  profile: ['/settings/', 'Profile'], campaign: ['/campaign/', 'Level Journey'], journey: ['/campaign/', 'Level Journey'],
  stats: ['/stats/', 'Stats'], friends: ['/friends/', 'Friends'], achievements: ['/achievements/', 'Achievements'],
  tournaments: ['/tournaments/', 'Tournaments'], tournament: ['/tournaments/', 'Tournaments'],
  classic: ['/game/?m=classic', 'Classic'], survival: ['/play/survival/', 'Survival'], daily: ['/game/?m=daily', 'Daily'],
  battle: ['/battle/', 'Multiplayer'], multiplayer: ['/battle/', 'Multiplayer'], academy: ['/academy/', 'Academy'],
  back: ['back', 'Back'],
};

/** Local-language words → the English command word they mean (Tamil and Hindi, as speech engines write them). */
const LOCAL_PHRASES: Array<[string, string]> = [
  ['फिर से', 'restart'], ['ठीक है', 'ok'], ['கீழே உருட்டு', 'scroll down'], ['மேலே உருட்டு', 'scroll up'],
  ['नीचे स्क्रॉल', 'scroll down'], ['ऊपर स्क्रॉल', 'scroll up'],
];
const LOCAL: Record<string, string> = {
  // Tamil
  'மேலே': 'up', 'மேல்': 'up', 'கீழே': 'down', 'கீழ்': 'down', 'இடது': 'left', 'இடப்புறம்': 'left', 'வலது': 'right', 'வலப்புறம்': 'right',
  'அழுத்து': 'click', 'அழுத்தவும்': 'click', 'தொடு': 'click', 'திற': 'open', 'திறக்கவும்': 'open', 'சரி': 'ok',
  'வாங்கு': 'buy', 'வாங்கவும்': 'buy', 'ஆம்': 'yes', 'ஆமாம்': 'yes', 'பின்னால்': 'back', 'பின்செல்': 'back',
  'முகப்பு': 'home', 'விளையாடு': 'play', 'விளையாட்டு': 'play', 'அமைப்புகள்': 'settings', 'கடை': 'shop',
  'செயல்தவிர்': 'undo', 'குறிப்பு': 'hint', 'உதவி': 'hint', 'நிறுத்து': 'pause', 'இடைநிறுத்து': 'pause', 'தொடர்': 'resume', 'தொடரவும்': 'resume',
  'மீண்டும்': 'restart', 'மறுதொடக்கம்': 'restart', 'அடுத்து': 'next', 'அடுத்தது': 'next', 'முந்தைய': 'previous',
  'உருட்டு': 'scroll', 'தயார்': 'ready', 'தொடங்கு': 'ready', 'சுயவிவரம்': 'profile', 'தரவரிசை': 'ranks', 'நண்பர்கள்': 'friends',
  // Hindi
  'ऊपर': 'up', 'नीचे': 'down', 'बाएं': 'left', 'बायें': 'left', 'बाएँ': 'left', 'लेफ्ट': 'left', 'दाएं': 'right', 'दायें': 'right', 'दाएँ': 'right', 'राइट': 'right',
  'दबाओ': 'click', 'दबाएं': 'click', 'क्लिक': 'click', 'खोलो': 'open', 'खोलें': 'open', 'ठीक': 'ok', 'ओके': 'ok',
  'खरीदो': 'buy', 'खरीदें': 'buy', 'हाँ': 'yes', 'हां': 'yes', 'वापस': 'back', 'पीछे': 'back',
  'होम': 'home', 'घर': 'home', 'खेलो': 'play', 'खेलें': 'play', 'सेटिंग्स': 'settings', 'सेटिंग': 'settings', 'दुकान': 'shop', 'शॉप': 'shop',
  'पूर्ववत': 'undo', 'संकेत': 'hint', 'मदद': 'hint', 'रुको': 'pause', 'रोको': 'pause', 'जारी': 'resume', 'दोबारा': 'restart',
  'अगला': 'next', 'पिछला': 'previous', 'स्क्रॉल': 'scroll', 'तैयार': 'ready', 'शुरू': 'ready', 'प्रोफाइल': 'profile', 'दोस्त': 'friends',
};
const words = (t: string) => {
  let s = t.toLowerCase();
  for (const [p, e] of LOCAL_PHRASES) s = s.split(p).join(` ${e} `);
  return s.replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean).map((w) => LOCAL[w] ?? w);
};
/** a word that starts a new command (ends the name being collected) */
const isVerb = (w: string) => CLICK.has(w) || PAY.has(w) || CONFIRM.has(w) || w === 'scroll' || w === 'and' || w === 'then' || w === 'move' || w === 'go';

/** Commands that wait for the rest of the sentence before acting. */
export const needsName = (c: VoiceCmd) => c.kind === 'click' || c.kind === 'goto' || c.kind === 'pay';

/** Every command in a phrase, in the order spoken. */
export function interpret(text: string): VoiceCmd[] {
  const t = words(text), out: VoiceCmd[] = [];
  const takeName = (from: number) => {
    const name: string[] = [];
    let j = from;
    for (; j < t.length && !isVerb(t[j]); j++) if (!FILLER.has(t[j])) name.push(t[j]);
    return { name: name.join(' '), end: j };
  };
  for (let i = 0; i < t.length; i++) {
    const w = t[i], n = t[i + 1];
    const two = n ? `${w} ${n}` : '';
    const phrase = NAV_PHRASES.find((p) => p[0] === two);
    if (phrase) { out.push({ kind: 'nav', href: phrase[1], label: phrase[2] }); i++; continue; }
    if (w === 'scroll') {
      const d = n === 'top' || n === 'bottom' ? n : n && MOVES[n] ? MOVES[n] : null;
      out.push({ kind: 'scroll', dir: d ?? 'down' });
      if (d) i++;
      continue;
    }
    if ((w === 'move' || w === 'go' || w === 'jump') && n === 'to') {
      const { name, end } = takeName(i + 2);
      if (name) out.push({ kind: 'goto', target: name });
      i = end - 1; continue;
    }
    if (w === 'go' && n && (NAV_WORDS[n] || NAV_PHRASES.some((p) => p[0].startsWith(n)))) continue; // "go home"
    if (w === 'go') { out.push({ kind: 'action', name: 'ready' }); continue; }
    if (CLICK.has(w)) {
      const { name, end } = takeName(i + 1);
      out.push(name ? { kind: 'click', target: name } : { kind: 'click' });
      i = end - 1; continue;
    }
    if (OK.has(w)) { out.push({ kind: 'click' }); continue; }
    if (PAY.has(w)) {
      const { name, end } = takeName(i + 1);
      out.push(name ? { kind: 'pay', target: name } : { kind: 'pay' });
      i = end - 1; continue;
    }
    if (CONFIRM.has(w)) { out.push({ kind: 'confirm' }); continue; }
    if (w === 'top') { out.push({ kind: 'scroll', dir: 'top' }); continue; }
    if (w === 'bottom') { out.push({ kind: 'scroll', dir: 'bottom' }); continue; }
    if (MOVES[w]) { out.push({ kind: 'move', dir: MOVES[w] }); continue; }
    if (ACTIONS[w]) { out.push({ kind: 'action', name: ACTIONS[w] }); continue; }
    if (NAV_WORDS[w]) out.push({ kind: 'nav', href: NAV_WORDS[w][0], label: NAV_WORDS[w][1] });
  }
  return out;
}

export const describe = (c: VoiceCmd): string => {
  switch (c.kind) {
    case 'move': return c.dir;
    case 'action': return c.name;
    case 'nav': return c.label;
    case 'scroll': return `scroll ${c.dir}`;
    case 'click': return c.target ? `click ${c.target}` : 'click';
    case 'goto': return `move to ${c.target}`;
    case 'pay': return c.target ? `pay ${c.target}` : 'pay';
    case 'confirm': return 'yes';
  }
};
