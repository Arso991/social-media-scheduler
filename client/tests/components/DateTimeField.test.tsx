import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import DateTimeField from "../../src/components/DateTimeField";

const Harness = ({ initial, onChange, allowPast }: { initial: [string, string]; onChange: (d: string, t: string) => void; allowPast?: boolean }) => {
  const [[date, time], setValue] = useState(initial);
  return (
    <DateTimeField
      idPrefix="test"
      label="Quand publier ?"
      date={date}
      time={time}
      allowPast={allowPast}
      onChange={(d, t) => {
        setValue([d, t]);
        onChange(d, t);
      }}
    />
  );
};

describe("DateTimeField", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 18, 15, 0)); // vendredi 18 décembre, 15 h
  });
  afterEach(() => vi.useRealTimers());

  it("picks tomorrow in one click, keeping the time", () => {
    const onChange = vi.fn();
    render(<Harness initial={["", "18:00"]} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: "Demain" }));

    expect(onChange).toHaveBeenLastCalledWith("2026-12-19", "18:00");
    expect(screen.getByRole("button", { name: "Demain" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("sam. 19 déc.")).toBeInTheDocument();
    expect(screen.getByText("Demain soir")).toBeInTheDocument();
  });

  it("greys out the hours already past today", () => {
    render(<Harness initial={["2026-12-18", ""]} onChange={() => {}} />);

    expect(screen.getByRole("button", { name: "09:00" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "18:00" })).toBeEnabled();
  });

  it("still takes any value typed in the real fields", () => {
    const onChange = vi.fn();
    render(<Harness initial={["2026-12-18", "18:00"]} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-24" } });
    fireEvent.change(screen.getByLabelText("Heure"), { target: { value: "07:45" } });

    expect(onChange).toHaveBeenLastCalledWith("2026-12-24", "07:45");
    expect(screen.getByText("07:45")).toBeInTheDocument();
  });

  it("says, without blocking, when the date is past", () => {
    render(<Harness initial={["2026-12-18", "09:00"]} onChange={() => {}} allowPast />);

    expect(screen.getByText("Cette date est passée")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "09:00" })).toBeEnabled();
  });

  it("lets screen readers read the real fields only, and announces changes", () => {
    const { container } = render(<Harness initial={["", ""]} onChange={() => {}} />);

    // The live region exists before its first message, so that one is announced too
    expect(container.querySelector('[aria-live="polite"]')).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Demain" }));
    expect(screen.getByText("sam. 19 déc.").closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("invites a choice while empty", () => {
    render(<Harness initial={["", ""]} onChange={() => {}} />);

    expect(screen.getByText("Choisir une date")).toBeInTheDocument();
    expect(screen.getByText("Choisir l'heure")).toBeInTheDocument();
  });
});
