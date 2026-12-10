import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Anchor } from "./anchor";
import { COLORS } from "../tokens";

afterEach(() => {
  cleanup();
});

describe("Anchor", () => {
  it("renders with title and placement", () => {
    const placement = { x: 50, y: 50, width: 20, height: 10 };
    render(
      <Anchor
        id="test-content"
        title="Click Here"
        placement={placement}
        onClick={vi.fn()}
      />,
    );

    const button = screen.getByRole("button", { name: "Click Here" });
    expect(button).toBeInTheDocument();
  });

  it("calls onClick handler when clicked", () => {
    const onClick = vi.fn();
    const placement = { x: 50, y: 50, width: 20, height: 10 };

    render(
      <Anchor
        id="test-content"
        title="Click"
        placement={placement}
        onClick={onClick}
      />,
    );

    const button = screen.getByRole("button", { name: "Click" });
    fireEvent.click(button);

    expect(onClick).toHaveBeenCalled();
  });

  it("applies opened styling when isOpened is true", () => {
    const placement = { x: 50, y: 50, width: 20, height: 10 };

    const { rerender } = render(
      <Anchor
        id="test-content"
        title="Click"
        placement={placement}
        isOpened={false}
      />,
    );

    let button = screen.getByRole("button");
    // Closed: accent fill with a white border (visible on any frame).
    expect(button.style.backgroundColor).toBe(COLORS.accent);
    expect(button.style.border).toBe("2px solid rgb(255, 255, 255)");
    expect(button).toHaveClass("interlace-anchor--pulse");

    rerender(
      <Anchor
        id="test-content"
        title="Click"
        placement={placement}
        isOpened={true}
      />,
    );

    button = screen.getByRole("button");
    // Opened: inverted to a white fill with accent text.
    expect(button.style.backgroundColor).toBe(COLORS.surface);
    expect(button.style.color).toBe(COLORS.accent);
  });

  it("ensures minimum 44px touch target", () => {
    const placement = { x: 50, y: 50, width: 5, height: 5 };

    render(
      <Anchor
        id="test-content"
        title="Small"
        placement={placement}
        onClick={vi.fn()}
      />,
    );

    const button = screen.getByRole("button", { name: "Small" });

    expect(button).toHaveStyle("minHeight: 44px");
  });

  it("ignores the stored size: width is fixed between a min and a max", () => {
    render(
      <Anchor
        id="sized"
        title="Sized"
        placement={{ x: 10, y: 20, width: 80, height: 60 }}
      />,
    );
    const style =
      screen.getByRole("button", { name: "Sized" }).getAttribute("style") ?? "";
    expect(style).not.toContain("80%");
    expect(style).not.toContain("60%");
    expect(style).toContain("clamp(120px, 22%, 240px)");
  });

  it("clamps long titles to three lines", () => {
    render(
      <Anchor
        id="long"
        title="A long title"
        placement={{ x: 0, y: 50, width: 1, height: 1 }}
      />,
    );
    const text = screen.getByText("A long title");
    expect(text).toHaveClass("interlace-anchor-text");
  });

  it("injects the shared styles on its own (hosts may compose their own player)", () => {
    document.getElementById("interlace-styles")?.remove();
    render(
      <Anchor
        id="c"
        title="Click"
        placement={{ x: 10, y: 10, width: 20, height: 20 }}
      />,
    );
    expect(document.getElementById("interlace-styles")?.textContent).toContain(
      "interlace-anchor-pulse",
    );
  });
});
