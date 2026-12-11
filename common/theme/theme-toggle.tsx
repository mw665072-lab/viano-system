"use client";

import { Sun, Moon } from "lucide-react";
import { useTheme } from "./theme-provider";

interface ThemeToggleProps {
  /** "light": the page header (follows the theme). "dark": the always-dark sidebar. */
  variant?: "light" | "dark";
  className?: string;
}

export function ThemeToggle({ variant = "light", className = "" }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  const base =
    variant === "dark"
      ? "w-10 h-10 text-gray-400 hover:text-white hover:bg-white/10"
      : "w-11 h-11 border border-header-control-border bg-header-control text-header-foreground hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-header";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Switch to light theme" : "Switch to dark theme"}
      className={`flex flex-none items-center justify-center rounded-full transition-colors ${base} ${className}`}
    >
      {isDark ? <Sun className="w-5 h-5" aria-hidden="true" /> : <Moon className="w-5 h-5" aria-hidden="true" />}
    </button>
  );
}
