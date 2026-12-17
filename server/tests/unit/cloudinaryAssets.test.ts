import { describe, expect, it } from "vitest";
import { assetFromUrl } from "../../utils/cloudinaryAssets.js";

const base = "https://res.cloudinary.com/demo";

describe("assetFromUrl", () => {
  it("finds the public id of an uploaded image", () => {
    expect(assetFromUrl(`${base}/image/upload/v1712345/social-scheduler/abc123.jpg`, "demo")).toEqual({
      publicId: "social-scheduler/abc123",
      resourceType: "image",
    });
  });

  it("keeps the resource type of a video and skips transformations", () => {
    expect(
      assetFromUrl(`${base}/video/upload/q_auto/v1/ai-generations/clip.mp4`, "demo"),
    ).toEqual({ publicId: "ai-generations/clip", resourceType: "video" });
  });

  it("ignores URLs that are not our own uploads", () => {
    expect(assetFromUrl(`${base}/image/upload/v1/other-folder/x.jpg`, "demo")).toBeNull();
    expect(assetFromUrl(`https://res.cloudinary.com/someone/image/upload/v1/social-scheduler/x.jpg`, "demo")).toBeNull();
    expect(assetFromUrl("https://cdn.leonardo.ai/x.jpg", "demo")).toBeNull();
    expect(assetFromUrl("pas une url", "demo")).toBeNull();
    expect(assetFromUrl(undefined, "demo")).toBeNull();
  });
});
