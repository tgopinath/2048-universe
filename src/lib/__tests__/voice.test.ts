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
    expect(interpret('time attack')).toEqual([{ kind: 'nav', href: '/play/time/', label: 'Time Attack' }]);
    expect(interpret('go home')).toEqual([{ kind: 'nav', href: '/play/', label: 'Play' }]);
  });
  it('click / tap / open take a button name', () => {
    expect(interpret('click the shop button')).toEqual([{ kind: 'click', target: 'shop' }]);
    expect(interpret('tap time attack')).toEqual([{ kind: 'click', target: 'time attack' }]);
    expect(interpret('ok')).toEqual([{ kind: 'click' }]);
    expect(interpret('click')).toEqual([{ kind: 'click' }]);
  });
  it('scroll, move to, pay and confirm', () => {
    expect(interpret('scroll down')).toEqual([{ kind: 'scroll', dir: 'down' }]);
    expect(interpret('scroll up')).toEqual([{ kind: 'scroll', dir: 'up' }]);
    expect(interpret('move to settings')).toEqual([{ kind: 'goto', target: 'settings' }]);
    expect(interpret('buy voice control')).toEqual([{ kind: 'pay', target: 'voice control' }]);
    expect(interpret('pay')).toEqual([{ kind: 'pay' }]);
    expect(interpret('yes')).toEqual([{ kind: 'confirm' }]);
  });
  it('ignores other words', () => {
    expect(interpret('hello there')).toEqual([]);
  });
});

describe('local languages', () => {
  it('understands Tamil', () => {
    expect(interpret('மேலே கீழே இடது வலது').map((c) => (c.kind === 'move' ? c.dir : c.kind))).toEqual(['up', 'down', 'left', 'right']);
    expect(interpret('கடை')[0]).toMatchObject({ kind: 'nav', href: '/shop/' });
    expect(interpret('சரி')).toEqual([{ kind: 'click' }]);
  });
  it('understands Hindi', () => {
    expect(interpret('ऊपर नीचे बाएं दाएं').map((c) => (c.kind === 'move' ? c.dir : c.kind))).toEqual(['up', 'down', 'left', 'right']);
    expect(interpret('फिर से')).toEqual([{ kind: 'action', name: 'restart' }]);
    expect(interpret('हाँ')).toEqual([{ kind: 'confirm' }]);
  });
});
