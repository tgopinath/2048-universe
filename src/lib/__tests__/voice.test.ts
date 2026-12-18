import { describe, expect, it } from 'vitest';
import { interpret } from '../voice-words';

describe('voice commands', () => {
  it('turns directions into moves, in spoken order', () => {
    expect(interpret('left up right down').map((c) => (c.kind === 'move' ? c.dir : c.kind))).toEqual(['left', 'up', 'right', 'down']);
  });
  it('accepts common mishearings', () => {
    expect(interpret('write lift dawn').map((c) => (c.kind === 'move' ? c.dir : ''))).toEqual(['right', 'left', 'down']);
  });
  it('reads game actions and screen names', () => {
    expect(interpret('undo')[0]).toEqual({ kind: 'action', name: 'undo' });
    expect(interpret('open settings')[0]).toMatchObject({ kind: 'nav', href: '/settings/' });
    expect(interpret('time attack')).toEqual([{ kind: 'nav', href: '/play/time/', label: 'Time Attack' }]);
  });
  it('ignores other words', () => {
    expect(interpret('hello there friend')).toEqual([{ kind: 'nav', href: '/friends/', label: 'Friends' }].slice(0, 0));
  });
});
