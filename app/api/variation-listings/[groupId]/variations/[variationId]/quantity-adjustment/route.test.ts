import {beforeEach, describe, expect, it, vi} from "vitest";

const mocks = vi.hoisted(() => {
  class MockSidecarApiError extends Error {
    constructor(
      message: string,
      readonly status: number,
      readonly response?: Record<string, unknown>,
    ) { super(message); }
  }
  return {update: vi.fn(), MockSidecarApiError};
});

vi.mock("@/lib/sidecar-api", () => ({
  updateVariationListingQuantityAdjustment: mocks.update,
  SidecarApiError: mocks.MockSidecarApiError,
}));

import {PATCH} from "@/app/api/variation-listings/[groupId]/variations/[variationId]/quantity-adjustment/route";

describe("variation quantity adjustment proxy", () => {
  beforeEach(() => {
    mocks.update.mockReset();
  });

  it("forwards the signed CAS adjustment", async () => {
    mocks.update.mockResolvedValueOnce({groupId: "group/1", desiredRevision: 4});
    const response = await PATCH(
      new Request("http://local", {
        method: "PATCH",
        body: JSON.stringify({expectedDesiredRevision: 3, delta: 1}),
      }),
      {params: Promise.resolve({groupId: "group/1", variationId: "variation/2"})},
    );

    expect(response.status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith("group/1", "variation/2", {expectedDesiredRevision: 3, delta: 1});
  });

  it("preserves Sidecar conflict status", async () => {
    mocks.update.mockRejectedValueOnce(new mocks.MockSidecarApiError("stale", 409));
    const response = await PATCH(
      new Request("http://local", {
        method: "PATCH",
        body: JSON.stringify({expectedDesiredRevision: 3, delta: -1}),
      }),
      {params: Promise.resolve({groupId: "group/1", variationId: "variation/2"})},
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({error: "stale"});
  });

  it("preserves structured Sidecar conflict details", async () => {
    const payload = {
      error: "stale_revision",
      message: "revision no longer current",
      details: [{path: "expectedDesiredRevision", message: "expected 4"}],
    };
    mocks.update.mockRejectedValueOnce(new mocks.MockSidecarApiError("stale", 409, payload));

    const response = await PATCH(
      new Request("http://local", {
        method: "PATCH",
        body: JSON.stringify({expectedDesiredRevision: 3, delta: -1}),
      }),
      {params: Promise.resolve({groupId: "group/1", variationId: "variation/2"})},
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual(payload);
  });

  it.each(["{", "", "null", "[]", "1", '"text"'])
    ("rejects invalid body %j without calling Sidecar", async (body) => {
      const response = await PATCH(
        new Request("http://local", {method: "PATCH", body}),
        {params: Promise.resolve({groupId: "group/1", variationId: "variation/2"})},
      );

      expect(response.status).toBe(400);
      expect((await response.json()).error).toBe("invalid_request");
      expect(mocks.update).not.toHaveBeenCalled();
    });
});
