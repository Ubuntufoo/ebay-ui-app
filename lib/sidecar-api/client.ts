import "server-only";

import {getSidecarConfig} from "@/lib/config/sidecar";
import type {
  AbandonListingResponse,
  AppSettings,
  CreateVariationListingGroupInput,
  ConfigureVariationListingIntakeInput,
  DeleteSandboxListingResponse,
  EnqueueGenerateAiResponse,
  EbayEnvironment,
  GeminiDailyUsageSummary,
  Listing,
  ListingsResponse,
  RetryPublishListingResponse,
  RetryPricingResponse,
  RetryPricingAnalysisResponse,
  UpdateListingInput,
  UpdateListingImageUrlsInput,
  UpdateListingWorkflowStateInput,
  UpdateVariationListingRepresentativeCopyInput,
  StageVariationListingPermanentRemovalInput,
  VariationListingCopyDiscardResponse,
  UpdateVariationListingPriceInput,
  UpdateVariationListingQuantityAdjustmentInput,
  UpdateVariationListingReviewDraftInput,
  UpdateVariationListingSelectorValueInput,
  UpdateAppSettingsInput,
  SidecarErrorResponse,
  VariationListingGroup,
  VariationListingCaptureWorkspace,
  VariationListingCreationDefaults,
  VariationListingIntakeSession,
  VariationListingIntakeSessionResponse,
  VariationListingGroupsResponse,
  VariationListingQuantityStatus,
  VariationListingGeneratedReviewDraft,
  VariationListingActionInput,
  VariationListingActionResponse,
  VariationListingActionRouteName,
} from "@/lib/sidecar-api/types";

export class SidecarApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly response?: SidecarErrorResponse,
  ) {
    super(message);
    this.name = "SidecarApiError";
  }
}

function buildHeaders(): HeadersInit {
  const {bearerToken} = getSidecarConfig();

  if (!bearerToken) {
    return {
      Accept: "application/json",
    };
  }

  return {
    Accept: "application/json",
    Authorization: `Bearer ${bearerToken}`,
  };
}

async function parseJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

async function readErrorResponse(
  response: Response,
): Promise<SidecarErrorResponse | undefined> {
  const contentType = response.headers.get("content-type");

  if (!contentType?.includes("application/json")) {
    return undefined;
  }

  try {
    return await parseJson<SidecarErrorResponse>(response);
  } catch {
    return undefined;
  }
}

function buildErrorMessage(
  status: number,
  payload?: SidecarErrorResponse,
): string {
  if (payload?.error === "invalid_request" && payload.details?.length) {
    const issues = payload.details
      .map((detail) => `${detail.path}: ${detail.message}`)
      .join("; ");
    return `Sidecar request failed with ${status} (${payload.error}): ${issues}`;
  }

  if (payload?.message) {
    return `Sidecar request failed with ${status} (${payload.error}): ${payload.message}`;
  }

  if (payload?.error) {
    return `Sidecar request failed with ${status} (${payload.error}).`;
  }

  return `Sidecar request failed with ${status}.`;
}

async function sidecarFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const {apiUrl} = getSidecarConfig();
  const response = await fetch(`${apiUrl}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      ...buildHeaders(),
      ...(init?.headers ?? {}),
    },
    method: init?.method ?? "GET",
  });

  if (!response.ok) {
    const payload = await readErrorResponse(response);
    throw new SidecarApiError(
      buildErrorMessage(response.status, payload),
      response.status,
      payload,
    );
  }

  return await parseJson<T>(response);
}

function buildJsonRequestInit(
  method: "PATCH" | "POST",
  body?: unknown,
): RequestInit {
  return {
    method,
    headers: {
      ...buildHeaders(),
      "Content-Type": "application/json",
    },
    ...(body === undefined ? {} : {body: JSON.stringify(body)}),
  };
}

export async function listListings(): Promise<Listing[]> {
  const response = await sidecarFetch<ListingsResponse>("/api/listings");
  return response.listings;
}

export async function listVariationListingGroups(): Promise<
  VariationListingGroup[]
> {
  const response = await sidecarFetch<VariationListingGroupsResponse>(
    "/api/variation-listings",
  );
  return response.groups;
}

export async function getVariationListingCreationDefaults(): Promise<VariationListingCreationDefaults> {
  const response = await sidecarFetch<{creationDefaults: VariationListingCreationDefaults}>(
    "/api/variation-listings/creation-defaults",
  );
  return response.creationDefaults;
}

export async function getVariationListingQuantityStatus(
  groupId: string,
): Promise<VariationListingQuantityStatus> {
  return await sidecarFetch<VariationListingQuantityStatus>(
    `/api/variation-listings/${encodeURIComponent(groupId)}/quantity-status`,
  );
}

export async function createVariationListingGroup(
  input: CreateVariationListingGroupInput,
): Promise<VariationListingGroup> {
  return await sidecarFetch<VariationListingGroup>(
    "/api/variation-listings",
    buildJsonRequestInit("POST", input),
  );
}

export async function getVariationListingIntakeSession(): Promise<
  VariationListingIntakeSessionResponse
> {
  return await sidecarFetch<VariationListingIntakeSessionResponse>(
    "/api/variation-listings/intake-session",
  );
}

export async function configureVariationListingIntake(
  input: ConfigureVariationListingIntakeInput,
): Promise<VariationListingIntakeSession> {
  const response = await configureVariationListingIntakeEnvelope(input);
  if (!response.session) {
    throw new Error("Sidecar returned no intake session after configuration.");
  }
  return response.session;
}

export async function configureVariationListingIntakeEnvelope(
  input: ConfigureVariationListingIntakeInput,
): Promise<VariationListingIntakeSessionResponse> {
  return await sidecarFetch<VariationListingIntakeSessionResponse>(
    "/api/variation-listings/intake-session",
    buildJsonRequestInit("PATCH", input),
  );
}

export async function updateVariationListingCaptureWorkspace(
  captureWorkspace: VariationListingCaptureWorkspace,
): Promise<VariationListingIntakeSessionResponse> {
  return await sidecarFetch<VariationListingIntakeSessionResponse>(
    "/api/variation-listings/intake-session",
    buildJsonRequestInit("PATCH", {captureWorkspace}),
  );
}

export async function discardVariationListingPendingPair(): Promise<VariationListingIntakeSession> {
  const response = await sidecarFetch<VariationListingIntakeSessionResponse>(
    "/api/variation-listings/intake-session/discard",
    buildJsonRequestInit("POST"),
  );
  if (!response.session) {
    throw new Error("Sidecar returned no intake session after discarding the pending pair.");
  }
  return response.session;
}

export async function retryVariationListingPendingPair(): Promise<VariationListingIntakeSession> {
  const response = await sidecarFetch<VariationListingIntakeSessionResponse>(
    "/api/variation-listings/intake-session/retry",
    buildJsonRequestInit("POST"),
  );
  if (!response.session) {
    throw new Error("Sidecar returned no intake session after requesting retry.");
  }
  return response.session;
}

export async function updateVariationListingRepresentativeCopy(
  groupId: string,
  variationId: string,
  input: UpdateVariationListingRepresentativeCopyInput,
): Promise<VariationListingGroup> {
  return await sidecarFetch<VariationListingGroup>(
    `/api/variation-listings/${encodeURIComponent(groupId)}/variations/${encodeURIComponent(variationId)}/representative-copy`,
    buildJsonRequestInit("PATCH", input),
  );
}

export async function updateVariationListingPrice(
  groupId: string,
  variationId: string,
  input: UpdateVariationListingPriceInput,
): Promise<VariationListingGroup> {
  return await sidecarFetch<VariationListingGroup>(
    `/api/variation-listings/${encodeURIComponent(groupId)}/variations/${encodeURIComponent(variationId)}/price`,
    buildJsonRequestInit("PATCH", input),
  );
}

export async function updateVariationListingQuantityAdjustment(
  groupId: string,
  variationId: string,
  input: UpdateVariationListingQuantityAdjustmentInput,
): Promise<VariationListingGroup> {
  return await sidecarFetch<VariationListingGroup>(
    `/api/variation-listings/${encodeURIComponent(groupId)}/variations/${encodeURIComponent(variationId)}/quantity-adjustment`,
    buildJsonRequestInit("PATCH", input),
  );
}

export async function discardVariationListingCopy(
  groupId: string,
  variationId: string,
  copyId: string,
  expectedDesiredRevision: number,
): Promise<VariationListingCopyDiscardResponse> {
  return await sidecarFetch<VariationListingCopyDiscardResponse>(
    `/api/variation-listings/${encodeURIComponent(groupId)}/variations/${encodeURIComponent(variationId)}/copies/${encodeURIComponent(copyId)}/discard`,
    buildJsonRequestInit("POST", {expectedDesiredRevision}),
  );
}

export async function stageVariationListingPermanentRemoval(
  groupId: string,
  variationId: string,
  input: StageVariationListingPermanentRemovalInput,
): Promise<VariationListingGroup> {
  return await sidecarFetch<VariationListingGroup>(
    `/api/variation-listings/${encodeURIComponent(groupId)}/variations/${encodeURIComponent(variationId)}/permanent-removal`,
    buildJsonRequestInit("PATCH", input),
  );
}

export async function generateVariationListingReviewDraft(
  groupId: string,
): Promise<VariationListingGeneratedReviewDraft> {
  return await sidecarFetch<VariationListingGeneratedReviewDraft>(
    `/api/variation-listings/${encodeURIComponent(groupId)}/review-draft/generate`,
    buildJsonRequestInit("POST"),
  );
}

export async function updateVariationListingReviewDraft(
  groupId: string,
  input: UpdateVariationListingReviewDraftInput,
): Promise<VariationListingGroup> {
  return await sidecarFetch<VariationListingGroup>(
    `/api/variation-listings/${encodeURIComponent(groupId)}/review-draft`,
    buildJsonRequestInit("PATCH", input),
  );
}

export async function updateVariationListingSelectorValue(
  groupId: string,
  variationId: string,
  input: UpdateVariationListingSelectorValueInput,
): Promise<VariationListingGroup> {
  return await sidecarFetch<VariationListingGroup>(
    `/api/variation-listings/${encodeURIComponent(groupId)}/variations/${encodeURIComponent(variationId)}/selector-value`,
    buildJsonRequestInit("PATCH", input),
  );
}

export async function runVariationListingAction(
  groupId: string,
  action: VariationListingActionRouteName,
  input: VariationListingActionInput = {},
): Promise<VariationListingActionResponse> {
  return await sidecarFetch<VariationListingActionResponse>(
    `/api/variation-listings/${encodeURIComponent(groupId)}/actions/${action}`,
    buildJsonRequestInit("POST", input),
  );
}

export async function getListing(listingId: string): Promise<Listing> {
  return await sidecarFetch<Listing>(
    `/api/listings/${encodeURIComponent(listingId)}`,
  );
}

export async function abandonListing(
  listingId: string,
): Promise<AbandonListingResponse> {
  return await sidecarFetch<AbandonListingResponse>(
    `/api/listings/${encodeURIComponent(listingId)}/abandon`,
    buildJsonRequestInit("POST", {confirmed: true}),
  );
}

export async function deleteSandboxListing(
  listingId: string,
  input: {expectedSku: string; expectedUpdatedAt: string},
): Promise<DeleteSandboxListingResponse> {
  return await sidecarFetch<DeleteSandboxListingResponse>(
    `/api/listings/${encodeURIComponent(listingId)}/delete-sandbox`,
    buildJsonRequestInit("POST", {
      confirmed: true,
      expectedSku: input.expectedSku,
      expectedUpdatedAt: input.expectedUpdatedAt,
    }),
  );
}

export async function getAppSettings(): Promise<AppSettings> {
  return await sidecarFetch<AppSettings>("/api/app-settings");
}

export async function updateAppSettings(
  patch: UpdateAppSettingsInput,
): Promise<AppSettings> {
  return await sidecarFetch<AppSettings>(
    "/api/app-settings",
    buildJsonRequestInit("PATCH", patch),
  );
}

export async function getGeminiUsage(): Promise<GeminiDailyUsageSummary> {
  return await sidecarFetch<GeminiDailyUsageSummary>("/api/gemini-usage");
}

export async function getEbayEnvironment(): Promise<EbayEnvironment> {
  return await sidecarFetch<EbayEnvironment>("/api/ebay-environment");
}

// `createListing` client wrapper removed: manual/test create listing UI deleted.
// Backend APIs remain available at the sidecar; call directly from server code where needed.

function mapUpdateListingInput(
  input: UpdateListingInput,
): Record<string, unknown> {
  return {
    categoryId: input.categoryId,
    conditionId: input.conditionId,
    conditionNotes: input.conditionNotes,
    description: input.description,
    itemSpecifics: input.itemSpecifics,
    price: input.price,
    browsePricingOptions: input.browsePricingOptions,
    pricingModifierOptions: input.pricingModifierOptions,
    sellerHints: input.sellerHints,
    title: input.title,
  };
}

export async function updateListing(
  listingId: string,
  patch: UpdateListingInput,
): Promise<Listing> {
  return await sidecarFetch<Listing>(
    `/api/listings/${encodeURIComponent(listingId)}`,
    buildJsonRequestInit("PATCH", mapUpdateListingInput(patch)),
  );
}

export async function updateListingImageUrls(
  listingId: string,
  input: UpdateListingImageUrlsInput,
): Promise<Listing> {
  return await sidecarFetch<Listing>(
    `/api/listings/${encodeURIComponent(listingId)}/image-urls`,
    buildJsonRequestInit("PATCH", input),
  );
}

export async function updateListingWorkflowState(
  listingId: string,
  input: UpdateListingWorkflowStateInput,
): Promise<Listing> {
  return await sidecarFetch<Listing>(
    `/api/listings/${encodeURIComponent(listingId)}/workflow-state`,
    buildJsonRequestInit("PATCH", input),
  );
}

export async function enqueueGenerateAi(
  listingId: string,
  input: {autoPricingEnabled: boolean; sellerHints?: string | null},
): Promise<EnqueueGenerateAiResponse> {
  return await sidecarFetch<EnqueueGenerateAiResponse>(
    `/api/listings/${encodeURIComponent(listingId)}/generate-ai`,
    buildJsonRequestInit("POST", {
      sellerHints: input.sellerHints ?? null,
      autoPricingEnabled: input.autoPricingEnabled,
    }),
  );
}

export async function retryPublishListing(
  listingId: string,
): Promise<RetryPublishListingResponse> {
  return await sidecarFetch<RetryPublishListingResponse>(
    `/api/listings/${encodeURIComponent(listingId)}/retry`,
    buildJsonRequestInit("POST"),
  );
}

export async function retryPricingAnalysis(
  listingId: string,
): Promise<RetryPricingAnalysisResponse> {
  return await sidecarFetch<RetryPricingAnalysisResponse>(
    `/api/listings/${encodeURIComponent(listingId)}/retry-pricing-analysis`,
    buildJsonRequestInit("POST"),
  );
}

export async function retryPricing(
  listingId: string,
): Promise<RetryPricingResponse> {
  return await sidecarFetch<RetryPricingResponse>(
    `/api/listings/${encodeURIComponent(listingId)}/retry-pricing`,
    buildJsonRequestInit("POST"),
  );
}

export async function dismissPricingAnalysisWarnings(
  listingId: string,
  codes: string[],
): Promise<Listing> {
  const response = await sidecarFetch<{listing: Listing}>(
    `/api/listings/${encodeURIComponent(listingId)}/pricing-analysis-warnings/dismiss`,
    buildJsonRequestInit("POST", {codes}),
  );

  return response.listing;
}
