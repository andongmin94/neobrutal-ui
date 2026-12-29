"use client";

import * as React from "react";

function assignRef<T>(ref: React.Ref<T> | undefined, node: T | null) {
  if (typeof ref === "function") return ref(node);
  if (ref) ref.current = node;
}

// Restore the primitive's own defaults, including its visible state and hidden inputs.
// A canceled reset must not remount anything, and controlled values belong to the caller.
export function useFormReset<T extends HTMLElement>(
  controlled: boolean,
  forwardedRef?: React.Ref<T>,
  formId?: string,
) {
  const [key, reset] = React.useReducer((n: number) => n + 1, 0);
  const element = React.useRef<T | null>(null);
  const ref = React.useCallback(
    (node: T | null) => {
      element.current = node;
      return assignRef(forwardedRef, node);
    },
    [forwardedRef],
  );

  // Native reset uses defaultChecked even when the visible Base UI control is controlled.
  React.useLayoutEffect(() => {
    const input = element.current;
    if (!controlled || !(input instanceof HTMLInputElement)) return;
    if (input.type === "checkbox") input.defaultChecked = input.checked;
    if (input.type === "radio") {
      const group = input.closest('[role="radiogroup"]');
      group?.querySelectorAll<HTMLInputElement>('input[type="radio"]').forEach((radio) => {
        radio.defaultChecked = radio.checked;
      });
    }
  });

  React.useEffect(() => {
    const node = element.current;
    if (controlled || !node) return;
    const form =
      formId !== undefined ? node.ownerDocument.getElementById(formId) : node.closest("form");
    if (!form) return;
    function restore(event: Event) {
      // React's onReset may cancel during bubbling, after this native listener.
      setTimeout(() => {
        if (!event.defaultPrevented && node?.isConnected) reset();
      }, 0);
    }
    form.addEventListener("reset", restore);
    return () => form.removeEventListener("reset", restore);
  }, [controlled, formId, key]);

  return { key, ref };
}
