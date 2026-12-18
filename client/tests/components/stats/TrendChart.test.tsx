import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import TrendChart from "../../../src/components/stats/TrendChart";
import type { Bucket } from "../../../src/utils/stats";

const day = (d: number, fb: number, ig: number): Bucket => ({
  start: new Date(2026, 11, d),
  facebook: { engagement: fb, views: fb * 10 },
  instagram: { engagement: ig, views: ig * 10 },
});

describe("TrendChart", () => {
  it("sums up the chart for screen readers and lists every period in a table", () => {
    render(<TrendChart data={[day(17, 3, 4), day(18, 5, 0)]} metric="engagement" period="day" />);

    expect(screen.getByRole("img", { name: "Engagement par jour : 12 au total" })).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByText("17 déc.")).toBeInTheDocument();
  });

  it("names both networks in a legend", () => {
    render(<TrendChart data={[day(17, 3, 4)]} metric="views" period="week" />);

    expect(screen.getByRole("img", { name: "Vues par semaine : 70 au total" })).toBeInTheDocument();
    expect(screen.getAllByText("Facebook").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Instagram").length).toBeGreaterThan(0);
  });

  it("says so when there is nothing to show", () => {
    render(<TrendChart data={[day(17, 0, 0)]} metric="engagement" period="day" />);

    expect(screen.getByText("Pas encore de chiffres sur cette période")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});
