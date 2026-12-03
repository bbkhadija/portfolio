import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { profileLogoQuery } from "@/lib/queries";

const DEFAULT_LOGO = "/images/Fichier_2.svg";
const DEFAULT_DARK_LOGO = "/images/Fichier_2-dark.svg";

export function PortfolioLogo({ alt, className }: { alt: string; className: string }) {
  const { data: logoUrl } = useQuery(profileLogoQuery);
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const logoRef = useRef<HTMLSpanElement>(null);
  const customLogo = logoUrl?.trim() || null;
  const activeCustomLogo = customLogo && failedLogo !== customLogo ? customLogo : null;
  const lightSrc = activeCustomLogo ?? DEFAULT_LOGO;
  const darkSrc = activeCustomLogo ?? DEFAULT_DARK_LOGO;
  const handleError = () => {
    if (activeCustomLogo) setFailedLogo(activeCustomLogo);
  };

  useEffect(() => {
    const link = logoRef.current?.closest("a");
    if (!link) return;

    // The global active-link style otherwise draws a frame around the logo.
    const previousBoxShadow = link.style.getPropertyValue("box-shadow");
    const previousPriority = link.style.getPropertyPriority("box-shadow");
    link.style.setProperty("box-shadow", "none");

    return () => {
      if (previousBoxShadow) {
        link.style.setProperty("box-shadow", previousBoxShadow, previousPriority);
      } else {
        link.style.removeProperty("box-shadow");
      }
    };
  }, []);

  return (
    <span
      ref={logoRef}
      className="inline-flex shrink-0 items-center justify-center border-0 bg-transparent p-1.5 shadow-none outline-none ring-0 sm:p-2 md:p-2.5 lg:p-3"
    >
      <img src={lightSrc} alt={alt} onError={handleError} className={`dark:hidden ${className}`} />
      <img
        src={darkSrc}
        alt={alt}
        onError={handleError}
        className={`hidden dark:block ${className}`}
      />
    </span>
  );
}
