import type { PropsWithChildren } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

vi.mock('./components/Layout', () => ({ Layout: ({ children }: PropsWithChildren) => children }));
vi.mock('./components/TableControlsDock', () => ({ TableControlsDock: () => null }));
vi.mock('./socket', () => ({
  default: { on: vi.fn(), off: vi.fn(), emit: vi.fn(), connected: false },
}));

const creationUrl = '/character/new';
const nameInput = () => screen.queryByPlaceholderText('Enter character name...');
function openApp(path: string) {
  window.history.replaceState({}, '', path);
  render(<App />);
}

beforeEach(() => {
  // The character form's sliders measure their tracks in a browser.
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
});

afterEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, '', '/');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('character creation access', () => {
  it('explains DM access on the dashboard and returns a newly signed-in DM to the form', async () => {
    const fetch = vi.spyOn(window, 'fetch').mockImplementation(async (path, init) => {
      if (path === '/api/auth/dm' && init?.method === 'POST') return Response.json({ token: 'test-session' });
      return Response.json([]);
    });

    openApp('/');
    const entry = await screen.findByRole('link', { name: /New Character.*DM sign-in required/i });
    expect(entry).toHaveAttribute('href', creationUrl);
    expect(screen.getByRole('link', { name: 'Sign in to create' })).toHaveAttribute('href', creationUrl);
    fireEvent.click(entry);
    const pin = await screen.findByLabelText('DM PIN');
    expect(screen.getByText('Sign in as DM to create a character.')).toBeVisible();
    expect(nameInput()).toBeNull();

    fireEvent.change(pin, { target: { value: 'test-pin' } });
    fireEvent.click(screen.getByRole('button', { name: 'Unlock DM Tools' }));
    expect(await screen.findByPlaceholderText('Enter character name...')).toBeEnabled();
    expect(window.location.pathname).toBe(creationUrl);
    expect(fetch.mock.calls.filter(([, init]) => init?.method === 'POST').map(([path]) => path)).toEqual(['/api/auth/dm']);
  });

  it.each([200, 401])('holds direct entry until stored access resolves with %i', async status => {
    localStorage.setItem('dm_token', 'stored-test-session');
    let finishCheck!: (response: Response) => void;
    const check = new Promise<Response>(resolve => { finishCheck = resolve; });
    const fetch = vi.spyOn(window, 'fetch').mockImplementation(async path =>
      path === '/api/characters' ? check : Response.json([]));

    openApp(creationUrl);
    await waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/characters', expect.anything()));
    expect(nameInput()).toBeNull();
    await act(async () => finishCheck(Response.json(status === 200 ? [] : { code: 'REST_DM_REQUIRED' }, { status })));

    if (status === 200) {
      expect(await screen.findByPlaceholderText('Enter character name...')).toBeEnabled();
    } else {
      expect(await screen.findByRole('button', { name: 'Unlock DM Tools' })).toBeEnabled();
      expect(nameInput()).toBeNull();
    }
    expect(window.location.pathname).toBe(creationUrl);
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });
});
