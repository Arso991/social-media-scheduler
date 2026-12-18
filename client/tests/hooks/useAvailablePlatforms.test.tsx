import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import api from "../../src/api/axios";
import { useAvailablePlatforms } from "../../src/hooks/useAvailablePlatforms";

vi.mock("../../src/api/axios", () => ({
  default: { get: vi.fn(), defaults: { headers: { common: {} } } },
}));

describe("useAvailablePlatforms", () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset().mockResolvedValue({
      data: [
        { _id: "a1", platform: "linkedin", status: "connected" },
        { _id: "a2", platform: "facebook", status: "disconnected" },
      ],
    });
  });

  it("offers only the connected networks, once they are known", async () => {
    const { result } = renderHook(() => useAvailablePlatforms());

    expect(result.current.loaded).toBe(false);
    expect(result.current.platforms).toEqual([]);
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.platforms.map((p) => p.id)).toEqual(["linkedin"]);
    expect(result.current.connected).toEqual(["linkedin"]);
  });

  it("keeps the networks a post already has, so they can be taken off", async () => {
    const { result } = renderHook(() => useAvailablePlatforms(["facebook"]));

    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.platforms.map((p) => p.id)).toEqual(["linkedin", "facebook"]);
  });

  it("offers nothing when the accounts cannot be read", async () => {
    vi.mocked(api.get).mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useAvailablePlatforms());

    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.platforms).toEqual([]);
  });
});
