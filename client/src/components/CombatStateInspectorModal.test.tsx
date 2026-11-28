import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CombatStateInspectorModal } from './CombatStateInspectorModal';

const inspector = {
  characterId: '42', name: 'Fixture hero',
  ac: { finalAC: 19, breakdown: [
    { source: 'imported', value: 16 },
    { source: 'Fixture ring', type: 'gear-bonus', value: 1 },
    { source: 'shield of faith', type: 'buff', value: 2 },
  ] },
  abilityScores: { STR: { final: 21, modifier: 5, breakdown: [
    { source: 'Base', value: 16 },
    { source: 'Fixture ring', type: 'gear-bonus', value: 2 },
    { source: 'Fixture aura', type: 'buff-bonus', value: 1 },
    { source: 'Fixture buff', type: 'buff-bonus', value: 2 },
  ] } },
  activeConditions: ['prone'], activeBuffs: [],
};

function pendingRequest() {
  let resolve!: (response: Response) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<Response>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  vi.mocked(fetch).mockReturnValueOnce(promise);
  return { resolve, reject };
}

function snapshot(condition: string) {
  return new Response(JSON.stringify({ ...inspector, activeConditions: [condition] }));
}

function modal(open: boolean, characterId = '42') {
  return <CombatStateInspectorModal characterId={characterId} characterName="Fixture hero" open={open} onOpenChange={vi.fn()} />;
}

function reopenWithPendingRequests() {
  const first = pendingRequest();
  const current = pendingRequest();
  const view = render(modal(true));
  view.rerender(modal(false));
  view.rerender(modal(true));
  expect(vi.mocked(fetch).mock.calls).toEqual([
    ['/api/characters/42/combat-inspector'],
    ['/api/characters/42/combat-inspector'],
  ]);
  return { first, current };
}

describe('Combat state inspector resolved presentation', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn()));
  afterEach(() => vi.unstubAllGlobals());

  it('displays the server resolver finals and source rows without inventing armor or equipment formulas', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify(inspector)));
    render(<CombatStateInspectorModal characterId="42" characterName="Fixture hero" open onOpenChange={vi.fn()} />);
    await screen.findByText('Final AC:');
    const dialog = screen.getByRole('dialog', { name: 'Combat State Inspector: Fixture hero' });
    expect(dialog).toHaveAccessibleDescription('Values are loaded when you open the Inspector. Close and reopen it to refresh.');
    expect(within(dialog).getByText('19')).toBeInTheDocument();
    expect(within(dialog).getByText('21')).toBeInTheDocument();
    expect(within(dialog).getByText('(+5)')).toBeInTheDocument();
    expect(within(dialog).getAllByText('Fixture ring')).toHaveLength(2);
    expect(within(dialog).getByText('Fixture aura')).toBeInTheDocument();
    expect(within(dialog).getByText('Fixture buff')).toBeInTheDocument();
    expect(within(dialog).getByText('prone')).toBeInTheDocument();
    expect(within(dialog).queryByText('Base AC:')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('DEX Modifier')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('Equip:')).not.toBeInTheDocument();
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/characters/42/combat-inspector');
  });

  it('contains an unavailable inspector response without presenting made-up stats', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('{"error":"Character session state unavailable"}', { status: 409 }));
    render(<CombatStateInspectorModal characterId="42" characterName="Fixture hero" open onOpenChange={vi.fn()} />);
    await screen.findByText('Failed to fetch inspector data');
    expect(screen.queryByText('Final AC:')).not.toBeInTheDocument();
  });

  it.each(['success', 'error'] as const)('keeps the reopened snapshot after an older %s', async (outcome) => {
    const { first, current } = reopenWithPendingRequests();
    await act(async () => current.resolve(snapshot('current condition')));
    expect(screen.getByText('current condition')).toBeVisible();
    await act(async () => {
      if (outcome === 'success') first.resolve(snapshot('old condition'));
      else first.reject(new Error('old failure'));
    });
    expect(screen.getByText('current condition')).toBeVisible();
    expect(screen.queryByText('old condition')).not.toBeInTheDocument();
    expect(screen.queryByText('old failure')).not.toBeInTheDocument();
  });

  it('keeps loading after reopen while the newer request is pending', async () => {
    const { first, current } = reopenWithPendingRequests();
    await act(async () => first.resolve(snapshot('old condition')));
    expect(screen.getByText('Scanning state matrix...')).toBeVisible();
    expect(screen.queryByText('old condition')).not.toBeInTheDocument();
    await act(async () => current.resolve(snapshot('current condition')));
    expect(screen.getByText('current condition')).toBeVisible();
  });

  it('keeps the current character error when the previous character request settles', async () => {
    const first = pendingRequest();
    const current = pendingRequest();
    const view = render(modal(true));
    view.rerender(modal(true, '43'));
    expect(fetch).toHaveBeenLastCalledWith('/api/characters/43/combat-inspector');
    await act(async () => current.reject(new Error('current failure')));
    await act(async () => first.reject(new Error('obsolete failure')));
    expect(screen.getByText('current failure')).toBeVisible();
  });

  it('recovers from a current 409 on reopen even if an older success arrives', async () => {
    const first = pendingRequest();
    const second = pendingRequest();
    const view = render(modal(true));
    view.rerender(modal(false));
    view.rerender(modal(true));
    await act(async () => second.resolve(new Response(null, { status: 409 })));
    await act(async () => first.resolve(snapshot('old condition')));
    expect(screen.getByText('Failed to fetch inspector data')).toBeVisible();
    expect(screen.queryByText('old condition')).not.toBeInTheDocument();
    vi.mocked(fetch).mockResolvedValueOnce(snapshot('recovered condition'));
    view.rerender(modal(false));
    view.rerender(modal(true));
    expect(await screen.findByText('recovered condition')).toBeVisible();
  });
});
