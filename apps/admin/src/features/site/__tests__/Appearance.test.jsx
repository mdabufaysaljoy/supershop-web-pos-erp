import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/features/auth/store';
import { json, mockFetch } from '@/test/fetchMock';
import { AppearancePage } from '../pages/AppearancePage';
import { MenuEditorPage } from '../pages/MenuEditorPage';

/** P5.4 — the shop arranges its own announcement bar, menus and colours. */
const MENUS = [
  {
    id: 'm1',
    title: 'Main menu',
    slug: 'main-menu',
    location: 'header',
    items: [
      { id: 'all', label: 'All products', target: 'products', ref: null, href: '', children: [] },
    ],
    texts: [{ key: 'all', value: { en: 'All products', ar: 'كل المنتجات' } }],
    updatedAt: '2026-10-14T08:00:00.000Z',
  },
];
const LAYOUT = {
  headerMenuId: null,
  showCategoryRow: true,
  announcement: { enabled: false, text: { en: '' }, href: '', tone: 'primary' },
  footer: { note: { en: '' }, menuIds: [] },
  theme: { primary: '#1f1f1f', primaryForeground: '#fafafa', radius: 'md', font: 'bundled' },
  brand: { logoId: null, faviconId: null, ogImageId: null },
  contact: {
    phone: '',
    whatsapp: '',
    email: '',
    address: { en: '' },
    nationalAddress: '',
    mapUrl: '',
  },
  social: [],
  seo: {
    titleSuffix: { en: '' },
    defaultDescription: { en: '' },
    indexable: true,
    robotsExtra: '',
  },
  updatedAt: '2026-10-14T08:00:00.000Z',
};
const HOME_PAGE = {
  id: 'home1',
  slug: 'home',
  isHome: true,
  status: 'published',
  draft: {
    schemaVersion: 1,
    blocks: [
      {
        id: 'home-hero',
        type: 'heroCarousel',
        version: 1,
        props: {
          slides: [
            {
              mediaId: null,
              heading: 'Welcome home',
              text: 'Everything you need',
              buttonLabel: 'Shop now',
              href: '/search',
            },
          ],
          autoplaySeconds: 5,
        },
      },
    ],
  },
};

const bodyOf = (m, key) => JSON.parse(m.calls.filter((c) => c.key === key).at(-1).init.body);

function setup({
  permissions = ['page.view', 'menu.manage', 'seo.manage'],
  routes = {},
  path = '/appearance',
} = {}) {
  useAuthStore.setState({
    status: 'authenticated',
    accessToken: 't',
    profile: { name: 'A' },
    access: { permissions },
  });
  const m = mockFetch({
    'GET /api/v1/site/menus': json(200, { data: MENUS }),
    'GET /api/v1/site/layout': json(200, { data: LAYOUT }),
    'GET /api/v1/site/menus/m1': json(200, { data: MENUS[0] }),
    'GET /api/v1/pages': json(200, {
      data: [{ id: 'pg1', title: { en: 'About us' }, slug: 'about-us' }],
    }),
    'GET /api/v1/categories': json(200, {
      data: [
        { id: 'c1', name: { en: 'Home' }, slug: 'home', parentId: null, depth: 0, position: 0 },
      ],
    }),
    'GET /api/v1/brands': json(200, { data: [{ id: 'b1', name: 'Acme', slug: 'acme' }] }),
    'GET /api/v1/site/redirects': json(200, { data: [] }),
    'GET /api/v1/settings?group=general': json(200, {
      data: [{ key: 'store.name', value: 'Supershop' }],
    }),
    'GET /api/v1/media': json(200, { data: [] }),
    ...routes,
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/appearance" element={<AppearancePage />} />
          <Route path="/appearance/:id" element={<MenuEditorPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return m;
}

const loaded = () => screen.findByRole('heading', { name: 'Appearance' });

beforeEach(() => vi.useRealTimers());
afterEach(() => vi.unstubAllGlobals());

describe('the announcement bar', () => {
  it('switches on with its own words and colour', async () => {
    const user = userEvent.setup();
    const m = setup({
      routes: { 'PATCH /api/v1/site/layout': json(200, { data: LAYOUT }) },
    });
    await loaded();

    await user.click(screen.getByRole('checkbox', { name: 'Show it' }));
    await user.type(screen.getByLabelText('What it says'), 'Free delivery over 200 SAR');
    await user.selectOptions(screen.getByLabelText('Colour'), 'dark');
    await user.click(
      within(screen.getByText('Announcement bar').closest('[data-slot="card"]')).getByRole(
        'button',
        { name: 'Save' },
      ),
    );

    await waitFor(() => expect(m.count('PATCH /api/v1/site/layout')).toBe(1));
    expect(bodyOf(m, 'PATCH /api/v1/site/layout').announcement).toEqual({
      enabled: true,
      text: 'Free delivery over 200 SAR',
      href: '',
      tone: 'dark',
    });
  });

  it('shows the generated Arabic of a menu label, read-only', async () => {
    setup({ path: '/appearance/m1' });
    expect(await screen.findByText('كل المنتجات')).toHaveAttribute('dir', 'rtl');
  });
});

describe('the theme', () => {
  it('previews the shop’s colours and saves them as tokens', async () => {
    const user = userEvent.setup();
    const m = setup({ routes: { 'PATCH /api/v1/site/layout': json(200, { data: LAYOUT }) } });
    await loaded();

    const card = within(screen.getByText('Colours and shapes').closest('[data-slot="card"]'));
    await user.selectOptions(card.getByLabelText('Corners'), 'full');
    await user.click(card.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(m.count('PATCH /api/v1/site/layout')).toBe(1));
    expect(bodyOf(m, 'PATCH /api/v1/site/layout').theme).toMatchObject({
      radius: 'full',
      primary: '#1f1f1f',
    });
  });
});

describe('the hero slider', () => {
  it('edits and disables the badge independently for each slide', async () => {
    const user = userEvent.setup();
    const m = setup({
      path: '/appearance?tab=slider',
      routes: {
        'GET /api/v1/pages': json(200, {
          data: [{ id: 'home1', slug: 'home', isHome: true }],
        }),
        'GET /api/v1/pages/home1': json(200, { data: HOME_PAGE }),
        'PATCH /api/v1/pages/home1': json(200, { data: HOME_PAGE }),
        'POST /api/v1/pages/home1/publish': json(200, { data: HOME_PAGE }),
      },
    });
    await screen.findByText('Hero Slider Management');

    const badgeToggle = screen.getByRole('switch', { name: 'Show badge on this slide' });
    const badgeText = screen.getByLabelText('Badge text');
    expect(badgeToggle).toHaveAttribute('aria-checked', 'true');
    expect(badgeText).toHaveValue('Mega Supershop Collection · Saudi Arabia');

    await user.clear(badgeText);
    await user.type(badgeText, 'Kingdom-wide express delivery');
    await user.click(badgeToggle);
    expect(badgeText).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Save & Publish Slider' }));

    await waitFor(() => expect(m.count('POST /api/v1/pages/home1/publish')).toBe(1));
    expect(bodyOf(m, 'PATCH /api/v1/pages/home1').draft.blocks[0].props.slides[0]).toMatchObject({
      badgeEnabled: false,
      badge: 'Kingdom-wide express delivery',
    });
  });
});

describe('where menus go', () => {
  it('puts a menu in the header, or leaves the categories there', async () => {
    const user = userEvent.setup();
    const m = setup({ routes: { 'PATCH /api/v1/site/layout': json(200, { data: LAYOUT }) } });
    await loaded();

    expect(screen.getByLabelText(/^Header menu/)).toHaveValue('');
    await user.selectOptions(screen.getByLabelText(/^Header menu/), 'm1');
    await user.click(
      within(screen.getByText('Header and footer').closest('[data-slot="card"]')).getByRole(
        'button',
        { name: 'Save' },
      ),
    );

    await waitFor(() => expect(m.count('PATCH /api/v1/site/layout')).toBe(1));
    expect(bodyOf(m, 'PATCH /api/v1/site/layout')).toMatchObject({
      headerMenuId: 'm1',
      showCategoryRow: true,
      footer: { note: '', menuIds: [] },
    });
  });

  it('starts a menu and opens it', async () => {
    const user = userEvent.setup();
    const m = setup({
      routes: {
        'POST /api/v1/site/menus': json(201, { data: { ...MENUS[0], id: 'm2', title: 'Help' } }),
        'GET /api/v1/site/menus/m2': json(200, { data: { ...MENUS[0], id: 'm2', title: 'Help' } }),
      },
    });
    await loaded();

    await user.type(screen.getByLabelText('Menu name'), 'Help');
    await user.selectOptions(screen.getByLabelText('Where it goes'), 'footer');
    await user.click(screen.getByRole('button', { name: 'Add menu' }));

    await waitFor(() => expect(m.count('POST /api/v1/site/menus')).toBe(1));
    expect(bodyOf(m, 'POST /api/v1/site/menus')).toEqual({ title: 'Help', location: 'footer' });
    expect(await screen.findByRole('heading', { name: 'Help' })).toBeInTheDocument();
  });
});

describe('the menu editor', () => {
  it('adds a link that points at a page, and saves the whole menu', async () => {
    const user = userEvent.setup();
    const m = setup({
      path: '/appearance/m1',
      routes: { 'PATCH /api/v1/site/menus/m1': json(200, { data: MENUS[0] }) },
    });
    await screen.findByRole('heading', { name: 'Main menu' });

    await user.click(screen.getByRole('button', { name: 'Add a link' }));
    const rows = screen.getAllByRole('listitem');
    const fresh = within(rows.at(-1));
    await user.type(fresh.getByLabelText('Label'), 'About us');
    await user.selectOptions(fresh.getByLabelText('Points at'), 'page');
    await waitFor(() => expect(fresh.getByLabelText('Which page')).toBeInTheDocument());
    await user.selectOptions(fresh.getByLabelText('Which page'), 'pg1');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(m.count('PATCH /api/v1/site/menus/m1')).toBe(1));
    const saved = bodyOf(m, 'PATCH /api/v1/site/menus/m1');
    expect(saved.items).toHaveLength(2);
    expect(saved.items[1]).toMatchObject({ label: 'About us', target: 'page', ref: 'pg1' });
  });

  it('nests a link under another for a mega menu', async () => {
    const user = userEvent.setup();
    const m = setup({
      path: '/appearance/m1',
      routes: { 'PATCH /api/v1/site/menus/m1': json(200, { data: MENUS[0] }) },
    });
    await screen.findByRole('heading', { name: 'Main menu' });

    await user.click(screen.getByRole('button', { name: 'Add a link under this' }));
    const child = within(screen.getAllByRole('listitem').at(-1));
    await user.type(child.getByLabelText('Label'), 'Kettles');
    await user.selectOptions(child.getByLabelText('Points at'), 'category');
    await waitFor(() => expect(child.getByLabelText('Which category')).toBeInTheDocument());
    await user.selectOptions(child.getByLabelText('Which category'), 'c1');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(m.count('PATCH /api/v1/site/menus/m1')).toBe(1));
    const saved = bodyOf(m, 'PATCH /api/v1/site/menus/m1');
    expect(saved.items[0].children[0]).toMatchObject({
      label: 'Kettles',
      target: 'category',
      ref: 'c1',
    });
  });

  it('shows the server’s complaint next to the field it is about', async () => {
    const user = userEvent.setup();
    setup({
      path: '/appearance/m1',
      routes: {
        'PATCH /api/v1/site/menus/m1': json(400, {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid',
            details: [{ path: 'items.0.label', message: 'validation.required' }],
          },
        }),
      },
    });
    await screen.findByRole('heading', { name: 'Main menu' });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('staff who may only look', () => {
  it('can read the appearance but change nothing', async () => {
    setup({ permissions: ['page.view'] });
    await loaded();
    expect(screen.getByRole('checkbox', { name: 'Show it' })).toBeDisabled();
    expect(screen.getByLabelText('What it says')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add menu' })).toBeDisabled();
    for (const button of screen.getAllByRole('button', { name: 'Save' }))
      expect(button).toBeDisabled();
  });
});

/** P5.5 — what the shop says about itself, and the addresses that have moved. */
describe('the shop’s details', () => {
  const siteTab = async (user) => {
    await loaded();
    await user.click(screen.getByRole('tab', { name: 'Your shop’s details' }));
  };

  it('normalizes a phone number the way the API will, and keeps profiles apart from it', async () => {
    const user = userEvent.setup();
    const m = setup({ routes: { 'PATCH /api/v1/site/layout': json(200, { data: LAYOUT }) } });
    await siteTab(user);

    await user.type(screen.getByLabelText(/^Phone/), '0501234567');
    await user.type(screen.getByLabelText(/^Address/), 'King Fahd Road, Riyadh');
    await user.type(screen.getByLabelText('Profile address'), 'https://instagram.com/shop');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.click(
      within(screen.getByText('Contact and social').closest('[data-slot="card"]')).getByRole(
        'button',
        { name: 'Save' },
      ),
    );

    await waitFor(() => expect(m.count('PATCH /api/v1/site/layout')).toBe(1));
    const body = bodyOf(m, 'PATCH /api/v1/site/layout');
    expect(body.contact).toMatchObject({ phone: '0501234567', address: 'King Fahd Road, Riyadh' });
    expect(body.social).toEqual([{ platform: 'instagram', url: 'https://instagram.com/shop' }]);
  });

  it('saves the SEO defaults, including shutting crawlers out', async () => {
    const user = userEvent.setup();
    const m = setup({ routes: { 'PATCH /api/v1/site/layout': json(200, { data: LAYOUT }) } });
    await siteTab(user);

    await user.type(screen.getByLabelText(/^Title ending/), 'Supershop');
    await user.click(screen.getByRole('checkbox', { name: /Let search engines list this site/ }));
    await user.type(screen.getByLabelText(/^Extra robots.txt lines/), 'Disallow: /tmp');
    await user.click(
      within(screen.getByText('Search engines').closest('[data-slot="card"]')).getByRole('button', {
        name: 'Save',
      }),
    );

    await waitFor(() => expect(m.count('PATCH /api/v1/site/layout')).toBe(1));
    expect(bodyOf(m, 'PATCH /api/v1/site/layout').seo).toEqual({
      titleSuffix: 'Supershop',
      defaultDescription: '',
      indexable: false,
      robotsExtra: 'Disallow: /tmp',
    });
  });

  it('says which pictures are still missing', async () => {
    const user = userEvent.setup();
    setup();
    await siteTab(user);
    expect(screen.getAllByText('Not set — your shop name is shown instead')).toHaveLength(3);
  });

  it('saves the website name via general settings', async () => {
    const user = userEvent.setup();
    const m = setup({
      routes: {
        'PATCH /api/v1/settings': json(200, { data: {} }),
      },
    });
    await siteTab(user);

    const input = screen.getByLabelText('Website Name');
    await user.clear(input);
    await user.type(input, 'Riyadh Flagship');
    await user.click(screen.getByRole('button', { name: 'Save Name' }));

    await waitFor(() => expect(m.count('PATCH /api/v1/settings')).toBe(1));
    expect(bodyOf(m, 'PATCH /api/v1/settings')).toEqual({
      changes: [{ key: 'store.name', value: 'Riyadh Flagship' }],
    });
  });

  it('saves the site title suffix directly without invalidating other seo fields', async () => {
    const user = userEvent.setup();
    const m = setup({
      routes: {
        'PATCH /api/v1/site/layout': json(200, { data: LAYOUT }),
      },
    });
    await siteTab(user);

    const input = screen.getByLabelText('Site Title (Suffix)');
    await user.clear(input);
    await user.type(input, 'SuperStore KSA');
    await user.click(screen.getByRole('button', { name: 'Save Title' }));

    await waitFor(() => expect(m.count('PATCH /api/v1/site/layout')).toBe(1));
    expect(bodyOf(m, 'PATCH /api/v1/site/layout')).toEqual({
      seo: { titleSuffix: 'SuperStore KSA' },
    });
  });

  it('switches the header brand display mode to logo only or name only', async () => {
    const user = userEvent.setup();
    const m = setup({
      routes: {
        'PATCH /api/v1/site/layout': json(200, { data: LAYOUT }),
      },
    });
    await siteTab(user);

    await user.click(screen.getByRole('button', { name: /Only Logo/ }));
    await waitFor(() => expect(m.count('PATCH /api/v1/site/layout')).toBe(1));
    expect(bodyOf(m, 'PATCH /api/v1/site/layout')).toEqual({
      brand: { logoDisplay: 'logo' },
    });
  });
});

describe('moved addresses', () => {
  const redirectsTab = async (user) => {
    await loaded();
    await user.click(screen.getByRole('tab', { name: 'Moved addresses' }));
  };

  it('adds a rule for an address that moved', async () => {
    const user = userEvent.setup();
    const m = setup({
      routes: {
        'POST /api/v1/site/redirects': json(201, {
          data: { id: 'r1', from: '/old', to: '/search', status: 301, note: '' },
        }),
      },
    });
    await redirectsTab(user);

    await user.type(screen.getByLabelText(/^Old address/), '/old-offer');
    await user.type(screen.getByLabelText(/^New address/), '/search');
    await user.click(screen.getByRole('button', { name: 'Add redirect' }));

    await waitFor(() => expect(m.count('POST /api/v1/site/redirects')).toBe(1));
    expect(bodyOf(m, 'POST /api/v1/site/redirects')).toEqual({
      from: '/old-offer',
      to: '/search',
      status: 301,
      note: '',
    });
  });

  it('asks for no destination when the page is simply gone', async () => {
    const user = userEvent.setup();
    const m = setup({
      routes: {
        'POST /api/v1/site/redirects': json(201, {
          data: { id: 'r1', from: '/gone', to: '', status: 410, note: '' },
        }),
      },
    });
    await redirectsTab(user);

    await user.type(screen.getByLabelText(/^Old address/), '/gone');
    await user.selectOptions(screen.getByLabelText('What should happen'), '410');
    expect(screen.queryByLabelText(/^New address/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Add redirect' }));

    await waitFor(() => expect(m.count('POST /api/v1/site/redirects')).toBe(1));
    expect(bodyOf(m, 'POST /api/v1/site/redirects')).toMatchObject({ from: '/gone', status: 410 });
  });

  it('shows the server’s complaint about a clashing address', async () => {
    const user = userEvent.setup();
    setup({
      routes: {
        'POST /api/v1/site/redirects': json(409, {
          error: {
            code: 'CONFLICT',
            message: 'Already there',
            details: [{ path: 'from', message: 'validation.duplicate' }],
          },
        }),
      },
    });
    await redirectsTab(user);
    await user.type(screen.getByLabelText(/^Old address/), '/old');
    await user.type(screen.getByLabelText(/^New address/), '/new');
    await user.click(screen.getByRole('button', { name: 'Add redirect' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('is read-only without `seo.manage`', async () => {
    const user = userEvent.setup();
    setup({ permissions: ['page.view', 'menu.manage'] });
    await redirectsTab(user);
    expect(screen.getByLabelText(/^Old address/)).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add redirect' })).toBeDisabled();
  });
});

describe('the why shop with us section', () => {
  const featuresTab = async (user) => {
    await loaded();
    await user.click(screen.getByRole('tab', { name: 'Why Shop With Us' }));
    await screen.findByText('Why Shop With Us (Value Proposition)');
  };

  it('allows editing selling points and saving & publishing to home page', async () => {
    const user = userEvent.setup();
    const homePageData = {
      id: 'pg1',
      title: { en: 'Home' },
      slug: 'home',
      isHome: true,
      draft: {
        blocks: [
          {
            id: 'home-features',
            type: 'features',
            props: {
              heading: 'Why shop with us',
              items: [
                {
                  title: 'Delivery across the Kingdom',
                  text: 'Dispatched within one working day.',
                  icon: 'truck',
                },
              ],
            },
          },
        ],
      },
    };

    const m = setup({
      routes: {
        'GET /api/v1/pages': json(200, { data: [homePageData] }),
        'GET /api/v1/pages/pg1': json(200, { data: homePageData }),
        'PATCH /api/v1/pages/pg1': json(200, { data: homePageData }),
        'POST /api/v1/pages/pg1/publish': json(200, { data: homePageData }),
      },
    });

    await featuresTab(user);
    expect(screen.getByDisplayValue('Why shop with us')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Delivery across the Kingdom')).toBeInTheDocument();

    const titleInput = screen.getByDisplayValue('Delivery across the Kingdom');
    await user.clear(titleInput);
    await user.type(titleInput, 'Express 24h Delivery');

    await user.click(screen.getByRole('button', { name: 'Save & Publish Section' }));

    await waitFor(() => expect(m.count('PATCH /api/v1/pages/pg1')).toBe(1));
    await waitFor(() => expect(m.count('POST /api/v1/pages/pg1/publish')).toBe(1));

    const draftBody = bodyOf(m, 'PATCH /api/v1/pages/pg1');
    expect(draftBody.draft.blocks[0].props.items[0].title).toBe('Express 24h Delivery');
  });

  it('allows deleting the entire section from home page', async () => {
    const user = userEvent.setup();
    const homePageData = {
      id: 'pg1',
      title: { en: 'Home' },
      slug: 'home',
      isHome: true,
      draft: {
        blocks: [
          {
            id: 'home-features',
            type: 'features',
            props: { heading: 'Why shop with us', items: [] },
          },
        ],
      },
    };

    const m = setup({
      routes: {
        'GET /api/v1/pages': json(200, { data: [homePageData] }),
        'GET /api/v1/pages/pg1': json(200, { data: homePageData }),
        'PATCH /api/v1/pages/pg1': json(200, { data: homePageData }),
        'POST /api/v1/pages/pg1/publish': json(200, { data: homePageData }),
      },
    });

    await featuresTab(user);
    await user.click(screen.getByRole('button', { name: 'Delete Section' }));

    await waitFor(() => expect(m.count('PATCH /api/v1/pages/pg1')).toBe(1));
    expect(bodyOf(m, 'PATCH /api/v1/pages/pg1').draft.blocks).toEqual([]);
    expect(screen.getByText('Section Currently Removed')).toBeInTheDocument();
  });
});
