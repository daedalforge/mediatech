import { useTheme } from "../theme-context.js";

interface ThemeHeaderArtProps {
  readonly variant?: "background" | "vignette";
  readonly className?: string;
}

/** Illustration du thème actif, en fond du header mobile ou en vignette desktop. */
export function ThemeHeaderArt({
  variant = "background",
  className,
}: ThemeHeaderArtProps) {
  const { theme } = useTheme();
  return (
    <img
      className={`theme-header-art theme-header-art--${variant}${className ? ` ${className}` : ""}`}
      src={theme.headerArt}
      alt={theme.headerArtLabel}
      decoding="async"
    />
  );
}
