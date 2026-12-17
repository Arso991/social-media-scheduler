import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { MemoryRouter, Routes } from "react-router-dom";
import { AuthProvider } from "../src/context/AuthContext";
import { ConfirmProvider } from "../src/context/ConfirmContext";

// Renders a page inside the app's providers, at the given URL. Some pages
// read window.location directly, so the browser URL is set too.
export const renderAt = (url: string, routes: ReactElement) => {
  window.history.pushState({}, "", url);
  return render(
    <MemoryRouter initialEntries={[url]}>
      <AuthProvider>
        <ConfirmProvider>
          <Routes>{routes}</Routes>
        </ConfirmProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
};

// Signed in as Awa; `overrides` changes the stored user (e.g. onboardingDone: false)
export const logIn = (overrides: Record<string, unknown> = {}) => {
  localStorage.setItem("token", "test-token");
  localStorage.setItem(
    "user",
    JSON.stringify({ _id: "u1", name: "Awa", email: "awa@example.com", ...overrides }),
  );
};
