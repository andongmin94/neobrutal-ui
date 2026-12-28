import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { defaultColor } from "@/data/theme";

type Theme = "light" | "dark";

const STORAGE_KEY = "neobrutal-ui-theme";

function getTheme(): Theme {
  if (typeof window === "undefined") return "light";

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // Storage may be blocked; the system preference still provides a theme.
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme: Theme) {
  const root = document.documentElement;

  root.classList.toggle("dark", theme === "dark");
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // The current page theme remains usable without persistence.
  }
  window.dispatchEvent(new CustomEvent("neobrutal-ui:theme", { detail: theme }));
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>();

  useEffect(() => {
    const initialTheme = getTheme();
    setTheme(initialTheme);
    applyTheme(initialTheme);
  }, []);

  function toggleTheme() {
    const nextTheme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    applyTheme(nextTheme);
  }

  const useDarkTheme = theme !== "dark";

  return (
    <>
      <meta name="theme-color" content={theme === "dark" ? defaultColor.darkBg : defaultColor.bg} />
      <button
        className="icon-button"
        type="button"
        disabled={!theme}
        aria-label={useDarkTheme ? "Use dark theme" : "Use light theme"}
        title={useDarkTheme ? "Dark theme" : "Light theme"}
        onClick={toggleTheme}
      >
        {useDarkTheme ? (
          <Moon aria-hidden="true" size={18} strokeWidth={2.3} />
        ) : (
          <Sun aria-hidden="true" size={18} strokeWidth={2.3} />
        )}
      </button>
    </>
  );
}
