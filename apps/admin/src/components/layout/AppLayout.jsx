import { Menu, PanelLeftClose, PanelLeftOpen, ShoppingCart, Store } from 'lucide-react';
import { PERMISSIONS, themeCssVars } from '@supershop/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { HelpDrawer } from '@/components/help/HelpDrawer';
import { NotificationBell } from '@/features/alerts/components/NotificationBell';
import { useAccessSync } from '@/features/auth/hooks';
import { useActiveBranch } from '@/features/branches/activeBranch';
import { usePublicSettings } from '@/features/settings/hooks';
import { useLayout } from '@/features/site/resource';
import { Can } from '@/lib/permissions';
import { SidebarNav } from './SidebarNav';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

const SIDEBAR_STORAGE_KEY = 'admin.sidebarOpen';

const storedSidebarOpen = () => {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

/** Signed-in shell: sidebar (desktop) / sheet (mobile), top bar, page outlet. */
export function AppLayout() {
  const { t } = useTranslation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopOpen, setDesktopOpen] = useState(storedSidebarOpen);
  const layout = useLayout();
  useAccessSync();

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(desktopOpen));
    } catch {
      // A locked-down browser forgets the preference but the toggle still works for this visit.
    }
  }, [desktopOpen]);

  const themeVars = layout.data?.theme ? themeCssVars(layout.data.theme) : undefined;
  /**
   * The shop's own name, as the admin set it in Settings → Store details. It comes from the
   * settings every signed-in user may read, so a cashier's sidebar says it too.
   */
  const publicSettings = usePublicSettings();
  const storeName = publicSettings.data?.['store.name'] || t('app.name');
  // The shop above, the branch this terminal is working in below — both as the shop named them.
  const { branch, options } = useActiveBranch();
  const branchLine =
    branch?.name?.en || (options.length > 1 ? t('nav.allBranches') : t('nav.noBranch'));

  const brand = (
    <Link
      to="/"
      className="flex items-center gap-3 px-4 py-3.5 transition-opacity hover:opacity-90"
    >
      <div className="flex size-9 shrink-0 items-center justify-center rounded bg-primary text-primary-foreground shadow-sm">
        <Store className="size-5" />
      </div>
      <div className="flex flex-col min-w-0">
        <span className="truncate text-sm font-bold text-white leading-tight">{storeName}</span>
        <span className="truncate text-xs text-slate-400 leading-tight">{branchLine}</span>
      </div>
    </Link>
  );

  return (
    <div className="flex min-h-svh bg-background" style={themeVars}>
      {desktopOpen && (
        <aside
          id="admin-sidebar"
          aria-label={t('nav.sidebar')}
          className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col border-e border-slate-800/80 bg-sidebar lg:flex"
        >
          <div className="border-b border-slate-800/60">{brand}</div>
          <div className="flex-1 overflow-y-auto">
            <SidebarNav />
          </div>
          <div className="border-t border-slate-800/80 p-3">
            <UserMenu variant="sidebar" />
          </div>
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label={t('nav.openMenu')}
              >
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent
              closeLabel={t('nav.closeMenu')}
              className="bg-sidebar text-sidebar-foreground border-slate-800 flex flex-col p-0"
            >
              <SheetTitle className="sr-only">{storeName}</SheetTitle>
              <div className="border-b border-slate-800/60">{brand}</div>
              <div className="flex-1 overflow-y-auto">
                <SidebarNav onNavigate={() => setMobileOpen(false)} />
              </div>
              <div className="border-t border-slate-800/80 p-3">
                <UserMenu variant="sidebar" />
              </div>
            </SheetContent>
          </Sheet>
          <Button
            variant="ghost"
            size="icon"
            className="hidden lg:inline-flex"
            aria-label={t(desktopOpen ? 'nav.hideSidebar' : 'nav.showSidebar')}
            aria-controls="admin-sidebar"
            aria-expanded={desktopOpen}
            onClick={() => setDesktopOpen((open) => !open)}
          >
            {desktopOpen ? <PanelLeftClose /> : <PanelLeftOpen />}
          </Button>
          <Can perm={PERMISSIONS.POS_SELL}>
            <Button asChild size="sm">
              <Link to="/pos">
                <ShoppingCart aria-hidden="true" />
                {t('nav.openPos')}
              </Link>
            </Button>
          </Can>
          <div className="ms-auto flex items-center gap-2">
            <ThemeToggle />
            <NotificationBell />
            <HelpDrawer />
            <UserMenu />
          </div>
        </header>
        <main className="flex-1 bg-muted/50 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
