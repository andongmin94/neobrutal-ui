"use client";

import * as React from "react";

function assignRef<T>(ref: React.Ref<T> | undefined, node: T | null) {
  if (typeof ref === "function") return ref(node);
  if (ref) ref.current = node;
}

// A form can reset many primitives. Capture focus once, after the caller's
// reset()/focus() sequence. Hidden inputs and visible triggers are distinct.
const captured = new WeakSet<Event>();
function captureFocus(event: Event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || captured.has(event)) return;
  captured.add(event);
  const doc = form.ownerDocument;
  const active = doc.activeElement;
  if (
    !(active instanceof HTMLInputElement || active instanceof HTMLButtonElement) ||
    active.form !== form
  )
    return;
  const peers = () =>
    Array.from(form.elements).filter(
      (item) =>
        (item instanceof HTMLInputElement || item instanceof HTMLButtonElement) &&
        item.type === active.type &&
        item.name === active.name &&
        item.dataset.slot === active.dataset.slot &&
        !item.closest("[inert]"),
    );
  const index = peers().indexOf(active);
  return () => {
    if (active.isConnected || doc.activeElement !== doc.body) return;
    const next = peers()[index];
    if (next instanceof HTMLElement) next.focus({ preventScroll: true });
  };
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
  const restoreFocus = React.useRef<(() => void) | undefined>(undefined);
  const ref = React.useCallback(
    (node: T | null) => {
      element.current = node;
      return assignRef(forwardedRef, node);
    },
    [forwardedRef],
  );

  // Native reset uses defaultChecked even when the visible Base UI control is controlled.
  React.useLayoutEffect(() => {
    const node = element.current;
    if (!controlled || !node) return;
    if (node instanceof HTMLInputElement && node.type === "checkbox") {
      node.defaultChecked = node.checked;
    }
    if (node.getAttribute("role") === "radiogroup") {
      node.querySelectorAll<HTMLInputElement>('input[type="radio"]').forEach((radio) => {
        radio.defaultChecked = radio.checked;
      });
    }
  });

  React.useLayoutEffect(() => {
    const node = element.current;
    if (controlled || !node || formId === "") return;
    // A form associated by ID can mount or be replaced after this control.
    const target = formId === undefined ? node.closest("form") : node.getRootNode();
    if (!target) return;
    // React mirrors edits into defaultValue. Put back the initial values before the
    // browser resets the form so a synchronous requestSubmit() sees the defaults.
    const inputs =
      node instanceof HTMLInputElement
        ? [node]
        : Array.from(node.querySelectorAll<HTMLInputElement>('input[type="range"]'));
    const defaults = inputs.map((input) => input.defaultValue);
    // Range thumbs can be hidden until the new track has been measured.
    if (restoreFocus.current) {
      requestAnimationFrame(restoreFocus.current);
      restoreFocus.current = undefined;
    }
    function restore(event: Event) {
      if (formId !== undefined && (event.target as HTMLFormElement).id !== formId) return;
      inputs.forEach((input, index) => {
        if (input.type !== "checkbox") input.defaultValue = defaults[index];
      });
      // React's onReset may cancel during bubbling, after this native listener.
      setTimeout(() => {
        if (!event.defaultPrevented && node?.isConnected) {
          restoreFocus.current = captureFocus(event);
          reset();
        }
      }, 0);
    }
    target.addEventListener("reset", restore, true);
    return () => target.removeEventListener("reset", restore, true);
  }, [controlled, formId, key]);

  return { key, ref };
}
