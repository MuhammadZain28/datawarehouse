import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Theme = "light" | "dark" | "system";

interface ThemeContextType {
  theme: Theme;
  resolvedTheme: "light" | "dark";
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [theme, setTheme] = useState<Theme>("light");
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const stored = localStorage.getItem("dwbi_theme") as Theme | null;
    const initialTheme = stored || "light";
    setTheme(initialTheme);
    applyTheme(initialTheme);
  }, []);

  const applyTheme = (next: Theme) => {
    const root = document.documentElement;
    let resolved: "light" | "dark";

    if (next === "system") {
      resolved = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      const media = window.matchMedia("(prefers-color-scheme: dark)");
      const handler = () => {
        resolved = media.matches ? "dark" : "light";
        root.classList.toggle("dark", resolved === "dark");
        setResolvedTheme(resolved);
      };
      media.addEventListener("change", handler);
      return () => media.removeEventListener("change", handler);
    } else {
      resolved = next;
    }

    root.classList.toggle("dark", resolved === "dark");
    setResolvedTheme(resolved);
  };

  useEffect(() => {
    applyTheme(theme);
    localStorage.setItem("dwbi_theme", theme);
  }, [theme]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        resolvedTheme,
        toggleTheme: () => setTheme((t) => (t === "light" ? "dark" : "light")),
        setTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
};
