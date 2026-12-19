import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Anchor } from "./anchor";

afterEach(() => {
  cleanup();
});

describe("Anchor", () => {
  it("docks as a full-width bar at the bottom by default", () => {
    render(<Anchor id="c1" title="Spot Check 1:04" onClick={vi.fn()} />);
    const anchor = screen.getByTestId("interlace-anchor");
    expect(anchor).toHaveAttribute("data-dock", "bottom");
    expect(anchor.style.left).toBe("0px");
    expect(anchor.style.right).toBe("0px");
    expect(anchor.className).toContain("interlace-dock--bottom");
  });

  it.each(["left", "right"] as const)(
    "docked %s, it fills that half of the frame",
    (dock) => {
      render(<Anchor id="c1" title="Quiz" dock={dock} />);
      const anchor = screen.getByTestId("interlace-anchor");
      expect(anchor.style.width).toBe("50%");
      expect(anchor.style[dock]).toBe("0px");
      expect(anchor.style.top).toBe("0px");
      expect(anchor.style.bottom).toBe("0px");
    },
  );

  it("opens on a click anywhere on it", () => {
    const onClick = vi.fn();
    const onClose = vi.fn();
    render(<Anchor id="c1" title="Quiz" onClick={onClick} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Quiz — Open" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes from the × at its top-right corner without opening", () => {
    const onClick = vi.fn();
    const onClose = vi.fn();
    render(<Anchor id="c1" title="Quiz" onClick={onClick} onClose={onClose} />);
    const close = screen.getByRole("button", { name: "Close Quiz" });
    expect(close.style.top).toBe("4px");
    expect(close.style.right).toBe("4px");
    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("shows the full title on hover when it is cut off", () => {
    render(<Anchor id="c1" title="A very long interaction title" />);
    expect(screen.getByText("A very long interaction title")).toHaveAttribute(
      "title",
      "A very long interaction title",
    );
  });

  it("takes custom strings", () => {
    render(
      <Anchor
        id="c1"
        title="Quiz"
        strings={{ openLabel: "Ouvrir", closeLabel: "Fermer" }}
      />,
    );
    expect(screen.getByRole("button", { name: "Quiz — Ouvrir" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Fermer Quiz" })).toBeTruthy();
  });

  it("injects the shared stylesheet it relies on", () => {
    document.getElementById("interlace-styles")?.remove();
    render(<Anchor id="c1" title="Quiz" />);
    expect(document.getElementById("interlace-styles")?.textContent).toContain(
      "interlace-dock-in-bottom",
    );
  });

  it("pulses after sliding in, and not while leaving", () => {
    const { rerender } = render(<Anchor id="a" title="T" />);
    expect(screen.getByTestId("interlace-anchor")).toHaveClass(
      "interlace-anchor--pulse",
    );
    rerender(<Anchor id="a" title="T" leaving />);
    expect(screen.getByTestId("interlace-anchor-leaving")).not.toHaveClass(
      "interlace-anchor--pulse",
    );
  });
});
