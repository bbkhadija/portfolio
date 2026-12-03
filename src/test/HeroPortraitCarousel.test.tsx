import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HeroPortraitCarousel } from "@/components/site/HeroPortraitCarousel";

const labels = {
  alt: "Portrait professionnel de Kadidiatou Souaré",
  carouselLabel: "Carrousel de portraits",
  previousLabel: "Portrait précédent",
  nextLabel: "Portrait suivant",
  slideLabel: (slide: number) => `Afficher le portrait ${slide}`,
  onImageError: vi.fn(),
};

describe("Hero portrait carousel", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("shows a single photo without carousel controls when there is no second photo", () => {
    render(<HeroPortraitCarousel images={["/first.jpg"]} {...labels} />);

    expect(screen.getByRole("img", { name: labels.alt })).toHaveAttribute("src", "/first.jpg");
    expect(screen.queryByRole("button", { name: labels.previousLabel })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: labels.nextLabel })).not.toBeInTheDocument();
  });

  it("advances every five seconds and supports manual navigation between two photos", () => {
    vi.useFakeTimers();
    render(<HeroPortraitCarousel images={["/first.jpg", "/second.jpg"]} {...labels} />);

    expect(screen.getByRole("img", { name: labels.alt })).toHaveAttribute("src", "/first.jpg");

    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByRole("img", { name: labels.alt })).toHaveAttribute("src", "/second.jpg");

    fireEvent.click(screen.getByRole("button", { name: labels.nextLabel }));
    expect(screen.getByRole("img", { name: labels.alt })).toHaveAttribute("src", "/first.jpg");

    fireEvent.click(screen.getByRole("button", { name: labels.previousLabel }));
    expect(screen.getByRole("img", { name: labels.alt })).toHaveAttribute("src", "/second.jpg");
  });

  it("does not advance automatically when reduced motion is preferred", () => {
    vi.useFakeTimers();
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    vi.spyOn(window, "matchMedia").mockReturnValue({ ...preference, matches: true });

    render(<HeroPortraitCarousel images={["/first.jpg", "/second.jpg"]} {...labels} />);
    act(() => vi.advanceTimersByTime(10_000));

    expect(screen.getByRole("img", { name: labels.alt })).toHaveAttribute("src", "/first.jpg");
  });
});
