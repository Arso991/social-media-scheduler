import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { AuthProvider, useAuth } from "../../src/context/AuthContext";
import { useClearDrafts, useDraft } from "../../src/hooks/useDraft";
import { logIn } from "../render";

const wrapper = ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>;

describe("useDraft", () => {
  it("keeps what was typed through a reload, until it is cleared", () => {
    logIn();
    const first = renderHook(() => useDraft("composer.prompt", ""), { wrapper });
    act(() => first.result.current[1]("Mon idée"));
    first.unmount();

    const again = renderHook(() => useDraft("composer.prompt", ""), { wrapper });
    expect(again.result.current[0]).toBe("Mon idée");

    act(() => again.result.current[2]());
    expect(again.result.current[0]).toBe("");
    const after = renderHook(() => useDraft("composer.prompt", ""), { wrapper });
    expect(after.result.current[0]).toBe("");
  });

  it("follows its key: each key keeps its own draft", () => {
    logIn();
    const hook = renderHook(({ id }) => useDraft(`composer.schedule.${id}`, "vide"), {
      wrapper,
      initialProps: { id: "g1" },
    });
    act(() => hook.result.current[1]("dates de g1"));

    hook.rerender({ id: "g2" });
    expect(hook.result.current[0]).toBe("vide");
    act(() => hook.result.current[1]("dates de g2"));

    hook.rerender({ id: "g1" });
    expect(hook.result.current[0]).toBe("dates de g1");
    hook.unmount();

    const again = renderHook(() => useDraft("composer.schedule.g2", "vide"), { wrapper });
    expect(again.result.current[0]).toBe("dates de g2");
  });

  it("keeps one user's drafts away from another's", () => {
    logIn({ _id: "u1" });
    const awa = renderHook(() => useDraft("composer.prompt", ""), { wrapper });
    act(() => awa.result.current[1]("Brouillon d'Awa"));
    awa.unmount();

    logIn({ _id: "u2" });
    const other = renderHook(() => useDraft("composer.prompt", ""), { wrapper });
    expect(other.result.current[0]).toBe("");
  });

  it("forgets every draft on sign-out", () => {
    logIn();
    const hook = renderHook(() => ({ draft: useDraft("composer.prompt", ""), auth: useAuth() }), { wrapper });
    act(() => hook.result.current.draft[1]("Secret"));
    act(() => hook.result.current.auth.logout());
    hook.unmount();

    logIn();
    const again = renderHook(() => useDraft("composer.prompt", ""), { wrapper });
    expect(again.result.current[0]).toBe("");
  });

  it("keeps objects too, and starts from the initial value when the stored one is unreadable", () => {
    logIn();
    localStorage.setItem("calenpost:draft:u1:scheduler.image", "{oops");
    const hook = renderHook(() => useDraft<{ mediaUrl: string } | null>("scheduler.image", null), { wrapper });
    expect(hook.result.current[0]).toBeNull();
    act(() => hook.result.current[1]({ mediaUrl: "https://x/a.jpg" }));
    hook.unmount();

    const again = renderHook(() => useDraft<{ mediaUrl: string } | null>("scheduler.image", null), { wrapper });
    expect(again.result.current[0]).toEqual({ mediaUrl: "https://x/a.jpg" });
  });
});

describe("useDraft with objects", () => {
  it("stores nothing while the value equals the initial one, even as a new object", () => {
    logIn();
    const hook = renderHook(() => useDraft("settings.business", { sector: "food" }), { wrapper });
    act(() => hook.result.current[1]({ sector: "food" }));
    expect(localStorage.getItem("calenpost:draft:u1:settings.business")).toBeNull();
  });

  it("says when a draft was given back", () => {
    logIn();
    const first = renderHook(() => useDraft("post.p1.content", "Texte"), { wrapper });
    expect(first.result.current[3]).toBe(false);
    act(() => first.result.current[1]("Texte modifié"));
    first.unmount();

    const again = renderHook(() => useDraft("post.p1.content", "Texte"), { wrapper });
    expect(again.result.current[3]).toBe(true);
  });
});

describe("clearDraftsOf", () => {
  it("forgets the drafts of one form only", () => {
    logIn();
    localStorage.setItem("calenpost:draft:u1:post.p1.content", '"a"');
    localStorage.setItem("calenpost:draft:u1:post.p1.time", '"10:00"');
    localStorage.setItem("calenpost:draft:u1:post.p2.content", '"b"');
    const hook = renderHook(() => useClearDrafts(), { wrapper });

    act(() => hook.result.current("post.p1."));

    expect(localStorage.getItem("calenpost:draft:u1:post.p1.content")).toBeNull();
    expect(localStorage.getItem("calenpost:draft:u1:post.p1.time")).toBeNull();
    expect(localStorage.getItem("calenpost:draft:u1:post.p2.content")).toBe('"b"');
  });
});
