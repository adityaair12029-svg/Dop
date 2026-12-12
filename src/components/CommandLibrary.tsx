import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import {
  ALLOWLISTED_ACTIONS,
  type ActionName,
  type CommandCategory,
  type CustomAlias,
  type DopePlatform,
} from '../shared/actions';
import {
  getUniversalCommandCatalog,
  inspectCapabilityAvailability,
} from '../shared/commandRegistry';
import { StatusIndicator } from './primitives';

interface CommandLibraryProps {
  aliases: CustomAlias[];
  initialSearchQuery?: string;
  activePlatform?: DopePlatform;
  companionConnected?: boolean;
  extensionConnected?: boolean;
  hasGmailToken?: boolean;
  connectedIntegrations?: string[];
  onCreateAlias: (alias: { phrase: string; action: ActionName; target?: string }) => Promise<void>;
  onDeleteAlias: (id: string) => Promise<void>;
}

const CATEGORIES: Array<'All' | CommandCategory> = [
  'All',
  'Applications',
  'Browser',
  'PDF and Documents',
  'Window Controls',
  'System Settings',
  'Navigation',
  'Media Controls',
  'File and Folder Operations',
  'Voice Conversation',
  'Device Management',
];

function riskLabel(riskClass: string): string {
  if (riskClass === 'class_c_high_impact') return 'Class C · High-Impact';
  if (riskClass === 'class_b_sensitive') return 'Class B · Sensitive';
  return 'Class A · Routine';
}

function availabilityTone(av: string): 'success' | 'warning' | 'error' | 'neutral' {
  if (av === 'available') return 'success';
  if (av === 'permission_required' || av === 'not_configured') return 'warning';
  if (av === 'offline') return 'error';
  return 'neutral';
}

export const CommandLibrary: React.FC<CommandLibraryProps> = ({
  aliases,
  initialSearchQuery,
  activePlatform = 'web',
  companionConnected = false,
  extensionConnected = false,
  hasGmailToken = false,
  connectedIntegrations = [],
  onCreateAlias,
  onDeleteAlias,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'All' | CommandCategory>('All');
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery ?? '');

  React.useEffect(() => {
    if (initialSearchQuery !== undefined) {
      setSearchQuery(initialSearchQuery);
      setSelectedCategory('All');
    }
  }, [initialSearchQuery]);

  const [aliasPhrase, setAliasPhrase] = useState('');
  const [aliasAction, setAliasAction] = useState<ActionName>('open_url');
  const [aliasTarget, setAliasTarget] = useState('https://www.youtube.com');
  const [aliasError, setAliasError] = useState<string | null>(null);
  const [savingAlias, setSavingAlias] = useState(false);

  const universalCatalog = useMemo(() => getUniversalCommandCatalog(), []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return universalCatalog.filter((cmd) => {
      if (selectedCategory !== 'All' && cmd.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        cmd.voice_phrase.toLowerCase().includes(q) ||
        cmd.action.toLowerCase().includes(q) ||
        cmd.category.toLowerCase().includes(q) ||
        cmd.riskClass.toLowerCase().includes(q)
      );
    });
  }, [universalCatalog, selectedCategory, searchQuery]);

  const handleAddAlias = async (e: React.FormEvent) => {
    e.preventDefault();
    setAliasError(null);
    if (!aliasPhrase.trim()) {
      setAliasError('Enter a custom voice phrase first.');
      return;
    }
    setSavingAlias(true);
    try {
      await onCreateAlias({
        phrase: aliasPhrase.trim(),
        action: aliasAction,
        target: aliasTarget.trim() || undefined,
      });
      setAliasPhrase('');
    } catch (err: unknown) {
      setAliasError(err instanceof Error ? err.message : 'Failed to create alias.');
    } finally {
      setSavingAlias(false);
    }
  };

  return (
    <div className="space-y-8 ag-animate-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--el-border)] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--el-text-primary)]">
            Command Center &amp; Policy Library
          </h1>
          <p className="text-sm text-[var(--el-text-secondary)] mt-0.5">
            Universal EN/HI/Hinglish command registry with deterministic Class A/B/C policy gates and live environment checks.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[var(--el-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Search commands"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search phrases, actions, or risk..."
            className="w-full pl-10 pr-4 py-2 text-sm rounded-[var(--el-radius-pill)] border border-[var(--el-border)] bg-[var(--el-bg-surface)] text-[var(--el-text-primary)] focus:outline-none focus:border-[var(--el-accent)]"
          />
        </div>
      </div>

      {/* Category Filter Buttons */}
      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-[var(--el-radius-pill)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[var(--el-text-primary)] text-[var(--el-bg-primary)]'
                  : 'bg-[var(--el-bg-surface)] border border-[var(--el-border)] text-[var(--el-text-secondary)] hover:text-[var(--el-text-primary)]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Command Catalog Table */}
      <div className="rounded-[var(--el-radius-lg)] border border-[var(--el-border)] bg-[var(--el-bg-surface)] overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[var(--el-border)] text-xs font-semibold text-[var(--el-text-secondary)]">
              <th className="py-3.5 px-4">Voice Phrase</th>
              <th className="py-3.5 px-4">Action &amp; Category</th>
              <th className="py-3.5 px-4">Risk &amp; Policy</th>
              <th className="py-3.5 px-4">Live Capability</th>
              <th className="py-3.5 px-4">Platforms &amp; Failure Behavior</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--el-border)]">
            {filtered.map((item) => {
              const availability = inspectCapabilityAvailability(item, {
                activePlatform,
                companionConnected,
                extensionConnected,
                hasGmailToken,
                connectedIntegrations,
              });
              return (
                <tr key={item.id} className="hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors">
                  <td className="py-3.5 px-4 align-top">
                    <div className="font-medium text-[var(--el-text-primary)]">
                      {item.voice_phrase}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    <code className="font-mono text-xs text-[var(--el-accent)]">
                      {item.action}
                    </code>
                    <div className="text-xs text-[var(--el-text-secondary)] mt-0.5">
                      {item.category}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 align-top text-xs">
                    <div className="font-medium text-[var(--el-text-primary)]">
                      {riskLabel(item.riskClass)}
                    </div>
                    <div className="text-[var(--el-text-secondary)] mt-0.5">
                      {item.requiresApproval ? 'Confirmation gate enforced' : 'Direct dispatch'}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 align-top text-xs">
                    <StatusIndicator
                      tone={availabilityTone(availability.availability)}
                      label={availability.availability.replace(/_/g, ' ')}
                    />
                    <div className="text-[11px] text-[var(--el-text-secondary)] mt-1 max-w-xs">
                      {availability.reason}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 align-top text-xs text-[var(--el-text-secondary)]">
                    <div className="text-[var(--el-text-primary)] font-medium">
                      {item.supported_platforms.join(' · ')}
                    </div>
                    <div className="mt-0.5">{item.failure_behavior}</div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Custom Voice Aliases */}
      <section className="rounded-[var(--el-radius-lg)] border border-[var(--el-border)] bg-[var(--el-bg-surface)] p-6">
        <h2 className="text-lg font-semibold text-[var(--el-text-primary)]">
          Custom Voice Aliases
        </h2>
        <p className="text-xs text-[var(--el-text-secondary)] mt-1">
          Map short personal phrases (for example, &ldquo;Hey El Dorado, morning briefing&rdquo;) to an
          allowlisted action.
        </p>

        <form onSubmit={handleAddAlias} className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            type="text"
            aria-label="Custom alias phrase"
            value={aliasPhrase}
            onChange={(e) => setAliasPhrase(e.target.value)}
            placeholder="Voice phrase (e.g. coding mode)"
            className="rounded-[var(--el-radius-md)] border border-[var(--el-border)] bg-[var(--el-bg-elevated)] px-3.5 py-2 text-sm text-[var(--el-text-primary)] focus:outline-none focus:border-[var(--el-accent)]"
          />
          <select
            aria-label="Alias allowlisted action"
            value={aliasAction}
            onChange={(e) => setAliasAction(e.target.value as ActionName)}
            className="rounded-[var(--el-radius-md)] border border-[var(--el-border)] bg-[var(--el-bg-elevated)] px-3.5 py-2 text-sm text-[var(--el-text-primary)] focus:outline-none focus:border-[var(--el-accent)]"
          >
            {Array.from(ALLOWLISTED_ACTIONS).map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>
          <input
            type="text"
            aria-label="Alias target URL or app"
            value={aliasTarget}
            onChange={(e) => setAliasTarget(e.target.value)}
            placeholder="Target URL or app name"
            className="rounded-[var(--el-radius-md)] border border-[var(--el-border)] bg-[var(--el-bg-elevated)] px-3.5 py-2 text-sm text-[var(--el-text-primary)] focus:outline-none focus:border-[var(--el-accent)]"
          />
          <button
            type="submit"
            disabled={savingAlias}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium rounded-[var(--el-radius-pill)] bg-[var(--el-accent)] text-white hover:opacity-90 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{savingAlias ? 'Saving...' : 'Add Alias'}</span>
          </button>
        </form>

        {aliasError && <p className="mt-2 text-xs text-rose-500">{aliasError}</p>}

        <div className="mt-5 divide-y divide-[var(--el-border)]">
          {aliases.map((alias) => (
            <div key={alias.id} className="py-3 flex items-center justify-between gap-4">
              <div>
                <span className="text-sm font-medium text-[var(--el-text-primary)]">
                  &ldquo;{alias.phrase}&rdquo;
                </span>
                <span className="text-xs text-[var(--el-text-secondary)] ml-3 font-mono">
                  {alias.action} {alias.target ? `· ${alias.target}` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void onDeleteAlias(alias.id)}
                aria-label={`Delete alias ${alias.phrase}`}
                className="p-1.5 rounded-lg text-[var(--el-text-secondary)] hover:text-rose-500 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
