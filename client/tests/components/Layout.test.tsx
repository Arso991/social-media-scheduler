import { describe, expect, it } from "vitest";
import { Route } from "react-router-dom";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Layout from "../../src/components/Layout";
import { logIn, renderAt } from "../render";

const routes = (
  <>
    <Route path="/login" element={<p>Login page</p>} />
    <Route element={<Layout />}>
      <Route path="/dashboard" element={<p>Dashboard content</p>} />
    </Route>
  </>
);

describe("Layout", () => {
  it("sends a logged-out visitor to the login page", () => {
    renderAt("/dashboard", routes);
    expect(screen.getByText("Login page")).toBeInTheDocument();
    expect(screen.queryByText("Dashboard content")).not.toBeInTheDocument();
  });

  it("shows the page to a logged-in user", () => {
    logIn();
    renderAt("/dashboard", routes);
    expect(screen.getByText("Dashboard content")).toBeInTheDocument();
  });

  it("opens the menu from the mobile menu button", async () => {
    logIn();
    renderAt("/dashboard", routes);
    const menu = screen.getByRole("navigation").parentElement!;
    expect(menu).toHaveClass("-translate-x-full");

    await userEvent.click(screen.getByRole("button", { name: /ouvrir le menu/i }));

    expect(menu).toHaveClass("translate-x-0");
  });

  it("asks before signing out, and stays signed in on cancel", async () => {
    logIn();
    renderAt("/dashboard", routes);

    await userEvent.click(screen.getByRole("button", { name: "Se déconnecter" }));
    const dialog = screen.getByRole("alertdialog", { name: "Se déconnecter de Calenpost ?" });
    expect(within(dialog).getByRole("button", { name: "Annuler" })).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByText("Dashboard content")).toBeInTheDocument();
    expect(localStorage.getItem("token")).toBe("test-token");

    await userEvent.click(screen.getByRole("button", { name: "Se déconnecter" }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Se déconnecter" }),
    );
    expect(await screen.findByText("Login page")).toBeInTheDocument();
    expect(localStorage.getItem("token")).toBeNull();
  });
});
