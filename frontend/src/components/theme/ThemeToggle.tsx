import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
import { SegmentedControl } from "../ui/SegmentedControl";

const OPTIONS = [
  { value: "system", label: "System theme", icon: <Monitor size={14} />, iconOnly: true },
  { value: "light", label: "Light theme", icon: <Sun size={14} />, iconOnly: true },
  { value: "dark", label: "Dark theme", icon: <Moon size={14} />, iconOnly: true },
] as const;

export function ThemeToggle() {
  const { preference, setPreference } = useTheme();
  return <SegmentedControl label="Theme" options={OPTIONS} value={preference} onChange={setPreference} />;
}
