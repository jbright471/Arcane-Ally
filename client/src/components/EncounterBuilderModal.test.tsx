import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EncounterBuilderModal } from './EncounterBuilderModal';

const encounter = {
  name: 'Practice encounter',
  monsters: [{ name: 'Test scout', count: 1, hp: 8, ac: 12, initiative_mod: 0 }],
};
const pack = JSON.stringify({ ...encounter, notes: [{ title: 'Test note' }] });
const request = vi.fn(async (_url: string, _options?: RequestInit) => Response.json([]));
const writes = () => request.mock.calls.filter(([, options]) => options?.method === 'POST');

beforeEach(() => {
  request.mockClear();
  vi.stubGlobal('fetch', request);
});
afterEach(() => vi.unstubAllGlobals());

function openImport(clipboard?: { readText: () => Promise<string> }) {
  vi.stubGlobal('navigator', Object.assign(Object.create(window.navigator), { clipboard }));
  render(<EncounterBuilderModal open onClose={vi.fn()} onStartEncounter={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Import Pack' }));
}

const review = () => fireEvent.click(screen.getByRole('button', { name: 'Review JSON' }));

it.each(['missing', 'denied'])('allows manual paste when clipboard access is %s', async reason => {
  openImport(reason === 'missing' ? undefined : { readText: vi.fn().mockRejectedValue(new Error('Denied')) });
  const field = await screen.findByLabelText('Encounter or prep pack JSON');
  fireEvent.change(field, { target: { value: '{oops' } });
  review();
  expect(screen.getByRole('alert')).toHaveTextContent(/valid JSON/i);
  expect(field).toHaveValue('{oops');
  fireEvent.change(field, { target: { value: JSON.stringify(encounter) } });
  review();
  expect(screen.getByDisplayValue(encounter.name)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Save Encounter' })).toBeEnabled();
  expect(writes()).toHaveLength(0);
});

it('still opens a valid clipboard encounter for review without saving', async () => {
  openImport({ readText: async () => JSON.stringify(encounter) });
  expect(await screen.findByDisplayValue(encounter.name)).toBeVisible();
  expect(writes()).toHaveLength(0);
});

it('lets a DM cancel a full pack or explicitly confirm one import', async () => {
  openImport();
  const field = await screen.findByLabelText('Encounter or prep pack JSON');
  fireEvent.change(field, { target: { value: pack } });
  review();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(writes()).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Import Pack' }));
  expect(await screen.findByLabelText('Encounter or prep pack JSON')).toHaveValue('');
  fireEvent.change(screen.getByLabelText('Encounter or prep pack JSON'), { target: { value: pack } });
  review();
  expect(writes()).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Import prep pack' }));
  expect(await screen.findByRole('button', { name: 'Import Pack' })).toBeEnabled();
  expect(writes()).toEqual([['/api/prep-packs/import', expect.objectContaining({ body: pack })]]);
});

it('requires confirmation for a clipboard pack and preserves rejected input for correction', async () => {
  openImport({ readText: async () => pack });
  const confirm = await screen.findByRole('button', { name: 'Import prep pack' });
  expect(writes()).toHaveLength(0);
  request.mockResolvedValueOnce(new Response(null, { status: 400 }));
  fireEvent.click(confirm);
  expect(await screen.findByRole('alert')).toHaveTextContent('Import failed');
  fireEvent.click(screen.getByRole('button', { name: 'Edit JSON' }));
  expect(screen.getByLabelText('Encounter or prep pack JSON')).toHaveValue(pack);
  expect(writes()).toHaveLength(1);
});

it('keeps malformed encounter entries editable instead of opening a broken review', async () => {
  const invalid = JSON.stringify({ ...encounter, monsters: [null] });
  openImport({ readText: async () => invalid });
  expect(await screen.findByRole('alert')).toHaveTextContent(/monsters array/);
  expect(screen.getByLabelText('Encounter or prep pack JSON')).toHaveValue(invalid);
  expect(writes()).toHaveLength(0);
});
