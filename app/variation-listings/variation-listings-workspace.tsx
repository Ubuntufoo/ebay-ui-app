"use client";

import {useCallback, useEffect, useMemo, useRef, useState} from "react";

import {
  VariationInventoryPanel,
  type DiscardRefreshExpectation,
  type DiscardRefreshResult,
  type RemovalRefreshExpectation,
} from "@/app/variation-listings/variation-inventory-panel";
import {VariationGroupReviewPanel} from "@/app/variation-listings/variation-group-review-panel";
import {VariationPublicationPanel} from "@/app/variation-listings/variation-publication-panel";
import {isVariationListingIntakeSession} from "@/lib/sidecar-api/types";

import type {
  CreateVariationListingGroupInput,
  VariationListingConditionToken,
  VariationListingCaptureWorkspace,
  VariationListingGroup,
  VariationListingGroupsResponse,
  VariationListingIntakeSession,
  VariationListingManualPriceAmount,
  VariationListingSkuCategoryCode,
  VariationListingVariation,
} from "@/lib/sidecar-api";

export type VariationListingCreationDefaults = {
  merchantLocationKey: string | null;
  fulfillmentPolicyId: string | null;
  paymentPolicyId: string | null;
  returnPolicyId: string | null;
};

type VariationListingsWorkspaceProps = {
  initialCaptureWorkspace?: VariationListingCaptureWorkspace | null;
  creationDefaults?: VariationListingCreationDefaults;
  initialGroups: VariationListingGroup[];
  initialIntakeError?: string | null;
  initialIntakeSession?: VariationListingIntakeSession | null;
  refreshIntervalMs?: number;
  refreshPath?: string;
};

const MANUAL_PRICE_TIERS: readonly VariationListingManualPriceAmount[] = [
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

const CAPTURE_ELIGIBLE_LIFECYCLES = new Set([
  "intake",
  "draft",
  "review",
  "publish-ready",
  "active",
]);

function captureEligible(group: VariationListingGroup | null | undefined): boolean {
  return Boolean(group && CAPTURE_ELIGIBLE_LIFECYCLES.has(group.lifecycleState) && !group.activeCopyDiscard && !group.variations.some((variation) => variation.pendingRemovalAt != null));
}

const CONDITION_OPTIONS: ReadonlyArray<{
  label: string;
  value: VariationListingConditionToken;
}> = [
  {label: "Near mint or better", value: "NEAR_MINT_OR_BETTER"},
  {label: "Excellent", value: "EXCELLENT"},
  {label: "Very good", value: "VERY_GOOD"},
  {label: "Poor", value: "POOR"},
];

const CONDITION_RANK = new Map(
  CONDITION_OPTIONS.map((option, index) => [option.value, index]),
);

function compatibleCopyConditionOptions(
  groupCondition: string | null | undefined,
): ReadonlyArray<{label: string; value: VariationListingConditionToken}> {
  const groupRank = CONDITION_RANK.get(groupCondition as VariationListingConditionToken);
  if (groupRank === undefined) return [];
  return CONDITION_OPTIONS.filter((option) => CONDITION_RANK.get(option.value)! <= groupRank);
}

function isConditionToken(value: string | null | undefined): value is VariationListingConditionToken {
  return value !== null && value !== undefined && CONDITION_RANK.has(value as VariationListingConditionToken);
}

const EMPTY_CREATION_DEFAULTS: VariationListingCreationDefaults = {
  merchantLocationKey: null,
  fulfillmentPolicyId: null,
  paymentPolicyId: null,
  returnPolicyId: null,
};

function formatLifecycle(value: string): string {
  return value.replaceAll("-", " ");
}

function formatCondition(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatPrice(value: VariationListingManualPriceAmount): string {
  return `$${value.toFixed(2)}`;
}

function formatProcessingPhase(
  phase: NonNullable<VariationListingIntakeSession["processingStatus"]>["phase"],
): string {
  switch (phase) {
    case "waiting_for_back":
      return "Waiting for back image";
    case "generating_identity":
      return "Generating card identity…";
    case "saving":
      return "Saving variation…";
    case "ready":
      return "Ready for next card";
    case "failed":
      return "Capture failed";
  }
}

function formatFailureKind(
  failureKind: NonNullable<VariationListingIntakeSession["processingStatus"]>["failureKind"],
): string | null {
  switch (failureKind) {
    case "gemini":
      return "Identity failure";
    case "storage":
      return "Image storage failure";
    case "gemini_and_storage":
      return "Identity + image storage failure";
    case "persistence":
      return "Persistence failure";
    default:
      return null;
  }
}

function creationDefaultsReady(
  defaults: VariationListingCreationDefaults,
): defaults is Record<keyof VariationListingCreationDefaults, string> {
  return Object.values(defaults).every(
    (value) => typeof value === "string" && value.trim().length > 0,
  );
}

function preferCurrentGroup(
  current: VariationListingGroup,
  incoming: VariationListingGroup,
): boolean {
  if (current.desiredRevision !== incoming.desiredRevision) {
    return current.desiredRevision > incoming.desiredRevision;
  }
  const currentConfirmed = current.lastConfirmedRevision ?? -1;
  const incomingConfirmed = incoming.lastConfirmedRevision ?? -1;
  if (currentConfirmed !== incomingConfirmed) return currentConfirmed > incomingConfirmed;
  const currentUpdated = Date.parse(current.updatedAt);
  const incomingUpdated = Date.parse(incoming.updatedAt);
  return Number.isFinite(currentUpdated) && Number.isFinite(incomingUpdated) && currentUpdated > incomingUpdated;
}

function hasKeys(value: object, keys: readonly string[]): boolean {
  return keys.every((key) => key in value);
}

function isVariationListingCopyPayload(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const copy = value as Record<string, unknown>;
  return hasKeys(copy, ["copyId", "availabilityState", "conditionToken", "conditionNotes", "frontR2Key", "backR2Key", "frontImageUrl", "backImageUrl", "captureSourceKey", "capturePairId", "capturedAt", "createdAt", "updatedAt", "isRepresentative"]) &&
    typeof copy.copyId === "string" && copy.copyId.length > 0 &&
    (copy.availabilityState === "available" || copy.availabilityState === "unavailable") &&
    typeof copy.conditionToken === "string" && (copy.conditionNotes === null || typeof copy.conditionNotes === "string") &&
    typeof copy.frontR2Key === "string" && typeof copy.backR2Key === "string" &&
    (copy.frontImageUrl === null || typeof copy.frontImageUrl === "string") && (copy.backImageUrl === null || typeof copy.backImageUrl === "string") &&
    typeof copy.captureSourceKey === "string" && typeof copy.capturePairId === "string" &&
    typeof copy.capturedAt === "string" && Number.isFinite(Date.parse(copy.capturedAt)) &&
    typeof copy.createdAt === "string" && Number.isFinite(Date.parse(copy.createdAt)) &&
    typeof copy.updatedAt === "string" && Number.isFinite(Date.parse(copy.updatedAt)) &&
    typeof copy.isRepresentative === "boolean";
}

function isVariationListingVariationPayload(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const variation = value as Record<string, unknown>;
  return hasKeys(variation, ["variationId", "position", "inventorySerial", "sku", "selectorValue", "priceAmount", "priceCurrency", "quantityAdjustmentCounter", "representativeCopyId", "copyCount", "variationMetadata", "copies", "createdAt", "updatedAt"]) &&
    typeof variation.variationId === "string" && variation.variationId.length > 0 &&
    Number.isInteger(variation.position) && Number.isInteger(variation.inventorySerial) &&
    typeof variation.sku === "string" && variation.sku.length > 0 && typeof variation.selectorValue === "string" &&
    typeof variation.priceAmount === "number" && Number.isFinite(variation.priceAmount) && variation.priceCurrency === "USD" &&
    Number.isInteger(variation.quantityAdjustmentCounter) &&
    (variation.representativeCopyId === null || typeof variation.representativeCopyId === "string") &&
    typeof variation.copyCount === "number" && Number.isInteger(variation.copyCount) && variation.copyCount >= 0 &&
    variation.variationMetadata !== null && typeof variation.variationMetadata === "object" && !Array.isArray(variation.variationMetadata) &&
    Array.isArray(variation.copies) && variation.copies.every(isVariationListingCopyPayload) &&
    typeof variation.createdAt === "string" && Number.isFinite(Date.parse(variation.createdAt)) &&
    typeof variation.updatedAt === "string" && Number.isFinite(Date.parse(variation.updatedAt));
}

function isVariationListingGroup(value: unknown): value is VariationListingGroup {
  if (!value || typeof value !== "object") return false;
  const group = value as Partial<VariationListingGroup>;
  const latest = group.journal && typeof group.journal === "object" ? group.journal.latestRevision : null;
  const confirmed = group.lastConfirmedRevision;
  const discardCandidates = group.draftDiscardCandidateCopyIds;
  const activeDiscard = group.activeCopyDiscard;
  const activeDiscardValid = activeDiscard === undefined || activeDiscard === null || (
    typeof activeDiscard === "object" &&
    typeof activeDiscard.reservationId === "string" && activeDiscard.reservationId.length > 0 &&
    activeDiscard.groupId === group.groupId && typeof activeDiscard.groupId === "string" && activeDiscard.groupId.length > 0 &&
    typeof activeDiscard.variationId === "string" && activeDiscard.variationId.length > 0 &&
    typeof activeDiscard.copyId === "string" && activeDiscard.copyId.length > 0 &&
    Number.isSafeInteger(activeDiscard.expectedDesiredRevision) && activeDiscard.expectedDesiredRevision >= 0 &&
    Number.isSafeInteger(activeDiscard.reservedDesiredRevision) && activeDiscard.reservedDesiredRevision >= 0 &&
    ["reserved", "cleanup_started", "cleanup_unknown"].includes(activeDiscard.state) &&
    ["retain", "delete"].includes(activeDiscard.parentAction) &&
    (activeDiscard.quantityDelta === 0 || activeDiscard.quantityDelta === -1) &&
    (activeDiscard.replacementRepresentativeCopyId === null || typeof activeDiscard.replacementRepresentativeCopyId === "string") &&
    typeof activeDiscard.createdAt === "string" && Number.isFinite(Date.parse(activeDiscard.createdAt)) &&
    (activeDiscard.startedAt === null || (typeof activeDiscard.startedAt === "string" && Number.isFinite(Date.parse(activeDiscard.startedAt)))) &&
    (activeDiscard.completedAt === null || (typeof activeDiscard.completedAt === "string" && Number.isFinite(Date.parse(activeDiscard.completedAt)))) &&
    typeof activeDiscard.updatedAt === "string" && Number.isFinite(Date.parse(activeDiscard.updatedAt))
  );
  return typeof group.groupId === "string" && group.groupId.length > 0 &&
    Number.isInteger(group.desiredRevision) && (group.desiredRevision ?? -1) >= 0 &&
    (confirmed === null || (typeof confirmed === "number" && Number.isInteger(confirmed) && confirmed >= 0)) &&
    typeof group.lifecycleState === "string" && typeof group.updatedAt === "string" && Number.isFinite(Date.parse(group.updatedAt)) &&
    hasKeys(group, ["groupKey", "listingId", "listingUrl", "title", "description", "derivedCommonEbayAspects", "categoryId", "marketplaceId", "listingFormat", "merchantLocationKey", "fulfillmentPolicyId", "paymentPolicyId", "returnPolicyId", "conditionId", "conditionToken", "conditionDescription", "conditionDescriptors", "selectorName", "skuNamespace", "variationCount", "variations", "validation", "journal", "createdAt", "updatedAt"]) &&
    Array.isArray(group.variations) && group.variations.every(isVariationListingVariationPayload) &&
    !!group.validation && Array.isArray(group.validation.blockers) && typeof group.validation.initialPublicationReady === "boolean" && typeof group.validation.hasPendingChanges === "boolean" &&
    !!group.journal && (latest === null || (typeof latest === "object" && typeof latest.revisionId === "string" && Number.isInteger(latest.capturedDesiredRevision) && Array.isArray(latest.operations))) &&
    (discardCandidates === undefined || (Array.isArray(discardCandidates) && discardCandidates.every((copyId) => typeof copyId === "string" && copyId.length > 0))) &&
    activeDiscardValid;
}

function mergeGroupsByDesiredRevision(
  currentGroups: VariationListingGroup[],
  incomingGroups: VariationListingGroup[],
): VariationListingGroup[] {
  const currentById = new Map(currentGroups.map((group) => [group.groupId, group]));
  return incomingGroups.map((incoming) => {
    const current = currentById.get(incoming.groupId);
    if (!current || !preferCurrentGroup(current, incoming)) return incoming;
    // Reservation/finalization may leave desiredRevision unchanged. Preserve
    // a durable active witness (or adopt a newly observed one) across that
    // same-revision polling race; never unlock on an older/null marker.
    if (current.desiredRevision === incoming.desiredRevision) {
      if (incoming.activeCopyDiscard && !current.activeCopyDiscard) return incoming;
      if (current.activeCopyDiscard && !incoming.activeCopyDiscard) return current;
    }
    return current;
  });
}

function applyDiscardGroupUpdate(
  currentGroups: VariationListingGroup[],
  incoming: VariationListingGroup,
  expected: DiscardRefreshExpectation,
): VariationListingGroup[] {
  return currentGroups.map((current) => {
    if (current.groupId !== incoming.groupId) return current;
    const currentWitness = current.activeCopyDiscard;
    const incomingWitness = incoming.activeCopyDiscard;
    const incomingMatches = incomingWitness?.groupId === expected.groupId && incomingWitness.variationId === expected.variationId && incomingWitness.copyId === expected.copyId;
    const targetStillPresent = incoming.variations.some((variation) => variation.variationId === expected.variationId && variation.copies.some((copy) => copy.copyId === expected.copyId));
    if (current.desiredRevision === incoming.desiredRevision && (incomingMatches || !targetStillPresent)) {
      const currentUnrelatedWitness = currentWitness && !(currentWitness.groupId === expected.groupId && currentWitness.variationId === expected.variationId && currentWitness.copyId === expected.copyId)
        ? currentWitness
        : null;
      return currentUnrelatedWitness ? {...incoming, activeCopyDiscard: currentUnrelatedWitness} : incoming;
    }
    return mergeGroupsByDesiredRevision([current], [incoming])[0] ?? current;
  });
}

function GroupCard({
  group,
  isSelected,
  onSelect,
  selectionLocked,
}: {
  group: VariationListingGroup;
  isSelected: boolean;
  onSelect: () => void;
  selectionLocked: boolean;
}) {
  const blockerCount = group.validation.blockers.length;
  const latestRevision = group.journal.latestRevision;

  return (
    <article
      className={`rounded-2xl border bg-white p-4 shadow-[0_8px_24px_rgba(28,25,23,0.06)] transition ${
        isSelected
          ? "border-amber-400 ring-2 ring-amber-300/60"
          : "border-stone-950/10"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone-500">
            {group.skuNamespace.categoryCode} · {group.skuNamespace.bucketToken}
          </p>
          <h2 className="mt-0.5 truncate text-lg font-semibold tracking-[-0.02em] text-stone-950">
            {group.title || group.skuNamespace.bucketToken}
          </h2>
        </div>
        <span className="rounded-full border border-stone-950/10 bg-stone-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-stone-700">
          {formatLifecycle(group.lifecycleState)}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-stone-50 px-2.5 py-1.5">
          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-stone-500">Variations</p>
          <p className="mt-0.5 text-base font-semibold">{group.variationCount}</p>
        </div>
        <div className="rounded-lg bg-stone-50 px-2.5 py-1.5">
          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-stone-500">Captured</p>
          <p className="mt-0.5 text-base font-semibold">{group.variations.reduce((sum, variation) => sum + variation.copyCount, 0)}</p>
        </div>
        <div className="rounded-lg bg-stone-50 px-2.5 py-1.5">
          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-stone-500">Desired rev</p>
          <p className="mt-0.5 text-base font-semibold">{group.desiredRevision}</p>
        </div>
        <div className="rounded-lg bg-stone-50 px-2.5 py-1.5">
          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-stone-500">Confirmed rev</p>
          <p className="mt-0.5 text-base font-semibold">{group.lastConfirmedRevision ?? "—"}</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold">
        {group.validation.hasPendingChanges ? (
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900">Pending changes</span>
        ) : (
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-900">No pending changes</span>
        )}
        {group.validation.initialPublicationReady ? (
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-900">Initial publish ready</span>
        ) : null}
        {blockerCount > 0 ? (
          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-900">
            {blockerCount} blocker{blockerCount === 1 ? "" : "s"}
          </span>
        ) : null}
        {latestRevision?.recovery?.requiresReconciliation ? (
          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-900">Reconciliation required</span>
        ) : null}
      </div>

      <button
        type="button"
        aria-pressed={isSelected}
        onClick={onSelect}
        disabled={selectionLocked}
        className={`mt-3 rounded-full px-3 py-1.5 text-xs font-bold transition ${
          isSelected
            ? "bg-amber-300 text-stone-950"
            : "bg-stone-950 text-stone-50 hover:bg-stone-800"
        }`}
      >
        {isSelected ? "Selected bucket" : "Select bucket"}
      </button>
    </article>
  );
}

const SELECTED_VARIATION_GROUP_STORAGE_KEY = "variation-listings:selected-group-id";

export function VariationListingsWorkspace({
  creationDefaults = EMPTY_CREATION_DEFAULTS,
  initialCaptureWorkspace,
  initialGroups,
  initialIntakeError = null,
  initialIntakeSession = null,
  refreshIntervalMs,
  refreshPath = "/api/variation-listings",
}: VariationListingsWorkspaceProps) {
  const initialTargetGroupId = initialIntakeSession?.targetGroupId ?? initialGroups[0]?.groupId;
  const initialGroupCondition = initialGroups.find((group) => group.groupId === initialTargetGroupId)?.conditionToken;
  const initialCopyConditionToken = isConditionToken(initialIntakeSession?.copyConditionToken)
    ? initialIntakeSession.copyConditionToken
    : isConditionToken(initialGroupCondition)
      ? initialGroupCondition
      : null;
  const [groups, setGroups] = useState(() => initialGroups);
  const groupsRef = useRef(initialGroups);
  const groupCreationVersionRef = useRef(0);
  const commitGroups = useCallback((update: (current: VariationListingGroup[]) => VariationListingGroup[]) => {
    const next = update(groupsRef.current);
    groupsRef.current = next;
    setGroups(next);
  }, []);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(
    () => initialIntakeSession?.targetGroupId ?? initialGroups[0]?.groupId ?? null,
  );
  const [selectionRestored, setSelectionRestored] = useState(false);
  // Selection is browser-local UI state, independent of the durable capture target.
  useEffect(() => {
    let remembered: string | null = null;
    try {
      const candidate = window.sessionStorage.getItem(SELECTED_VARIATION_GROUP_STORAGE_KEY);
      if (candidate && groupsRef.current.some((group) => group.groupId === candidate)) {
        remembered = candidate;
      }
    } catch {
      // Storage can be disabled; fall back to the first available bucket.
    }
    setSelectedGroupId(() => {
      if (remembered) return remembered;
      return groupsRef.current[0]?.groupId ?? null;
    });
    setSelectionRestored(true);
  }, []);

  // A live refresh can remove the selected bucket. Keep the view on the first
  // remaining bucket instead of leaving publication/review panels empty.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!selectionRestored) return;
    setSelectedGroupId((current) => {
      if (current && groups.some((group) => group.groupId === current)) return current;
      return groups[0]?.groupId ?? null;
    });
  }, [groups, selectionRestored]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!selectionRestored) return;
    try {
      if (selectedGroupId && groups.some((group) => group.groupId === selectedGroupId)) {
        window.sessionStorage.setItem(SELECTED_VARIATION_GROUP_STORAGE_KEY, selectedGroupId);
      } else {
        window.sessionStorage.removeItem(SELECTED_VARIATION_GROUP_STORAGE_KEY);
      }
    } catch {
      // Storage is optional and must never block bucket selection.
    }
  }, [groups, selectedGroupId, selectionRestored]);

  const [stickyPriceAmount, setStickyPriceAmount] =
    useState<VariationListingManualPriceAmount>(
      () => initialIntakeSession?.stickyPriceAmount ?? 0.99,
    );
  const [intakeSession, setIntakeSession] = useState<VariationListingIntakeSession | null>(
    initialIntakeSession,
  );
  const [captureWorkspace, setCaptureWorkspace] = useState<VariationListingCaptureWorkspace | null>(
    initialCaptureWorkspace === undefined ? null : initialCaptureWorkspace,
  );
  const [intakeError, setIntakeError] = useState<string | null>(initialIntakeError);
  const [intakeStatus, setIntakeStatus] = useState<"idle" | "loading" | "configuring">(
    "idle",
  );
  const [publicationActionInFlight, setPublicationActionInFlight] = useState(false);
  const intakeWriteInFlightRef = useRef(false);
  const intakeGenerationRef = useRef(0);
  const [skuBucketToken, setSkuBucketToken] = useState("");
  const [skuCategoryCode, setSkuCategoryCode] =
    useState<VariationListingSkuCategoryCode>("BSKBL");
  const [conditionToken, setConditionToken] =
    useState<VariationListingConditionToken>("VERY_GOOD");
  const [copyConditionToken, setCopyConditionToken] =
    useState<VariationListingConditionToken | null>(() => initialCopyConditionToken);
  const [createStatus, setCreateStatus] = useState<"idle" | "creating" | "error">("idle");
  const [createError, setCreateError] = useState<string | null>(null);
  const groupCreationInFlightRef = useRef(false);

  // Selection is a local view decision. Intake polling updates the armed target,
  // never the selected publication/review bucket.
  const refreshIntakeSession = useCallback(async (signal?: AbortSignal) => {
    if (intakeWriteInFlightRef.current) return;
    const generation = ++intakeGenerationRef.current;
    setIntakeStatus("loading");
    try {
      const response = await fetch("/api/variation-listings/intake-session", {
        cache: "no-store",
        signal,
      });
      if (!response.ok) {
        throw new Error(`Intake session refresh failed (${response.status}).`);
      }
      const payload = (await response.json().catch(() => null)) as {
        session?: VariationListingIntakeSession | null;
        captureWorkspace?: VariationListingCaptureWorkspace;
      } | null;
      if (
        !payload ||
        typeof payload !== "object" ||
        !("session" in payload) ||
        (payload.session !== null && !isVariationListingIntakeSession(payload.session)) ||
        (payload.captureWorkspace !== "standard" && payload.captureWorkspace !== "variation")
      ) {
        throw new Error("Intake session response was malformed.");
      }
      if (
        !signal?.aborted &&
        !intakeWriteInFlightRef.current &&
        generation === intakeGenerationRef.current
      ) {
        setIntakeSession(payload.session ?? null);
        setCaptureWorkspace(payload.captureWorkspace);
        setStickyPriceAmount(payload.session?.stickyPriceAmount ?? 0.99);
        setIntakeError(null);
      }
    } catch (error) {
      if (!signal?.aborted && generation === intakeGenerationRef.current) {
        setIntakeError(error instanceof Error ? error.message : "Unable to load intake session.");
      }
    } finally {
      if (
        !signal?.aborted &&
        !intakeWriteInFlightRef.current &&
        generation === intakeGenerationRef.current
      ) {
        setIntakeStatus("idle");
      }
    }
  }, []);

  const refreshGroups = useCallback(async (signal?: AbortSignal): Promise<boolean> => {
    const creationVersion = groupCreationVersionRef.current;
    try {
      const response = await fetch(refreshPath, {cache: "no-store", signal});
      if (creationVersion !== groupCreationVersionRef.current) return false;
      if (!response.ok) {
        if (!signal?.aborted) setRefreshFailed(true);
        return false;
      }

      const payload = (await response.json()) as VariationListingGroupsResponse;
      const incomingGroups = payload && Array.isArray(payload.groups) && payload.groups.every(isVariationListingGroup)
        ? payload.groups
        : null;
      if (creationVersion !== groupCreationVersionRef.current) return false;
      if (!signal?.aborted && incomingGroups) {
        commitGroups((current) => mergeGroupsByDesiredRevision(current, incomingGroups));
        setRefreshFailed(false);
        return true;
      } else if (!signal?.aborted) {
        setRefreshFailed(true);
      }
      return false;
    } catch {
      if (!signal?.aborted && creationVersion === groupCreationVersionRef.current) setRefreshFailed(true);
      return false;
    }
  }, [commitGroups, refreshPath]);

  const refreshAfterDiscard = useCallback(async (expected: DiscardRefreshExpectation): Promise<DiscardRefreshResult> => {
    try {
      const response = await fetch(refreshPath, {cache: "no-store"});
      if (!response.ok) return null;
      const payload = (await response.json()) as VariationListingGroupsResponse;
      if (!payload || !Array.isArray(payload.groups) || !payload.groups.every(isVariationListingGroup)) return null;
      const matches = payload.groups.filter((item) => item.groupId === expected.groupId);
      if (matches.length !== 1) return null;
      const authoritative = matches[0]!;
      const witness = authoritative.activeCopyDiscard;
      const witnessMatches = witness !== undefined && witness !== null &&
        witness.groupId === expected.groupId && witness.variationId === expected.variationId && witness.copyId === expected.copyId;
      const targetVariation = authoritative.variations.find((variation) => variation.variationId === expected.variationId);
      const targetCopyPresent = Boolean(targetVariation?.copies.some((copy) => copy.copyId === expected.copyId));

      // Merge only after validation. This preserves local sibling state while
      // still carrying a same-revision durable witness into the lock state.
      commitGroups((current) => current.map((item) => {
        const authoritative = payload.groups.find((candidate) => candidate.groupId === item.groupId);
        if (!authoritative) return item;
        if (item.groupId === expected.groupId) {
          return applyDiscardGroupUpdate([item], authoritative, expected)[0]!;
        }
        // A discard refresh may carry a stale same-revision witness for a
        // sibling. Keep newer local sibling state; only the expected bucket
        // gets discard-specific authoritative application.
        if (item.desiredRevision === authoritative.desiredRevision && preferCurrentGroup(item, authoritative)) return item;
        return mergeGroupsByDesiredRevision([item], [authoritative])[0]!;
      }));
      if (witnessMatches) return "active";
      if (!targetCopyPresent) return "complete";
      if (authoritative.desiredRevision !== expected.expectedDesiredRevision) return "stale";
      return "unchanged";
    } catch {
      return null;
    }
  }, [commitGroups, refreshPath]);

  const replaceDiscardGroup = useCallback((updated: VariationListingGroup, expected: DiscardRefreshExpectation) => {
    commitGroups((current) => applyDiscardGroupUpdate(current, updated, expected));
  }, [commitGroups]);

  const refreshVerifiedRemovalGroup = useCallback(async (expected: RemovalRefreshExpectation): Promise<boolean> => {
    try {
      const response = await fetch(refreshPath, {cache: "no-store"});
      if (!response.ok) return false;
      const payload = (await response.json()) as VariationListingGroupsResponse;
      if (!payload || !Array.isArray(payload.groups) || !payload.groups.every(isVariationListingGroup)) return false;
      const matches = payload.groups.filter((item) => item.groupId === expected.groupId);
      if (matches.length !== 1) return false;
      const authoritative = matches[0]!;
      const byId = new Map(authoritative.variations.map((variation) => [variation.variationId, variation.sku]));
      if (byId.size !== expected.variationIdentities.length || expected.variationIdentities.some((item) => byId.get(item.variationId) !== item.sku)) return false;
      const target = authoritative.variations.find((item) => item.variationId === expected.variationId && item.sku === expected.sku);
      if (!target || authoritative.lifecycleState !== "active" || authoritative.lastConfirmedRevision !== expected.originalConfirmedRevision) return false;
      const unchanged = authoritative.desiredRevision === expected.originalRevision && (target.pendingRemovalAt != null) === expected.originalPending;
      const completed = authoritative.desiredRevision === expected.originalRevision + 1 && (target.pendingRemovalAt != null) === expected.requestedPending;
      if (!unchanged && !completed) return false;
      // The refresh is only authoritative for the request if local state did
      // not advance while the ambiguous write was in flight. A separate local
      // revision must not be mistaken for this removal outcome.
      const current = groupsRef.current;
      const local = current.find((item) => item.groupId === expected.groupId);
      if (!local || local.desiredRevision !== expected.originalRevision || local.lastConfirmedRevision !== expected.originalConfirmedRevision) return false;
      const localById = new Map(local.variations.map((variation) => [variation.variationId, variation.sku]));
      if (localById.size !== expected.variationIdentities.length || expected.variationIdentities.some((item) => localById.get(item.variationId) !== item.sku)) return false;
      const localTarget = local.variations.find((item) => item.variationId === expected.variationId && item.sku === expected.sku);
      if (!localTarget || (localTarget.pendingRemovalAt != null) !== expected.originalPending) return false;
      commitGroups((latest) => {
        const latestGroup = latest.find((item) => item.groupId === expected.groupId);
        if (!latestGroup || latestGroup.desiredRevision !== expected.originalRevision || latestGroup.lastConfirmedRevision !== expected.originalConfirmedRevision) return latest;
        const latestById = new Map(latestGroup.variations.map((variation) => [variation.variationId, variation.sku]));
        if (latestById.size !== expected.variationIdentities.length || expected.variationIdentities.some((item) => latestById.get(item.variationId) !== item.sku)) return latest;
        const latestTarget = latestGroup.variations.find((item) => item.variationId === expected.variationId && item.sku === expected.sku);
        if (!latestTarget || (latestTarget.pendingRemovalAt != null) !== expected.originalPending) return latest;
        return mergeGroupsByDesiredRevision(latest, payload.groups);
      });
      setRefreshFailed(false);
      return true;
    } catch { return false; }
  }, [commitGroups, refreshPath]);

  const activelyCapturing = intakeSession?.mode === "new_variation" ||
    intakeSession?.mode === "duplicate_copy" ||
    intakeSession?.pendingPair != null ||
    intakeSession?.processingStatus?.phase === "generating_identity" ||
    intakeSession?.processingStatus?.phase === "saving";
  const captureOrPublicationActive = activelyCapturing || publicationActionInFlight || createStatus === "creating";
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("variation-intake-activity", {detail: captureOrPublicationActive}));
  }, [captureOrPublicationActive]);

  const pollIntervalMs = refreshIntervalMs ?? (captureOrPublicationActive ? 2_000 : 60_000);

  useEffect(() => {
    if (pollIntervalMs <= 0) return;

    let cancelled = false;
    let controller: AbortController | null = null;
    let timeoutId: number | null = null;
    let generation = 0;

    const scheduleRefresh = () => {
      timeoutId = window.setTimeout(() => {
        timeoutId = null;
        void refresh();
      }, pollIntervalMs);
    };
    const refresh = async () => {
      const currentGeneration = ++generation;
      const currentController = new AbortController();
      controller = currentController;
      try {
        await refreshGroups(currentController.signal);
        if (!currentController.signal.aborted && document.visibilityState === "visible") {
          await refreshIntakeSession(currentController.signal);
        }
      } finally {
        if (controller === currentController) controller = null;
        if (!cancelled && currentGeneration === generation && document.visibilityState === "visible") {
          scheduleRefresh();
        }
      }
    };
    const onVisibilityChange = () => {
      generation += 1;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      timeoutId = null;
      controller?.abort();
      if (document.visibilityState === "visible") void refresh();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    if (document.visibilityState === "visible") scheduleRefresh();
    return () => {
      cancelled = true;
      generation += 1;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      controller?.abort();
    };
  }, [refreshGroups, refreshIntakeSession, pollIntervalMs]);

  const totals = useMemo(
    () => ({
      variations: groups.reduce((sum, group) => sum + group.variationCount, 0),
      captured: groups.reduce(
        (sum, group) => sum + group.variations.reduce((groupSum, variation) => groupSum + variation.copyCount, 0),
        0,
      ),
      pending: groups.filter((group) => group.validation.hasPendingChanges).length,
      confirmed: groups.filter((group) => group.lastConfirmedRevision !== null).length,
    }),
    [groups],
  );
  const selectedGroup = useMemo(
    () => groups.find((group) => group.groupId === selectedGroupId) ?? null,
    [groups, selectedGroupId],
  );
  const armedGroup = useMemo(
    () =>
      intakeSession?.targetGroupId
        ? groups.find((group) => group.groupId === intakeSession.targetGroupId) ?? null
        : null,
    [groups, intakeSession],
  );
  const isArmed = intakeSession?.mode === "new_variation" && intakeSession.targetGroupId !== null;
  const duplicateMode = intakeSession?.mode === "duplicate_copy";
  const pendingPair = intakeSession?.pendingPair ?? null;
  const processingStatus = intakeSession?.processingStatus ?? null;
  const processingStatusMatchesPendingPair = Boolean(
    pendingPair &&
      processingStatus &&
      processingStatus.pairId === pendingPair.pairId &&
      processingStatus.targetGroupId === pendingPair.targetGroupId &&
      processingStatus.completionKind === pendingPair.mode &&
      processingStatus.captureSourceKey === intakeSession?.captureSourceKey,
  );
  const currentFailedPair = Boolean(
    processingStatusMatchesPendingPair && processingStatus?.phase === "failed",
  );
  const persistenceFailure = Boolean(
    currentFailedPair && processingStatus?.failureKind === "persistence",
  );
  const captureTransitionActive = Boolean(
    processingStatusMatchesPendingPair &&
      (processingStatus?.phase === "generating_identity" || processingStatus?.phase === "saving"),
  );
  const captureTransitionLabel =
    processingStatus?.phase === "generating_identity"
      ? "Generating card identity"
      : processingStatus?.phase === "saving"
        ? "Saving captured card"
        : null;
  const discardPendingPairBlocked = Boolean(
    intakeStatus === "configuring" ||
      (processingStatusMatchesPendingPair &&
        (processingStatus?.phase === "generating_identity" ||
          processingStatus?.phase === "saving" ||
          persistenceFailure ||
          processingStatus?.retryRequested === true)),
  );
  const selectedGroupCaptureEligible = captureEligible(selectedGroup);
  const armedGroupCaptureEligible = captureEligible(armedGroup);
  const armedGroupHasPendingRemoval = Boolean(armedGroup?.variations.some((variation) => variation.pendingRemovalAt != null));
  const writesBlocked = captureWorkspace !== "variation" || pendingPair !== null || intakeStatus === "configuring" || intakeError !== null || publicationActionInFlight || Boolean(selectedGroup?.activeCopyDiscard);
  const copyConditionOptions = useMemo(
    () => compatibleCopyConditionOptions(selectedGroup?.conditionToken),
    [selectedGroup?.conditionToken],
  );
  const copyConditionValid = copyConditionToken !== null && copyConditionOptions.some((option) => option.value === copyConditionToken);
  const conditionChangesLocked = duplicateMode || writesBlocked;
  const selectionLocked = writesBlocked;

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (duplicateMode) {
      setCopyConditionToken(intakeSession?.copyConditionToken ?? pendingPair?.conditionToken ?? null);
      return;
    }
    const groupToken = selectedGroup?.conditionToken;
    setCopyConditionToken(
      compatibleCopyConditionOptions(groupToken).some((option) => option.value === groupToken)
        ? (groupToken as VariationListingConditionToken)
        : null,
    );
  }, [duplicateMode, intakeSession?.copyConditionToken, pendingPair?.conditionToken, selectedGroup?.conditionToken]);
  /* eslint-enable react-hooks/set-state-in-effect */
  const defaultsReady = creationDefaultsReady(creationDefaults);
  const normalizedBucketToken = skuBucketToken.trim();
  const bucketTokenValid = /^[A-Za-z0-9]+([._-][A-Za-z0-9]+)*$/.test(normalizedBucketToken);
  const canCreate =
    defaultsReady &&
    skuCategoryCode !== "OTHER" &&
    normalizedBucketToken.length > 0 &&
    normalizedBucketToken.length <= 32 &&
    normalizedBucketToken !== "Single" &&
    normalizedBucketToken !== "Lot" &&
    bucketTokenValid &&
    createStatus !== "creating";

  const persistIntake = useCallback(
    async (input: {
      mode: "idle" | "new_variation" | "duplicate_copy";
      captureWorkspace: "variation";
      targetGroupId: string | null;
      targetVariationId: string | null;
      copyConditionToken: VariationListingConditionToken | null;
      stickyPriceAmount: VariationListingManualPriceAmount;
    }) => {
      if (writesBlocked || intakeWriteInFlightRef.current) return false;
      const generation = ++intakeGenerationRef.current;
      intakeWriteInFlightRef.current = true;
      setIntakeStatus("configuring");
      try {
        const response = await fetch("/api/variation-listings/intake-session", {
          method: "PATCH",
          headers: {"Content-Type": "application/json"},
          body: JSON.stringify(input),
        });
        const payload = (await response.json().catch(() => null)) as {
          session?: VariationListingIntakeSession | null;
          captureWorkspace?: VariationListingCaptureWorkspace;
          error?: string;
          message?: string;
        } | null;
        if (!response.ok) {
          throw new Error(payload?.message || payload?.error || `Intake configuration failed (${response.status}).`);
        }
        const session = payload?.session;
        if (!session || !isVariationListingIntakeSession(session)) {
          throw new Error("Intake configuration response was malformed.");
        }
        if (payload.captureWorkspace !== "standard" && payload.captureWorkspace !== "variation") {
          throw new Error("Intake configuration response was malformed.");
        }
        if (generation === intakeGenerationRef.current) {
          setIntakeSession(session);
          setCaptureWorkspace(payload.captureWorkspace);
          setStickyPriceAmount(session.stickyPriceAmount);
          setIntakeError(null);
        }
        return true;
      } catch (error) {
        if (generation === intakeGenerationRef.current) {
          setIntakeError(error instanceof Error ? error.message : "Unable to configure intake session.");
        }
        return false;
      } finally {
        intakeWriteInFlightRef.current = false;
        setIntakeStatus("idle");
      }
    },
    [writesBlocked],
  );

  const retryIntakeSession = useCallback(() => {
    void refreshIntakeSession();
  }, [refreshIntakeSession]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (
      !intakeSession ||
      intakeSession.mode === "idle" ||
      pendingPair !== null ||
      intakeStatus === "configuring" ||
      intakeError !== null ||
      intakeSession.targetGroupId === null ||
      armedGroupHasPendingRemoval ||
      (armedGroup !== null && armedGroupCaptureEligible)
    ) {
      return;
    }
    void persistIntake({
      captureWorkspace: "variation",
      mode: "idle",
      targetGroupId: null,
      targetVariationId: null,
      copyConditionToken: null,
      stickyPriceAmount: intakeSession.stickyPriceAmount,
    });
  }, [
    armedGroup,
    armedGroupHasPendingRemoval,
    armedGroupCaptureEligible,
    intakeError,
    intakeSession,
    intakeStatus,
    pendingPair,
    persistIntake,
  ]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const armCapture = useCallback(() => {
    if (!selectedGroupId || !selectedGroupCaptureEligible || duplicateMode) return;
    void persistIntake({
      captureWorkspace: "variation",
      mode: "new_variation",
      targetGroupId: selectedGroupId,
      targetVariationId: null,
      copyConditionToken: null,
      stickyPriceAmount,
    });
  }, [duplicateMode, persistIntake, selectedGroupCaptureEligible, selectedGroupId, stickyPriceAmount]);

  const disarmCapture = useCallback(() => {
    void persistIntake({
      captureWorkspace: "variation",
      mode: "idle",
      targetGroupId: null,
      targetVariationId: null,
      copyConditionToken: null,
      stickyPriceAmount,
    });
  }, [persistIntake, stickyPriceAmount]);

  const selectGroup = useCallback(async (groupId: string) => {
    if (selectionLocked || groupId === selectedGroupId) return;
    if (intakeSession && intakeSession.mode !== "idle" && intakeSession.targetGroupId !== groupId) {
      const disarmed = await persistIntake({
        captureWorkspace: "variation",
        mode: "idle",
        targetGroupId: null,
        targetVariationId: null,
        copyConditionToken: null,
        stickyPriceAmount: intakeSession?.stickyPriceAmount ?? stickyPriceAmount,
      });
      if (!disarmed) return;
    }
    setSelectedGroupId(groupId);
  }, [intakeSession, persistIntake, selectedGroupId, selectionLocked, stickyPriceAmount]);

  const discardPendingPair = useCallback(async () => {
    if (!pendingPair || intakeWriteInFlightRef.current) return;
    const generation = ++intakeGenerationRef.current;
    intakeWriteInFlightRef.current = true;
    setIntakeStatus("configuring");
    try {
      const response = await fetch("/api/variation-listings/intake-session", {method: "DELETE"});
      const payload = (await response.json().catch(() => null)) as {
        session?: VariationListingIntakeSession | null;
        error?: string;
      } | null;
      if (!response.ok) {
        throw new Error(payload?.error || `Pending-pair discard failed (${response.status}).`);
      }
      const session = payload?.session;
      if (!session) throw new Error("Pending-pair discard returned no intake session.");
      if (generation === intakeGenerationRef.current) {
        setIntakeSession(session);
        setStickyPriceAmount(session.stickyPriceAmount);
        setIntakeError(null);
      }
    } catch (error) {
      if (generation === intakeGenerationRef.current) {
        setIntakeError(error instanceof Error ? error.message : "Unable to discard pending pair.");
      }
    } finally {
      intakeWriteInFlightRef.current = false;
      setIntakeStatus("idle");
    }
  }, [pendingPair]);

  const retryPendingPair = useCallback(async () => {
    if (!currentFailedPair || processingStatus?.retryable !== true || processingStatus.retryRequested === true || intakeWriteInFlightRef.current) return;
    const generation = ++intakeGenerationRef.current;
    intakeWriteInFlightRef.current = true;
    setIntakeStatus("configuring");
    try {
      const response = await fetch("/api/variation-listings/intake-session", {method: "POST"});
      const payload = (await response.json().catch(() => null)) as {
        session?: VariationListingIntakeSession | null;
        error?: string;
      } | null;
      if (!response.ok) throw new Error(payload?.error || `Capture retry request failed (${response.status}).`);
      const session = payload?.session;
      if (!session) throw new Error("Capture retry request returned no intake session.");
      if (generation === intakeGenerationRef.current) {
        setIntakeSession(session);
        setStickyPriceAmount(session.stickyPriceAmount);
        setIntakeError(null);
      }
    } catch (error) {
      if (generation === intakeGenerationRef.current) {
        setIntakeError(error instanceof Error ? error.message : "Unable to request capture retry.");
      }
    } finally {
      intakeWriteInFlightRef.current = false;
      setIntakeStatus("idle");
    }
  }, [currentFailedPair, processingStatus]);

  const armDuplicateCapture = useCallback(
    (variation: VariationListingVariation) => {
      if (!selectedGroup || !selectedGroupCaptureEligible || writesBlocked || intakeWriteInFlightRef.current || !copyConditionValid) return;
      if (
        duplicateMode &&
        intakeSession?.targetGroupId === selectedGroup.groupId &&
        intakeSession.targetVariationId === variation.variationId
      ) return;
      void persistIntake({
        captureWorkspace: "variation",
        mode: "duplicate_copy",
        targetGroupId: selectedGroup.groupId,
        targetVariationId: variation.variationId,
        copyConditionToken,
        stickyPriceAmount: variation.priceAmount,
      });
    },
    [copyConditionToken, copyConditionValid, duplicateMode, intakeSession, persistIntake, selectedGroup, selectedGroupCaptureEligible, writesBlocked],
  );

  const replaceGroup = useCallback((updatedGroup: VariationListingGroup) => {
    commitGroups((current) =>
      current.map((group) =>
        group.groupId === updatedGroup.groupId && !preferCurrentGroup(group, updatedGroup)
          ? updatedGroup
          : group,
      ),
    );
  }, [commitGroups]);

  const selectPrice = useCallback(
    (price: VariationListingManualPriceAmount) => {
      const mode = intakeSession?.mode === "new_variation" ? "new_variation" : "idle";
      const targetGroupId = mode === "new_variation" ? intakeSession?.targetGroupId ?? null : null;
      if (intakeSession?.mode === "duplicate_copy") return;
      void persistIntake({
        captureWorkspace: "variation",
        mode,
        targetGroupId,
        targetVariationId: null,
        copyConditionToken: null,
        stickyPriceAmount: price,
      });
    },
    [intakeSession, persistIntake],
  );

  const createGroup = useCallback(async () => {
    if (!canCreate || !creationDefaultsReady(creationDefaults) || groupCreationInFlightRef.current) return;

    groupCreationInFlightRef.current = true;
    setCreateStatus("creating");
    setCreateError(null);
    const input: CreateVariationListingGroupInput = {
      skuCategoryCode,
      skuBucketToken: normalizedBucketToken,
      conditionId: "4000",
      conditionToken,
    };

    try {
      const response = await fetch("/api/variation-listings", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(input),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {error?: string} | null;
        throw new Error(payload?.error || `Bucket creation failed (${response.status}).`);
      }

      const created = (await response.json()) as unknown;
      if (!isVariationListingGroup(created)) {
        throw new Error("Bucket creation response was malformed.");
      }
      groupCreationVersionRef.current += 1;
      commitGroups((current) => [created, ...current.filter((group) => group.groupId !== created.groupId)]);
      setSelectedGroupId(created.groupId);
      setSkuBucketToken("");
      setCreateStatus("idle");
    } catch (error) {
      setCreateStatus("error");
      setCreateError(
        error instanceof Error
          ? error.message
          : "An unexpected error occurred while creating the bucket.",
      );
    } finally {
      groupCreationInFlightRef.current = false;
    }
  }, [canCreate, commitGroups, conditionToken, creationDefaults, normalizedBucketToken, skuCategoryCode]);

  return (
    <div className="space-y-5">
      <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div
          data-processing-state={captureTransitionActive ? "processing" : currentFailedPair ? "failed" : "idle"}
          className={`rounded-[1.5rem] bg-white/90 p-4 transition-all ${
            captureTransitionActive
              ? "border-4 border-amber-400 shadow-[0_0_0_5px_rgba(251,191,36,0.22)]"
              : currentFailedPair
                ? "border-2 border-rose-500 shadow-[0_0_0_4px_rgba(244,63,94,0.12)]"
                : "border border-stone-950/10"
          }`}
        >
          {captureWorkspace === null ? (
            <div className="mb-3 rounded-xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-rose-950" role="alert">
              <p className="text-sm font-extrabold uppercase tracking-[0.12em]">Capture ownership unavailable</p>
              <p className="mt-1 text-xs font-semibold">Reload the workspace before changing capture settings.</p>
            </div>
          ) : captureWorkspace === "standard" ? (
            <div className="mb-3 rounded-xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-rose-950" role="alert">
              <p className="text-sm font-extrabold uppercase tracking-[0.12em]">Standard capture owns the watcher</p>
              <p className="mt-1 text-xs font-semibold">Variation controls stay paused until this workspace claims capture ownership.</p>
            </div>
          ) : captureWorkspace === "variation" && !isArmed && !duplicateMode && !pendingPair ? (
            <div className="mb-3 rounded-xl border-2 border-stone-300 bg-stone-100 px-4 py-3 text-stone-800" role="status">
              <p className="text-sm font-extrabold uppercase tracking-[0.12em]">Variation capture paused</p>
              <p className="mt-1 text-xs font-semibold">No bucket is armed. Arm a bucket below before capturing another card.</p>
            </div>
          ) : null}
          {captureTransitionActive ? (
            <div
              className="mb-3 rounded-xl border-2 border-amber-400 bg-amber-100 px-4 py-3 text-amber-950"
              role="status"
              aria-live="polite"
            >
              <p className="text-sm font-extrabold uppercase tracking-[0.12em]">
                {captureTransitionLabel} — processing in progress
              </p>
              <p className="mt-1 text-xs font-semibold">
                Capture and editing actions are temporarily suspended while this card finishes processing
                {armedGroup ? ` for ${armedGroup.title || armedGroup.skuNamespace.bucketToken}` : ""}.
              </p>
            </div>
          ) : null}
          <div className="rounded-xl bg-stone-50 px-3 py-2.5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-stone-500">Selected bucket</p>
            <p className="mt-1 text-lg font-semibold text-stone-950">
              {selectedGroup ? selectedGroup.title || selectedGroup.skuNamespace.bucketToken : "Select a bucket below"}
            </p>
            {selectedGroup ? (
              <>
                <p className="mt-1 text-xs text-stone-500">
                  Group ID: <code className="select-text break-all">{selectedGroup.groupId}</code>
                </p>
                <p className="mt-1 text-sm text-stone-600">
                  {selectedGroup.variationCount} variation{selectedGroup.variationCount === 1 ? "" : "s"} · {selectedGroup.variations.reduce((sum, variation) => sum + variation.copyCount, 0)} captured copies · {selectedGroup.validation.hasPendingChanges ? "pending changes" : "synced"}
                </p>
              </>
            ) : null}
          </div>

          <div className="mt-3 flex flex-wrap items-start gap-3">
            <div className="w-fit max-w-full rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
              {selectedGroup && !selectedGroupCaptureEligible ? (
                <p className="mb-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-800">
                  This bucket is {formatLifecycle(selectedGroup.lifecycleState)} and cannot accept new captures.
                </p>
              ) : null}
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-amber-800">Armed target</p>
              <p className="mt-0.5 text-base font-semibold text-amber-950">
                {isArmed ? armedGroup?.title || armedGroup?.skuNamespace.bucketToken || intakeSession?.targetGroupId : "Idle"}
              </p>
              {isArmed ? <p className="mt-0.5 text-xs text-amber-900">{formatPrice(intakeSession?.stickyPriceAmount ?? stickyPriceAmount)} · new variation</p> : null}
              {duplicateMode ? (
                <p className="mt-1 max-w-md text-xs text-amber-900">
                  Existing duplicate-copy mode is active; this workspace can only disarm it.
                  {copyConditionToken ? ` Condition: ${formatCondition(copyConditionToken)}.` : ""}
                </p>
              ) : null}
              {processingStatus ? (
                <div
                  className={`mt-2 rounded-lg px-2.5 py-1.5 text-xs ${
                    processingStatus.phase === "failed"
                      ? "bg-rose-100 text-rose-900"
                      : processingStatus.phase === "ready"
                        ? "bg-emerald-100 text-emerald-900"
                        : "bg-amber-100 text-amber-950"
                  }`}
                  role="status"
                  aria-live="polite"
                >
                  <p className="font-semibold">{formatProcessingPhase(processingStatus.phase)}</p>
                  {processingStatus.phase === "generating_identity" ? (
                    <p className="mt-0.5 text-[11px]">Front and back received. Gemini is analyzing this card.</p>
                  ) : processingStatus.phase === "saving" ? (
                    <p className="mt-0.5 text-[11px]">Images and capture data are being saved.</p>
                  ) : processingStatus.phase === "waiting_for_back" ? (
                    <p className="mt-0.5 text-[11px]">Front image captured. Capture the back image to continue.</p>
                  ) : processingStatus.phase === "ready" ? (
                    <p className="mt-0.5 text-[11px]">The variation was saved successfully.</p>
                  ) : processingStatus.phase === "failed" ? (
                    <>
                      {formatFailureKind(processingStatus.failureKind) ? (
                        <p className="mt-0.5 text-[9px] font-bold uppercase tracking-[0.1em]">
                          {formatFailureKind(processingStatus.failureKind)}
                        </p>
                      ) : null}
                      <p className="mt-0.5 text-[11px]">
                        {processingStatus.message || "The current variation pass failed. Check the watcher error before retrying."}
                      </p>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-stone-500">New-card price tier</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {MANUAL_PRICE_TIERS.map((price) => (
                  <button
                    key={price}
                    type="button"
                    aria-pressed={stickyPriceAmount === price}
                    onClick={() => selectPrice(price)}
                    disabled={writesBlocked || duplicateMode}
                    className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                      stickyPriceAmount === price
                        ? "border-stone-950 bg-stone-950 text-stone-50"
                        : "border-stone-300 bg-white text-stone-700 hover:border-stone-500"
                    }`}
                  >
                    {formatPrice(price)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={armCapture}
              disabled={!selectedGroupId || !selectedGroupCaptureEligible || isArmed && selectedGroupId === intakeSession?.targetGroupId || duplicateMode || writesBlocked}
              className="rounded-full bg-stone-950 px-5 py-2.5 text-sm font-bold text-stone-50 transition enabled:hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
            >
              Arm capture
            </button>
            <button
              type="button"
              onClick={disarmCapture}
              disabled={!isArmed && !duplicateMode || writesBlocked}
              className="rounded-full border border-stone-300 bg-white px-5 py-2.5 text-sm font-bold text-stone-700 transition enabled:hover:border-stone-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Disarm
            </button>
            {currentFailedPair && processingStatus?.retryable === true ? (
              <button
                type="button"
                onClick={() => void retryPendingPair()}
                disabled={intakeStatus === "configuring" || processingStatus.retryRequested === true}
                className="rounded-full border border-amber-400 bg-amber-100 px-5 py-2.5 text-sm font-bold text-amber-950 transition enabled:hover:border-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {processingStatus.retryRequested === true ? "Retry requested" : "Retry current pair"}
              </button>
            ) : null}
            {pendingPair ? (
              <button
                type="button"
                onClick={() => void discardPendingPair()}
                disabled={discardPendingPairBlocked}
                className="rounded-full border border-rose-300 bg-white px-5 py-2.5 text-sm font-bold text-rose-700 transition enabled:hover:border-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Discard pending pair
              </button>
            ) : null}
            <div className="max-w-xl text-xs leading-5 text-stone-500">
              {persistenceFailure ? (
                <p className="font-semibold text-rose-800">
                  Persistence is unresolved. Retry this exact pair; do not discard it because its prepared images may already be referenced by a completed write.
                </p>
              ) : null}
              {pendingPair
                ? `Pair ${pendingPair.pairId} is pending from ${pendingPair.frontSourceRef}. Target, mode, and price are locked until the pair completes or is discarded.`
                : intakeError
                  ? "Intake session unavailable. Retry the durable session read before changing capture settings."
                  : isArmed
                    ? `Cards will target ${armedGroup?.title || intakeSession?.targetGroupId} at ${formatPrice(intakeSession?.stickyPriceAmount ?? stickyPriceAmount)}.`
                    : "Capture is idle. Arm the selected bucket to persist a durable target."}
            </div>
            {pendingPair?.mode === "duplicate_copy" && !selectedGroup ? (
              <p className="mt-2 text-xs font-semibold text-amber-900">
                Frozen pending condition: {formatCondition(pendingPair.conditionToken)}
              </p>
            ) : null}
          </div>
          {intakeError ? (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <span>{intakeError}</span>
              <button type="button" onClick={retryIntakeSession} className="font-bold underline">Retry intake read</button>
            </div>
          ) : null}
        </div>

        <form
          className="rounded-[1.5rem] border border-stone-950/10 bg-white/90 p-5"
          onSubmit={(event) => {
            event.preventDefault();
            void createGroup();
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">Create variation listing bucket</h2>
            <button
              type="submit"
              disabled={!canCreate}
              className="rounded-full bg-stone-950 px-5 py-2.5 text-sm font-bold text-stone-50 transition enabled:hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-600"
            >
              {createStatus === "creating" ? "Creating…" : "Create bucket"}
            </button>
          </div>

          <label className="mt-4 block text-xs font-bold uppercase tracking-[0.12em] text-stone-600">
            Bucket / SKU token
            <input
              value={skuBucketToken}
              onChange={(event) => setSkuBucketToken(event.target.value)}
              placeholder="McGrady or 2003Topps"
              maxLength={32}
              className="mt-2 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-medium normal-case tracking-normal text-stone-950 outline-none focus:border-stone-950"
            />
          </label>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="variation-listing-profile" className="text-xs font-bold uppercase tracking-[0.12em] text-stone-600">
                Listing profile
              </label>
              <select
                id="variation-listing-profile"
                value={skuCategoryCode}
                onChange={(event) => setSkuCategoryCode(event.target.value as VariationListingSkuCategoryCode)}
                className="mt-2 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-medium normal-case tracking-normal text-stone-950"
              >
                <option value="BSKBL">Basketball sports cards</option>
                <option value="BSBL">Baseball sports cards</option>
                <option value="OTHER" disabled>Other / non-sports — not configured yet</option>
              </select>

            </div>
            <label className="text-xs font-bold uppercase tracking-[0.12em] text-stone-600">
              Shared condition
              <select
                value={conditionToken}
                onChange={(event) => setConditionToken(event.target.value as VariationListingConditionToken)}
                className="mt-2 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-medium normal-case tracking-normal text-stone-950"
              >
                {CONDITION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          </div>

          {!defaultsReady ? (
            <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
              Bucket creation is blocked until merchant location plus fulfillment, payment, and return policy defaults are available in App Settings.
            </p>
          ) : null}
          {normalizedBucketToken.length > 0 && !canCreate && defaultsReady && createStatus !== "creating" ? (
            <p className="mt-3 text-xs text-rose-700">
              Use 1–32 letters/numbers with optional `.`, `_`, or `-` separators; `Single` and `Lot` are reserved.
            </p>
          ) : null}
          {createError ? (
            <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-800">{createError}</p>
          ) : null}

        </form>
      </section>

      <VariationPublicationPanel
        key={selectedGroup?.groupId ?? "empty"}
        group={selectedGroup}
        capturePending={pendingPair !== null}
        mutationInFlight={publicationActionInFlight || Boolean(selectedGroup?.activeCopyDiscard)}
        onActionSettled={retryIntakeSession}
        onActionStateChange={setPublicationActionInFlight}
        onGroupUpdated={replaceGroup}
      />

      <VariationInventoryPanel
        group={selectedGroup}
        intakeSession={intakeSession}
        writesBlocked={writesBlocked}
        onMutationStateChange={setPublicationActionInFlight}
        onRefreshGroup={refreshVerifiedRemovalGroup}
        onRefreshAfterDiscard={refreshAfterDiscard}
        onDiscardGroupUpdated={replaceDiscardGroup}
        onArmDuplicate={armDuplicateCapture}
        onGroupUpdated={replaceGroup}
        duplicateCaptureAvailable={copyConditionValid && selectedGroupCaptureEligible}
        copyConditionToken={copyConditionToken}
        copyConditionOptions={copyConditionOptions}
        conditionChangesLocked={conditionChangesLocked}
        onCopyConditionChange={setCopyConditionToken}
        pendingConditionToken={pendingPair?.mode === "duplicate_copy" ? pendingPair.conditionToken : null}
      />

      <VariationGroupReviewPanel
        key={selectedGroup ? `${selectedGroup.groupId}:${selectedGroup.desiredRevision}` : "empty-review"}
        group={selectedGroup}
        writesBlocked={writesBlocked}
        onGroupUpdated={replaceGroup}
      />

      <section className="grid gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-stone-950/10 bg-white/85 px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone-500">Groups</p>
          <p className="mt-1 text-2xl font-semibold">{groups.length}</p>
        </div>
        <div className="rounded-2xl border border-stone-950/10 bg-white/85 px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone-500">Live groups</p>
          <p className="mt-1 text-2xl font-semibold">{totals.confirmed}</p>
        </div>
        <div className="rounded-2xl border border-stone-950/10 bg-white/85 px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone-500">Pending groups</p>
          <p className="mt-1 text-2xl font-semibold">{totals.pending}</p>
        </div>
        <div className="rounded-2xl border border-stone-950/10 bg-white/85 px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone-500">Variations</p>
          <p className="mt-1 text-2xl font-semibold">{totals.variations}</p>
        </div>
        <div className="rounded-2xl border border-stone-950/10 bg-white/85 px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-stone-500">Captured copies</p>
              <p className="mt-1 text-2xl font-semibold">{totals.captured}</p>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] ${refreshFailed ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"}`}>
              {refreshFailed ? "Refresh issue" : "Live refresh"}
            </span>
          </div>
        </div>
      </section>

      {groups.length === 0 ? (
        <section className="flex min-h-[15rem] items-center justify-center rounded-[1.75rem] border border-dashed border-stone-950/15 bg-white/65 px-6 text-center">
          <div className="max-w-lg">
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-stone-500">No variation listing groups</p>
            <p className="mt-3 text-lg leading-8 text-stone-700">
              Create the first bucket above, then select and arm it as the durable capture target.
            </p>
          </div>
        </section>
      ) : (
        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          {groups.map((group) => (
            <GroupCard
              key={group.groupId}
              group={group}
              isSelected={group.groupId === selectedGroupId}
              onSelect={() => void selectGroup(group.groupId)}
              selectionLocked={selectionLocked}
            />
          ))}
        </section>
      )}
    </div>
  );
}
