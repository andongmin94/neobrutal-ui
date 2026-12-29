"use client";

import { guardInputComposition } from "@/components/ui/input";
import { Dialog } from "@base-ui/react/dialog";
import { useRouter } from "fumapress/client";
import { useStaticSearch } from "fumadocs-core/search/client/orama-static";
import { ArrowRight, Search, X } from "lucide-react";
import { useMemo, useRef, useState, type KeyboardEvent } from "react";

import { COMPONENT_DIRECTORY_LINKS } from "@/data/component-directory";
import TEMPLATES from "@/data/templates";
import { BLOG_POSTS } from "@/lib/blog-posts";
import { PRIMARY_NAVIGATION_LINKS } from "@/site/lib/navigation";
import { searchResultText } from "@/site/lib/search-result";

declare const __REGISTRY_TITLES__: Record<string, string>;
type SearchEntry = { group: string; href: string; label: string; slug?: string; terms?: string };
const resultListId = "docs-search-results";

const staticEntries: SearchEntry[] = [
  { group: "Directory", href: "/", label: "Component directory", terms: "home registry browse" },
  { group: "Getting started", href: "/docs", label: "Introduction" },
  { group: "Getting started", href: "/docs/installation", label: "Installation" },
  { group: "Getting started", href: "/docs/registry", label: "Registry" },
  { group: "Foundation", href: "/docs/design-tokens", label: "Design tokens" },
  ...PRIMARY_NAVIGATION_LINKS.filter((link) => link.href !== "/docs").map((link) => ({
    group: "Explore",
    href: link.href,
    label: link.text,
  })),
  { group: "Project", href: "/docs/resources", label: "Resources" },
  { group: "Project", href: "/docs/credits", label: "Credits & license" },
  ...COMPONENT_DIRECTORY_LINKS.map((entry) => ({
    group: "Components",
    href: entry.href,
    label: __REGISTRY_TITLES__[entry.href.slice("/docs/".length)] ?? entry.text,
    slug: entry.href.slice("/docs/".length),
    terms: `component ${entry.text}`,
  })),
  ...TEMPLATES.map((entry) => ({
    group: "Templates",
    href: `/templates/${entry.slug}`,
    label: __REGISTRY_TITLES__[entry.registryItem],
    slug: entry.registryItem,
    terms: `${entry.title} template ${entry.description}`,
  })),
  ...BLOG_POSTS.map((entry) => ({
    group: "Blog",
    href: `/templates/blog/${entry.slug}`,
    label: entry.title,
    terms: `${entry.topic} ${entry.summary}`,
  })),
];

function literalSearchTokens(value: string) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => {
      if (!token) return false;

      return [...token].some((character) => {
        const codePoint = character.codePointAt(0) ?? 0;
        return (character >= "0" && character <= "9") || codePoint > 0x7f;
      });
    });
}

function includesLiteralSearchTokens(entry: SearchEntry, tokens: string[]) {
  if (tokens.length === 0) return true;

  const text = `${entry.label} ${entry.group} ${entry.terms ?? ""}`.normalize("NFKC").toLowerCase();

  return tokens.every((token) => text.includes(token));
}

export default function SearchDialog({
  onClose,
  attempt,
  onRetry,
}: {
  onClose: () => void;
  attempt: number;
  onRetry: () => void;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const selectedResult = useRef(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const query = useStaticSearch({
    from: attempt ? `/api/search.json?attempt=${attempt}` : "/api/search.json",
    search: { tolerance: 0 },
    delayMs: 80,
  });
  const { search, onSearchChange: setSearch } = query;

  const results = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    if (!normalized) return staticEntries.slice(0, 12);
    const exact = (entry: SearchEntry) =>
      entry.slug === normalized || entry.label.toLowerCase() === normalized;
    const local = staticEntries
      .filter((entry) =>
        `${entry.label} ${entry.group} ${entry.slug ?? ""} ${entry.terms ?? ""}`
          .toLowerCase()
          .includes(normalized),
      )
      .sort((a, b) => Number(exact(b)) - Number(exact(a)));
    const literals = literalSearchTokens(search);
    const indexed: SearchEntry[] =
      !query.error && !query.isLoading && query.data?.query === search
        ? query.data.items
            .flatMap((item) => (item.type === "table" ? item.rows : [item]))
            .slice(0, 24)
            .map((result) => ({
              group: result.breadcrumbs?.filter(Boolean).join(" / ") || "Documentation",
              href: result.url,
              label: searchResultText(result.hastContent) || "Untitled section",
            }))
            .filter((entry) => includesLiteralSearchTokens(entry, literals))
        : [];
    // Prefer the actual API name over partial matches on one word of a dotted query.
    indexed.sort(
      (a, b) =>
        Number(b.label.toLowerCase().startsWith(normalized)) -
        Number(a.label.toLowerCase().startsWith(normalized)),
    );
    const unique = new Map<string, SearchEntry>();
    for (const entry of [...local, ...indexed])
      if (!unique.has(entry.href)) unique.set(entry.href, entry);
    return [...unique.values()].slice(0, 12);
  }, [query.data, query.error, query.isLoading, search]);
  const activeIndex = Math.min(selectedIndex, Math.max(0, results.length - 1));

  function go(entry: SearchEntry) {
    selectedResult.current = true;
    onClose();
    void router.push(entry.href);
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      event.stopPropagation();
      return;
    }
    const movement = {
      ArrowDown: activeIndex + 1,
      ArrowUp: activeIndex - 1,
      Home: 0,
      End: results.length - 1,
    };
    if (event.key in movement) {
      event.preventDefault();
      const next = Math.max(
        0,
        Math.min(movement[event.key as keyof typeof movement], results.length - 1),
      );
      setSelectedIndex(next);
      document.getElementById(`docs-search-result-${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && results[activeIndex]) {
      event.preventDefault();
      go(results[activeIndex]);
    }
  }

  return (
    <div className="search-overlay">
      <Dialog.Backdrop className="search-overlay__dismiss" />
      <Dialog.Popup
        className="search-dialog"
        aria-label="Search documentation"
        initialFocus={input}
        finalFocus={() => {
          if (!selectedResult.current) return true;
          queueMicrotask(() => {
            document.getElementById("main-content")?.focus({ preventScroll: true });
          });
          return false;
        }}
      >
        <div className="search-dialog__input">
          <Search aria-hidden="true" size={20} strokeWidth={2.3} />
          {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The input owns a custom listbox. */}
          <input
            ref={input}
            value={search}
            type="search"
            onKeyDownCapture={guardInputComposition}
            placeholder="Search docs and components"
            aria-label="Search docs and components"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls={resultListId}
            aria-activedescendant={
              results[activeIndex] ? `docs-search-result-${activeIndex}` : undefined
            }
            onChange={(event) => {
              setSelectedIndex(0);
              setSearch(event.target.value);
            }}
            onKeyDown={onInputKeyDown}
          />
          <Dialog.Close className="icon-button" aria-label="Close search">
            <X aria-hidden="true" size={18} strokeWidth={2.4} />
          </Dialog.Close>
        </div>
        {query.error && (
          <div className="search-dialog__empty" role="status">
            <p>Full-text search is unavailable. Local navigation results remain available.</p>
            <button
              type="button"
              disabled={query.isLoading}
              onClick={() => {
                input.current?.focus();
                onRetry();
              }}
            >
              Retry full-text search
            </button>
          </div>
        )}
        {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Rich results use a custom listbox. */}
        <div
          id={resultListId}
          className="search-dialog__results"
          role="listbox"
          aria-label="Search results"
          aria-busy={query.isLoading || undefined}
        >
          {results.map((entry, index) => (
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The input owns active-descendant focus.
            <button
              id={`docs-search-result-${index}`}
              key={entry.href}
              type="button"
              role="option"
              data-href={entry.href}
              tabIndex={-1}
              aria-selected={activeIndex === index}
              className={activeIndex === index ? "is-selected" : undefined}
              onMouseEnter={() => setSelectedIndex(index)}
              onClick={() => go(entry)}
            >
              <span>
                <small>{entry.group}</small>
                <strong>{entry.label}</strong>
              </span>
              <ArrowRight aria-hidden="true" size={17} strokeWidth={2.4} />
            </button>
          ))}
          {results.length === 0 && (
            <div className="search-dialog__empty">
              {query.isLoading ? "Loading full-text index..." : `No matches for "${search}"`}
            </div>
          )}
        </div>
        <footer className="search-dialog__footer">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> Navigate
          </span>
          <span>
            <kbd>Enter</kbd> Open
          </span>
          <span>
            <kbd>Esc</kbd> Close
          </span>
        </footer>
      </Dialog.Popup>
    </div>
  );
}
