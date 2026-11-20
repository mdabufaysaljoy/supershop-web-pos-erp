import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/features/auth/store';
import { json, mockFetch } from '@/test/fetchMock';
import { routes } from '../router';

function renderAt(path) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const signIn = (permissions, extra = {}) =>
  useAuthStore.setState({
    status: 'authenticated',
    accessToken: 't',
    profile: { name: 'Cara Cashier', email: 'cara@shop.test' },
    access: { permissions, isSuperAdmin: false, ...extra },
  });

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('dark');
  // Layout keeps access fresh; answer with the current store value.
  mockFetch({
    'GET /api/v1/staff/me/access': () => json(200, { data: useAuthStore.getState().access }),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('route guards', () => {
  it('anonymous users are sent to login with a safe `next`', async () => {
    useAuthStore.setState({ status: 'anonymous', accessToken: null, profile: null, access: null });
    const router = renderAt('/orders?page=2');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(router.state.location.search).toBe(`?next=${encodeURIComponent('/orders?page=2')}`);
  });

  it('menu shows only permitted sections', async () => {
    signIn(['pos.sell', 'order.view']);
    renderAt('/orders');
    expect(screen.queryByRole('complementary', { name: 'Admin navigation' })).toBeNull();

    const toggle = screen.getByRole('button', { name: 'Show navigation' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);

    const sidebar = screen.getByRole('complementary', { name: 'Admin navigation' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(sidebar).toHaveTextContent('Orders');
    expect(sidebar).toHaveTextContent('Point of sale');
    expect(sidebar).not.toHaveTextContent('Settings');
    expect(sidebar).not.toHaveTextContent('Dashboard');

    await userEvent.click(screen.getByRole('button', { name: 'Hide navigation' }));
    expect(screen.queryByRole('complementary', { name: 'Admin navigation' })).toBeNull();
  });

  it('remembers whether the desktop navigation was open across reloads', async () => {
    signIn(['order.view']);
    renderAt('/orders');
    await userEvent.click(screen.getByRole('button', { name: 'Show navigation' }));
    await waitFor(() => expect(localStorage.getItem('admin.sidebarOpen')).toBe('true'));

    cleanup();
    renderAt('/orders');
    expect(screen.getByRole('complementary', { name: 'Admin navigation' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Hide navigation' }));
    await waitFor(() => expect(localStorage.getItem('admin.sidebarOpen')).toBe('false'));
    cleanup();
    renderAt('/orders');
    expect(screen.queryByRole('complementary', { name: 'Admin navigation' })).toBeNull();
  });

  it('opens POS from the top bar only for staff allowed to sell', async () => {
    signIn(['order.view', 'pos.sell']);
    const router = renderAt('/orders');
    await userEvent.click(screen.getByRole('link', { name: 'Open POS' }));
    expect(router.state.location.pathname).toBe('/pos');

    cleanup();
    signIn(['order.view']);
    renderAt('/orders');
    expect(screen.queryByRole('link', { name: 'Open POS' })).toBeNull();
  });

  it('switches colour mode and restores it after the shell remounts', async () => {
    signIn(['order.view']);
    renderAt('/orders');
    await userEvent.click(screen.getByRole('button', { name: 'Use dark mode' }));
    await waitFor(() => expect(localStorage.getItem('admin.colorMode')).toBe('dark'));
    expect(document.documentElement).toHaveClass('dark');

    cleanup();
    renderAt('/orders');
    expect(screen.getByRole('button', { name: 'Use light mode' })).toBeInTheDocument();
  });

  it('names the person by the role they hold, not "Administrator"', async () => {
    mockFetch({
      'GET /api/v1/staff/me/access': () =>
        json(200, { data: { ...useAuthStore.getState().access, roleName: 'Cashier' } }),
    });
    signIn(['pos.sell']);
    renderAt('/pos');
    await userEvent.click(screen.getByRole('button', { name: 'Show navigation' }));
    expect(await screen.findByText('Cashier')).toBeInTheDocument();
    expect(screen.queryByText('Administrator')).toBeNull();
  });

  it('names the shop and the branch this terminal works in, above the menu', async () => {
    mockFetch({
      'GET /api/v1/staff/me/access': () => json(200, { data: useAuthStore.getState().access }),
      // The shop's own name comes from its settings, which every signed-in user may read.
      'GET /api/v1/settings/public': () => json(200, { data: { 'store.name': 'Al Noor Market' } }),
      'GET /api/v1/site/layout': () => json(200, { data: {} }),
      'GET /api/v1/branches/mine': () =>
        json(200, { data: [{ id: 'b1', code: 'RYD-1', name: { en: 'Riyadh Olaya' } }] }),
    });
    signIn(['order.view']);
    renderAt('/orders');
    await userEvent.click(screen.getByRole('button', { name: 'Show navigation' }));
    expect(await screen.findByText('Al Noor Market')).toBeInTheDocument();
    expect(await screen.findByText('Riyadh Olaya')).toBeInTheDocument();
  });

  it('a route without permission shows Access denied (even via direct URL)', async () => {
    signIn(['pos.sell']);
    renderAt('/settings');
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument();
  });

  it('keeps the old tracking URL but opens Tracking inside Settings', async () => {
    mockFetch({
      'GET /api/v1/staff/me/access': () => json(200, { data: useAuthStore.getState().access }),
      'GET /api/v1/tracking': () => json(200, { data: { integrations: [], consent: {} } }),
    });
    signIn(['tracking.manage']);
    const router = renderAt('/tracking');
    expect(await screen.findByRole('tab', { name: 'Tracking' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(router.state.location.pathname).toBe('/settings');
    expect(router.state.location.search).toBe('?tab=tracking');
  });

  it('home redirects users without dashboard access to their first section', async () => {
    signIn(['order.view']);
    const router = renderAt('/');
    expect(await screen.findByRole('heading', { name: 'Orders' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/orders');
  });

  it('home explains when a user has no permissions at all', async () => {
    signIn([]);
    renderAt('/');
    expect(await screen.findByRole('heading', { name: 'No sections yet' })).toBeInTheDocument();
  });

  it('dashboard greets the user; unknown paths 404 inside the shell', async () => {
    signIn(['dashboard.view']);
    renderAt('/');
    expect(
      await screen.findByRole('heading', { name: 'Welcome, Cara Cashier' }),
    ).toBeInTheDocument();
    renderAt('/nope');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });

  it('sign out clears the session and returns to a plain login (regression: no `next` leak)', async () => {
    signIn(['order.view']);
    const m = mockFetch({
      'GET /api/v1/staff/me/access': json(200, { data: { permissions: ['order.view'] } }),
      'POST /api/v1/auth/staff/logout': () => new Response(null, { status: 204 }),
    });
    const router = renderAt('/orders');
    await userEvent.click(await screen.findByRole('button', { name: /Cara Cashier/ }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out', exact: true }));
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(useAuthStore.getState().status).toBe('anonymous');
    expect(router.state.location.search).toBe(''); // no `next`: the next user starts fresh
    expect(
      m.calls.find((c) => c.key === 'POST /api/v1/auth/staff/logout').init.headers[
        'X-CSRF-Protection'
      ],
    ).toBe('1');
  });
});
