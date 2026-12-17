"use client";

import { Info, SquareTerminal } from "lucide-react";
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";

import { CopyButton } from "@/components/docs/copy-button";
import { Pre } from "@/components/docs/pre";
import installationDependencies from "@/data/installation-dependencies.json";
import { registryInstallCommand } from "@/data/registry-endpoints";

export function Installation({ children, component }: { children?: ReactNode; component: string }) {
  const [activeTab, setActiveTab] = useState<"cli" | "manual">("cli");
  const instanceId = useId();
  const command = registryInstallCommand(component);
  const dependencies = installationDependencies[component as keyof typeof installationDependencies];
  if (!dependencies) throw new Error(`Unknown registry installation: ${component}`);
  const packageCommand = dependencies.length ? `npm install ${dependencies.join(" ")}` : undefined;

  function handleTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;

    event.preventDefault();
    const tabs = ["cli", "manual"] as const;
    const currentIndex = tabs.indexOf(activeTab);
    const nextIndex =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? tabs.length - 1
          : (currentIndex + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    const nextTab = tabs[nextIndex];

    setActiveTab(nextTab);
    event.currentTarget
      .querySelector<HTMLButtonElement>(`[data-installation-tab="${nextTab}"]`)
      ?.focus();
  }

  return (
    <section className="installation-tabs" aria-label={`Install ${component}`}>
      <div className="installation-tabs__notice">
        <Info aria-hidden="true" size={18} />
        <p>
          First time? <a href="/docs/installation">Install the shared base once</a>.
        </p>
      </div>
      <div className="installation-tabs__frame">
        <div
          className="installation-tabs__list"
          role="tablist"
          tabIndex={-1}
          aria-label="Installation method"
          onKeyDown={handleTabKeyDown}
        >
          <button
            id={`${instanceId}-cli-tab`}
            type="button"
            role="tab"
            data-installation-tab="cli"
            aria-selected={activeTab === "cli"}
            aria-controls={`${instanceId}-cli-panel`}
            tabIndex={activeTab === "cli" ? 0 : -1}
            onClick={() => setActiveTab("cli")}
          >
            shadcn CLI
          </button>
          <button
            id={`${instanceId}-manual-tab`}
            type="button"
            role="tab"
            data-installation-tab="manual"
            aria-selected={activeTab === "manual"}
            aria-controls={`${instanceId}-manual-panel`}
            tabIndex={activeTab === "manual" ? 0 : -1}
            onClick={() => setActiveTab("manual")}
          >
            Manual
          </button>
        </div>

        <div
          id={`${instanceId}-cli-panel`}
          className="installation-tabs__panel installation-tabs__command"
          role="tabpanel"
          aria-labelledby={`${instanceId}-cli-tab`}
          tabIndex={0}
          hidden={activeTab !== "cli"}
        >
          <SquareTerminal aria-hidden="true" size={18} strokeWidth={2.3} />
          {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users need focus to scroll long commands. */}
          <code tabIndex={0}>{command}</code>
          <CopyButton source={command} label="Copy installation command" />
        </div>

        <div
          id={`${instanceId}-manual-panel`}
          className="installation-tabs__panel installation-tabs__manual"
          role="tabpanel"
          aria-labelledby={`${instanceId}-manual-tab`}
          tabIndex={0}
          hidden={activeTab !== "manual"}
        >
          {packageCommand && (
            <Pre __rawstring__={packageCommand}>
              <code>{packageCommand}</code>
            </Pre>
          )}
          {children}
        </div>
      </div>
    </section>
  );
}
