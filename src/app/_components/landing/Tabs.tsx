"use client";

// Accessible tabs (WAI-ARIA tabs pattern, automatic activation): arrow keys,
// Home and End move between tabs, and only the selected one is in the tab
// order. The caller styles the tabs and renders the panel.

import { useRef } from "react";

export const tabId = (base: string, id: string) => `${base}-tab-${id}`;
export const panelId = (base: string) => `${base}-panel`;

export function TabList<T extends string>({
  base,
  label,
  items,
  value,
  onSelect,
  vertical = false,
  className,
  tabClassName,
}: {
  /** Unique prefix for element ids. */
  base: string;
  label: string;
  items: readonly { id: T; content: React.ReactNode }[];
  value: T;
  onSelect: (id: T) => void;
  vertical?: boolean;
  className?: string;
  tabClassName: (selected: boolean) => string;
}) {
  const list = useRef<HTMLDivElement>(null);

  function onKeyDown(e: React.KeyboardEvent) {
    const at = items.findIndex((i) => i.id === value);
    const last = items.length - 1;
    let next: number;
    // A vertical list is laid out horizontally on phones, so both axes work.
    if (e.key === "ArrowRight" || (vertical && e.key === "ArrowDown")) next = at === last ? 0 : at + 1;
    else if (e.key === "ArrowLeft" || (vertical && e.key === "ArrowUp")) next = at === 0 ? last : at - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    else return;
    e.preventDefault();
    onSelect(items[next].id);
    list.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  return (
    <div
      ref={list}
      role="tablist"
      aria-label={label}
      aria-orientation={vertical ? "vertical" : undefined}
      onKeyDown={onKeyDown}
      className={className}
    >
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={tabId(base, item.id)}
            aria-selected={selected}
            aria-controls={panelId(base)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(item.id)}
            className={`cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${tabClassName(selected)}`}
          >
            {item.content}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({
  base,
  active,
  className,
  children,
}: {
  base: string;
  active: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id={panelId(base)}
      aria-labelledby={tabId(base, active)}
      className={className}
    >
      {children}
    </div>
  );
}

/** Pill-style tabs, the page's default. */
export const pillList = "flex gap-1 overflow-x-auto rounded-full border border-rule bg-surface p-1 [scrollbar-width:none]";
export const pillTab = (selected: boolean) =>
  `min-h-10 shrink-0 rounded-full px-4 text-[13.5px] font-medium transition-colors ${
    selected ? "bg-ink text-bg" : "text-ink-muted hover:text-ink"
  }`;
