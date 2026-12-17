import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { AuthProvider, useAuth } from "../../src/context/AuthContext";
import api from "../../src/api/axios";

const wrapper = ({ children }: { children: ReactNode }) => (
  <AuthProvider>{children}</AuthProvider>
);
const user = { _id: "u1", name: "Awa", email: "awa@example.com" };

describe("AuthContext", () => {
  it("starts logged out", () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.user).toBeNull();
  });

  it("logs in: keeps the session and sends the token with API calls", () => {
    const { result } = renderHook(() => useAuth(), { wrapper });

    act(() => result.current.login(user, "jwt-1"));

    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.user).toEqual(user);
    expect(localStorage.getItem("token")).toBe("jwt-1");
    expect(api.defaults.headers.common["Authorization"]).toBe("Bearer jwt-1");
  });

  it("restores the session after a page reload", () => {
    localStorage.setItem("token", "jwt-2");
    localStorage.setItem("user", JSON.stringify(user));

    const { result } = renderHook(() => useAuth(), { wrapper });

    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.user).toEqual(user);
  });

  it("ignores a corrupted saved user", () => {
    localStorage.setItem("user", "{not json");
    const { result } = renderHook(() => useAuth(), { wrapper });
    expect(result.current.user).toBeNull();
  });

  it("logs out: forgets the session and stops sending the token", () => {
    const { result } = renderHook(() => useAuth(), { wrapper });
    act(() => result.current.login(user, "jwt-3"));

    act(() => result.current.logout());

    expect(result.current.isAuthenticated).toBe(false);
    expect(localStorage.getItem("token")).toBeNull();
    expect(api.defaults.headers.common["Authorization"]).toBeUndefined();
  });

  it("cannot be used outside its provider", () => {
    expect(() => renderHook(() => useAuth())).toThrow(/AuthProvider/);
  });
});
