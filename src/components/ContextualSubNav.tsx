import React from 'react';

export interface SubNavItem {
  id: string;
  label: string;
  group?: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
}

interface ContextualSubNavProps {
  items: SubNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel?: string;
}

export const ContextualSubNav: React.FC<ContextualSubNavProps> = ({
  items,
  activeId,
  onSelect,
  ariaLabel = 'Section navigation',
}) => {
  const groups = Array.from(new Set(items.map((item) => item.group || '')));

  return (
    <nav aria-label={ariaLabel} className="w-full lg:w-56 shrink-0">
      {/* Mobile compact horizontal strip */}
      <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto pb-2">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`classory-btn inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'border-[var(--teal-500)]/30 bg-[var(--teal-surface)] text-[var(--teal-ink)] font-semibold'
                  : 'border-[var(--grey-border)] bg-[var(--surface-card)] text-[var(--grey-text)] hover:text-[var(--ink)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="ml-0.5 font-mono-tabular text-[10px] opacity-80">{item.badge}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Desktop rounded sub-sidebar */}
      <div className="hidden lg:block classory-card p-3 space-y-4">
        {groups.map((group) => {
          const groupItems = items.filter((item) => (item.group || '') === group);
          return (
            <div key={group || 'default'} className="space-y-1">
              {group && (
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--grey-text)]">
                  {group}
                </div>
              )}
              {groupItems.map((item) => {
                const Icon = item.icon;
                const active = item.id === activeId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelect(item.id)}
                    className={`classory-btn flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium text-left cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[var(--teal-surface)] text-[var(--teal-ink)] font-semibold border border-[var(--teal-500)]/20'
                        : 'text-[var(--grey-text)] hover:bg-[var(--grey-50)] hover:text-[var(--ink)] border border-transparent'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span className="font-mono-tabular text-[11px] opacity-75">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </nav>
  );
};
