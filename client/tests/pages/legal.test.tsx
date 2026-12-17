import { describe, expect, it } from "vitest";
import { Route } from "react-router-dom";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PrivacyPolicy from "../../src/pages/legal/PrivacyPolicy";
import TermsOfService from "../../src/pages/legal/TermsOfService";
import DataDeletion from "../../src/pages/legal/DataDeletion";
import { LEGAL_ROUTES } from "../../src/config/brand";
import { renderAt } from "../render";

const routes = (
  <>
    <Route path={LEGAL_ROUTES.privacy} element={<PrivacyPolicy />} />
    <Route path={LEGAL_ROUTES.terms} element={<TermsOfService />} />
    <Route path={LEGAL_ROUTES.dataDeletion} element={<DataDeletion />} />
  </>
);

describe("legal pages", () => {
  it.each([
    [LEGAL_ROUTES.privacy, "Politique de confidentialité"],
    [LEGAL_ROUTES.terms, "Conditions d'utilisation"],
    [LEGAL_ROUTES.dataDeletion, "Suppression des données"],
  ])("%s shows its title, the product name and an update date", (url, title) => {
    renderAt(url, routes);
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getAllByText(/Calenpost/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Dernière mise à jour/)).toBeInTheDocument();
  });

  it("the privacy policy names every service that receives user data", () => {
    renderAt(LEGAL_ROUTES.privacy, routes);
    const thirdParties = screen.getByRole("heading", { name: "Services tiers" })
      .parentElement!;
    for (const name of ["LinkedIn", "Meta", "Zernio", "Gemini", "Groq", "OpenRouter", "Cloudflare", "Pixabay", "Cloudinary", "MongoDB"]) {
      expect(within(thirdParties).getAllByText(new RegExp(name)).length).toBeGreaterThan(0);
    }
  });

  it("the data deletion page explains how to delete everything", () => {
    renderAt(LEGAL_ROUTES.dataDeletion, routes);
    expect(
      screen.getByRole("heading", { name: "Supprimer votre compte et toutes vos données" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/page Paramètres/)).toBeInTheDocument();
    expect(screen.getByText(/30 jours/)).toBeInTheDocument();
  });

  it("the footer links to the three legal pages", async () => {
    renderAt(LEGAL_ROUTES.terms, routes);
    const footer = screen.getByRole("contentinfo");

    await userEvent.click(within(footer).getByRole("link", { name: "Suppression des données" }));

    expect(screen.getByRole("heading", { level: 1, name: "Suppression des données" })).toBeInTheDocument();
    expect(within(footer).getAllByRole("link", { name: "Confidentialité" })[0]).toHaveAttribute(
      "href",
      LEGAL_ROUTES.privacy,
    );
  });
});
