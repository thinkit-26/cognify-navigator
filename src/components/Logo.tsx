import logoMark from "@/assets/cognify-logo.png";

/** Cognify logo, from a local file (the old remote asset 404s). */
export function LogoFull({ className = "", white = false }: { className?: string; white?: boolean }) {
  return (
    <div className={`inline-flex items-center justify-center ${className}`}>
      <img
        src={logoMark}
        alt="Cognify"
        className={`${white ? "brightness-0 invert" : ""} h-[90%] w-auto object-contain`}
      />
    </div>
  );
}
