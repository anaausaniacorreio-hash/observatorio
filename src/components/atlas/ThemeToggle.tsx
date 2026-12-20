import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export const THEME_STORAGE_KEY = "observatorio-theme";
const THEME_EVENT = "observatorio-theme-change";

// Roda no <head> antes da pintura, para o tema salvo não "piscar" ao carregar.
export const themeInitScript = `try{if(localStorage.getItem("${THEME_STORAGE_KEY}")==="light")document.documentElement.classList.add("light")}catch(e){}`;

export function ThemeToggle({ className = "" }: { className?: string }) {
  const [light, setLight] = useState(false);

  useEffect(() => {
    const sync = () => setLight(document.documentElement.classList.contains("light"));
    sync();
    // Há um botão no menu lateral e outro no cabeçalho móvel: os dois ficam em sincronia.
    window.addEventListener(THEME_EVENT, sync);
    return () => window.removeEventListener(THEME_EVENT, sync);
  }, []);

  function toggle() {
    const next = !document.documentElement.classList.contains("light");
    document.documentElement.classList.toggle("light", next);
    window.dispatchEvent(new Event(THEME_EVENT));
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next ? "light" : "dark");
    } catch {
      // Sem localStorage (modo privado): o tema vale só para esta visita.
    }
  }

  return (
    <button
      type="button"
      className={`theme-toggle ${className}`.trim()}
      onClick={toggle}
      aria-pressed={light}
    >
      {light ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
      <span className="theme-toggle__label">{light ? "Modo escuro" : "Modo claro"}</span>
    </button>
  );
}
