import {act, cleanup, fireEvent, render, screen} from "@testing-library/react";
import type {ComponentProps} from "react";
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";

import {VariationListingsWorkspace as VariationListingsWorkspaceBase} from "@/app/variation-listings/variation-listings-workspace";
import {VariationInventoryPanel} from "@/app/variation-listings/variation-inventory-panel";
import type {
  VariationListingCopy,
  VariationListingCopyDiscard,
  VariationListingGroup,
  VariationListingIntakeSession,
  VariationListingManualPriceAmount,
  VariationListingVariation,
} from "@/lib/sidecar-api";

function VariationListingsWorkspace(
  props: ComponentProps<typeof VariationListingsWorkspaceBase>,
) {
  return <VariationListingsWorkspaceBase {...props} initialCaptureWorkspace={props.initialCaptureWorkspace ?? "variation"} />;
}

const fetchMock = vi.fn();

function buildGroup(
  overrides: Partial<VariationListingGroup> = {},
): VariationListingGroup {
  return {
    groupId: "11111111-1111-4111-8111-111111111111",
    groupKey: "VL-G-11111111111141118111111111111111",
    listingId: null,
    listingUrl: null,
    lifecycleState: "review",
    desiredRevision: 3,
    lastConfirmedRevision: 2,
    title: "Tracy McGrady Cards",
    description: "Choose your card.",
    derivedCommonEbayAspects: {},
    categoryId: "261328",
    marketplaceId: "EBAY_US",
    listingFormat: "FIXED_PRICE",
    merchantLocationKey: "main",
    fulfillmentPolicyId: "fulfillment",
    paymentPolicyId: "payment",
    returnPolicyId: "returns",
    conditionId: "4000",
    conditionToken: "EXCELLENT",
    conditionDescription: null,
    conditionDescriptors: [],
    selectorName: "Card",
    skuNamespace: {
      categoryCode: "BSKBL",
      bucketToken: "McGrady",
      nextInventorySerial: 243,
    },
    variationCount: 2,
    variations: [],
    validation: {
      blockers: [],
      hasPendingChanges: true,
      initialPublicationReady: false,
    },
    journal: {latestRevision: null},
    createdAt: "2026-09-02T15:00:00.000Z",
    updatedAt: "2026-09-02T15:05:00.000Z",
    ...overrides,
  };
}

function buildSession(
  overrides: Partial<VariationListingIntakeSession> = {},
): VariationListingIntakeSession {
  return {
    captureSourceKey: "camera-1",
    mode: "idle",
    targetGroupId: null,
    targetVariationId: null,
    copyConditionToken: null,
    stickyPriceAmount: 0.99,
    stickyPriceCurrency: "USD",
    pendingPair: null,
    processingStatus: null,
    createdAt: "2026-09-02T15:00:00.000Z",
    updatedAt: "2026-09-02T15:00:00.000Z",
    ...overrides,
  };
}

function buildVariation(
  overrides: Partial<VariationListingVariation> = {},
): VariationListingVariation {
  const copy = (copyId: string, isRepresentative: boolean): VariationListingCopy => ({
    copyId,
    availabilityState: "available",
    conditionToken: "NEAR_MINT_OR_BETTER",
    conditionNotes: isRepresentative ? "Sharp corners" : "Light edge wear",
    frontR2Key: `copies/${copyId}/front.jpg`,
    backR2Key: `copies/${copyId}/back.jpg`,
    frontImageUrl: `https://images.example/${copyId}/front.jpg`,
    backImageUrl: `https://images.example/${copyId}/back.jpg`,
    captureSourceKey: "camera-1",
    capturePairId: `pair-${copyId}`,
    capturedAt: "2026-09-02T15:00:00.000Z",
    createdAt: "2026-09-02T15:00:00.000Z",
    updatedAt: "2026-09-02T15:00:00.000Z",
    isRepresentative,
  });

  return {
    variationId: "variation-1",
    position: 0,
    inventorySerial: 243,
    sku: "BSKBL-McGrady-000243",
    selectorValue: "2003 Topps",
    priceAmount: 1.99,
    priceCurrency: "USD",
    quantityAdjustmentCounter: 0,
    representativeCopyId: "copy-1",
    copyCount: 2,
    variationMetadata: {},
    copies: [copy("copy-1", true), copy("copy-2", false)],
    createdAt: "2026-09-02T15:00:00.000Z",
    updatedAt: "2026-09-02T15:00:00.000Z",
    ...overrides,
  };
}

function buildDiscardWitness(overrides: Partial<VariationListingCopyDiscard> = {}): VariationListingCopyDiscard {
  return {
    reservationId: "reservation-1",
    groupId: "11111111-1111-4111-8111-111111111111",
    variationId: "variation-1",
    copyId: "copy-2",
    expectedDesiredRevision: 3,
    reservedDesiredRevision: 3,
    state: "cleanup_unknown",
    parentAction: "retain",
    quantityDelta: 0,
    replacementRepresentativeCopyId: null,
    createdAt: "2026-09-02T15:00:00.000Z",
    startedAt: "2026-09-02T15:00:01.000Z",
    completedAt: null,
    updatedAt: "2026-09-02T15:00:02.000Z",
    ...overrides,
  };
}

function buildSoldOutRemovalFixture() {
  const target = buildVariation();
  const survivorA = buildVariation({
    variationId: "variation-2",
    position: 1,
    sku: "BSKBL-McGrady-000244",
    selectorValue: "2004 Topps",
  });
  const survivorB = buildVariation({
    variationId: "variation-3",
    position: 2,
    sku: "BSKBL-McGrady-000245",
    selectorValue: "2005 Topps",
  });
  const group = buildGroup({
    lifecycleState: "active",
    desiredRevision: 3,
    lastConfirmedRevision: 3,
    variations: [target, survivorA, survivorB],
    variationCount: 3,
    validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: false},
  });
  const status = (desiredRevision: number, eligible: unknown) => ({
    groupId: group.groupId,
    desiredRevision,
    lastConfirmedRevision: 3,
    variations: group.variations.map((variation) => ({
      variationId: variation.variationId,
      sku: variation.sku,
      ebayQuantity: variation.variationId === target.variationId ? 0 : 1,
      pendingAdjustment: 0,
      afterPublish: variation.variationId === target.variationId ? 0 : 1,
      ...(variation.variationId === target.variationId ? {soldOutRemovalEligible: eligible} : {soldOutRemovalEligible: false}),
    })),
  });
  return {group, status, survivorA, survivorB, target};
}

describe("VariationListingsWorkspace", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    window.sessionStorage.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("renders the variation group summary without a redundant workspace header", () => {
    render(<VariationListingsWorkspace initialGroups={[buildGroup()]} />);

    expect(screen.queryByText("Separate mode")).toBeNull();
    expect(screen.queryByText("Variation listing workspace")).toBeNull();
    expect(screen.getAllByText("Tracy McGrady Cards").length).toBeGreaterThan(0);
    expect(screen.getByText("11111111-1111-4111-8111-111111111111")).not.toBeNull();
    expect(screen.getByText("Pending changes")).not.toBeNull();
    expect(screen.getByText("Live refresh")).not.toBeNull();
  });

  it("shows paused capture when Variation owns an idle session", () => {
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession()}
        initialCaptureWorkspace="variation"
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByRole("status").textContent).toContain("Variation capture paused");
    expect(screen.getByRole("button", {name: "Arm capture"})).toHaveProperty("disabled", false);
  });

  it("blocks capture controls while Standard owns the watcher", () => {
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession()}
        initialCaptureWorkspace="standard"
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByRole("alert").textContent).toContain("Standard capture owns the watcher");
    expect(screen.getByRole("button", {name: "Arm capture"})).toHaveProperty("disabled", true);
  });

  it("fails closed when capture ownership is omitted", () => {
    render(<VariationListingsWorkspaceBase initialGroups={[buildGroup()]} refreshIntervalMs={0} />);

    expect(screen.getByRole("alert").textContent).toContain("Capture ownership unavailable");
    expect(screen.getByRole("button", {name: "Arm capture"})).toHaveProperty("disabled", true);
  });

  it("shows reconciliation badge only for current recovery state", () => {
    const historicalUnknown = {
      revisionId: "revision-3",
      capturedDesiredRevision: 3,
      operationCount: 1,
      capturedAt: "2026-09-03T00:00:00Z",
      hasUnknownOutcome: true,
      retryExhausted: false,
      recovery: {revisionId: "revision-3", retryStatus: "not_applicable", remoteState: "known_unchanged", requiresReconciliation: false, recommendedActions: []},
      operations: [],
    } as unknown as NonNullable<VariationListingGroup["journal"]["latestRevision"]>;
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({journal: {latestRevision: historicalUnknown}})]}
        refreshIntervalMs={0}
      />,
    );
    expect(screen.queryByText("Reconciliation required")).toBeNull();

    cleanup();
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({journal: {latestRevision: {...historicalUnknown, recovery: {revisionId: "revision-3", retryStatus: "reconciliation_required", remoteState: "unknown", requiresReconciliation: true, recommendedActions: []}}}})]}
        refreshIntervalMs={0}
      />,
    );
    expect(screen.getByText("Reconciliation required")).not.toBeNull();
  });

  it("refreshes group state through the dedicated local API seam", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          groups: [
            buildGroup({
              title: "2003 Topps Basketball",
              variationCount: 4,
            }),
          ],
        }),
        {headers: {"content-type": "application/json"}, status: 200},
      ),
    );

    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        refreshIntervalMs={20}
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/variation-listings",
      expect.objectContaining({
        cache: "no-store",
        signal: expect.any(AbortSignal),
      }),
    );
    expect(screen.getAllByText("2003 Topps Basketball").length).toBeGreaterThan(0);
    expect(screen.queryByText("Tracy McGrady Cards")).toBeNull();
  });

  it("preserves current groups and surfaces a refresh issue when live refresh fails", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, {status: 503}));

    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        refreshIntervalMs={20}
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });

    expect(screen.getAllByText("Tracy McGrady Cards").length).toBeGreaterThan(0);
    expect(screen.getByText("Refresh issue")).not.toBeNull();
  });

  it("treats a malformed success payload as a failed refresh", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({groups: null}), {status: 200}),
    );

    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        refreshIntervalMs={20}
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });

    expect(screen.getAllByText("Tracy McGrady Cards").length).toBeGreaterThan(0);
    expect(screen.getByText("Refresh issue")).not.toBeNull();
  });

  it("does not let a stale poll overwrite a newer confirmed action result", async () => {
    const confirmed = buildGroup({title: "Published revision", desiredRevision: 4, lastConfirmedRevision: 4, updatedAt: "2026-09-02T15:10:00.000Z", validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: false}});
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({groups: [buildGroup({title: "Stale poll", desiredRevision: 4, lastConfirmedRevision: 3, updatedAt: "2026-09-02T15:20:00.000Z"})]}), {status: 200}));
    render(<VariationListingsWorkspace initialGroups={[confirmed]} refreshIntervalMs={20} />);
    await act(async () => await vi.advanceTimersByTimeAsync(20));
    expect(screen.getAllByText("Published revision").length).toBeGreaterThan(0);
    expect(screen.queryByText("Stale poll")).toBeNull();
  });

  it("waits for an in-flight refresh before scheduling the next request", async () => {
    let resolveRefresh: ((response: Response) => void) | undefined;
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        resolveRefresh = resolve;
      }),
    );

    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        refreshIntervalMs={20}
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveRefresh?.(
        new Response(JSON.stringify({groups: [buildGroup()]}), {status: 200}),
      );
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(20);
    });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("aborts an in-flight refresh during cleanup", async () => {
    fetchMock.mockReturnValueOnce(new Promise<Response>(() => undefined));
    const {unmount} = render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        refreshIntervalMs={20}
      />,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });
    const signal = fetchMock.mock.calls[0]?.[1]?.signal as AbortSignal;

    unmount();

    expect(signal.aborted).toBe(true);
  });

  it("renders the dedicated empty-state shell without standard listing controls", () => {
    render(
      <VariationListingsWorkspace initialGroups={[]} refreshIntervalMs={0} />,
    );

    expect(screen.getByText("No variation listing groups")).not.toBeNull();
    expect(screen.queryByRole("radio", {name: "Single"})).toBeNull();
    expect(screen.queryByRole("radio", {name: "Lot"})).toBeNull();
    expect(screen.queryByRole("radio", {name: "SoldComps"})).toBeNull();
  });

  it("restores the selected bucket across remount without calling a backend route", () => {
    const groupA = buildGroup({title: "Group A"});
    const groupB = buildGroup({
      groupId: "22222222-2222-4222-8222-222222222222",
      title: "Group B",
    });
    window.sessionStorage.setItem("variation-listings:selected-group-id", groupB.groupId);

    const view = render(
      <VariationListingsWorkspace
        initialGroups={[groupA, groupB]}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("Group B");
    expect(fetchMock).not.toHaveBeenCalled();

    view.unmount();
    render(
      <VariationListingsWorkspace
        initialGroups={[groupA, groupB]}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("Group B");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("falls back to the first bucket for a stale saved selection", () => {
    const groupA = buildGroup({title: "Group A"});
    const groupB = buildGroup({
      groupId: "22222222-2222-4222-8222-222222222222",
      title: "Group B",
    });
    window.sessionStorage.setItem("variation-listings:selected-group-id", "removed-group");

    render(
      <VariationListingsWorkspace
        initialGroups={[groupA, groupB]}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("Group A");
    expect(window.sessionStorage.getItem("variation-listings:selected-group-id")).toBe(groupA.groupId);
  });

  it("falls back when a selected bucket disappears during live refresh", async () => {
    const groupA = buildGroup({title: "Group A"});
    const groupB = buildGroup({
      groupId: "22222222-2222-4222-8222-222222222222",
      title: "Group B",
    });
    window.sessionStorage.setItem("variation-listings:selected-group-id", groupB.groupId);
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [groupA]}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({session: buildSession(), captureWorkspace: "variation"}), {status: 200}));

    render(
      <VariationListingsWorkspace
        initialGroups={[groupA, groupB]}
        refreshIntervalMs={20}
      />,
    );
    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("Group B");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20);
    });

    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("Group A");
    expect(window.sessionStorage.getItem("variation-listings:selected-group-id")).toBe(groupA.groupId);
  });

  it("keeps selection usable when browser storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage unavailable");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage unavailable");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("storage unavailable");
    });

    const groupA = buildGroup({title: "Group A"});
    const groupB = buildGroup({
      groupId: "22222222-2222-4222-8222-222222222222",
      title: "Group B",
    });
    render(
      <VariationListingsWorkspace
        initialGroups={[groupA, groupB]}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("Group A");
    fireEvent.click(screen.getByRole("button", {name: "Select bucket"}));
    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("Group B");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps selected and armed buckets independent", () => {
    const groupA = buildGroup({title: "Group A"});
    const groupB = buildGroup({
      groupId: "22222222-2222-4222-8222-222222222222",
      title: "Group B",
    });

    render(
      <VariationListingsWorkspace
        initialGroups={[groupA, groupB]}
        initialIntakeSession={buildSession({mode: "new_variation", targetGroupId: groupB.groupId})}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("Group A");
    expect(screen.getByText(/Cards will target Group B/)).not.toBeNull();
    fireEvent.click(screen.getByRole("button", {name: "Select bucket"}));
    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("Group B");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("hydrates the armed target and durable price from the intake session", () => {
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession({
          mode: "new_variation",
          targetGroupId: "11111111-1111-4111-8111-111111111111",
          stickyPriceAmount: 1.99,
        })}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByText("Armed target")).not.toBeNull();
    expect(screen.getByText("$1.99 · new variation")).not.toBeNull();
  });

  it("makes active Gemini generation unmistakable and keeps capture controls suspended", () => {
    const pendingPair = {
      pairId: "pair-visual-generating",
      mode: "new_variation" as const,
      targetGroupId: "11111111-1111-4111-8111-111111111111",
      targetVariationId: null,
      conditionToken: null,
      priceAmount: 0.99 as const,
      priceCurrency: "USD" as const,
      frontSourceRef: "/camera/front.jpg",
      startedAt: "2026-09-02T15:00:00.000Z",
      expectedDesiredRevision: 3,
    };
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession({
          mode: "new_variation",
          targetGroupId: pendingPair.targetGroupId,
          pendingPair,
          processingStatus: {
            captureSourceKey: "camera-1",
            targetGroupId: pendingPair.targetGroupId,
            pairId: pendingPair.pairId,
            phase: "generating_identity",
            completionKind: "new_variation",
            message: null,
            updatedAt: "2026-09-02T15:01:00.000Z",
          },
        })}
        refreshIntervalMs={0}
      />,
    );

    const processingSurface = document.querySelector('[data-processing-state="processing"]');
    expect(processingSurface).not.toBeNull();
    expect(processingSurface?.className).toContain("border-amber-400");
    expect(screen.getByText(/Generating card identity — processing in progress/)).not.toBeNull();
    expect(screen.getByRole("button", {name: "Arm capture"})).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", {name: "$0.99"})).toHaveProperty("disabled", true);
  });

  it("makes active capture saving unmistakable and keeps capture controls suspended", () => {
    const pendingPair = {
      pairId: "pair-visual-saving",
      mode: "new_variation" as const,
      targetGroupId: "11111111-1111-4111-8111-111111111111",
      targetVariationId: null,
      conditionToken: null,
      priceAmount: 0.99 as const,
      priceCurrency: "USD" as const,
      frontSourceRef: "/camera/front.jpg",
      startedAt: "2026-09-02T15:00:00.000Z",
      expectedDesiredRevision: 3,
    };
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession({
          mode: "new_variation",
          targetGroupId: pendingPair.targetGroupId,
          pendingPair,
          processingStatus: {
            captureSourceKey: "camera-1",
            targetGroupId: pendingPair.targetGroupId,
            pairId: pendingPair.pairId,
            phase: "saving",
            completionKind: "new_variation",
            message: null,
            updatedAt: "2026-09-02T15:01:00.000Z",
          },
        })}
        refreshIntervalMs={0}
      />,
    );

    const processingSurface = document.querySelector('[data-processing-state="processing"]');
    expect(processingSurface).not.toBeNull();
    expect(processingSurface?.className).toContain("border-amber-400");
    expect(screen.getByText(/Saving captured card — processing in progress/)).not.toBeNull();
    expect(screen.getByRole("button", {name: "Arm capture"})).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", {name: "$0.99"})).toHaveProperty("disabled", true);
  });

  it.each([
    ["waiting_for_back", "Waiting for back image"],
    ["generating_identity", "Generating card identity…"],
    ["saving", "Saving variation…"],
    ["ready", "Ready for next card"],
    ["failed", "Capture failed"],
  ] as const)("renders %s processing progress with an aria-live announcement", (phase, label) => {
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession({
          processingStatus: {
            captureSourceKey: "camera-1",
            targetGroupId: "11111111-1111-4111-8111-111111111111",
            pairId: "pair-1",
            phase,
            completionKind: "new_variation",
            message: phase === "failed" ? "Gemini timed out" : null,
            updatedAt: "2026-09-02T15:01:00.000Z",
          },
        })}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    expect(document.querySelector('[aria-live="polite"]')).not.toBeNull();
    expect(document.querySelector('[data-processing-state="idle"]')).not.toBeNull();
    if (phase === "failed") {
      expect(screen.getByText("Gemini timed out")).not.toBeNull();
    }
  });

  it.each([
    ["gemini", "Identity failure", "Gemini timed out"],
    ["storage", "Image storage failure", "Image storage: upload failed"],
    ["gemini_and_storage", "Identity + image storage failure", "Gemini: timed out | Image storage: upload failed"],
    ["persistence", "Persistence failure", "Persistence: completion response was lost"],
  ] as const)("labels %s failures and preserves the concise message", (failureKind, label, message) => {
    const pendingPair = {
      pairId: "pair-failure",
      mode: "new_variation" as const,
      targetGroupId: "11111111-1111-4111-8111-111111111111",
      targetVariationId: null,
      conditionToken: null,
      priceAmount: 0.99 as const,
      priceCurrency: "USD" as const,
      frontSourceRef: "/camera/front.jpg",
      startedAt: "2026-09-02T15:00:00.000Z",
      expectedDesiredRevision: 3,
    };
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession({
          mode: "new_variation",
          targetGroupId: pendingPair.targetGroupId,
          pendingPair,
          processingStatus: {
            captureSourceKey: "camera-1",
            targetGroupId: pendingPair.targetGroupId,
            pairId: pendingPair.pairId,
            phase: "failed",
            completionKind: "new_variation",
            message,
            failureKind,
            retryable: failureKind !== "persistence",
            retryRequested: false,
            updatedAt: "2026-09-02T15:01:00.000Z",
          },
        })}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByText(label)).not.toBeNull();
    expect(screen.getByText(message)).not.toBeNull();
  });

  it("offers retry only for the exact current failed pair and disables it after request", async () => {
    const pendingPair = {
      pairId: "pair-retry",
      mode: "new_variation" as const,
      targetGroupId: "11111111-1111-4111-8111-111111111111",
      targetVariationId: null,
      conditionToken: null,
      priceAmount: 0.99 as const,
      priceCurrency: "USD" as const,
      frontSourceRef: "/camera/front.jpg",
      startedAt: "2026-09-02T15:00:00.000Z",
      expectedDesiredRevision: 3,
    };
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          session: buildSession({
            mode: "new_variation",
            targetGroupId: pendingPair.targetGroupId,
            pendingPair,
            processingStatus: {
              captureSourceKey: "camera-1",
              targetGroupId: pendingPair.targetGroupId,
              pairId: pendingPair.pairId,
              phase: "failed",
              completionKind: "new_variation",
              message: "Gemini timed out",
              failureKind: "gemini",
              retryable: true,
              retryRequested: true,
              updatedAt: "2026-09-02T15:01:00.000Z",
            },
          }),
          captureWorkspace: "variation",
        }),
        {status: 200},
      ),
    );

    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession({
          mode: "new_variation",
          targetGroupId: pendingPair.targetGroupId,
          pendingPair,
          processingStatus: {
            captureSourceKey: "camera-1",
            targetGroupId: pendingPair.targetGroupId,
            pairId: pendingPair.pairId,
            phase: "failed",
            completionKind: "new_variation",
            message: "Gemini timed out",
            failureKind: "gemini",
            retryable: true,
            retryRequested: false,
            updatedAt: "2026-09-02T15:01:00.000Z",
          },
        })}
        refreshIntervalMs={0}
      />,
    );

    const retryButton = screen.getByRole("button", {name: "Retry current pair"});
    expect(retryButton).toHaveProperty("disabled", false);
    fireEvent.click(retryButton);
    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/variation-listings/intake-session",
      expect.objectContaining({method: "POST"}),
    );
    expect(screen.getByRole("button", {name: "Retry requested"})).toHaveProperty("disabled", true);
  });

  it("does not offer retry for a stale status pair", () => {
    const pendingPair = {
      pairId: "pair-current",
      mode: "new_variation" as const,
      targetGroupId: "11111111-1111-4111-8111-111111111111",
      targetVariationId: null,
      conditionToken: null,
      priceAmount: 0.99 as const,
      priceCurrency: "USD" as const,
      frontSourceRef: "/camera/front.jpg",
      startedAt: "2026-09-02T15:00:00.000Z",
      expectedDesiredRevision: 3,
    };
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession({
          mode: "new_variation",
          targetGroupId: pendingPair.targetGroupId,
          pendingPair,
          processingStatus: {
            captureSourceKey: "camera-1",
            targetGroupId: pendingPair.targetGroupId,
            pairId: "pair-stale",
            phase: "failed",
            completionKind: "new_variation",
            message: "Gemini timed out",
            failureKind: "gemini",
            retryable: true,
            retryRequested: false,
            updatedAt: "2026-09-02T15:01:00.000Z",
          },
        })}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.queryByRole("button", {name: "Retry current pair"})).toBeNull();
  });

  it("keeps persistence failures non-discardable and warns the operator", () => {
    const pendingPair = {
      pairId: "pair-persistence",
      mode: "new_variation" as const,
      targetGroupId: "11111111-1111-4111-8111-111111111111",
      targetVariationId: null,
      conditionToken: null,
      priceAmount: 0.99 as const,
      priceCurrency: "USD" as const,
      frontSourceRef: "/camera/front.jpg",
      startedAt: "2026-09-02T15:00:00.000Z",
      expectedDesiredRevision: 3,
    };
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession({
          mode: "new_variation",
          targetGroupId: pendingPair.targetGroupId,
          pendingPair,
          processingStatus: {
            captureSourceKey: "camera-1",
            targetGroupId: pendingPair.targetGroupId,
            pairId: pendingPair.pairId,
            phase: "failed",
            completionKind: "new_variation",
            message: "Persistence: completion response was lost",
            failureKind: "persistence",
            retryable: true,
            retryRequested: false,
            updatedAt: "2026-09-02T15:01:00.000Z",
          },
        })}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByRole("button", {name: "Discard pending pair"})).toHaveProperty("disabled", true);
    expect(screen.getByText(/Persistence is unresolved\. Retry this exact pair/)).not.toBeNull();
  });

  it.each(["generating_identity", "saving"] as const)(
    "keeps discard visible but disabled while the current pair is %s",
    (phase) => {
      const pendingPair = {
        pairId: `pair-${phase}`,
        mode: "new_variation" as const,
        targetGroupId: "11111111-1111-4111-8111-111111111111",
        targetVariationId: null,
        conditionToken: null,
        priceAmount: 0.99 as const,
        priceCurrency: "USD" as const,
        frontSourceRef: "/camera/front.jpg",
        startedAt: "2026-09-02T15:00:00.000Z",
        expectedDesiredRevision: 3,
      };

      render(
        <VariationListingsWorkspace
          initialGroups={[buildGroup()]}
          initialIntakeSession={buildSession({
            mode: "new_variation",
            targetGroupId: pendingPair.targetGroupId,
            pendingPair,
            processingStatus: {
              captureSourceKey: "camera-1",
              targetGroupId: pendingPair.targetGroupId,
              pairId: pendingPair.pairId,
              phase,
              completionKind: "new_variation",
              message: null,
              failureKind: null,
              retryable: false,
              retryRequested: false,
              updatedAt: "2026-09-02T15:01:00.000Z",
            },
          })}
          refreshIntervalMs={0}
        />,
      );

      expect(screen.getByRole("button", {name: "Discard pending pair"})).toHaveProperty("disabled", true);
    },
  );

  it("allows discard while the current pair is waiting for its back image", () => {
    const pendingPair = {
      pairId: "pair-waiting",
      mode: "new_variation" as const,
      targetGroupId: "11111111-1111-4111-8111-111111111111",
      targetVariationId: null,
      conditionToken: null,
      priceAmount: 0.99 as const,
      priceCurrency: "USD" as const,
      frontSourceRef: "/camera/front.jpg",
      startedAt: "2026-09-02T15:00:00.000Z",
      expectedDesiredRevision: 3,
    };

    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession({
          mode: "new_variation",
          targetGroupId: pendingPair.targetGroupId,
          pendingPair,
          processingStatus: {
            captureSourceKey: "camera-1",
            targetGroupId: pendingPair.targetGroupId,
            pairId: pendingPair.pairId,
            phase: "waiting_for_back",
            completionKind: "new_variation",
            message: null,
            failureKind: null,
            retryable: false,
            retryRequested: false,
            updatedAt: "2026-09-02T15:01:00.000Z",
          },
        })}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByRole("button", {name: "Discard pending pair"})).toHaveProperty("disabled", false);
  });

  it("allows discard for a terminal cleaned preparation failure", () => {
    const pendingPair = {
      pairId: "pair-terminal",
      mode: "new_variation" as const,
      targetGroupId: "11111111-1111-4111-8111-111111111111",
      targetVariationId: null,
      conditionToken: null,
      priceAmount: 0.99 as const,
      priceCurrency: "USD" as const,
      frontSourceRef: "/camera/front.jpg",
      startedAt: "2026-09-02T15:00:00.000Z",
      expectedDesiredRevision: 3,
    };
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession({
          mode: "new_variation",
          targetGroupId: pendingPair.targetGroupId,
          pendingPair,
          processingStatus: {
            captureSourceKey: "camera-1",
            targetGroupId: pendingPair.targetGroupId,
            pairId: pendingPair.pairId,
            phase: "failed",
            completionKind: "new_variation",
            message: "Cleanup: remote delete failed",
            failureKind: "storage",
            retryable: false,
            retryRequested: false,
            updatedAt: "2026-09-02T15:01:00.000Z",
          },
        })}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByRole("button", {name: "Discard pending pair"})).not.toBeNull();
  });

  it("remains compatible with legacy and missing processing status fields", () => {
    const pendingPair = {
      pairId: "pair-legacy",
      mode: "new_variation" as const,
      targetGroupId: "11111111-1111-4111-8111-111111111111",
      targetVariationId: null,
      conditionToken: null,
      priceAmount: 0.99 as const,
      priceCurrency: "USD" as const,
      frontSourceRef: "/camera/front.jpg",
      startedAt: "2026-09-02T15:00:00.000Z",
      expectedDesiredRevision: 3,
    };
    const {unmount} = render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession({pendingPair})}
        refreshIntervalMs={0}
      />,
    );
    expect(screen.getByText(/Pair pair-legacy is pending/)).not.toBeNull();
    expect(screen.getByRole("button", {name: "Discard pending pair"})).not.toBeNull();

    unmount();
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession({
          pendingPair,
          processingStatus: {
            captureSourceKey: "camera-1",
            targetGroupId: pendingPair.targetGroupId,
            pairId: pendingPair.pairId,
            phase: "failed",
            completionKind: "new_variation",
            message: "Legacy capture failure",
            updatedAt: "2026-09-02T15:01:00.000Z",
          },
        })}
        refreshIntervalMs={0}
      />,
    );
    expect(screen.getByText("Legacy capture failure")).not.toBeNull();
    expect(screen.queryByRole("button", {name: "Retry current pair"})).toBeNull();
  });

  it("keeps the viewed bucket independent of an externally armed duplicate target during polling", async () => {
    const groupA = buildGroup({
      title: "Group A",
      conditionToken: "EXCELLENT",
      variations: [buildVariation()],
    });
    const groupB = buildGroup({
      groupId: "22222222-2222-4222-8222-222222222222",
      title: "Group B",
      conditionToken: "VERY_GOOD",
      variations: [buildVariation({variationId: "variation-b"})],
    });
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [groupA, groupB]}), {status: 200}))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            session: buildSession({
              mode: "duplicate_copy",
              targetGroupId: groupB.groupId,
              targetVariationId: "variation-b",
              copyConditionToken: "EXCELLENT",
              stickyPriceAmount: 1.99,
            }),
            captureWorkspace: "variation",
          }),
          {status: 200},
        ),
      );

    render(
      <VariationListingsWorkspace
        initialGroups={[groupA, groupB]}
        refreshIntervalMs={20}
      />,
    );

    await act(async () => await vi.advanceTimersByTimeAsync(20));

    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("Group A");
    expect(screen.getAllByText("Group B").length).toBeGreaterThan(0);
    const selector = screen.getByRole("combobox", {name: "Duplicate-copy condition"}) as HTMLSelectElement;
    expect(selector.value).toBe("EXCELLENT");
    expect(Array.from(selector.options).map((option) => option.value)).toEqual([
      "NEAR_MINT_OR_BETTER",
      "EXCELLENT",
    ]);
    expect(screen.getByText(/Existing duplicate-copy mode is active; this workspace can only disarm it\. Condition: Excellent\./)).not.toBeNull();
  });

  it("keeps the viewed bucket independent of an externally armed new-variation target", async () => {
    const groupA = buildGroup({title: "Group A"});
    const groupB = buildGroup({
      groupId: "22222222-2222-4222-8222-222222222222",
      title: "Group B",
    });
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [groupA, groupB]}), {status: 200}))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            session: buildSession({
              mode: "new_variation",
              targetGroupId: groupB.groupId,
              targetVariationId: null,
              copyConditionToken: null,
            }),
            captureWorkspace: "variation",
          }),
          {status: 200},
        ),
      );

    render(
      <VariationListingsWorkspace
        initialGroups={[groupA, groupB]}
        refreshIntervalMs={20}
      />,
    );

    await act(async () => await vi.advanceTimersByTimeAsync(20));

    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("Group A");
    expect(screen.getByText(/Cards will target Group B/)).not.toBeNull();
  });

  it("preserves an explicitly selected publication bucket when polling reports another armed target", async () => {
    const sandbox = buildGroup({title: "SandboxTest"});
    const pilot = buildGroup({
      groupId: "22222222-2222-4222-8222-222222222222",
      title: "ProductionPilot02",
    });
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [sandbox, pilot]}), {status: 200}))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({
          session: buildSession({
            mode: "new_variation",
            targetGroupId: sandbox.groupId,
          }),
          captureWorkspace: "variation",
        }), {status: 200}),
      );

    render(
      <VariationListingsWorkspace
        initialGroups={[sandbox, pilot]}
        initialIntakeSession={buildSession()}
        refreshIntervalMs={20}
      />,
    );

    fireEvent.click(screen.getByRole("button", {name: "Select bucket"}));
    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("ProductionPilot02");

    await act(async () => await vi.advanceTimersByTimeAsync(20));

    // The authoritative capture target is still visible, but cannot replace
    // the explicitly selected group's publication and review identity.
    expect(screen.getByText(/Cards will target SandboxTest/)).not.toBeNull();
    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("ProductionPilot02");
    expect(screen.getAllByText("ProductionPilot02").length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("offers all nine Variation price tiers and persists $2.99 while idle", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({session: buildSession({stickyPriceAmount: 2.99}), captureWorkspace: "variation"}), {status: 200}),
    );
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession()}
        refreshIntervalMs={0}
      />,
    );

    for (const [index, price] of ["$0.99", "$1.49", "$1.99", "$2.49", "$2.99", "$3.49", "$3.99", "$4.49", "$4.99"].entries()) {
      const button = screen.getByRole("button", {name: price});
      expect(button).toHaveProperty("disabled", false);
      expect(button.getAttribute("aria-pressed")).toBe(index === 0 ? "true" : "false");
    }
    fireEvent.click(screen.getByRole("button", {name: "$2.99"}));
    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/variation-listings/intake-session",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          captureWorkspace: "variation",
          mode: "idle",
          targetGroupId: null,
          targetVariationId: null,
          copyConditionToken: null,
          stickyPriceAmount: 2.99,
        }),
      }),
    );
    expect(screen.getByRole("button", {name: "$2.99"}).getAttribute("aria-pressed")).toBe("true");
  });

  it("changes the armed new-variation price to $4.99 without changing its target", async () => {
    const targetGroupId = "11111111-1111-4111-8111-111111111111";
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({
        session: buildSession({mode: "new_variation", targetGroupId, stickyPriceAmount: 4.99}),
        captureWorkspace: "variation",
      }), {status: 200}),
    );
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession({mode: "new_variation", targetGroupId})}
        refreshIntervalMs={0}
      />,
    );

    fireEvent.click(screen.getByRole("button", {name: "$4.99"}));
    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/variation-listings/intake-session",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          captureWorkspace: "variation",
          mode: "new_variation",
          targetGroupId,
          targetVariationId: null,
          copyConditionToken: null,
          stickyPriceAmount: 4.99,
        }),
      }),
    );
    expect(screen.getByText("$4.99 · new variation")).not.toBeNull();
    expect(screen.getByRole("button", {name: "$4.99"}).getAttribute("aria-pressed")).toBe("true");
  });

  it("rejects unsupported manual price tiers at the FE type boundary", () => {
    const supported: VariationListingManualPriceAmount[] = [
      0.99,
      1.49,
      1.99,
      2.49,
      2.99,
      3.49,
      3.99,
      4.49,
      4.99,
    ];
    expect(supported).toHaveLength(9);

    // @ts-expect-error 5.49 is intentionally outside the exact FE tier contract.
    const unsupported: VariationListingManualPriceAmount = 5.49;
    expect(unsupported).toBe(5.49);
  });

  it("persists price changes through the local intake API", async () => {
    const session = buildSession();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({session: buildSession({stickyPriceAmount: 1.49}), captureWorkspace: "variation"}), {status: 200}),
    );
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={session}
        refreshIntervalMs={0}
      />,
    );

    fireEvent.click(screen.getByRole("button", {name: "$1.49"}));
    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/variation-listings/intake-session",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({captureWorkspace: "variation", mode: "idle", targetGroupId: null, targetVariationId: null, copyConditionToken: null, stickyPriceAmount: 1.49}),
      }),
    );
  });

  it("disables capture controls for a withdrawn bucket", () => {
    const variation = buildVariation();
    render(
      <VariationListingsWorkspace
        initialGroups={[
          buildGroup({
            lifecycleState: "withdrawn",
            variations: [variation],
            variationCount: 1,
          }),
        ]}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByText(/This bucket is withdrawn and cannot accept new captures\./)).not.toBeNull();
    expect(screen.getByRole("button", {name: "Arm capture"})).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", {name: "Capture duplicate"})).toHaveProperty("disabled", true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("self-disarms a stale non-pending intake target when its bucket is withdrawn", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({session: buildSession(), captureWorkspace: "variation"}), {status: 200}),
    );
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({lifecycleState: "withdrawn"})]}
        initialIntakeSession={buildSession({
          mode: "new_variation",
          targetGroupId: "11111111-1111-4111-8111-111111111111",
        })}
        refreshIntervalMs={0}
      />,
    );

    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/variation-listings/intake-session",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          captureWorkspace: "variation",
          mode: "idle",
          targetGroupId: null,
          targetVariationId: null,
          copyConditionToken: null,
          stickyPriceAmount: 0.99,
        }),
      }),
    );
  });

  it("arms and disarms through durable configure calls", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({session: buildSession({mode: "new_variation", targetGroupId: "11111111-1111-4111-8111-111111111111"}), captureWorkspace: "variation"}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({session: buildSession(), captureWorkspace: "variation"}), {status: 200}));
    render(<VariationListingsWorkspace initialGroups={[buildGroup()]} refreshIntervalMs={0} />);

    fireEvent.click(screen.getByRole("button", {name: "Arm capture"}));
    await act(async () => await Promise.resolve());
    fireEvent.click(screen.getByRole("button", {name: "Disarm"}));
    await act(async () => await Promise.resolve());

    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({captureWorkspace: "variation", mode: "new_variation", targetGroupId: "11111111-1111-4111-8111-111111111111", targetVariationId: null, copyConditionToken: null, stickyPriceAmount: 0.99}),
    );
    expect(fetchMock.mock.calls[1]?.[1]?.body).toBe(
      JSON.stringify({captureWorkspace: "variation", mode: "idle", targetGroupId: null, targetVariationId: null, copyConditionToken: null, stickyPriceAmount: 0.99}),
    );
  });

  it("automatically disarms before selecting a different bucket", async () => {
    const groupA = buildGroup({title: "Group A"});
    const groupB = buildGroup({
      groupId: "22222222-2222-4222-8222-222222222222",
      title: "Group B",
    });
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({session: buildSession(), captureWorkspace: "variation"}), {status: 200}));

    render(
      <VariationListingsWorkspace
        initialGroups={[groupA, groupB]}
        initialIntakeSession={buildSession({
          mode: "new_variation",
          targetGroupId: groupA.groupId,
          stickyPriceAmount: 1.49,
        })}
        refreshIntervalMs={0}
      />,
    );

    fireEvent.click(screen.getByRole("button", {name: "Select bucket"}));
    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({captureWorkspace: "variation", mode: "idle", targetGroupId: null, targetVariationId: null, copyConditionToken: null, stickyPriceAmount: 1.49}),
    );
    expect(screen.getByRole("button", {name: "Selected bucket"})).not.toBeNull();
    expect(screen.getAllByText("Group B").length).toBeGreaterThan(0);
  });

  it("arms and disarms duplicate capture for the exact variation price", async () => {
    const variation = buildVariation();
    const otherVariation = buildVariation({
      variationId: "variation-2",
      selectorValue: "2004 Topps",
      priceAmount: 2.49,
    });
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            session: buildSession({
              mode: "duplicate_copy",
              targetGroupId: "11111111-1111-4111-8111-111111111111",
              targetVariationId: variation.variationId,
              copyConditionToken: "EXCELLENT",
              stickyPriceAmount: variation.priceAmount,
            }),
            captureWorkspace: "variation",
          }),
          {status: 200},
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({session: buildSession(), captureWorkspace: "variation"}), {status: 200}));

    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations: [variation, otherVariation], variationCount: 2})]}
        refreshIntervalMs={0}
      />,
    );

    fireEvent.click(screen.getAllByRole("button", {name: "Capture duplicate"})[0]);
    await act(async () => await Promise.resolve());
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({
        captureWorkspace: "variation",
        mode: "duplicate_copy",
        targetGroupId: "11111111-1111-4111-8111-111111111111",
        targetVariationId: variation.variationId,
        copyConditionToken: "EXCELLENT",
        stickyPriceAmount: 1.99,
      }),
    );
    expect(screen.getByText(/Existing duplicate-copy mode is active/)).not.toBeNull();
    expect(screen.getByRole("button", {name: "Duplicate armed"})).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", {name: "Capture duplicate"})).toHaveProperty("disabled", false);

    fireEvent.click(screen.getByRole("button", {name: "Disarm"}));
    await act(async () => await Promise.resolve());
    expect(fetchMock.mock.calls[1]?.[1]?.body).toBe(
      JSON.stringify({captureWorkspace: "variation", mode: "idle", targetGroupId: null, targetVariationId: null, copyConditionToken: null, stickyPriceAmount: 1.99}),
    );
  });

  it("retargets completed duplicate mode directly to another variation without an idle disarm", async () => {
    const firstVariation = buildVariation();
    const secondVariation = buildVariation({
      variationId: "variation-2",
      selectorValue: "2004 Topps",
      priceAmount: 2.99,
    });
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          session: buildSession({
            mode: "duplicate_copy",
            targetGroupId: "11111111-1111-4111-8111-111111111111",
            targetVariationId: secondVariation.variationId,
            copyConditionToken: "EXCELLENT",
            stickyPriceAmount: secondVariation.priceAmount,
          }),
          captureWorkspace: "variation",
        }),
        {status: 200},
      ),
    );

    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations: [firstVariation, secondVariation], variationCount: 2})]}
        initialIntakeSession={buildSession({
          mode: "duplicate_copy",
          targetGroupId: "11111111-1111-4111-8111-111111111111",
          targetVariationId: firstVariation.variationId,
          copyConditionToken: "EXCELLENT",
          stickyPriceAmount: firstVariation.priceAmount,
          pendingPair: null,
        })}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByRole("button", {name: "Duplicate armed"})).toHaveProperty("disabled", true);
    const retargetButton = screen.getByRole("button", {name: "Capture duplicate"});
    expect(retargetButton).toHaveProperty("disabled", false);

    fireEvent.click(retargetButton);
    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({
        captureWorkspace: "variation",
        mode: "duplicate_copy",
        targetGroupId: "11111111-1111-4111-8111-111111111111",
        targetVariationId: secondVariation.variationId,
        copyConditionToken: "EXCELLENT",
        stickyPriceAmount: 2.99,
      }),
    );
    expect(screen.getByRole("button", {name: "Duplicate armed"})).toHaveProperty("disabled", true);
  });

  it("keeps duplicate retargeting blocked while a pair is pending", () => {
    const firstVariation = buildVariation();
    const secondVariation = buildVariation({
      variationId: "variation-2",
      selectorValue: "2004 Topps",
      priceAmount: 2.49,
    });

    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations: [firstVariation, secondVariation], variationCount: 2})]}
        initialIntakeSession={buildSession({
          mode: "duplicate_copy",
          targetGroupId: "11111111-1111-4111-8111-111111111111",
          targetVariationId: firstVariation.variationId,
          copyConditionToken: "EXCELLENT",
          stickyPriceAmount: firstVariation.priceAmount,
          pendingPair: {
            pairId: "pair-retarget-lock",
            mode: "duplicate_copy",
            targetGroupId: "11111111-1111-4111-8111-111111111111",
            targetVariationId: firstVariation.variationId,
            conditionToken: "EXCELLENT",
            priceAmount: firstVariation.priceAmount,
            priceCurrency: "USD",
            frontSourceRef: "/camera/front.jpg",
            startedAt: "2026-09-15T21:00:00.000Z",
            expectedDesiredRevision: 3,
          },
        })}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByRole("button", {name: "Duplicate armed"})).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", {name: "Capture duplicate"})).toHaveProperty("disabled", true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("defaults duplicate condition to the group and exposes only equal-or-better options", () => {
    const variation = buildVariation();
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations: [variation], conditionToken: "EXCELLENT"})]}
        refreshIntervalMs={0}
      />,
    );

    const selector = screen.getByRole("combobox", {name: "Duplicate-copy condition"}) as HTMLSelectElement;
    expect(selector.value).toBe("EXCELLENT");
    expect(Array.from(selector.options).map((option) => option.value)).toEqual([
      "NEAR_MINT_OR_BETTER",
      "EXCELLENT",
    ]);
  });

  it("sends the selected duplicate condition and hydrates a durable duplicate session", async () => {
    const variation = buildVariation();
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          session: buildSession({
            mode: "duplicate_copy",
            targetGroupId: "11111111-1111-4111-8111-111111111111",
            targetVariationId: variation.variationId,
            copyConditionToken: "NEAR_MINT_OR_BETTER",
            stickyPriceAmount: variation.priceAmount,
          }),
          captureWorkspace: "variation",
        }),
        {status: 200},
      ),
    );

    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations: [variation], conditionToken: "EXCELLENT"})]}
        refreshIntervalMs={0}
      />,
    );

    const selector = screen.getByRole("combobox", {name: "Duplicate-copy condition"}) as HTMLSelectElement;
    fireEvent.change(selector, {target: {value: "NEAR_MINT_OR_BETTER"}});
    fireEvent.click(screen.getByRole("button", {name: "Capture duplicate"}));
    await act(async () => await Promise.resolve());

    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify({
        captureWorkspace: "variation",
        mode: "duplicate_copy",
        targetGroupId: "11111111-1111-4111-8111-111111111111",
        targetVariationId: variation.variationId,
        copyConditionToken: "NEAR_MINT_OR_BETTER",
        stickyPriceAmount: variation.priceAmount,
      }),
    );
    expect(selector.value).toBe("NEAR_MINT_OR_BETTER");
    expect(selector.disabled).toBe(true);
  });

  it("hydrates and locks the selector from an already armed durable duplicate session", () => {
    const variation = buildVariation();
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({conditionToken: "EXCELLENT", variations: [variation]})]}
        initialIntakeSession={buildSession({
          mode: "duplicate_copy",
          targetGroupId: "11111111-1111-4111-8111-111111111111",
          targetVariationId: variation.variationId,
          copyConditionToken: "NEAR_MINT_OR_BETTER",
        })}
        refreshIntervalMs={0}
      />,
    );

    const selector = screen.getByRole("combobox", {name: "Duplicate-copy condition"}) as HTMLSelectElement;
    expect(selector.value).toBe("NEAR_MINT_OR_BETTER");
    expect(selector.disabled).toBe(true);
  });

  it("fails closed when a group condition is unrecognized", () => {
    const variation = buildVariation();
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({conditionToken: "UNKNOWN_CONDITION", variations: [variation]})]}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByText("Duplicate capture unavailable: bucket condition is unrecognized.")).not.toBeNull();
    expect(screen.getByRole("button", {name: "Capture duplicate"})).toHaveProperty("disabled", true);
  });

  it("shows and locks the frozen duplicate condition for a pending pair", () => {
    const variation = buildVariation();
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({conditionToken: "EXCELLENT", variations: [variation]})]}
        initialIntakeSession={buildSession({
          mode: "duplicate_copy",
          targetGroupId: "11111111-1111-4111-8111-111111111111",
          targetVariationId: variation.variationId,
          copyConditionToken: "NEAR_MINT_OR_BETTER",
          pendingPair: {
            pairId: "pair-duplicate",
            mode: "duplicate_copy",
            targetGroupId: "11111111-1111-4111-8111-111111111111",
            targetVariationId: variation.variationId,
            conditionToken: "NEAR_MINT_OR_BETTER",
            priceAmount: variation.priceAmount,
            priceCurrency: "USD",
            frontSourceRef: "/camera/front.jpg",
            startedAt: "2026-09-02T15:00:00.000Z",
            expectedDesiredRevision: 3,
          },
        })}
        refreshIntervalMs={0}
      />
    );

    const selector = screen.getByRole("combobox", {name: "Duplicate-copy condition"}) as HTMLSelectElement;
    expect(selector.value).toBe("NEAR_MINT_OR_BETTER");
    expect(selector.disabled).toBe(true);
    expect(screen.getByText("Frozen pending condition: Near Mint Or Better")).not.toBeNull();
  });

  it("rejects a second intake PATCH while the first configure is in flight", async () => {
    let resolveConfigure: ((response: Response) => void) | undefined;
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        resolveConfigure = resolve;
      }),
    );
    render(<VariationListingsWorkspace initialGroups={[buildGroup()]} refreshIntervalMs={0} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", {name: "$1.49"}));
      fireEvent.click(screen.getByRole("button", {name: "$1.99"}));
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveConfigure?.(new Response(JSON.stringify({session: buildSession({stickyPriceAmount: 1.49}), captureWorkspace: "variation"}), {status: 200}));
      await Promise.resolve();
    });
  });

  it("does not let an older polling response overwrite a newer group revision", async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({groups: [buildGroup({desiredRevision: 2, title: "Older group"})]}), {status: 200}),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({session: buildSession(), captureWorkspace: "variation"}), {status: 200}));
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({desiredRevision: 3, title: "Newer group"})]}
        refreshIntervalMs={20}
      />,
    );

    await act(async () => await vi.advanceTimersByTimeAsync(20));
    expect(screen.getAllByText("Newer group").length).toBeGreaterThan(0);
    expect(screen.queryByText("Older group")).toBeNull();
  });

  it("renders copy inspection fields and replaces the group after representative CAS", async () => {
    const variation = buildVariation();
    const updatedVariation = buildVariation({
      representativeCopyId: "copy-2",
      copies: variation.copies.map((copy) => ({
        ...copy,
        isRepresentative: copy.copyId === "copy-2",
      })),
    });
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(buildGroup({variations: [updatedVariation], variationCount: 1})), {status: 200}),
    );

    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations: [variation], variationCount: 1})]}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getAllByText("Near Mint Or Better").length).toBe(2);
    expect(screen.getByText("Light edge wear")).not.toBeNull();
    expect(screen.getAllByText("Captured copy").length).toBe(2);
    expect(screen.getByRole("img", {name: "Front image for copy copy-1"}).getAttribute("src")).toBe(
      "https://images.example/copy-1/front.jpg",
    );
    expect(screen.getByRole("img", {name: "Front image for copy copy-2"})).not.toBeNull();

    fireEvent.click(screen.getByRole("button", {name: "Use as representative"}));
    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/variation-listings/11111111-1111-4111-8111-111111111111/variations/variation-1/representative-copy",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({expectedDesiredRevision: 3, copyId: "copy-2"}),
      }),
    );
    expect(screen.getByText("Representative")).not.toBeNull();
    expect(screen.getAllByRole("button", {name: "Use as representative"})).toHaveLength(1);
  });

  it.each([
    {label: "two sellable B=2, C=1", quantities: [2, 1], disabled: [false, true]},
    {label: "two sellable B=1, C=1", quantities: [1, 1], disabled: [true, true]},
    {label: "three sellable A=1, B=1, C=1", quantities: [1, 1, 1], disabled: [false, false, false]},
    {label: "already projected zero A=0, B=1, C=1", quantities: [0, 1, 1], disabled: [true, true, true]},
    {label: "staged decrement B=2→1, C=1", quantities: [1, 1], disabled: [true, true], pending: true},
  ])("guards quantity decrement when $label", async ({quantities, disabled, pending}) => {
    const variations = quantities.map((_, index) => buildVariation({
      variationId: `variation-guard-${index}`,
      sku: `BSKBL-McGrady-000${index + 1}`,
      position: index,
      quantityAdjustmentCounter: pending && index === 0 ? -1 : 0,
    }));
    const group = buildGroup({
      lifecycleState: "active",
      desiredRevision: 3,
      lastConfirmedRevision: 3,
      variations,
      variationCount: variations.length,
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: false},
    });
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      groupId: group.groupId,
      desiredRevision: group.desiredRevision,
      lastConfirmedRevision: group.lastConfirmedRevision,
      variations: variations.map((variation, index) => ({
        variationId: variation.variationId,
        sku: variation.sku,
        ebayQuantity: pending && index === 0 ? 2 : quantities[index],
        pendingAdjustment: pending && index === 0 ? -1 : 0,
        afterPublish: quantities[index],
      })),
    }), {status: 200}));

    render(<VariationInventoryPanel
      group={group}
      intakeSession={buildSession()}
      writesBlocked={false}
      onMutationStateChange={vi.fn()}
      onRefreshGroup={vi.fn(async () => true)}
      onArmDuplicate={vi.fn()}
      onGroupUpdated={vi.fn()}
      duplicateCaptureAvailable={false}
      copyConditionToken={null}
      copyConditionOptions={[]}
      conditionChangesLocked={false}
      onCopyConditionChange={vi.fn()}
      pendingConditionToken={null}
    />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    for (const [index, variation] of variations.entries()) {
      const button = screen.getByRole("button", {name: `Decrease sellable quantity for ${variation.sku}`});
      expect(button).toHaveProperty("disabled", disabled[index]);
      if (disabled[index]) fireEvent.click(button);
    }
    expect(fetchMock.mock.calls.some(([url]) => typeof url === "string" && url.includes("/quantity-adjustment"))).toBe(false);
  });

  it("refreshes authoritative quantity and stages +1 locally without publishing", async () => {
    const original = buildVariation({quantityAdjustmentCounter: 0});
    const active = buildGroup({
      lifecycleState: "active",
      desiredRevision: 3,
      lastConfirmedRevision: 3,
      variations: [original],
      variationCount: 1,
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: false},
    });
    const quantityStatus = {
      groupId: active.groupId,
      desiredRevision: 3,
      lastConfirmedRevision: 3,
      variations: [{
        variationId: original.variationId,
        sku: original.sku,
        ebayQuantity: 1,
        pendingAdjustment: 0,
        afterPublish: 1,
      }],
    };
    const updated = buildGroup({
      ...active,
      desiredRevision: 4,
      variations: [buildVariation({quantityAdjustmentCounter: 1})],
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: true},
    });
    let resolveAdjustment: ((response: Response) => void) | undefined;
    const adjustmentResponse = new Promise<Response>((resolve) => { resolveAdjustment = resolve; });
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(quantityStatus), {status: 200}))
      .mockReturnValueOnce(adjustmentResponse)
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ...quantityStatus,
        desiredRevision: 4,
        variations: [{...quantityStatus.variations[0], pendingAdjustment: 1, afterPublish: 2}],
      }), {status: 200}));

    render(
      <VariationListingsWorkspace
        initialGroups={[active]}
        initialIntakeSession={buildSession()}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.queryByRole("button", {name: `Increase sellable quantity for ${original.sku}`})).toBeNull();
    await act(async () => await Promise.resolve());

    expect(screen.getByLabelText(`eBay quantity for ${original.sku}`).textContent).toContain("1");
    expect(screen.getByLabelText(`Pending quantity adjustment for ${original.sku}`).textContent).toContain("+0");
    expect(screen.getByLabelText(`Projected quantity after publish for ${original.sku}`).textContent).toContain("1");

    fireEvent.click(screen.getByRole("button", {name: `Increase sellable quantity for ${original.sku}`}));
    await act(async () => await Promise.resolve());

    expect(screen.getByRole("button", {name: "Publish Changes"})).toHaveProperty("disabled", true);
    resolveAdjustment?.(new Response(JSON.stringify(updated), {status: 200}));
    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/variation-listings/${active.groupId}/variations/${original.variationId}/quantity-adjustment`,
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({expectedDesiredRevision: 3, delta: 1}),
      }),
    );
    expect(screen.getByLabelText(`eBay quantity for ${original.sku}`).textContent).toContain("1");
    expect(screen.getByLabelText(`Pending quantity adjustment for ${original.sku}`).textContent).toContain("+1");
    expect(screen.getByLabelText(`Projected quantity after publish for ${original.sku}`).textContent).toContain("2");
    expect(screen.getByRole("button", {name: "Publish Changes"})).toHaveProperty("disabled", false);
    expect(fetchMock.mock.calls.some(([url]) => typeof url === "string" && url.includes("/actions/publish-changes"))).toBe(false);
  });

  it("requires exact zero eligibility and one combined no-stock/no-restock confirmation before staging, then allows cancellation without publishing", async () => {
    const {group, status, survivorA, survivorB, target} = buildSoldOutRemovalFixture();
    const staged = buildGroup({
      ...group,
      desiredRevision: 4,
      variations: [{...target, pendingRemovalAt: "2026-10-22T20:00:00.000Z"}, survivorA, survivorB],
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: true},
    });
    const cancelled = buildGroup({
      ...staged,
      desiredRevision: 5,
      variations: [{...target, pendingRemovalAt: null}, survivorA, survivorB],
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: true},
    });
    let resolveReload: ((response: Response) => void) | undefined;
    const reload = new Promise<Response>((resolve) => { resolveReload = resolve; });
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(status(3, true)), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify(staged), {status: 200}))
      .mockReturnValueOnce(reload)
      .mockResolvedValueOnce(new Response(JSON.stringify(cancelled), {status: 200}))
      .mockResolvedValue(new Response(JSON.stringify(status(5, false)), {status: 200}));

    render(<VariationListingsWorkspace initialGroups={[group]} initialIntakeSession={buildSession()} refreshIntervalMs={0} />);
    await act(async () => await Promise.resolve());

    const remove = screen.getAllByRole("button", {name: "Remove sold-out SKU"})[0]!;
    expect(remove).toHaveProperty("disabled", false);
    fireEvent.click(remove);
    const confirm = screen.getByRole("button", {name: "Confirm stage removal"});
    expect(confirm).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByLabelText(`I confirm no physical copies of ${target.sku} remain and I will not restock this SKU.`));
    expect(confirm).toHaveProperty("disabled", false);
    fireEvent.click(screen.getByRole("button", {name: "Keep SKU"}));
    expect(screen.queryByRole("button", {name: "Confirm stage removal"})).toBeNull();
    fireEvent.click(screen.getAllByRole("button", {name: "Remove sold-out SKU"})[0]!);
    fireEvent.click(screen.getByLabelText(`I confirm no physical copies of ${target.sku} remain and I will not restock this SKU.`));
    expect(screen.getByRole("button", {name: "Confirm stage removal"})).toHaveProperty("disabled", false);
    fireEvent.click(screen.getByRole("button", {name: "Confirm stage removal"}));
    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/variation-listings/${group.groupId}/variations/${target.variationId}/permanent-removal`,
      expect.objectContaining({method: "PATCH", body: JSON.stringify({expectedDesiredRevision: 3, remove: true})}),
    );
    expect(fetchMock.mock.calls.some(([url]) => typeof url === "string" && url.includes("/actions/publish-changes"))).toBe(false);
    expect(screen.getByText(`Removal staged locally for ${target.sku}. No eBay change yet. Use Publish Changes to remove the zero-stock SKU, or Cancel removal.`)).not.toBeNull();
    expect(screen.getAllByRole("button", {name: "Save price"}).every((button) => (button as HTMLButtonElement).disabled)).toBe(true);

    const cancel = screen.getByRole("button", {name: "Cancel removal"}) as HTMLButtonElement;
    expect(cancel.disabled).toBe(false);
    fireEvent.click(cancel);
    await act(async () => await Promise.resolve());
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/variation-listings/${group.groupId}/variations/${target.variationId}/permanent-removal`,
      expect.objectContaining({method: "PATCH", body: JSON.stringify({expectedDesiredRevision: 4, remove: false})}),
    );
    resolveReload?.(new Response(JSON.stringify(status(4, false)), {status: 200}));
  });

  it("clears an armed sold-out confirmation when the desired revision changes", async () => {
    const {group, status, target} = buildSoldOutRemovalFixture();
    fetchMock.mockResolvedValue(new Response(JSON.stringify(status(3, true)), {status: 200}));
    const panelProps: ComponentProps<typeof VariationInventoryPanel> = {
      group,
      intakeSession: buildSession(),
      writesBlocked: false,
      onMutationStateChange: vi.fn(),
      onRefreshGroup: vi.fn(async () => true),
      onArmDuplicate: vi.fn(),
      onGroupUpdated: vi.fn(),
      duplicateCaptureAvailable: false,
      copyConditionToken: null,
      copyConditionOptions: [],
      conditionChangesLocked: false,
      onCopyConditionChange: vi.fn(),
      pendingConditionToken: null,
    };
    const {rerender} = render(<VariationInventoryPanel {...panelProps} />);
    await act(async () => await Promise.resolve());
    fireEvent.click(screen.getAllByRole("button", {name: "Remove sold-out SKU"})[0]!);
    fireEvent.click(screen.getByLabelText(`I confirm no physical copies of ${target.sku} remain and I will not restock this SKU.`));
    expect(screen.getByRole("button", {name: "Confirm stage removal"})).toHaveProperty("disabled", false);

    rerender(<VariationInventoryPanel {...panelProps} group={{...group, desiredRevision: 4}} />);
    await act(async () => await Promise.resolve());
    expect(screen.queryByRole("button", {name: "Confirm stage removal"})).toBeNull();
  });

  it.each([
    ["missing", undefined],
    ["non-boolean", "true"],
    ["false", false],
  ])("fails closed when the zero-quantity removal hint is %s", async (_label, eligible) => {
    const {group, status} = buildSoldOutRemovalFixture();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(status(3, eligible)), {status: 200}));

    render(<VariationListingsWorkspace initialGroups={[group]} initialIntakeSession={buildSession()} refreshIntervalMs={0} />);
    await act(async () => await Promise.resolve());

    expect(screen.getAllByRole("button", {name: "Remove sold-out SKU"}).every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
    expect(fetchMock.mock.calls.some(([url]) => typeof url === "string" && url.includes("/permanent-removal"))).toBe(false);
  });

  it("reloads eligibility after a Sidecar conflict without auto-publishing", async () => {
    const {group, status, target} = buildSoldOutRemovalFixture();
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(status(3, true)), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({error: "eBay quantities no longer zero"}), {status: 409}))
      .mockResolvedValueOnce(new Response(JSON.stringify(status(3, true)), {status: 200}));

    render(<VariationListingsWorkspace initialGroups={[group]} initialIntakeSession={buildSession()} refreshIntervalMs={0} />);
    await act(async () => await Promise.resolve());
    fireEvent.click(screen.getAllByRole("button", {name: "Remove sold-out SKU"})[0]!);
    fireEvent.click(screen.getByLabelText(`I confirm no physical copies of ${target.sku} remain and I will not restock this SKU.`));
    fireEvent.click(screen.getByRole("button", {name: "Confirm stage removal"}));
    await act(async () => await Promise.resolve());

    expect(screen.getByText("eBay quantities no longer zero")).not.toBeNull();
    expect(fetchMock.mock.calls.filter(([url]) => typeof url === "string" && url.includes("/quantity-status"))).toHaveLength(2);
    expect(fetchMock.mock.calls.some(([url]) => typeof url === "string" && url.includes("/actions/publish-changes"))).toBe(false);
    expect(screen.getAllByRole("button", {name: "Remove sold-out SKU"})[0]).toHaveProperty("disabled", false);
  });

  it("rejects a malformed staged survivor set and reloads the bucket before releasing locks", async () => {
    const {group, status, survivorA, target} = buildSoldOutRemovalFixture();
    const malformed = {
      ...group,
      desiredRevision: 4,
      variations: [{...target, pendingRemovalAt: "2026-10-22T20:00:00.000Z"}, survivorA, survivorA],
    };
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(status(3, true)), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify(malformed), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [group]}), {status: 200}))
      .mockResolvedValue(new Response(JSON.stringify(status(3, true)), {status: 200}));

    render(<VariationListingsWorkspace initialGroups={[group]} initialIntakeSession={buildSession()} refreshIntervalMs={0} />);
    await act(async () => await Promise.resolve());
    fireEvent.click(screen.getAllByRole("button", {name: "Remove sold-out SKU"})[0]!);
    fireEvent.click(screen.getByLabelText(`I confirm no physical copies of ${target.sku} remain and I will not restock this SKU.`));
    fireEvent.click(screen.getByRole("button", {name: "Confirm stage removal"}));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledWith("/api/variation-listings", expect.objectContaining({cache: "no-store"}));
    expect(screen.getByText("Removal staging outcome was unknown; current bucket state was reloaded. Review it before retrying.")).not.toBeNull();
    expect(screen.getByRole("button", {name: "Refresh eBay qty"})).toHaveProperty("disabled", false);
  });

  it("disables Arm capture for a pending-removal bucket while preserving Disarm", () => {
    const {group, target} = buildSoldOutRemovalFixture();
    const pending = buildGroup({
      ...group,
      variations: [{...target, pendingRemovalAt: "2026-10-22T20:00:00.000Z"}, ...group.variations.slice(1)],
      desiredRevision: 4,
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: true},
    });
    render(
      <VariationListingsWorkspace
        initialGroups={[pending]}
        initialIntakeSession={buildSession({mode: "new_variation", targetGroupId: pending.groupId})}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByRole("button", {name: "Arm capture"})).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", {name: "Disarm"})).toHaveProperty("disabled", false);
    expect(fetchMock.mock.calls.some(([url]) => typeof url === "string" && url.includes("/intake-session"))).toBe(false);
  });

  it.each([
    ["omitted group", () => ({groups: []})],
    ["stale revision", (group: VariationListingGroup) => ({groups: [buildGroup({...group, desiredRevision: group.desiredRevision - 1})]})],
    ["foreign group", () => ({groups: [buildGroup({groupId: "22222222-2222-4222-8222-222222222222"})]})],
    ["survivor identity change", (group: VariationListingGroup) => ({groups: [buildGroup({
      ...group,
      desiredRevision: group.desiredRevision + 1,
      variations: group.variations.map((variation, index) => index === 1 ? {...variation, variationId: "foreign-survivor"} : index === 0 ? {...variation, pendingRemovalAt: "2026-10-22T20:00:00.000Z"} : variation),
    })]})],
    ["survivor SKU change", (group: VariationListingGroup) => ({groups: [buildGroup({
      ...group,
      desiredRevision: group.desiredRevision + 1,
      variations: group.variations.map((variation, index) => index === 1 ? {...variation, sku: "BSKBL-McGrady-foreign"} : index === 0 ? {...variation, pendingRemovalAt: "2026-10-22T20:00:00.000Z"} : variation),
    })]})],
    ["contradictory staged marker", (group: VariationListingGroup) => ({groups: [buildGroup({
      ...group,
      desiredRevision: group.desiredRevision + 1,
      variations: group.variations.map((variation, index) => index === 0 ? {...variation, pendingRemovalAt: null} : variation),
    })]})],
  ])("keeps the removal lock for an ambiguous %s refresh", async (_label, buildRefreshPayload) => {
    const {group, status, target} = buildSoldOutRemovalFixture();
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(status(3, true)), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify(buildRefreshPayload(group)), {status: 200}));

    render(<VariationListingsWorkspace initialGroups={[group]} initialIntakeSession={buildSession()} refreshIntervalMs={0} />);
    await act(async () => await Promise.resolve());
    fireEvent.click(screen.getAllByRole("button", {name: "Remove sold-out SKU"})[0]!);
    fireEvent.click(screen.getByLabelText(`I confirm no physical copies of ${target.sku} remain and I will not restock this SKU.`));
    fireEvent.click(screen.getByRole("button", {name: "Confirm stage removal"}));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText("Removal staging outcome is unknown or its authoritative group revision/removal state could not be verified. Controls remain locked; reload the page and inspect the SKU before any further action.")).not.toBeNull();
    expect(screen.getByRole("button", {name: "Arm capture"})).toHaveProperty("disabled", true);
    expect(screen.getAllByRole("button", {name: "Remove sold-out SKU"})[0]).toHaveProperty("disabled", true);
  });

  it("keeps the removal lock when local state advances during an ambiguous response", async () => {
    const {group, status, target} = buildSoldOutRemovalFixture();
    let resolveStage: ((response: Response) => void) | undefined;
    const pendingStage = new Promise<Response>((resolve) => { resolveStage = resolve; });
    const collision = buildGroup({
      ...group,
      desiredRevision: 4,
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: true},
    });
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(status(3, true)), {status: 200}))
      .mockReturnValueOnce(pendingStage)
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [collision]}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [group]}), {status: 200}));

    render(<VariationListingsWorkspace initialGroups={[group]} initialIntakeSession={buildSession()} refreshIntervalMs={20} />);
    await act(async () => await Promise.resolve());
    fireEvent.click(screen.getAllByRole("button", {name: "Remove sold-out SKU"})[0]!);
    fireEvent.click(screen.getByLabelText(`I confirm no physical copies of ${target.sku} remain and I will not restock this SKU.`));
    fireEvent.click(screen.getByRole("button", {name: "Confirm stage removal"}));
    await act(async () => await vi.advanceTimersByTimeAsync(20));
    resolveStage?.(new Response(JSON.stringify({}), {status: 200}));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText("Removal staging outcome is unknown or its authoritative group revision/removal state could not be verified. Controls remain locked; reload the page and inspect the SKU before any further action.")).not.toBeNull();
    expect(screen.getByRole("button", {name: "Arm capture"})).toHaveProperty("disabled", true);
  });

  it("accepts an exact +1 staged target from a fresh authoritative refresh", async () => {
    const {group, status, target} = buildSoldOutRemovalFixture();
    const staged = buildGroup({
      ...group,
      desiredRevision: 4,
      variations: [{...target, pendingRemovalAt: "2026-10-22T20:00:00.000Z"}, ...group.variations.slice(1)],
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: true},
    });
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(status(3, true)), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [staged]}), {status: 200}));

    render(<VariationListingsWorkspace initialGroups={[group]} initialIntakeSession={buildSession()} refreshIntervalMs={0} />);
    await act(async () => await Promise.resolve());
    fireEvent.click(screen.getAllByRole("button", {name: "Remove sold-out SKU"})[0]!);
    fireEvent.click(screen.getByLabelText(`I confirm no physical copies of ${target.sku} remain and I will not restock this SKU.`));
    fireEvent.click(screen.getByRole("button", {name: "Confirm stage removal"}));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText("Removal staging outcome was unknown; current bucket state was reloaded. Review it before retrying.")).not.toBeNull();
    expect(screen.getByRole("button", {name: "Arm capture"})).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", {name: "Cancel removal"})).toHaveProperty("disabled", false);
  });

  it("does not expose manual quantity controls for an unconfirmed active variation", async () => {
    const variation = buildVariation();
    const active = buildGroup({
      lifecycleState: "active",
      desiredRevision: 4,
      lastConfirmedRevision: 3,
      variations: [variation],
      variationCount: 1,
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: true},
    });
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      groupId: active.groupId,
      desiredRevision: 4,
      lastConfirmedRevision: 3,
      variations: [],
    }), {status: 200}));

    render(
      <VariationListingsWorkspace
        initialGroups={[active]}
        initialIntakeSession={buildSession()}
        refreshIntervalMs={0}
      />,
    );

    await act(async () => await Promise.resolve());

    expect(screen.getByText("Quantity controls available after first remote confirmation")).not.toBeNull();
    expect(screen.queryByRole("button", {name: `Increase sellable quantity for ${variation.sku}`})).toBeNull();
    expect(screen.queryByRole("button", {name: `Decrease sellable quantity for ${variation.sku}`})).toBeNull();
  });

  it("fails closed on an out-of-range authoritative quantity payload", async () => {
    const variation = buildVariation();
    const active = buildGroup({
      lifecycleState: "active",
      desiredRevision: 3,
      lastConfirmedRevision: 3,
      variations: [variation],
      variationCount: 1,
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: false},
    });
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      groupId: active.groupId,
      desiredRevision: 3,
      lastConfirmedRevision: 3,
      variations: [{
        variationId: variation.variationId,
        sku: variation.sku,
        ebayQuantity: 2147483648,
        pendingAdjustment: 0,
        afterPublish: 2147483648,
      }],
    }), {status: 200}));

    render(
      <VariationListingsWorkspace
        initialGroups={[active]}
        initialIntakeSession={buildSession()}
        refreshIntervalMs={0}
      />,
    );

    await act(async () => await Promise.resolve());

    expect(screen.getByText(/eBay quantity unavailable:/)).not.toBeNull();
    expect(screen.queryByRole("button", {name: `Increase sellable quantity for ${variation.sku}`})).toBeNull();
    expect(screen.queryByRole("button", {name: `Decrease sellable quantity for ${variation.sku}`})).toBeNull();
  });

  it("ignores quantity responses from a previous group selection", async () => {
    const groupA = buildGroup({
      lifecycleState: "active",
      lastConfirmedRevision: 3,
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: false},
      variations: [buildVariation({sku: "BSKBL-A-000243"})],
      variationCount: 1,
    });
    const groupB = buildGroup({
      groupId: "22222222-2222-4222-8222-222222222222",
      groupKey: "VL-G-22222222222242228222222222222222",
      lifecycleState: "active",
      lastConfirmedRevision: 3,
      title: "Other cards",
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: false},
      variations: [buildVariation({sku: "BSKBL-B-000243"})],
      variationCount: 1,
    });
    let resolveFirst: ((response: Response) => void) | undefined;
    let resolveSecond: ((response: Response) => void) | undefined;
    let resolveThird: ((response: Response) => void) | undefined;
    const first = new Promise<Response>((resolve) => { resolveFirst = resolve; });
    const second = new Promise<Response>((resolve) => { resolveSecond = resolve; });
    const third = new Promise<Response>((resolve) => { resolveThird = resolve; });
    const status = (group: VariationListingGroup, variation: VariationListingVariation, ebayQuantity: number) => ({
      groupId: group.groupId,
      desiredRevision: group.desiredRevision,
      lastConfirmedRevision: group.lastConfirmedRevision,
      variations: [{variationId: variation.variationId, sku: variation.sku, ebayQuantity, pendingAdjustment: 0, afterPublish: ebayQuantity}],
    });
    fetchMock.mockReturnValueOnce(first).mockReturnValueOnce(second).mockReturnValueOnce(third);

    render(
      <VariationListingsWorkspace
        initialGroups={[groupA, groupB]}
        initialIntakeSession={buildSession()}
        refreshIntervalMs={0}
      />,
    );
    await act(async () => await Promise.resolve());
    fireEvent.click(screen.getByRole("button", {name: "Select bucket"}));
    await act(async () => await Promise.resolve());
    fireEvent.click(screen.getByRole("button", {name: "Select bucket"}));
    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledTimes(3);
    resolveFirst?.(new Response(JSON.stringify(status(groupA, groupA.variations[0], 9)), {status: 200}));
    resolveSecond?.(new Response(JSON.stringify(status(groupB, groupB.variations[0], 8)), {status: 200}));
    await act(async () => await Promise.resolve());
    expect(screen.queryByLabelText(`eBay quantity for ${groupA.variations[0].sku}`)).toBeNull();
    expect(screen.queryByLabelText(`eBay quantity for ${groupB.variations[0].sku}`)).toBeNull();

    resolveThird?.(new Response(JSON.stringify(status(groupA, groupA.variations[0], 1)), {status: 200}));
    await act(async () => await Promise.resolve());
    expect(screen.getByLabelText(`eBay quantity for ${groupA.variations[0].sku}`).textContent).toContain("1");
  });

  it("fails closed when authoritative quantity identity does not match the selected variation", async () => {
    const variation = buildVariation();
    const active = buildGroup({
      lifecycleState: "active",
      lastConfirmedRevision: 3,
      variations: [variation],
      variationCount: 1,
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: false},
    });
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      groupId: active.groupId,
      desiredRevision: active.desiredRevision,
      lastConfirmedRevision: active.lastConfirmedRevision,
      variations: [{variationId: variation.variationId, sku: "wrong-sku", ebayQuantity: 1, pendingAdjustment: 0, afterPublish: 1}],
    }), {status: 200}));

    render(
      <VariationListingsWorkspace
        initialGroups={[active]}
        initialIntakeSession={buildSession()}
        refreshIntervalMs={0}
      />,
    );
    await act(async () => await Promise.resolve());

    expect(screen.getByText(/eBay quantity unavailable:/)).not.toBeNull();
    expect(screen.queryByRole("button", {name: `Increase sellable quantity for ${variation.sku}`})).toBeNull();
    expect(screen.queryByRole("button", {name: `Decrease sellable quantity for ${variation.sku}`})).toBeNull();
  });

  it("stages an active variation price through the nine-tier dropdown without publishing", async () => {
    const original = buildVariation({priceAmount: 0.99});
    const active = buildGroup({
      lifecycleState: "active",
      desiredRevision: 3,
      lastConfirmedRevision: 3,
      variations: [original],
      variationCount: 1,
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: false},
    });
    const updated = buildGroup({
      ...active,
      desiredRevision: 4,
      lastConfirmedRevision: 3,
      variations: [buildVariation({priceAmount: 1.49, pendingPriceOrQuantityChange: true})],
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: true},
    });
    let resolvePrice: ((response: Response) => void) | undefined;
    const priceResponse = new Promise<Response>((resolve) => { resolvePrice = resolve; });
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({
        groupId: active.groupId,
        desiredRevision: active.desiredRevision,
        lastConfirmedRevision: active.lastConfirmedRevision,
        variations: [{variationId: original.variationId, sku: original.sku, ebayQuantity: 1, pendingAdjustment: 0, afterPublish: 1}],
      }), {status: 200}))
      .mockReturnValueOnce(priceResponse);

    render(
      <VariationListingsWorkspace
        initialGroups={[active]}
        initialIntakeSession={buildSession()}
        refreshIntervalMs={0}
      />,
    );
    await act(async () => await Promise.resolve());

    const priceSelect = screen.getByRole("combobox", {name: `Price for ${original.sku}`}) as HTMLSelectElement;
    expect(Array.from(priceSelect.options).map((option) => option.textContent)).toEqual([
      "$0.99", "$1.49", "$1.99", "$2.49", "$2.99", "$3.49", "$3.99", "$4.49", "$4.99",
    ]);
    expect(priceSelect.value).toBe("0.99");
    expect(screen.getByRole("button", {name: "Save price"})).toHaveProperty("disabled", true);

    fireEvent.change(priceSelect, {target: {value: "1.49"}});
    fireEvent.click(screen.getByRole("button", {name: "Save price"}));
    await act(async () => await Promise.resolve());

    expect(screen.getByRole("button", {name: "Publish Changes"})).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", {name: "Capture duplicate"})).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", {name: "Use as representative"}));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    resolvePrice?.(new Response(JSON.stringify(updated), {status: 200}));
    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/variation-listings/${active.groupId}/variations/${original.variationId}/price`,
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({expectedDesiredRevision: 3, priceAmount: 1.49}),
      }),
    );
    expect(priceSelect.value).toBe("1.49");
    expect(screen.getByLabelText(`eBay quantity for ${original.sku}`).textContent).toContain("1");
    expect(screen.getByText(/Price and quantity edits are staged locally\. Use Publish Changes to update eBay/)).not.toBeNull();
    expect(screen.getByRole("button", {name: "Publish Changes"})).toHaveProperty("disabled", false);

    const quantityUpdated = buildGroup({
      ...updated,
      desiredRevision: 5,
      variations: [buildVariation({priceAmount: 1.49, quantityAdjustmentCounter: 1})],
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: true},
    });
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(quantityUpdated), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        groupId: active.groupId, desiredRevision: 5, lastConfirmedRevision: 3,
        variations: [{variationId: original.variationId, sku: original.sku, ebayQuantity: 1, pendingAdjustment: 1, afterPublish: 2}],
      }), {status: 200}));
    fireEvent.click(screen.getByRole("button", {name: `Increase sellable quantity for ${original.sku}`}));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });

    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls.filter(([url]) => typeof url === "string" && url.includes("/quantity-status"))).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/variation-listings/${active.groupId}/variations/${original.variationId}/quantity-adjustment`,
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({expectedDesiredRevision: 4, delta: 1}),
      }),
    );
    expect(screen.getByLabelText(`Pending quantity adjustment for ${original.sku}`).textContent).toContain("+1");
  });

  it("shows the staging banner only for the affected child and clears it after confirmed refresh", async () => {
    const a = buildVariation({priceAmount: 1.49, pendingPriceOrQuantityChange: true});
    const b = buildVariation({variationId: "variation-2", sku: "BSKBL-McGrady-000244", pendingPriceOrQuantityChange: false});
    const active = buildGroup({
      lifecycleState: "active",
      desiredRevision: 4,
      lastConfirmedRevision: 3,
      variations: [a, b],
      variationCount: 2,
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: true},
    });
    const confirmed = buildGroup({
      ...active,
      desiredRevision: 4,
      lastConfirmedRevision: 4,
      variations: [
        {...a, pendingPriceOrQuantityChange: false},
        b,
      ],
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: false},
      updatedAt: "2026-09-02T15:06:00.000Z",
    });
    fetchMock
      .mockResolvedValueOnce(new Response(null, {status: 503}))
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [confirmed]}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({session: buildSession(), captureWorkspace: "variation"}), {status: 200}));
    render(<VariationListingsWorkspace initialGroups={[active]} initialIntakeSession={buildSession()} refreshIntervalMs={20} />);
    expect(screen.getAllByText(/Price and quantity edits are staged locally/)).toHaveLength(1);
    await act(async () => await vi.advanceTimersByTimeAsync(20));
    expect(screen.queryByText(/Price and quantity edits are staged locally/)).toBeNull();
  });

  it("clears the staging banner after a net-zero refresh without affecting its sibling", async () => {
    const staged = buildGroup({
      lifecycleState: "active",
      desiredRevision: 5,
      lastConfirmedRevision: 3,
      variations: [
        buildVariation({priceAmount: 1.49, pendingPriceOrQuantityChange: true}),
        buildVariation({variationId: "variation-2", sku: "BSKBL-McGrady-000244", pendingPriceOrQuantityChange: false}),
      ],
      variationCount: 2,
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: true},
    });
    const reverted = buildGroup({
      ...staged,
      desiredRevision: 6,
      variations: staged.variations.map((variation) => ({...variation, pendingPriceOrQuantityChange: false})),
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: false},
      updatedAt: "2026-09-02T15:06:00.000Z",
    });
    fetchMock
      .mockResolvedValueOnce(new Response(null, {status: 503}))
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [reverted]}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({session: buildSession(), captureWorkspace: "variation"}), {status: 200}));
    render(<VariationListingsWorkspace initialGroups={[staged]} initialIntakeSession={buildSession()} refreshIntervalMs={20} />);
    expect(screen.getAllByText(/Price and quantity edits are staged locally/)).toHaveLength(1);
    await act(async () => await vi.advanceTimersByTimeAsync(20));
    expect(screen.queryByText(/Price and quantity edits are staged locally/)).toBeNull();
  });

  it("does not show a staging banner from unknown per-child evidence", () => {
    const unknown = buildGroup({
      lifecycleState: "active",
      desiredRevision: 4,
      lastConfirmedRevision: 3,
      variations: [
        buildVariation({pendingPriceOrQuantityChange: null}),
        buildVariation({variationId: "variation-2", sku: "BSKBL-McGrady-000244"}),
      ],
      variationCount: 2,
      validation: {blockers: [], initialPublicationReady: false, hasPendingChanges: true},
    });
    render(<VariationListingsWorkspace initialGroups={[unknown]} initialIntakeSession={buildSession()} refreshIntervalMs={0} />);
    expect(screen.queryByText(/Price and quantity edits are staged locally/)).toBeNull();
  });

  it("keeps a failed price edit selected and does not mutate other variations", async () => {
    const original = buildVariation({priceAmount: 0.99});
    const sibling = buildVariation({
      variationId: "variation-2",
      sku: "BSKBL-McGrady-000244",
      priceAmount: 2.49,
    });
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({error: "Revision conflict"}), {status: 409}));

    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations: [original, sibling], variationCount: 2})]}
        initialIntakeSession={buildSession()}
        refreshIntervalMs={0}
      />,
    );

    const priceSelect = screen.getByRole("combobox", {name: `Price for ${original.sku}`}) as HTMLSelectElement;
    fireEvent.change(priceSelect, {target: {value: "4.99"}});
    fireEvent.click(screen.getAllByRole("button", {name: "Save price"})[0]!);
    await act(async () => await Promise.resolve());

    expect(screen.getByText("Revision conflict")).not.toBeNull();
    expect(priceSelect.value).toBe("4.99");
    expect((screen.getByRole("combobox", {name: `Price for ${sibling.sku}`}) as HTMLSelectElement).value).toBe("2.49");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("requires explicit rebasing before saving a price draft after a revision change", async () => {
    const variation = buildVariation({priceAmount: 0.99});
    const refreshed = buildGroup({
      desiredRevision: 4,
      variations: [variation],
      variationCount: 1,
    });
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [refreshed]}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({session: buildSession(), captureWorkspace: "variation"}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify(buildGroup({
        ...refreshed,
        desiredRevision: 5,
        variations: [buildVariation({priceAmount: 4.99})],
      })), {status: 200}));

    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations: [variation], variationCount: 1})]}
        initialIntakeSession={buildSession()}
        refreshIntervalMs={20}
      />,
    );

    const priceSelect = screen.getByRole("combobox", {name: `Price for ${variation.sku}`}) as HTMLSelectElement;
    fireEvent.change(priceSelect, {target: {value: "4.99"}});
    await act(async () => await vi.advanceTimersByTimeAsync(20));

    expect(screen.getByText(/reconfirm this price against the latest revision/i)).not.toBeNull();
    expect(screen.getByRole("button", {name: /Keep \$4\.99 and use latest revision/})).not.toBeNull();
    expect(screen.getByRole("button", {name: "Save price"})).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByRole("button", {name: /Keep \$4\.99 and use latest revision/}));
    expect(screen.getByRole("button", {name: "Save price"})).toHaveProperty("disabled", false);
    fireEvent.click(screen.getByRole("button", {name: "Save price"}));
    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/variation-listings/${refreshed.groupId}/variations/${variation.variationId}/price`,
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({expectedDesiredRevision: 4, priceAmount: 4.99}),
      }),
    );
  });

  it("blocks variation writes while Publish Changes is in flight", async () => {
    const variation = buildVariation({priceAmount: 0.99});
    const active = buildGroup({
      lifecycleState: "active",
      desiredRevision: 3,
      lastConfirmedRevision: 3,
      variations: [variation],
      variationCount: 1,
    });
    let resolveAction: ((response: Response) => void) | undefined;
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({
        groupId: active.groupId,
        desiredRevision: active.desiredRevision,
        lastConfirmedRevision: active.lastConfirmedRevision,
        variations: [{variationId: variation.variationId, sku: variation.sku, ebayQuantity: 1, pendingAdjustment: 0, afterPublish: 1}],
      }), {status: 200}))
      .mockReturnValueOnce(new Promise<Response>((resolve) => { resolveAction = resolve; }))
      .mockResolvedValueOnce(new Response(JSON.stringify({session: buildSession(), captureWorkspace: "variation"}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        groupId: active.groupId,
        desiredRevision: 4,
        lastConfirmedRevision: 4,
        variations: [{variationId: variation.variationId, sku: variation.sku, ebayQuantity: 2, pendingAdjustment: 0, afterPublish: 2}],
      }), {status: 200}));

    render(
      <VariationListingsWorkspace
        initialGroups={[active]}
        initialIntakeSession={buildSession()}
        refreshIntervalMs={0}
      />,
    );

    fireEvent.click(screen.getByRole("button", {name: "Publish Changes"}));
    await act(async () => await Promise.resolve());
    const priceSelect = screen.getByRole("combobox", {name: `Price for ${variation.sku}`}) as HTMLSelectElement;
    expect(priceSelect).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", {name: "Save price"})).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", {name: "Refresh eBay qty"})).toHaveProperty("disabled", true);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await act(async () => {
      resolveAction?.(new Response(JSON.stringify({group: {...active, desiredRevision: 4, lastConfirmedRevision: 4, validation: {...active.validation, hasPendingChanges: false}}}), {status: 200}));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock.mock.calls.filter(([url]) => typeof url === "string" && url.includes("/quantity-status"))).toHaveLength(2);
    expect(screen.getByLabelText(`eBay quantity for ${variation.sku}`).textContent).toContain("2");
  });

  it("keeps price writes locked when polling changes the group before an ambiguous publish response", async () => {
    const variation = buildVariation({priceAmount: 0.99});
    const active = buildGroup({
      lifecycleState: "active",
      desiredRevision: 3,
      lastConfirmedRevision: 3,
      variations: [variation],
      variationCount: 1,
    });
    const polled = buildGroup({
      ...active,
      desiredRevision: 4,
      updatedAt: "2026-09-02T15:06:00.000Z",
      journal: {
        latestRevision: {
          revisionId: "publish-r1",
          capturedDesiredRevision: 4,
          operations: [],
          recovery: {
            revisionId: "publish-r1",
            retryStatus: "reconciliation_required",
            remoteState: "unknown",
            requiresReconciliation: true,
            reconciliationSupported: true,
            recommendedActions: ["reconcile_remote_state"],
          },
        },
      } as unknown as VariationListingGroup["journal"],
    });
    const cleanRefresh = buildGroup({
      ...active,
      desiredRevision: 5,
      updatedAt: "2026-09-02T15:07:00.000Z",
    });
    let resolveAction: ((response: Response) => void) | undefined;
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({
        groupId: active.groupId,
        desiredRevision: active.desiredRevision,
        lastConfirmedRevision: active.lastConfirmedRevision,
        variations: [{variationId: variation.variationId, sku: variation.sku, ebayQuantity: 1, pendingAdjustment: 0, afterPublish: 1}],
      }), {status: 200}))
      .mockReturnValueOnce(new Promise<Response>((resolve) => { resolveAction = resolve; }))
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [polled]}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({session: buildSession(), captureWorkspace: "variation"}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({session: buildSession(), captureWorkspace: "variation"}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [cleanRefresh]}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({session: buildSession(), captureWorkspace: "variation"}), {status: 200}));

    render(
      <VariationListingsWorkspace
        initialGroups={[active]}
        initialIntakeSession={buildSession()}
        refreshIntervalMs={20}
      />,
    );

    fireEvent.click(screen.getByRole("button", {name: "Publish Changes"}));
    await act(async () => await vi.advanceTimersByTimeAsync(20));
    expect(screen.getByRole("combobox", {name: `Price for ${variation.sku}`})).toHaveProperty("disabled", true);

    await act(async () => {
      resolveAction?.(new Response("not json", {status: 200}));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText("Variation listing action returned a malformed response.")).not.toBeNull();
    expect(screen.getByRole("combobox", {name: `Price for ${variation.sku}`})).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", {name: "Save price"})).toHaveProperty("disabled", true);
    expect(fetchMock.mock.calls.some(([url]) => typeof url === "string" && url.endsWith("/price"))).toBe(false);

    await act(async () => await vi.advanceTimersByTimeAsync(20));
    expect(screen.getByRole("combobox", {name: `Price for ${variation.sku}`})).toHaveProperty("disabled", false);
  });

  it("edits the buyer-facing Card selector before publication with CAS", async () => {
    const variation = buildVariation();
    const updatedGroup = buildGroup({
      desiredRevision: 5,
      variations: [buildVariation({selectorValue: "2003 Topps Chrome (updated)"})],
      variationCount: 1,
    });
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(updatedGroup), {status: 200}));
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations: [variation], variationCount: 1})]}
        refreshIntervalMs={0}
      />,
    );

    const selectorInput = screen.getByDisplayValue("2003 Topps") as HTMLInputElement;
    expect(selectorInput.disabled).toBe(false);
    fireEvent.change(selectorInput, {target: {value: "2003 Topps Chrome"}});
    fireEvent.click(screen.getByRole("button", {name: "Save selector"}));
    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/variation-listings/11111111-1111-4111-8111-111111111111/variations/variation-1/selector-value",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({expectedDesiredRevision: 3, selectorValue: "2003 Topps Chrome"}),
      }),
    );
    expect(screen.getByDisplayValue("2003 Topps Chrome (updated)")).not.toBeNull();
  });

  it("retains an unsaved selector edit across same-revision polling", async () => {
    const variation = buildVariation();
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [buildGroup({
        updatedAt: "2026-09-02T15:06:00.000Z",
        variations: [variation],
        variationCount: 1,
      })]}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({session: buildSession(), captureWorkspace: "variation"}), {status: 200}));
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations: [variation], variationCount: 1})]}
        refreshIntervalMs={20}
      />,
    );

    const selectorInput = screen.getByDisplayValue("2003 Topps") as HTMLInputElement;
    fireEvent.change(selectorInput, {target: {value: "Unsaved selector"}});
    await act(async () => await vi.advanceTimersByTimeAsync(20));

    expect(selectorInput.value).toBe("Unsaved selector");
  });

  it("shows selector length, marks persisted over-limit values, and allows correction", async () => {
    const persistedSelector = "P".repeat(66);
    const correctedSelector = "C".repeat(64);
    const updatedGroup = buildGroup({
      desiredRevision: 4,
      variations: [buildVariation({selectorValue: correctedSelector})],
      variationCount: 1,
    });
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(updatedGroup), {status: 200}));

    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations: [buildVariation({selectorValue: persistedSelector})], variationCount: 1})]}
        refreshIntervalMs={0}
      />,
    );

    const selectorInput = screen.getByDisplayValue(persistedSelector) as HTMLInputElement;
    const save = screen.getByRole("button", {name: "Save selector"});
    expect(selectorInput.maxLength).toBe(65);
    expect(selectorInput.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("66/65")).not.toBeNull();
    expect(save).toHaveProperty("disabled", true);

    fireEvent.change(selectorInput, {target: {value: "S".repeat(64)}});
    expect(selectorInput.getAttribute("aria-invalid")).toBe("false");
    expect(screen.getByText("64/65")).not.toBeNull();
    expect(save).toHaveProperty("disabled", false);

    fireEvent.change(selectorInput, {target: {value: "T".repeat(65)}});
    expect(screen.getByText("65/65")).not.toBeNull();
    expect(save).toHaveProperty("disabled", false);

    fireEvent.change(selectorInput, {target: {value: "U".repeat(66)}});
    expect(selectorInput.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("66/65")).not.toBeNull();
    expect(save).toHaveProperty("disabled", true);

    fireEvent.change(selectorInput, {target: {value: correctedSelector}});
    fireEvent.click(save);
    await act(async () => await Promise.resolve());
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/variation-listings/11111111-1111-4111-8111-111111111111/variations/variation-1/selector-value",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({expectedDesiredRevision: 3, selectorValue: correctedSelector}),
      }),
    );
  });

  it("shows a live 80-character group title counter and blocks oversized values", () => {
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        refreshIntervalMs={0}
      />,
    );

    const titleInput = screen.getByLabelText("Group title") as HTMLInputElement;
    const save = screen.getByRole("button", {name: "Save review draft"});
    expect(titleInput.maxLength).toBe(80);
    expect(screen.getByText(`${titleInput.value.length}/80`)).not.toBeNull();

    for (const length of [65, 77, 79, 80]) {
      fireEvent.change(titleInput, {target: {value: "T".repeat(length)}});
      expect(screen.getByText(`${length}/80`)).not.toBeNull();
      expect(save).toHaveProperty("disabled", false);
    }

    // An externally supplied draft can bypass the native maxLength.
    // It must not be saved until its title is corrected.
    fireEvent.change(titleInput, {target: {value: "T".repeat(81)}});
    expect(screen.getByText("81/80")).not.toBeNull();
    expect(save).toHaveProperty("disabled", true);
  });

  it("does not truncate an oversized generated group title silently", async () => {
    const variations = [
      buildVariation(),
      buildVariation({variationId: "variation-2", selectorValue: "2004 Topps", sku: "BSKBL-McGrady-000244", position: 1}),
    ];
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      groupId: "11111111-1111-4111-8111-111111111111",
      expectedDesiredRevision: 4,
      title: "T".repeat(81),
      description: "Choose your card.",
      derivedCommonEbayAspects: {Sport: ["Basketball"]},
      readiness: {ready: false, blockers: []},
      warnings: [],
    }), {status: 200}));
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations, variationCount: 2})]}
        refreshIntervalMs={0}
      />,
    );

    fireEvent.click(screen.getByRole("button", {name: "Generate group draft"}));
    await act(async () => await Promise.resolve());

    const titleInput = screen.getByLabelText("Group title") as HTMLInputElement;
    const save = screen.getByRole("button", {name: "Save review draft"});
    expect(titleInput.value).toBe("T".repeat(81));
    expect(screen.getByText("81/80")).not.toBeNull();
    expect(save).toHaveProperty("disabled", true);

    fireEvent.change(titleInput, {target: {value: "T".repeat(80)}});
    expect(screen.getByText("80/80")).not.toBeNull();
    expect(save).toHaveProperty("disabled", false);
  });

  it("locks group review inputs while generating and saves the generated draft with CAS", async () => {
    const variations = [
      buildVariation(),
      buildVariation({variationId: "variation-2", selectorValue: "2004 Topps", sku: "BSKBL-McGrady-000244", position: 1}),
    ];
    let resolveGenerate!: (response: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => { resolveGenerate = resolve; }));
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations, variationCount: 2})]}
        refreshIntervalMs={0}
      />,
    );

    fireEvent.click(screen.getByRole("button", {name: "Generate group draft"}));
    expect(screen.getByLabelText("Group title")).toHaveProperty("disabled", true);
    expect(screen.getByLabelText("Group description")).toHaveProperty("disabled", true);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/variation-listings/11111111-1111-4111-8111-111111111111/review-draft/generate",
      expect.objectContaining({method: "POST"}),
    );

    await act(async () => {
      resolveGenerate(new Response(JSON.stringify({
        groupId: "11111111-1111-4111-8111-111111111111",
        expectedDesiredRevision: 4,
        title: "2003 Topps Basketball",
        description: "Choose your card from this group.",
        derivedCommonEbayAspects: {Sport: "Basketball"},
        readiness: {ready: false, blockers: ["Missing common aspect"]},
        warnings: [],
      }), {status: 200}));
      await Promise.resolve();
    });

    expect(screen.getByLabelText("Group title")).toHaveProperty("value", "2003 Topps Basketball");
    expect(screen.getByLabelText("Group description")).toHaveProperty("value", "Choose your card from this group.");
    expect(screen.getByText("Group eBay aspects")).not.toBeNull();
    expect(screen.getByText("Sport")).not.toBeNull();
    expect(screen.getByText("Basketball")).not.toBeNull();
    const savedGroup = buildGroup({
      desiredRevision: 5,
      title: "2003 Topps Basketball",
      description: "Choose your card from this group.",
      derivedCommonEbayAspects: {Sport: "Basketball"},
      variations,
      variationCount: 2,
    });
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(savedGroup), {status: 200}));
    fireEvent.click(screen.getByRole("button", {name: "Save review draft"}));
    expect(screen.getByLabelText("Group title")).toHaveProperty("disabled", true);
    await act(async () => await Promise.resolve());
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/variation-listings/11111111-1111-4111-8111-111111111111/review-draft",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          expectedDesiredRevision: 4,
          title: "2003 Topps Basketball",
          description: "Choose your card from this group.",
          derivedCommonEbayAspects: {Sport: "Basketball"},
        }),
      }),
    );
  });

  it("renders persisted group-level common eBay aspects in Group Review", () => {
    render(
      <VariationListingsWorkspace
        initialGroups={[
          buildGroup({
            derivedCommonEbayAspects: {Sport: "Baseball", Brand: "Topps"},
          }),
        ]}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByText("Group eBay aspects")).not.toBeNull();
    expect(screen.getByText("Sport")).not.toBeNull();
    expect(screen.getByText("Baseball")).not.toBeNull();
    expect(screen.getByText("Brand")).not.toBeNull();
    expect(screen.getByText("Topps")).not.toBeNull();
  });

  it("rejects a malformed representative response without replacing local state", async () => {
    const variation = buildVariation();
    const malformed = buildGroup({desiredRevision: -1, variations: [variation], variationCount: 1});
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(malformed), {status: 200}));
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations: [variation], variationCount: 1})]}
        refreshIntervalMs={0}
      />,
    );

    fireEvent.click(screen.getByRole("button", {name: "Use as representative"}));
    await act(async () => await Promise.resolve());
    expect(screen.getByText("Representative copy update returned a malformed or mismatched group.")).not.toBeNull();
    expect(screen.getAllByRole("button", {name: "Use as representative"})).toHaveLength(1);
  });

  it("locks intake writes while a pending pair is present", () => {
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeSession={buildSession({
          mode: "new_variation",
          targetGroupId: "11111111-1111-4111-8111-111111111111",
          pendingPair: {
            pairId: "pair-1",
            mode: "new_variation",
            targetGroupId: "11111111-1111-4111-8111-111111111111",
            targetVariationId: null,
            conditionToken: null,
            priceAmount: 0.99,
            priceCurrency: "USD",
            frontSourceRef: "/camera/front.jpg",
            startedAt: "2026-09-02T15:00:00.000Z",
            expectedDesiredRevision: 3,
          },
        })}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByText(/Target, mode, and price are locked/)).not.toBeNull();
    expect(screen.getByRole("button", {name: "$1.49"})).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", {name: "Arm capture"})).toHaveProperty("disabled", true);
  });

  it("presents Basketball/Baseball as configured listing profiles and keeps Other disabled", () => {
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        refreshIntervalMs={0}
      />,
    );

    const profile = screen.getByLabelText("Listing profile") as HTMLSelectElement;
    expect(profile.value).toBe("BSKBL");
    expect(screen.getByRole("option", {name: "Basketball sports cards"})).toHaveProperty("disabled", false);
    expect(screen.getByRole("option", {name: "Basketball sports cards"})).toHaveProperty("value", "BSKBL");
    expect(screen.getByRole("option", {name: "Baseball sports cards"})).toHaveProperty("disabled", false);
    expect(screen.getByRole("option", {name: "Baseball sports cards"})).toHaveProperty("value", "BSBL");
    expect(screen.getByRole("option", {name: "Other / non-sports — not configured yet"})).toHaveProperty("disabled", true);
    expect(screen.getByRole("option", {name: "Other / non-sports — not configured yet"})).toHaveProperty("value", "OTHER");
  });

  it("fails closed if an unconfigured profile value reaches bucket creation", () => {
    render(
      <VariationListingsWorkspace
        creationDefaults={{
          merchantLocationKey: "location-1",
          fulfillmentPolicyId: "fulfillment-1",
          paymentPolicyId: "payment-1",
          returnPolicyId: "returns-1",
        }}
        initialGroups={[buildGroup()]}
        refreshIntervalMs={0}
      />,
    );

    const profile = screen.getByLabelText("Listing profile") as HTMLSelectElement;
    fireEvent.change(profile, {target: {value: "OTHER"}});
    fireEvent.change(screen.getByPlaceholderText("McGrady or 2003Topps"), {target: {value: "NonSports"}});

    expect(screen.getByRole("button", {name: "Create bucket"})).toHaveProperty("disabled", true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("creates a bucket without client-supplied publish defaults and selects the created bucket", async () => {
    const created = buildGroup({
      groupId: "22222222-2222-4222-8222-222222222222",
      title: "New Bucket",
      skuNamespace: {
        categoryCode: "BSKBL",
        bucketToken: "NewBucket",
        nextInventorySerial: 1,
      },
    });
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(created), {status: 201}),
    );
    const original = buildGroup();
    const intake = buildSession({mode: "new_variation", targetGroupId: original.groupId});
    const view = render(
      <VariationListingsWorkspace
        creationDefaults={{
          merchantLocationKey: "location-1",
          fulfillmentPolicyId: "fulfillment-1",
          paymentPolicyId: "payment-1",
          returnPolicyId: "returns-1",
        }}
        initialGroups={[original]}
        initialIntakeSession={intake}
        refreshIntervalMs={0}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText("McGrady or 2003Topps"), {
      target: {value: " NewBucket "},
    });
    fireEvent.click(screen.getByRole("button", {name: "Create bucket"}));
    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/variation-listings",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          skuCategoryCode: "BSKBL",
          skuBucketToken: "NewBucket",
          conditionId: "4000",
          conditionToken: "VERY_GOOD",
        }),
      }),
    );
    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("New Bucket");
    expect(window.sessionStorage.getItem("variation-listings:selected-group-id")).toBe(created.groupId);
    expect(screen.getByText(/Cards will target Tracy McGrady Cards/)).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    view.unmount();
    render(
      <VariationListingsWorkspace
        initialGroups={[original, created]}
        initialIntakeSession={intake}
        refreshIntervalMs={0}
      />,
    );
    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("New Bucket");
    expect(window.sessionStorage.getItem("variation-listings:selected-group-id")).toBe(created.groupId);
  });

  it("keeps selection and session storage unchanged when bucket creation fails", async () => {
    const original = buildGroup({title: "Previous Bucket"});
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({error: "Bucket already exists."}), {status: 409}),
    );
    window.sessionStorage.setItem("variation-listings:selected-group-id", original.groupId);

    render(
      <VariationListingsWorkspace
        creationDefaults={{
          merchantLocationKey: "location-1",
          fulfillmentPolicyId: "fulfillment-1",
          paymentPolicyId: "payment-1",
          returnPolicyId: "returns-1",
        }}
        initialGroups={[original]}
        refreshIntervalMs={0}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText("McGrady or 2003Topps"), {
      target: {value: "Existing"},
    });
    fireEvent.click(screen.getByRole("button", {name: "Create bucket"}));
    await act(async () => await Promise.resolve());

    expect(screen.getByText("Bucket already exists.")).not.toBeNull();
    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("Previous Bucket");
    expect(window.sessionStorage.getItem("variation-listings:selected-group-id")).toBe(original.groupId);
  });

  it("ignores a group refresh started before a successful bucket creation", async () => {
    const original = buildGroup({title: "Previous Bucket"});
    const created = buildGroup({
      groupId: "33333333-3333-4333-8333-333333333333",
      title: "Created Bucket",
      skuNamespace: {categoryCode: "BSKBL", bucketToken: "Fresh", nextInventorySerial: 1},
    });
    const freshCreated = buildGroup({
      ...created,
      desiredRevision: 4,
      title: "Created Bucket (fresh)",
      updatedAt: "2026-09-02T15:06:00.000Z",
    });
    let finishInitialRefresh: ((response: Response) => void) | undefined;
    let groupRefreshCount = 0;
    fetchMock.mockImplementation((path: string, options?: RequestInit) => {
      if (path === "/api/variation-listings" && options?.method === "POST") {
        return Promise.resolve(new Response(JSON.stringify(created), {status: 201}));
      }
      if (path === "/api/variation-listings") {
        groupRefreshCount += 1;
        if (groupRefreshCount === 1) {
          return new Promise<Response>((resolve) => { finishInitialRefresh = resolve; });
        }
        return Promise.resolve(new Response(JSON.stringify({groups: [freshCreated, original]}), {status: 200}));
      }
      if (path === "/api/variation-listings/intake-session") {
        return Promise.resolve(new Response(JSON.stringify({
          session: buildSession(), captureWorkspace: "variation",
        }), {status: 200}));
      }
      throw new Error("Unexpected test request: " + path);
    });

    render(
      <VariationListingsWorkspace
        initialGroups={[original]}
        creationDefaults={{
          merchantLocationKey: "location-1",
          fulfillmentPolicyId: "fulfillment-1",
          paymentPolicyId: "payment-1",
          returnPolicyId: "returns-1",
        }}
        refreshIntervalMs={20}
      />,
    );
    await act(async () => { await vi.advanceTimersByTimeAsync(20); });
    expect(finishInitialRefresh).toBeTypeOf("function");

    fireEvent.change(screen.getByPlaceholderText("McGrady or 2003Topps"), {
      target: {value: "Fresh"},
    });
    fireEvent.click(screen.getByRole("button", {name: "Create bucket"}));
    await act(async () => { await Promise.resolve(); });

    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("Created Bucket");
    await act(async () => {
      finishInitialRefresh!(new Response(JSON.stringify({groups: [original]}), {status: 200}));
      await Promise.resolve();
    });
    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("Created Bucket");
    expect(window.sessionStorage.getItem("variation-listings:selected-group-id")).toBe(created.groupId);

    await act(async () => { await vi.advanceTimersByTimeAsync(20); });
    expect(groupRefreshCount).toBe(2);
    expect(screen.getByRole("button", {name: "Selected bucket"}).closest("article")?.textContent).toContain("Created Bucket (fresh)");
    expect(window.sessionStorage.getItem("variation-listings:selected-group-id")).toBe(created.groupId);
  });

  it("blocks intake writes on initial read failure and hydrates after retry", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          session: buildSession({
            mode: "new_variation",
            targetGroupId: "11111111-1111-4111-8111-111111111111",
            stickyPriceAmount: 2.49,
          }),
          captureWorkspace: "variation",
        }),
        {status: 200},
      ),
    );
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup()]}
        initialIntakeError="Intake session unavailable."
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByText("Intake session unavailable.")).not.toBeNull();
    expect(screen.getByRole("button", {name: "Arm capture"})).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", {name: "$1.49"})).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByRole("button", {name: "Retry intake read"}));
    await act(async () => await Promise.resolve());

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/variation-listings/intake-session",
      expect.objectContaining({cache: "no-store"}),
    );
    expect(screen.queryByText("Intake session unavailable.")).toBeNull();
    expect(screen.getByText("Armed target")).not.toBeNull();
    expect(screen.getByText("$2.49 · new variation")).not.toBeNull();
  });

  it("fails closed when polling omits capture workspace while Variation owns routing", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [buildGroup()]}), {status: 200}))
      .mockResolvedValueOnce(new Response(JSON.stringify({session: buildSession()}), {status: 200}));
    render(
      <VariationListingsWorkspace
        initialCaptureWorkspace="variation"
        initialGroups={[buildGroup()]}
        refreshIntervalMs={20}
      />,
    );

    await act(async () => await vi.advanceTimersByTimeAsync(20));

    expect(screen.getByText("Intake session response was malformed.")).not.toBeNull();
    expect(screen.getByRole("button", {name: "Arm capture"})).toHaveProperty("disabled", true);
  });

  it("fails closed when a Variation configure response omits capture workspace", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({session: buildSession({mode: "new_variation", targetGroupId: "11111111-1111-4111-8111-111111111111"})}), {status: 200}),
    );
    render(
      <VariationListingsWorkspace
        initialCaptureWorkspace="variation"
        initialGroups={[buildGroup()]}
        refreshIntervalMs={0}
      />,
    );

    fireEvent.click(screen.getByRole("button", {name: "Arm capture"}));
    await act(async () => await Promise.resolve());

    expect(screen.getByText("Intake configuration response was malformed.")).not.toBeNull();
    expect(screen.getByRole("button", {name: "Arm capture"})).toHaveProperty("disabled", true);
  });

  it("ignores a stale intake GET that settles after a successful configure", async () => {
    let rejectStaleRead: ((reason?: unknown) => void) | undefined;
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [buildGroup()]}), {status: 200}))
      .mockReturnValueOnce(
        new Promise<Response>((_, reject) => {
          rejectStaleRead = reject;
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            session: buildSession({
              mode: "new_variation",
              targetGroupId: "11111111-1111-4111-8111-111111111111",
            }),
            captureWorkspace: "variation",
          }),
          {status: 200},
        ),
      );
    render(<VariationListingsWorkspace initialGroups={[buildGroup()]} refreshIntervalMs={20} />);

    await act(async () => await vi.advanceTimersByTimeAsync(20));
    fireEvent.click(screen.getByRole("button", {name: "Arm capture"}));
    await act(async () => await Promise.resolve());

    await act(async () => {
      rejectStaleRead?.(new Error("stale read failed"));
      await Promise.resolve();
    });

    expect(screen.getByText("Armed target")).not.toBeNull();
    expect(screen.queryByText("stale read failed")).toBeNull();
  });

  it("requires exact SKU/copy confirmation and supports cancel", () => {
    const variation = buildVariation();
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations: [variation], draftDiscardCandidateCopyIds: ["copy-2"]})]}
        initialCaptureWorkspace="variation"
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getAllByRole("button", {name: "Discard"})).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", {name: "Discard"}));
    expect(screen.getByText("copy-2")).not.toBeNull();
    expect(screen.getAllByText("BSKBL-McGrady-000243").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", {name: "Cancel"}));
    expect(screen.queryByRole("dialog", {name: "Confirm copy discard"})).toBeNull();
  });

  it("keeps discard disabled while capture targets the same group", () => {
    const variation = buildVariation();
    render(
      <VariationListingsWorkspace
        initialGroups={[buildGroup({variations: [variation], draftDiscardCandidateCopyIds: ["copy-2"]})]}
        initialCaptureWorkspace="variation"
        initialIntakeSession={buildSession({mode: "new_variation", targetGroupId: "11111111-1111-4111-8111-111111111111"})}
        refreshIntervalMs={0}
      />,
    );

    expect(screen.getByRole("button", {name: "Discard"})).toHaveProperty("disabled", true);
    expect(screen.getByText("Disarm capture before discarding a captured copy.")).not.toBeNull();
  });

  it("keeps an unresolved response locked and retries the same revision", async () => {
    const variation = buildVariation();
    const group = buildGroup({variations: [variation], draftDiscardCandidateCopyIds: ["copy-2"]});
    fetchMock
      .mockRejectedValueOnce(new Error("network lost"))
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [group]}), {status: 200}));
    render(<VariationListingsWorkspace initialGroups={[group]} initialCaptureWorkspace="variation" refreshIntervalMs={0} />);

    fireEvent.click(screen.getByRole("button", {name: "Discard"}));
    fireEvent.click(screen.getByRole("button", {name: "Confirm Discard"}));
    await act(async () => await Promise.resolve());
    expect(screen.getByRole("button", {name: "Retry Discard"})).toHaveProperty("disabled", false);
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({expectedDesiredRevision: 3}));
  });

  it("does not commit or unlock after a malformed lost-response refresh", async () => {
    const variation = buildVariation();
    const group = buildGroup({variations: [variation], draftDiscardCandidateCopyIds: ["copy-2"]});
    const malformedGroup = {...group, variations: [{variationId: variation.variationId, sku: variation.sku}]};
    fetchMock
      .mockRejectedValueOnce(new Error("network lost"))
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [malformedGroup]}), {status: 200}));
    render(<VariationListingsWorkspace initialGroups={[group]} initialCaptureWorkspace="variation" refreshIntervalMs={0} />);

    fireEvent.click(screen.getByRole("button", {name: "Discard"}));
    fireEvent.click(screen.getByRole("button", {name: "Confirm Discard"}));
    await act(async () => await Promise.resolve());
    expect(screen.getByRole("button", {name: "Retry Discard"})).toHaveProperty("disabled", false);
    expect(screen.getAllByRole("button", {name: "Discard"})).toHaveLength(1);
  });

  it("applies same-revision completion and clears the matching active witness", async () => {
    const variation = buildVariation();
    const witness = buildDiscardWitness();
    const group = buildGroup({variations: [variation], activeCopyDiscard: witness, draftDiscardCandidateCopyIds: ["copy-2"]});
    const completedVariation = buildVariation({copyCount: 1, copies: [variation.copies[0]!]});
    const completedGroup = buildGroup({variations: [completedVariation], draftDiscardCandidateCopyIds: [], desiredRevision: group.desiredRevision, updatedAt: "2026-09-02T15:06:00.000Z"});
    fetchMock
      .mockRejectedValueOnce(new Error("network lost"))
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [completedGroup]}), {status: 200}));
    render(<VariationListingsWorkspace initialGroups={[group]} initialCaptureWorkspace="variation" refreshIntervalMs={0} />);
    fireEvent.click(screen.getByRole("button", {name: "Retry Discard"}));
    await act(async () => await Promise.resolve());
    expect(screen.queryByRole("button", {name: "Retry Discard"})).toBeNull();
  });

  it("keeps a malformed successful discard response unresolved", async () => {
    const variation = buildVariation();
    const group = buildGroup({variations: [variation], draftDiscardCandidateCopyIds: ["copy-2"]});
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      copyDiscard: {
        reservationId: "reservation-1", groupId: group.groupId, variationId: variation.variationId, copyId: "copy-2",
        expectedDesiredRevision: 3, reservedDesiredRevision: 3, state: "complete", parentAction: "retain", quantityDelta: 0,
        replacementRepresentativeCopyId: null, createdAt: "2026-09-02T15:00:00.000Z", startedAt: "2026-09-02T15:00:01.000Z", completedAt: "2026-09-02T15:00:02.000Z", updatedAt: "2026-09-02T15:00:02.000Z",
      },
      aggregate: {...group, variations: [{variationId: variation.variationId, sku: variation.sku, copies: [{copyId: "copy-2", availabilityState: {}}]}]},
    }), {status: 200}));
    render(<VariationListingsWorkspace initialGroups={[group]} initialCaptureWorkspace="variation" refreshIntervalMs={0} />);
    fireEvent.click(screen.getByRole("button", {name: "Discard"}));
    fireEvent.click(screen.getByRole("button", {name: "Confirm Discard"}));
    await act(async () => await Promise.resolve());
    expect(screen.getByRole("button", {name: "Retry Discard"})).toHaveProperty("disabled", false);
  });

  it("reloads an active witness and retries exact copy and revision", async () => {
    const variation = buildVariation();
    const witness = buildDiscardWitness();
    const group = buildGroup({variations: [variation], activeCopyDiscard: witness, draftDiscardCandidateCopyIds: ["copy-2"]});
    fetchMock
      .mockRejectedValueOnce(new Error("retry response lost"))
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [group]}), {status: 200}));
    render(<VariationListingsWorkspace initialGroups={[group]} initialCaptureWorkspace="variation" refreshIntervalMs={0} />);
    fireEvent.click(screen.getByRole("button", {name: "Retry Discard"}));
    await act(async () => await Promise.resolve());
    expect(fetchMock.mock.calls[0]?.[0]).toContain("/copies/copy-2/discard");
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({expectedDesiredRevision: 3}));
    expect(screen.getByRole("button", {name: "Retry Discard"})).toHaveProperty("disabled", false);
  });

  it("keeps cleanup-pending 409 locked and retries the same witness", async () => {
    const variation = buildVariation();
    const witness = buildDiscardWitness();
    const group = buildGroup({variations: [variation], draftDiscardCandidateCopyIds: ["copy-2"]});
    const activeGroup = buildGroup({variations: [variation], activeCopyDiscard: witness, draftDiscardCandidateCopyIds: ["copy-2"]});
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({error: "variation_listing_copy_discard_cleanup_pending", retryable: true, copyDiscard: witness, message: "cleanup pending"}), {status: 409}))
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [activeGroup]}), {status: 200}));
    render(<VariationListingsWorkspace initialGroups={[group]} initialCaptureWorkspace="variation" refreshIntervalMs={0} />);
    fireEvent.click(screen.getByRole("button", {name: "Discard"}));
    fireEvent.click(screen.getByRole("button", {name: "Confirm Discard"}));
    await act(async () => await Promise.resolve());
    expect(screen.getByRole("button", {name: "Retry Discard"})).toHaveProperty("disabled", false);
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({expectedDesiredRevision: 3}));
  });

  it("keeps a definitive 4xx locked when refresh is unavailable", async () => {
    const variation = buildVariation();
    const group = buildGroup({variations: [variation], draftDiscardCandidateCopyIds: ["copy-2"]});
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({error: "variation_listing_copy_not_found", message: "copy missing"}), {status: 404}));
    render(<VariationListingsWorkspace initialGroups={[group]} initialCaptureWorkspace="variation" refreshIntervalMs={0} />);
    fireEvent.click(screen.getByRole("button", {name: "Discard"}));
    fireEvent.click(screen.getByRole("button", {name: "Confirm Discard"}));
    await act(async () => await Promise.resolve());
    expect(screen.getByRole("button", {name: "Retry Discard"})).toHaveProperty("disabled", false);
    expect(screen.getByText("copy missing")).not.toBeNull();
  });

  it("releases a definitive 4xx after an authoritative unchanged refresh", async () => {
    const variation = buildVariation();
    const group = buildGroup({variations: [variation], draftDiscardCandidateCopyIds: ["copy-2"]});
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({error: "variation_listing_copy_not_found", message: "copy missing"}), {status: 404}))
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [group]}), {status: 200}));
    render(<VariationListingsWorkspace initialGroups={[group]} initialCaptureWorkspace="variation" refreshIntervalMs={0} />);
    fireEvent.click(screen.getByRole("button", {name: "Discard"}));
    fireEvent.click(screen.getByRole("button", {name: "Confirm Discard"}));
    await act(async () => await Promise.resolve());
    expect(screen.queryByRole("button", {name: "Retry Discard"})).toBeNull();
    expect(screen.getByText("copy missing")).not.toBeNull();
  });

  it("preserves a newer unrelated bucket across a stale same-revision discard refresh", async () => {
    const variation = buildVariation();
    const siblingGroupId = "22222222-2222-4222-8222-222222222222";
    const siblingVariation = buildVariation({
      variationId: "variation-2",
      sku: "BSKBL-McGrady-000244",
      selectorValue: "2004 Topps",
    });
    const targetGroup = buildGroup({variations: [variation], draftDiscardCandidateCopyIds: ["copy-2"]});
    const newerSibling = buildGroup({
      groupId: siblingGroupId,
      groupKey: "VL-G-22222222222242228222222222222222",
      title: "LOCAL NEW",
      variations: [siblingVariation],
      updatedAt: "2026-09-02T15:10:00.000Z",
    });
    const staleSibling = buildGroup({
      ...newerSibling,
      title: "STALE",
      updatedAt: "2026-09-02T15:02:00.000Z",
      activeCopyDiscard: buildDiscardWitness({
        groupId: siblingGroupId,
        variationId: siblingVariation.variationId,
      }),
    });
    fetchMock
      .mockRejectedValueOnce(new Error("discard response lost"))
      .mockResolvedValueOnce(new Response(JSON.stringify({groups: [targetGroup, staleSibling]}), {status: 200}));
    render(
      <VariationListingsWorkspace
        initialGroups={[targetGroup, newerSibling]}
        initialCaptureWorkspace="variation"
        refreshIntervalMs={0}
      />,
    );

    fireEvent.click(screen.getByRole("button", {name: "Discard"}));
    fireEvent.click(screen.getByRole("button", {name: "Confirm Discard"}));
    await act(async () => await Promise.resolve());
    expect(screen.getByText("LOCAL NEW")).not.toBeNull();
    expect(screen.queryByText("STALE")).toBeNull();
  });

  it("keeps a retryable 409 locked when authoritative refresh fails", async () => {
    const variation = buildVariation();
    const group = buildGroup({variations: [variation], draftDiscardCandidateCopyIds: ["copy-2"]});
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({error: "discard_conflict", retryable: true}), {status: 409}))
      .mockRejectedValueOnce(new Error("authoritative refresh unavailable"));
    render(<VariationListingsWorkspace initialGroups={[group]} initialCaptureWorkspace="variation" refreshIntervalMs={0} />);

    fireEvent.click(screen.getByRole("button", {name: "Discard"}));
    fireEvent.click(screen.getByRole("button", {name: "Confirm Discard"}));
    await act(async () => await Promise.resolve());
    expect(screen.getByRole("button", {name: "Retry Discard"})).toHaveProperty("disabled", false);
    expect(fetchMock.mock.calls[0]?.[0]).toContain("/copies/copy-2/discard");
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({expectedDesiredRevision: 3}));
  });
});
