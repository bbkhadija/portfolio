import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { profileLogoQuery } from "@/lib/queries";

const DEFAULT_LOGO = "/images/Fichier_2.svg";

export function PortfolioLogo({ alt, className }: { alt: string; className: string }) {
  const { data: logoUrl } = useQuery(profileLogoQuery);
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const customLogo = logoUrl?.trim() || null;
  const src = customLogo && failedLogo !== customLogo ? customLogo : DEFAULT_LOGO;

  return (
    <img
      src={src}
      alt={alt}
      onError={() => {
        if (customLogo && src === customLogo) setFailedLogo(customLogo);
      }}
      className={className}
    />
  );
}
