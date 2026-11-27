import {beforeEach, describe, expect, it, vi} from "vitest";

const mocks = vi.hoisted(() => {
  class MockSidecarApiError extends Error {
    constructor(message: string, readonly status: number, readonly response?: Record<string, unknown>) {
      super(message);
    }
  }
  return {discard: vi.fn(), MockSidecarApiError};
});

vi.mock("@/lib/sidecar-api", () => ({
  discardVariationListingCopy: mocks.discard,
  SidecarApiError: mocks.MockSidecarApiError,
}));

import {POST} from "@/app/api/variation-listings/[groupId]/variations/[variationId]/copies/[copyId]/discard/route";

const context = {params: Promise.resolve({groupId: "group/1", variationId: "variation/2", copyId: "copy/9"})};
const request = (body: string) => new Request("http://local", {method: "POST", body, headers: {"Content-Type": "application/json"}});

describe("variation copy discard proxy", () => {
  beforeEach(() => mocks.discard.mockReset());

  it("forwards exact identities and CAS revision", async () => {
    const input = {expectedDesiredRevision: 3};
    mocks.discard.mockResolvedValueOnce({copyDiscard: {copyId: "copy/9"}, aggregate: null});
    const response = await POST(request(JSON.stringify(input)), context);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({copyDiscard: {copyId: "copy/9"}, aggregate: null});
    expect(mocks.discard).toHaveBeenCalledWith("group/1", "variation/2", "copy/9", 3);
  });

  it.each(["not-json", "{}", "{\"expectedDesiredRevision\":-1}", "{\"expectedDesiredRevision\":1,\"extra\":true}"]) (
    "rejects malformed discard input (%s)", async (body) => {
      const response = await POST(request(body), context);
      expect(response.status).toBe(400);
      expect(mocks.discard).not.toHaveBeenCalled();
    },
  );

  it("forwards Sidecar status and structured body unchanged", async () => {
    const payload = {error: "variation_listing_copy_discard_cleanup_pending", retryable: true, copyDiscard: {copyId: "copy/9"}};
    mocks.discard.mockRejectedValueOnce(new mocks.MockSidecarApiError("cleanup pending", 409, payload));
    const response = await POST(request(JSON.stringify({expectedDesiredRevision: 3})), context);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual(payload);
  });
});
