import {beforeEach, describe, expect, it, vi} from "vitest";

const mocks = vi.hoisted(() => {
  class MockSidecarApiError extends Error {
    constructor(
      message: string,
      readonly status: number,
      readonly response?: Record<string, unknown>,
    ) {
      super(message);
    }
  }

  return {update: vi.fn(), MockSidecarApiError};
});

vi.mock("@/lib/sidecar-api", () => ({
  updateVariationListingRepresentativeCopy: mocks.update,
  SidecarApiError: mocks.MockSidecarApiError,
}));

import {PATCH} from "@/app/api/variation-listings/[groupId]/variations/[variationId]/representative-copy/route";

const context = {params: Promise.resolve({groupId: "group/1", variationId: "variation/2"})};
const request = (body: string) =>
  new Request("http://local", {method: "PATCH", body});

describe("variation representative-copy proxy", () => {
  beforeEach(() => {
    mocks.update.mockReset();
  });

  it("forwards a valid copy payload with exact identities", async () => {
    const input = {expectedDesiredRevision: 3, copyId: "copy/9"};
    mocks.update.mockResolvedValueOnce({groupId: "group/1", desiredRevision: 4});

    const response = await PATCH(request(JSON.stringify(input)), context);

    expect(response.status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith("group/1", "variation/2", input);
  });

  it("preserves structured Sidecar errors and status", async () => {
    const payload = {
      error: "invalid_request",
      message: "source variation is not eligible",
      details: [{path: "sourceVariationId", message: "must be sellable"}],
    };
    mocks.update.mockRejectedValueOnce(new mocks.MockSidecarApiError("invalid copy", 400, payload));

    const response = await PATCH(
      request(JSON.stringify({expectedDesiredRevision: 3, copyId: "copy/9"})),
      context,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(payload);
  });

  it("keeps the message-only Sidecar fallback", async () => {
    mocks.update.mockRejectedValueOnce(new mocks.MockSidecarApiError("stale revision", 409));

    const response = await PATCH(request(JSON.stringify({expectedDesiredRevision: 3})), context);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({error: "stale revision"});
  });

  it.each(["{", "", "null", "[]", "1", '"text"'])
    ("rejects invalid body %j without calling Sidecar", async (body) => {
      const response = await PATCH(request(body), context);

      expect(response.status).toBe(400);
      expect((await response.json()).error).toBe("invalid_request");
      expect(mocks.update).not.toHaveBeenCalled();
    });
});
