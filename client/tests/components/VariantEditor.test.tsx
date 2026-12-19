import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import VariantEditor from "../../src/components/VariantEditor";

type Value = { content: string; variants: Record<string, string> };

// Holds the value like a page would, and reports every change
const Harness = ({ platforms, initial, onChange }: { platforms: string[]; initial: Value; onChange: (v: Value) => void }) => {
  const [value, setValue] = useState(initial);
  return (
    <VariantEditor
      platforms={platforms}
      content={value.content}
      variants={value.variants}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
};

describe("VariantEditor", () => {
  it("shows one tab per network and edits that network's version", async () => {
    const onChange = vi.fn();
    render(<Harness platforms={["linkedin", "twitter"]} initial={{ content: "L", variants: { linkedin: "L", twitter: "T" } }} onChange={onChange} />);

    expect(screen.getByRole("tab", { name: /LinkedIn/ })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(screen.getByRole("tab", { name: /Twitter \/ X/ }));
    const box = screen.getByRole("textbox");
    expect(box).toHaveValue("T");
    await userEvent.type(box, "!");

    expect(onChange).toHaveBeenLastCalledWith({ content: "L", variants: { linkedin: "L", twitter: "T!" } });
  });

  it("keeps what was typed in a tab when going to another and back", async () => {
    render(<Harness platforms={["linkedin", "twitter"]} initial={{ content: "L", variants: { linkedin: "L", twitter: "T" } }} onChange={() => {}} />);

    await userEvent.type(screen.getByRole("textbox"), " modifié");
    await userEvent.click(screen.getByRole("tab", { name: /Twitter \/ X/ }));
    await userEvent.click(screen.getByRole("tab", { name: /LinkedIn/ }));

    expect(screen.getByRole("textbox")).toHaveValue("L modifié");
  });

  it("starts a network without a version from the main text", () => {
    render(<Harness platforms={["facebook"]} initial={{ content: "Principal", variants: {} }} onChange={() => {}} />);

    expect(screen.getByRole("textbox")).toHaveValue("Principal");
  });

  it("only warns past a network's limit, without blocking", () => {
    render(<Harness platforms={["twitter"]} initial={{ content: "x", variants: { twitter: "a".repeat(281) } }} onChange={() => {}} />);

    expect(screen.getByText("281 / 280")).toBeInTheDocument();
    expect(screen.getByText("Au-delà de 280 caractères, Twitter / X risque de refuser le post")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toBeEnabled();
    expect(screen.getByRole("textbox")).not.toBeRequired();
  });

  it("counts without a limit for Facebook", () => {
    render(<Harness platforms={["facebook"]} initial={{ content: "Bonjour", variants: {} }} onChange={() => {}} />);

    expect(screen.getByText("7 caractères")).toBeInTheDocument();
  });

  it("edits the main text when no network is chosen", async () => {
    const onChange = vi.fn();
    render(<Harness platforms={[]} initial={{ content: "A", variants: {} }} onChange={onChange} />);

    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox", { name: "Contenu" }), "B");

    expect(onChange).toHaveBeenLastCalledWith({ content: "AB", variants: {} });
  });
});

describe("VariantEditor, with what goes with each network", () => {
  it("shows the extra part of the open tab, and marks the flagged tabs", async () => {
    render(
      <VariantEditor
        platforms={["linkedin", "facebook"]}
        content="Texte"
        variants={{}}
        onChange={() => {}}
        extra={(p) => <p>Réglages {p}</p>}
        flagged={(p) => p === "facebook"}
      />,
    );

    expect(screen.getByText("Réglages linkedin")).toBeInTheDocument();
    expect(screen.queryByText("Réglages facebook")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Facebook/ })).toHaveAccessibleName("Facebook (date à choisir)");

    await userEvent.click(screen.getByRole("tab", { name: /Facebook/ }));
    expect(screen.getByText("Réglages facebook")).toBeInTheDocument();
  });
});
