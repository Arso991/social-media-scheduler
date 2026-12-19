import { describe, expect, it } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import NetworkTabs from "../../src/components/NetworkTabs";

// The panel keeps a typed value of its own, to see what a tab change does to it
const Field = ({ platform }: { platform: string }) => {
  const [value, setValue] = useState("");
  return <input aria-label={`champ ${platform}`} value={value} onChange={(e) => setValue(e.target.value)} />;
};

const Tabs = ({ platforms }: { platforms: string[] }) => (
  <NetworkTabs platforms={platforms} label="Réseaux">
    {(p) => <Field platform={p} />}
  </NetworkTabs>
);

describe("NetworkTabs", () => {
  it("moves between tabs with the arrow keys, Home and End", async () => {
    render(<Tabs platforms={["linkedin", "facebook", "instagram"]} />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);

    tabs[0].focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: /Facebook/ })).toHaveFocus();
    expect(screen.getByRole("tab", { name: /Facebook/ })).toHaveAttribute("aria-selected", "true");
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("tab", { name: /Instagram/ })).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: /LinkedIn/ })).toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}{Home}");
    expect(screen.getByRole("tab", { name: /LinkedIn/ })).toHaveAttribute("aria-selected", "true");
  });

  it("gives each tab's panel its own state", async () => {
    render(<Tabs platforms={["linkedin", "facebook"]} />);
    await userEvent.type(screen.getByLabelText("champ linkedin"), "abc");
    await userEvent.click(screen.getByRole("tab", { name: /Facebook/ }));
    expect(screen.getByLabelText("champ facebook")).toHaveValue("");
  });

  it("falls back to the first tab when the open network is removed, and stays there when it comes back", async () => {
    const { rerender } = render(<Tabs platforms={["linkedin", "facebook"]} />);
    await userEvent.click(screen.getByRole("tab", { name: /Facebook/ }));
    rerender(<Tabs platforms={["linkedin"]} />);
    expect(screen.getByRole("tab", { name: /LinkedIn/ })).toHaveAttribute("aria-selected", "true");
    rerender(<Tabs platforms={["linkedin", "facebook"]} />);
    expect(screen.getByRole("tab", { name: /LinkedIn/ })).toHaveAttribute("aria-selected", "true");
  });

  it("renders nothing without a network", () => {
    const { container } = render(<Tabs platforms={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
