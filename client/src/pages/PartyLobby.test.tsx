import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GameProvider } from '../context/GameContext';
import { TooltipProvider } from '../components/ui/tooltip';
import PartyLobby from './PartyLobby';

const socket = vi.hoisted(() => ({
  connected: true, on: vi.fn(), off: vi.fn(), emit: vi.fn(),
}));
vi.mock('../socket', () => ({ default: socket }));

function receive(event: string, payload?: unknown) {
  act(() => {
    for (const [name, handler] of socket.on.mock.calls) {
      if (name === event) handler(payload);
    }
  });
}

function openLobby() {
  return render(<MemoryRouter><TooltipProvider><GameProvider><PartyLobby /></GameProvider></TooltipProvider></MemoryRouter>);
}

function refreshCount() {
  return socket.emit.mock.calls.filter(([event]) => event === 'refresh_party').length;
}

beforeEach(() => {
  vi.clearAllMocks();
  socket.connected = true;
  vi.spyOn(window, 'fetch').mockImplementation(async () => Response.json([]));
});
afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

it('opens signed out and receives initiative snapshots without requesting a DM refresh', () => {
  openLobby();
  expect(screen.getByRole('heading', { name: 'Party Lobby' })).toBeVisible();
  expect(screen.queryByText('Start Combat')).toBeNull();
  expect(refreshCount()).toBe(0);

  receive('initiative_state', [{ id: 1, entity_type: 'npc', entity_name: 'Test scout', initiative: 12, is_active: 0 }]);
  expect(screen.getByText('Test scout')).toBeVisible();
  expect(refreshCount()).toBe(0);
});

it('refreshes once per confirmed DM connection, including after reconnect', async () => {
  localStorage.setItem('dm_token', 'test-session');
  await act(async () => { openLobby(); });
  expect(socket.emit).toHaveBeenCalledWith('dm_join_room', { dmToken: 'test-session' });
  expect(refreshCount()).toBe(0);

  receive('dm_room_joined', { success: true });
  expect(refreshCount()).toBe(1);
  receive('party_state', []);
  receive('dm_room_joined', { success: true });
  expect(refreshCount()).toBe(1);

  socket.connected = false;
  receive('disconnect');
  socket.connected = true;
  receive('connect');
  expect(refreshCount()).toBe(1);
  receive('dm_room_joined', { success: true });
  expect(refreshCount()).toBe(2);
});
