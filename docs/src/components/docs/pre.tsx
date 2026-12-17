"use client";

import { useRef, type ComponentProps } from "react";
import { CopyButton } from "./copy-button";

type PreProps = ComponentProps<"pre"> & { __rawstring__?: string; wrapperClassName?: string };

export function Pre({ children, __rawstring__, wrapperClassName, className, ...props }: PreProps) {
  const code = useRef<HTMLPreElement>(null);

  return (
    <div
      data-slot="pre-wrapper"
      className={["docs-code", wrapperClassName].filter(Boolean).join(" ")}
    >
      <CopyButton source={__rawstring__ || code} />
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users need focus to scroll overflowing code. */}
      <pre ref={code} tabIndex={0} className={className} {...props}>
        {children}
      </pre>
    </div>
  );
}
