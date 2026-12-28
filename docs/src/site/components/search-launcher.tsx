"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useRouter } from "fumapress/client";
import { Command, Search } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";

function SearchUnavailable() {
  return (
    <div className="search-overlay">
      <Dialog.Backdrop className="search-overlay__dismiss" />
      <Dialog.Popup className="search-dialog" aria-label="Search documentation">
        <div className="search-dialog__empty">
          <p role="alert">Search could not be loaded. Check your connection and reload the page.</p>
          <button type="button" onClick={() => window.location.reload()}>
            Reload page
          </button>
          <Dialog.Close className="pressable">Close search</Dialog.Close>
        </div>
      </Dialog.Popup>
    </div>
  );
}

const SearchDialog = lazy(() =>
  import("./search-dialog").catch(() => ({ default: SearchUnavailable })),
);

export function SearchLauncher() {
  const { path } = useRouter();
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  // The search client caches failed requests by URL, even after the popup unmounts.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setReady(true);
    function shortcut(event: globalThis.KeyboardEvent) {
      if (
        !event.defaultPrevented &&
        !event.isComposing &&
        event.keyCode !== 229 &&
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => setOpen(false), [path]);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        className="search-launcher pressable"
        aria-label="Search documentation"
        title="Search documentation"
        disabled={!ready}
      >
        <Search aria-hidden="true" size={16} strokeWidth={2.4} />
        <span>Search</span>
        <kbd>
          <Command aria-hidden="true" size={11} />K
        </kbd>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Suspense fallback={null}>
          <SearchDialog
            onClose={() => setOpen(false)}
            attempt={attempt}
            onRetry={() => setAttempt((value) => value + 1)}
          />
        </Suspense>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
