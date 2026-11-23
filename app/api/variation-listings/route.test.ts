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

  return {
    create: vi.fn(),
    list: vi.fn(),
    MockSidecarApiError,
  };
});

vi.mock("@/lib/sidecar-api", () => ({
  createVariationListingGroup: mocks.create,
  listVariationListingGroups: mocks.list,
  SidecarApiError: mocks.MockSidecarApiError,
}));

import {GET, POST} from "@/app/api/variation-listings/route";

const bodyRequest = (body: string) =>
  new Request("http://local/api/variation-listings", {method: "POST", body});

describe("variation listing groups proxy", () => {
  beforeEach(() => {
    mocks.create.mockReset();
    mocks.list.mockReset();
  });

  it("forwards a valid create payload unchanged", async () => {
    const input = {title: "Trading cards", marketplace: "EBAY_US"};
    mocks.create.mockResolvedValueOnce({groupId: "group/1"});

    const response = await POST(bodyRequest(JSON.stringify(input)));

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({groupId: "group/1"});
    expect(mocks.create).toHaveBeenCalledWith(input);
  });

  it.each(["{", "", "null", "[]", "1", '"text"'])
    ("rejects invalid body %j without calling Sidecar", async (body) => {
      const response = await POST(bodyRequest(body));

      expect(response.status).toBe(400);
      expect((await response.json()).error).toBe("invalid_request");
      expect(mocks.create).not.toHaveBeenCalled();
    });

  it("forwards structured Sidecar errors and preserves their status", async () => {
    const payload = {
      error: "invalid_request",
      message: "group already exists",
      details: [{path: "title", message: "must be unique"}],
    };
    mocks.create.mockRejectedValueOnce(new mocks.MockSidecarApiError("duplicate", 400, payload));

    const response = await POST(bodyRequest(JSON.stringify({title: "Trading cards"})));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(payload);
  });

  it("keeps the message-only Sidecar fallback", async () => {
    mocks.create.mockRejectedValueOnce(new mocks.MockSidecarApiError("stale revision", 409));

    const response = await POST(bodyRequest(JSON.stringify({title: "Trading cards"})));

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({error: "stale revision"});
  });

  it("keeps GET behavior separate from create parsing", async () => {
    mocks.list.mockResolvedValueOnce([{groupId: "group/1"}]);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({groups: [{groupId: "group/1"}]});
    expect(mocks.list).toHaveBeenCalledTimes(1);
  });
});
