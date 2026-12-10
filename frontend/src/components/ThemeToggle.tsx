import { ChevronDown, Monitor, Moon, Sun } from "lucide-react";
import { useSettingsStore } from "../store/settingsStore";

export function ThemeToggle() {
  const theme = useSettingsStore((state) => state.theme);
  const setTheme = useSettingsStore((state) => state.setTheme);
  const Icon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;
  return (
    <label className="theme-control">
      <Icon size={16} aria-hidden="true" />
      <select
        aria-label="Appearance"
        value={theme}
        onChange={({ currentTarget }) => {
          const value = currentTarget.value;
          if (value === "system" || value === "light" || value === "dark")
            setTheme(value);
        }}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
      <ChevronDown size={13} aria-hidden="true" className="theme-chevron" />
    </label>
  );
}
