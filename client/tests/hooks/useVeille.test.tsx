import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useVeille } from "../../src/hooks/useVeille";
import api from "../../src/api/axios";

vi.mock("../../src/api/axios", () => ({
  default: { get: vi.fn(), defaults: { headers: { common: {} } } },
}));

const READY = {
  status: "ready", week: "2026-12-14T00:00:00.000Z", webMissing: false, summary: "S",
  tips: ["t"], webItems: [], ideas: ["a", "b", "c"], style: "", sources: [],
};

describe("useVeille", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("asks again every 3 seconds while the veille is being prepared, then stops", async () => {
    vi.mocked(api.get)
      .mockReset()
      .mockResolvedValueOnce({ data: { status: "pending", latest: null } })
      .mockResolvedValueOnce({ data: { status: "pending", latest: null } })
      .mockResolvedValue({ data: READY });

    const { result } = renderHook(() => useVeille());
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current.status).toBe("pending");

    await act(() => vi.advanceTimersByTimeAsync(3000));
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(result.current.status).toBe("ready");
    expect(result.current.veille?.summary).toBe("S");

    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(api.get).toHaveBeenCalledTimes(3);
    expect(api.get).toHaveBeenCalledWith("/api/veille");
  });

  it("asks again after a network error", async () => {
    vi.mocked(api.get)
      .mockReset()
      .mockResolvedValueOnce({ data: { status: "pending", latest: null } })
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue({ data: READY });

    const { result } = renderHook(() => useVeille());
    await act(() => vi.advanceTimersByTimeAsync(0));
    await act(() => vi.advanceTimersByTimeAsync(3000));
    await act(() => vi.advanceTimersByTimeAsync(3000));

    expect(result.current.status).toBe("ready");
  });

  it("shows last week's veille while this week's is prepared", async () => {
    vi.mocked(api.get).mockReset().mockResolvedValue({ data: { status: "pending", latest: READY } });

    const { result, unmount } = renderHook(() => useVeille());
    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(result.current).toMatchObject({ status: "pending", veille: { summary: "S" } });
    unmount();
  });
});
