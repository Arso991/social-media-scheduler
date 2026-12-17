import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "react-router-dom";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Login from "../../src/pages/Login";
import api from "../../src/api/axios";
import { renderAt } from "../render";

vi.mock("../../src/api/axios", () => ({
  default: { post: vi.fn(), defaults: { headers: { common: {} } } },
}));

const user = { _id: "u1", name: "Awa", email: "awa@example.com" };
const routes = (
  <>
    <Route path="/login" element={<Login />} />
    <Route path="/dashboard" element={<p>Dashboard</p>} />
    <Route path="/" element={<p>Home</p>} />
  </>
);

describe("Login page", () => {
  beforeEach(() => {
    vi.mocked(api.post).mockReset().mockResolvedValue({ data: { data: user, token: "jwt" } });
  });

  it("keeps the user returned by the API, not the whole response", async () => {
    renderAt("/login", routes);

    await userEvent.type(screen.getByLabelText("E-mail"), "awa@example.com");
    await userEvent.type(screen.getByLabelText("Mot de passe"), "secret123");
    await userEvent.click(screen.getByRole("button", { name: /se connecter/i }));

    await waitFor(() => expect(screen.getByText("Dashboard")).toBeInTheDocument());
    expect(api.post).toHaveBeenCalledWith("/api/auth/login", {
      name: "",
      email: "awa@example.com",
      password: "secret123",
    });
    expect(JSON.parse(localStorage.getItem("user")!)).toEqual(user);
    expect(localStorage.getItem("token")).toBe("jwt");
  });

  it("shows the sign-up form with links to the legal pages", async () => {
    renderAt("/login", routes);

    await userEvent.click(screen.getByRole("button", { name: "Créez-en un gratuitement" }));

    expect(screen.getByLabelText("Nom")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "conditions d'utilisation" })).toHaveAttribute(
      "href",
      "/conditions",
    );
    expect(screen.getByRole("link", { name: "politique de confidentialité" })).toHaveAttribute(
      "href",
      "/confidentialite",
    );
  });

  it("toggles the password visibility", async () => {
    renderAt("/login", routes);
    const input = screen.getByLabelText("Mot de passe");
    expect(input).toHaveAttribute("type", "password");

    await userEvent.click(screen.getByRole("button", { name: "Afficher le mot de passe" }));
    expect(input).toHaveAttribute("type", "text");

    await userEvent.click(screen.getByRole("button", { name: "Masquer le mot de passe" }));
    expect(input).toHaveAttribute("type", "password");
  });
});
