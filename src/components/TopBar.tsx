import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  Bot,
  Command,
  Laptop,
  Layers,
  LogOut,
  Mail,
  Menu,
  Moon,
  Plug,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import type { WorkspaceAccount } from '../lib/firebaseAuth';
import type { CustomAlias } from '../shared/actions';
import {
  searchEcosystem,
  type EcosystemSearchResult,
  type SearchableDevice,
  type SearchableMemory,
  type SearchableSkill,
  type SearchableWorkflow,
} from '../shared/ecosystemSearch';
import { AntigravityMark } from './AntigravityMark';
import { StatusIndicator } from './primitives';

export type DopeTab =
  | 'console'
  | 'agent'
  | 'memory'
  | 'ecosystem'
  | 'integrations'
  | 'commands'
  | 'devices'
  | 'platforms'
  | 'settings';

interface TopBarProps {
  activeTab: DopeTab;
  onSelectTab: (tab: DopeTab) => void;
  account: WorkspaceAccount | null;
  hasGmailToken: boolean;
  apiOnline: boolean;
  theme: 'light' | 'dark';
  devices: SearchableDevice[];
  aliases: CustomAlias[];
  workflows?: SearchableWorkflow[];
  memories?: SearchableMemory[];
  skills?: SearchableSkill[];
  onNavigateSearchResult: (result: EcosystemSearchResult) => void;
  onToggleTheme: () => void;
  onOpenSignIn: () => void;
  onConnectGmail: () => void;
  onGoogleSignOut: () => void;
}

const NAV_ITEMS: Array<{ id: DopeTab; label: string }> = [
  { id: 'console', label: 'Console' },
  { id: 'agent', label: 'Agent' },
  { id: 'memory', label: 'Memory' },
  { id: 'ecosystem', label: 'Ecosystem' },
  { id: 'integrations', label: 'Integrations' },
  { id: 'commands', label: 'Commands' },
  { id: 'devices', label: 'Devices' },
  { id: 'platforms', label: 'Platforms' },
  { id: 'settings', label: 'Settings' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  account,
  hasGmailToken,
  apiOnline,
  theme,
  devices,
  aliases,
  workflows = [],
  memories = [],
  skills = [],
  onNavigateSearchResult,
  onToggleTheme,
  onOpenSignIn,
  onConnectGmail,
  onGoogleSignOut,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const searchResults = useMemo(
    () =>
      searchEcosystem(searchQuery, devices, aliases, 10, {
        workflows,
        memories,
        skills,
      }),
    [searchQuery, devices, aliases, workflows, memories, skills]
  );

  useEffect(() => {
    if (!menuOpen && !searchOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuOpen && menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (searchOpen && searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen, searchOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape' && (searchOpen || mobileNavOpen)) {
        setSearchOpen(false);
        setMobileNavOpen(false);
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, mobileNavOpen]);

  const handleSelectResult = (result: EcosystemSearchResult) => {
    onNavigateSearchResult(result);
    setSearchOpen(false);
    setSearchQuery('');
  };

  const handleNavClick = (tab: DopeTab) => {
    onSelectTab(tab);
    setMobileNavOpen(false);
  };

  const initials = (account?.displayName || account?.email || 'E')
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--el-border)] bg-white/90 dark:bg-[#070708]/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Left: Mobile Drawer Trigger + Brand */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-expanded={mobileNavOpen}
            aria-label={mobileNavOpen ? 'Close navigation drawer' : 'Open navigation drawer'}
            className="lg:hidden p-2 rounded-[var(--el-radius-sm)] border border-[var(--el-border)] text-[var(--el-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('console')}
            className="inline-flex items-center gap-2 text-[15px] font-semibold tracking-tight text-[var(--el-text-primary)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--el-accent)] rounded-lg cursor-pointer"
          >
            <AntigravityMark variant="color" className="w-6 h-6 shrink-0" />
            <span>ELDORADO X</span>
          </button>
        </div>

        {/* Center: Desktop Primary Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center justify-center gap-3.5 xl:gap-5 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`text-xs font-medium whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--el-accent)] ${
                  active
                    ? 'border-[var(--el-accent)] text-[var(--el-text-primary)]'
                    : 'border-transparent text-[var(--el-text-secondary)] hover:text-[var(--el-text-primary)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Search + Status + Account */}
        <div className="flex items-center gap-2.5 shrink-0" ref={menuRef}>
          <div ref={searchRef} className="hidden md:block w-44 xl:w-52 relative">
            <label htmlFor="global-ecosystem-search" className="sr-only">
              Search devices, integrations, commands, or settings
            </label>
            <div className="relative flex items-center">
              <Search
                aria-hidden="true"
                className="w-3.5 h-3.5 text-[var(--el-text-secondary)] absolute left-3 pointer-events-none"
              />
              <input
                ref={searchInputRef}
                id="global-ecosystem-search"
                type="search"
                aria-label="Search ecosystem (Cmd+K)"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search (Ctrl+K)..."
                className="w-full rounded-[var(--el-radius-pill)] border border-[var(--el-border)] bg-[var(--el-bg-surface)] pl-8 pr-7 py-1.5 text-xs text-[var(--el-text-primary)] placeholder:text-[var(--el-text-muted)] focus:outline-none focus:border-[var(--el-accent)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear global search"
                  className="absolute right-2 p-0.5 rounded-full text-[var(--el-text-secondary)] hover:text-[var(--el-text-primary)] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {searchOpen && searchQuery.trim().length > 0 && (
              <div
                role="listbox"
                aria-label="Global search results"
                className="ag-animate-in absolute right-0 top-full mt-2 w-96 max-h-80 overflow-y-auto rounded-[var(--el-radius-lg)] border border-[var(--el-border)] bg-[var(--el-bg-elevated)] p-2 shadow-2xl z-50"
              >
                {searchResults.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-[var(--el-text-secondary)]">
                    No matching integrations, commands, workflows, devices, or settings.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--el-border)]">
                    {searchResults.map((res) => (
                      <button
                        key={res.id}
                        type="button"
                        role="option"
                        onClick={() => handleSelectResult(res)}
                        className="w-full text-left flex items-start gap-2.5 px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                      >
                        <span className="mt-0.5 p-1.5 rounded-lg bg-[var(--el-bg-surface)] text-[var(--el-accent)] shrink-0">
                          {res.kind === 'device' ? (
                            <Laptop className="w-3.5 h-3.5" />
                          ) : res.kind === 'setting' ? (
                            <Settings className="w-3.5 h-3.5" />
                          ) : res.kind === 'workflow' ? (
                            <Bot className="w-3.5 h-3.5" />
                          ) : res.kind === 'memory' ? (
                            <BookMarked className="w-3.5 h-3.5" />
                          ) : res.kind === 'skill' ? (
                            <Layers className="w-3.5 h-3.5" />
                          ) : res.kind === 'integration' ? (
                            <Plug className="w-3.5 h-3.5" />
                          ) : (
                            <Command className="w-3.5 h-3.5" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-medium text-[var(--el-text-primary)] truncate">
                            {res.title}
                          </span>
                          <span className="block text-[11px] text-[var(--el-text-secondary)] truncate">
                            {res.subtitle}
                          </span>
                        </span>
                        <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--el-text-muted)] shrink-0 pt-1">
                          {res.kind}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Unboxed Health Status Dot + Label (Zero-Pill Rule) */}
          <div data-testid="global-health-indicator" className="hidden sm:flex items-center">
            <StatusIndicator
              tone={apiOnline ? 'success' : 'warning'}
              label={apiOnline ? 'El Dorado System Online' : 'Local Mode'}
            />
          </div>

          {account ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-label="Open account menu"
                className="inline-flex items-center gap-2 rounded-[var(--el-radius-pill)] border border-[var(--el-border)] bg-[var(--el-bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--el-text-primary)] hover:border-[var(--el-accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {account.photoURL ? (
                  <img
                    src={account.photoURL}
                    alt={account.displayName}
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-5 h-5 rounded-full bg-[var(--el-accent)] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                    {initials}
                  </span>
                )}
                <span className="max-w-[92px] truncate hidden sm:inline">{account.displayName}</span>
              </button>

              {menuOpen && (
                <div className="ag-animate-in absolute right-0 top-full mt-2 w-64 rounded-[var(--el-radius-lg)] border border-[var(--el-border)] bg-[var(--el-bg-elevated)] p-3 shadow-2xl z-50">
                  <div className="px-2 py-1.5 border-b border-[var(--el-border)]">
                    <div className="text-sm font-semibold text-[var(--el-text-primary)] truncate">
                      {account.displayName}
                    </div>
                    <div className="text-xs text-[var(--el-text-secondary)] truncate">
                      {account.email}
                    </div>
                    <div className="text-[11px] text-[var(--el-accent)] mt-1">
                      {account.provider === 'antigravity_workspace'
                        ? 'ELDORADO X Workspace Profile'
                        : hasGmailToken
                          ? 'Google Account · Gmail Connected'
                          : 'Google Account Connected'}
                    </div>
                  </div>

                  <div className="mt-2 space-y-1">
                    {!hasGmailToken && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onConnectGmail();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-xl text-[var(--el-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5 text-[var(--el-accent)]" />
                        <span>Connect Gmail Permissions</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onToggleTheme();
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-xl text-[var(--el-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      {theme === 'dark' ? (
                        <Sun className="w-3.5 h-3.5 text-[#FBBC05]" />
                      ) : (
                        <Moon className="w-3.5 h-3.5 text-[var(--el-accent)]" />
                      )}
                      <span>
                        {theme === 'dark' ? 'Switch to Default Light' : 'Switch to Default Dark'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onGoogleSignOut();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-xl text-[var(--el-danger)] hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenSignIn}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-[var(--el-radius-pill)] bg-[var(--el-text-primary)] text-[var(--el-bg-primary)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Sign in</span>
            </button>
          )}
        </div>
      </div>

      {/* Responsive Mobile Navigation & Search Drawer (< 1024px) */}
      {mobileNavOpen && (
        <div className="lg:hidden border-t border-[var(--el-border)] bg-[var(--el-bg-elevated)] px-4 py-4 space-y-4 ag-animate-in">
          <div className="flex items-center justify-between gap-2">
            <StatusIndicator
              tone={apiOnline ? 'success' : 'warning'}
              label={apiOnline ? 'El Dorado System Online' : 'Local Mode'}
            />
            <button
              type="button"
              onClick={onToggleTheme}
              className="text-xs font-medium text-[var(--el-accent)] hover:underline cursor-pointer"
            >
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
          </div>

          <div>
            <label htmlFor="mobile-ecosystem-search" className="sr-only">
              Search ELDORADO X
            </label>
            <input
              id="mobile-ecosystem-search"
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search integrations, commands, settings..."
              className="w-full rounded-[var(--el-radius-md)] border border-[var(--el-border)] bg-[var(--el-bg-surface)] px-3.5 py-2 text-xs text-[var(--el-text-primary)] focus:outline-none focus:border-[var(--el-accent)]"
            />
            {searchQuery.trim().length > 0 && searchResults.length > 0 && (
              <div className="mt-2 max-h-48 overflow-y-auto rounded-[var(--el-radius-md)] border border-[var(--el-border)] divide-y divide-[var(--el-border)]">
                {searchResults.slice(0, 6).map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => {
                      handleSelectResult(res);
                      setMobileNavOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs text-[var(--el-text-primary)] hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <div className="font-medium truncate">{res.title}</div>
                    <div className="text-[11px] text-[var(--el-text-secondary)] truncate">
                      {res.kind} · {res.subtitle}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <nav aria-label="Mobile navigation" className="grid grid-cols-2 gap-2">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`px-3 py-2.5 rounded-[var(--el-radius-md)] text-left text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--el-accent)] bg-[var(--el-accent-soft)] text-[var(--el-text-primary)]'
                      : 'border-[var(--el-border)] bg-[var(--el-bg-surface)] text-[var(--el-text-secondary)] hover:text-[var(--el-text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
};
