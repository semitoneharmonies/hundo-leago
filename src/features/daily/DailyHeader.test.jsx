import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { SessionContext } from '../session/sessionContext.js';
import { DailyHeader } from './DailyHeader.jsx';

vi.mock('../../components/QuoteTicker.jsx', () => ({ default: () => null }));
vi.mock('../../components/HundoBrand.jsx', () => ({ HundoBrand: () => null }));
it.each(['anonymous', 'unknown'])('does not start setup reminders or private reads while %s', status => {
  const request = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(<QueryClientProvider client={client}><MemoryRouter><SessionContext.Provider value={{ status, user: null, httpClient: { request } }}><DailyHeader/></SessionContext.Provider></MemoryRouter></QueryClientProvider>);
  expect(screen.queryByRole('complementary', { name: 'Daily setup reminder' })).not.toBeInTheDocument();
  expect(request).not.toHaveBeenCalled();
  view.unmount(); client.clear();
});
it.each([[false, false], [false, true], [true, false], [true, true]])('keeps games and the available install action in the account menu (desktop: %s, installed: %s)', async (desktop, installed) => {
  vi.stubGlobal('matchMedia', vi.fn(query => ({ matches: (installed && query === '(display-mode: standalone)') || (desktop && query === '(min-width: 1024px)'), addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  const request = vi.fn(async () => ({ data: { notifications: [], unreadCount: 0 }, meta: { serverNowMs: Date.now() } }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/daily']}><SessionContext.Provider value={{ status: 'authenticated', user: { id: 'daily-only', displayName: 'Daily player' }, httpClient: { request } }}><DailyHeader/></SessionContext.Provider></MemoryRouter></QueryClientProvider>);
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    const menu = within(document.getElementById('daily-account-menu'));
    expect(menu.getByRole('link', { name: 'Play Tip Jar' })).toHaveAttribute('href', '/games/tip-jar');
    expect(menu.getByRole('link', { name: 'Play Mr. Boni' })).toHaveAttribute('href', '/games/mr-boni');
    const link = within(document.getElementById('daily-account-menu')).queryByRole('link', { name: 'Download App' });
    if (installed) expect(link).not.toBeInTheDocument();
    else {
      expect(link).toHaveAttribute('href', '/install');
      fireEvent.click(link);
      expect(document.getElementById('daily-account-menu')).not.toBeInTheDocument();
    }
    if (!document.getElementById('daily-account-menu')) fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    fireEvent.click(within(document.getElementById('daily-account-menu')).getByRole('link', { name: 'Play Tip Jar' }));
    expect(document.getElementById('daily-account-menu')).not.toBeInTheDocument();
    expect(request.mock.calls.every(([path]) => path.startsWith('/api/v1/daily/'))).toBe(true);
  } finally {
    view.unmount(); client.clear(); vi.unstubAllGlobals();
  }
});

it('uses only Daily unread counts and keeps the bell inside Daily', async () => {
  const request = vi.fn(async () => ({ data: { notifications: [], unreadCount: 3 }, meta: { serverNowMs: Date.now() } }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(<QueryClientProvider client={client}><MemoryRouter><SessionContext.Provider value={{ status: 'authenticated', user: { id: 'viewer', displayName: 'Grae' }, httpClient: { request } }}><DailyHeader/></SessionContext.Provider></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByRole('link', { name: 'Daily notifications, 3 unread' })).toHaveAttribute('href', '/daily/notifications');
  expect(request).toHaveBeenCalledWith('/api/v1/daily/notifications', expect.objectContaining({ authenticated: true }));
  expect(request.mock.calls.every(([path]) => path.startsWith('/api/v1/daily/'))).toBe(true);
  view.unmount(); client.clear();
});
