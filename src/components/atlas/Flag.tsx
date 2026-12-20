// Bandeira em SVG (public/flags, de flag-icons, licença MIT), proporção 4:3.
// Substitui os emojis de bandeira, que o Windows mostra como duas letras.
interface FlagProps {
  iso2: string;
  /** Texto para leitores de tela. Vazio quando o nome do país já aparece ao lado. */
  label?: string;
  className?: string;
}

export function Flag({ iso2, label = "", className = "" }: FlagProps) {
  return (
    <img
      src={`/flags/${iso2.toLowerCase()}.svg`}
      alt={label}
      aria-hidden={label ? undefined : true}
      loading="lazy"
      decoding="async"
      width={4}
      height={3}
      className={`flag ${className}`.trim()}
    />
  );
}
