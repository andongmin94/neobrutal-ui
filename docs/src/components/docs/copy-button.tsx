"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

const subscribe = () => () => {};

type CopySource = string | RefObject<HTMLPreElement | null>;

export function CopyButton({ source, label = "Copy" }: { source: CopySource; label?: string }) {
  const [result, setResult] = useState<{ source: CopySource; status: "copied" | "failed" } | null>(
    null,
  );
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const latestCopy = useRef<object | undefined>(undefined);
  const resetTimer = useRef<number | undefined>(undefined);
  const state = result?.source === source ? result.status : "idle";

  useEffect(
    () => () => {
      latestCopy.current = undefined;
      window.clearTimeout(resetTimer.current);
    },
    [],
  );

  async function copy() {
    const request = {};
    latestCopy.current = request;
    window.clearTimeout(resetTimer.current);
    let status: "copied" | "failed" = "copied";
    try {
      const text = typeof source === "string" ? source : source.current?.textContent;
      if (!text) throw new Error("No code to copy");
      await navigator.clipboard.writeText(text);
    } catch {
      status = "failed";
    }
    if (latestCopy.current !== request) return;
    setResult({ source, status });
    resetTimer.current = window.setTimeout(() => setResult(null), 1600);
  }

  const status = state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : label;

  return (
    <button
      type="button"
      className="code-copy-button"
      disabled={!ready}
      data-copy-state={state}
      onClick={() => void copy()}
      aria-label={status}
      title={status}
    >
      {state === "copied" ? (
        <Check aria-hidden="true" size={17} />
      ) : (
        <Copy aria-hidden="true" size={17} />
      )}
      <span className="sr-only" aria-live="polite">
        {state === "idle" ? "" : status}
      </span>
    </button>
  );
}
