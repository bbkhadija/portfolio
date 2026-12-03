import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

type HeroPortraitCarouselProps = {
  images: string[];
  alt: string;
  carouselLabel: string;
  previousLabel: string;
  nextLabel: string;
  slideLabel: (slide: number) => string;
  onImageError: (src: string) => void;
};

export function HeroPortraitCarousel({
  images,
  alt,
  carouselLabel,
  previousLabel,
  nextLabel,
  slideLabel,
  onImageError,
}: HeroPortraitCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setPrefersReducedMotion(preference.matches);

    updatePreference();
    preference.addEventListener("change", updatePreference);
    return () => preference.removeEventListener("change", updatePreference);
  }, []);

  useEffect(() => {
    if (images.length < 2 || prefersReducedMotion) return;

    const timer = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % images.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [images.length, prefersReducedMotion]);

  useEffect(() => {
    setActiveIndex((index) => (images.length ? Math.min(index, images.length - 1) : 0));
  }, [images.length]);

  const moveTo = (index: number) => {
    setActiveIndex((index + images.length) % images.length);
  };

  return (
    <div
      className="absolute inset-0"
      role="region"
      aria-roledescription="carousel"
      aria-label={carouselLabel}
      aria-live="off"
    >
      {images.map((src, index) => (
        <img
          key={src}
          src={src}
          alt={index === activeIndex ? alt : ""}
          aria-hidden={index !== activeIndex}
          fetchPriority={index === 0 ? "high" : "auto"}
          onError={() => onImageError(src)}
          className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700 ease-in-out motion-reduce:transition-none ${
            index === activeIndex ? "opacity-100" : "opacity-0"
          }`}
        />
      ))}
      {images.length > 1 && (
        <div className="absolute inset-x-0 bottom-3 z-10 mx-auto flex w-fit items-center gap-1 rounded-full border border-border/60 bg-background/80 px-2 py-1 shadow-sm backdrop-blur-sm">
          <button
            type="button"
            aria-label={previousLabel}
            onClick={() => moveTo(activeIndex - 1)}
            className="grid h-8 w-8 place-items-center rounded-full text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          {images.map((src, index) => (
            <button
              key={src}
              type="button"
              aria-label={slideLabel(index + 1)}
              aria-current={index === activeIndex ? "true" : undefined}
              onClick={() => setActiveIndex(index)}
              className="grid h-8 min-w-8 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span
                className={`block h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none ${
                  index === activeIndex ? "w-5 bg-accent" : "w-1.5 bg-foreground/50"
                }`}
              />
            </button>
          ))}
          <button
            type="button"
            aria-label={nextLabel}
            onClick={() => moveTo(activeIndex + 1)}
            className="grid h-8 w-8 place-items-center rounded-full text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
