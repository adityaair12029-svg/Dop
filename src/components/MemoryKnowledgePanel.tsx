import React, { useMemo, useState } from 'react';
import { BookMarked, Download, Pin, Search, Trash2 } from 'lucide-react';
import type { MemoryItem } from '../shared/workspaceTypes';

interface MemoryKnowledgePanelProps {
  memories: MemoryItem[];
  onCreateMemory: (input: {
    title: string;
    content: string;
    category: MemoryItem['category'];
    tags: string[];
    pinned?: boolean;
  }) => Promise<void>;
  onTogglePin: (id: string, pinned: boolean) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
}

const CATEGORIES: Array<MemoryItem['category']> = [
  'note',
  'preference',
  'project',
  'workflow',
  'task_summary',
];

export const MemoryKnowledgePanel: React.FC<MemoryKnowledgePanelProps> = ({
  memories,
  onCreateMemory,
  onTogglePin,
  onDeleteMemory,
}) => {
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | MemoryItem['category']>('all');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<MemoryItem['category']>('note');
  const [tagsRaw, setTagsRaw] = useState('');
  const [pinned, setPinned] = useState(false);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return memories
      .filter((m) => (catFilter === 'all' ? true : m.category === catFilter))
      .filter(
        (m) =>
          !q ||
          m.title.toLowerCase().includes(q) ||
          m.content.toLowerCase().includes(q) ||
          m.tags.some((t) => t.toLowerCase().includes(q))
      )
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [memories, query, catFilter]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim() || saving) return;
    setSaving(true);
    try {
      const tags = tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      await onCreateMemory({
        title: title.trim(),
        content: content.trim(),
        category,
        tags,
        pinned,
      });
      setTitle('');
      setContent('');
      setTagsRaw('');
      setPinned(false);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(memories, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `el-dorado-memories-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-8 ag-animate-in">
      <div className="border-b border-black/10 dark:border-white/[0.08] pb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0A0A0C] dark:text-white">
            Memory &amp; Knowledge Vault
          </h1>
          <p className="text-sm text-[#5F6368] dark:text-neutral-400 mt-0.5">
            Persistent facts, preferences, and project notes injected into prompts inside strict untrusted-data boundaries.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-black/15 dark:border-white/15 text-xs font-medium text-[#0A0A0C] dark:text-white hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export JSON</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[#F7F8FA] dark:bg-[#0D0D10] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BookMarked className="w-4 h-4 text-[#2F75C3] dark:text-[#2F71E3]" />
            <h2 className="text-base font-semibold text-[#0A0A0C] dark:text-white">
              Add Memory Entry
            </h2>
          </div>

          <form onSubmit={handleSave} className="space-y-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title (e.g. Preferred Report Tone)"
              className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#070708] px-3.5 py-2 text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#2F71E3]"
            />
            <textarea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Fact or context El Dorado should remember..."
              className="w-full rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#070708] px-3.5 py-2 text-sm text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#2F71E3]"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                aria-label="Memory category"
                value={category}
                onChange={(e) => setCategory(e.target.value as MemoryItem['category'])}
                className="rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#070708] px-3 py-2 text-xs text-[#0A0A0C] dark:text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c.charAt(0).toUpperCase() + c.slice(1)}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="Tags (comma separated)"
                className="rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-[#070708] px-3 py-2 text-xs text-[#0A0A0C] dark:text-white"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#5F6368] dark:text-neutral-300 cursor-pointer">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="w-4 h-4 accent-[#2F71E3]"
              />
              <span>Pin for high-priority daily briefing recall</span>
            </label>

            <button
              type="submit"
              disabled={saving || !title.trim() || !content.trim()}
              className="w-full px-4 py-2.5 rounded-full bg-[#2F75C3] dark:bg-[#2F71E3] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save to Memory Vault'}
            </button>
          </form>
        </section>

        <section className="lg:col-span-7 rounded-2xl border border-black/10 dark:border-white/[0.08] bg-[#F7F8FA] dark:bg-[#0D0D10] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[#0A0A0C] dark:text-white">
              Stored Memories ({filtered.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#5F6368] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  aria-label="Filter saved memories"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search notes..."
                  className="rounded-full border border-black/10 dark:border-white/15 bg-white dark:bg-[#070708] pl-8 pr-3 py-1 text-xs text-[#0A0A0C] dark:text-white focus:outline-none focus:border-[#2F71E3]"
                />
              </div>
              <select
                aria-label="Filter memory category"
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value as 'all' | MemoryItem['category'])}
                className="rounded-full border border-black/10 dark:border-white/15 bg-white dark:bg-[#070708] px-3 py-1 text-xs text-[#0A0A0C] dark:text-white"
              >
                <option value="all">All categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="text-sm text-[#5F6368] dark:text-neutral-400">
              No saved memories match your filter.
            </p>
          ) : (
            <div className="divide-y divide-black/10 dark:divide-white/[0.08]">
              {filtered.map((mem) => (
                <div key={mem.id} className="py-3.5 flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#0A0A0C] dark:text-white truncate">
                        {mem.title}
                      </span>
                      <span className="font-mono text-[10px] uppercase text-[#2F75C3] dark:text-[#60A5FA]">
                        {mem.category}
                      </span>
                    </div>
                    <p className="text-xs text-[#5F6368] dark:text-neutral-300 leading-relaxed">
                      {mem.content}
                    </p>
                    {mem.tags.length > 0 && (
                      <div className="text-[11px] font-mono text-[#5F6368] dark:text-neutral-400">
                        Tags: {mem.tags.join(', ')}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onTogglePin(mem.id, !mem.pinned)}
                      aria-label={mem.pinned ? `Unpin ${mem.title}` : `Pin ${mem.title}`}
                      className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                        mem.pinned
                          ? 'border-[#2F71E3] text-[#2F71E3] bg-[#2F71E3]/10'
                          : 'border-black/10 dark:border-white/15 text-[#5F6368]'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteMemory(mem.id)}
                      aria-label={`Delete memory ${mem.title}`}
                      className="p-1.5 rounded-lg text-[#5F6368] hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
