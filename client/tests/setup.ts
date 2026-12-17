import "@testing-library/jest-dom/vitest";
import "../src/i18n";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
  localStorage.clear();
});
