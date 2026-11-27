export type Json =
  | string
  | number
  | boolean
  | null
  | JsonObject
  | Json[];

export type JsonObject = {[key: string]: Json | undefined};

export const listingStatuses = [
  "record_created",
  "image_processing_queued",
  "images_processed",
  "assets_ready",
  "generating",
  "needs_review",
  "approved_for_export",
  "exported",
  "listed",
  "sold",
] as const;

export type ListingStatus = (typeof listingStatuses)[number];

export const listingSubStatuses = [
  "grouping_images",
  "preparing_files",
  "waiting_for_image_worker",
  "processing_images",
  "waiting_for_r2_upload",
  "waiting_for_seller_hints",
  "ready_to_generate",
  "ai_call_in_progress",
  "review_pending",
  "publish_queued",
  "publishing_to_ebay",
  "active_live",
  "awaiting_packaging",
  "shipped",
  "idle",
] as const;

export type ListingSubStatus = (typeof listingSubStatuses)[number];

export interface GeminiDailyUsageSummary {
  effective_limit: number;
  remaining: number;
  reset_at: string;
  reset_time_zone: "America/Los_Angeles";
  usage_date: string;
  used: number;
  last_attempt: GeminiAttemptSummary | null;
}

export interface GeminiAttemptSummary {
  provider: string;
  model_name: string;
  display_name: string | null;
  status: string;
  started_at: string;
  finished_at: string | null;
}

export interface SoldCompsUsageSummary {
  limit: number | null;
  updatedAt: string | null;
  used: number | null;
}

export interface PricingAnalysisWarning {
  listing_id: string;
  summary: string;
  code: string;
  severity: "warning";
  retryable: boolean;
  model_name: string | null;
}

export interface ListingIdentityWarning {
  code: string;
  likely_year?: string | null;
  likely_year_range?: string | null;
  severity: "warning";
  summary: string;
}

export interface ListingLatestPricingResearchCompSummary {
  normalization_accepted_count?: number;
  normalization_rejected_count?: number;
  provider_reported_count?: number;
  provider_returned_count?: number;
  rejected_comp_count: number;
  rejected_comp_ids: string[];
  selected_comp_count: number;
  selected_comp_ids: string[];
  total_comp_count: number;
}

export type ListingLatestPricingResearchFailureReason =
  | "provider_zero_results"
  | "all_comps_rejected"
  | "provider_failure"
  | "unknown";

export interface ListingLatestPricingResearchFailureSummary {
  accepted_comp_count?: number;
  provider?: string;
  provider_failure_category?: string;
  provider_failure_code?: string;
  provider_failure_status?: string;
  provider_returned_count?: number;
  query?: string;
  reason: ListingLatestPricingResearchFailureReason;
  rejected_comp_count?: number;
  rejected_reason_counts?: Record<string, number>;
  requested_count?: number;
}

export type ListingPriceAdjustmentConditionReason =
  | "eligible"
  | "negative_blocked_for_top_condition"
  | "listing_condition_unknown"
  | "median_price_unavailable"
  | "insufficient_explicit_comp_conditions"
  | "comp_condition_median_unavailable"
  | "target_price_invalid";

export interface ListingLatestPricingResearchPriceAdjustment {
  median_sold_price: number;
  listing_condition_label: string | null;
  listing_condition_score: number | null;
  explicit_comp_condition_count: number;
  comp_median_condition_score: number | null;
  observed_condition_delta: number | null;
  raw_condition_percent: number | null;
  applied_condition_percent: number;
  condition_adjusted_price: number;
  condition_reason: ListingPriceAdjustmentConditionReason;
  competitive_discount_percent: number;
  competitive_adjusted_price: number;
  recent_window_days: number;
  recent_accepted_comp_count: number;
  sales_velocity_tier: "high" | "medium" | "low";
  sales_velocity_discount_percent: number;
  final_total_adjustment_percent: number;
  final_suggested_price: number;
}

export interface ListingActiveMarketMoney {
  value: number;
  currency: string;
}

export interface ListingActiveMarketAnchor {
  value: number;
  currency: string;
  basis: string;
}

export interface ListingActiveMarketMultipliers {
  min_price_multiplier: number;
  max_price_multiplier: number;
}

export interface ListingActiveMarketItemPriceWindow {
  min: number;
  max: number;
  currency: string;
}

export interface ListingActiveMarketQuery {
  canonical: string | null;
  marketplace_id: string;
  category_id: string | null;
  condition_id: string | null;
  buying_option: string;
}

export interface ListingActiveMarketShippingContext {
  country: string;
  postal_code: string;
  basis: string;
}

export interface ListingActiveMarketSafeguards {
  max_pages: number;
  max_duration_ms: number;
  max_offset: number;
}

export interface ListingActiveMarketDistribution {
  low: number;
  median: number;
  high: number;
  currency: string;
}

export interface ListingActiveMarketDistributions {
  item_price: ListingActiveMarketDistribution | null;
  shipping_known_total: ListingActiveMarketDistribution | null;
}

export interface ListingActiveMarketCompetitor {
  legacy_item_id: string;
  title: string;
  condition: string | null;
  condition_id: string | null;
  item_price: ListingActiveMarketMoney;
  shipping_cost: ListingActiveMarketMoney | null;
  shipping_type: string | null;
  total_price: ListingActiveMarketMoney | null;
  item_url: string;
}

export interface ListingLatestPricingResearchActiveMarket {
  status: "available" | "skipped" | "unavailable";
  skip_reason: string | null;
  unavailable_reason: string | null;
  incomplete_reason: string | null;
  captured_at: string;
  anchor: ListingActiveMarketAnchor | null;
  multipliers: ListingActiveMarketMultipliers | null;
  item_price_window: ListingActiveMarketItemPriceWindow | null;
  query: ListingActiveMarketQuery;
  seller_exclusion_applied: boolean;
  shipping_context: ListingActiveMarketShippingContext | null;
  safeguards: ListingActiveMarketSafeguards;
  pages_scanned: number;
  candidate_rows_scanned: number;
  complete: boolean;
  exact_accepted_count: number | null;
  accepted_count: number;
  rejected_count: number;
  rejection_reason_counts: Record<string, number>;
  distributions: ListingActiveMarketDistributions | null;
  shipping_known_accepted_count: number;
  latency_ms: number;
  tactical_sell_price: number | null;
  competitors: ListingActiveMarketCompetitor[];
}

export interface ListingLatestPricingResearchSummary {
  comp_summary: ListingLatestPricingResearchCompSummary;
  active_market?: ListingLatestPricingResearchActiveMarket;
  confidence: string | null;
  created_at: string;
  error_code: string | null;
  error_message: string | null;
  failure_summary?: ListingLatestPricingResearchFailureSummary | null;
  listing_id: string;
  llm_price_explanation: string | null;
  median_sold_price: number | null;
  pricing_model_name: string | null;
  price_adjustment: ListingLatestPricingResearchPriceAdjustment | null;
  provider: string;
  query: string | null;
  research_id: string;
  sold_count: number | null;
  status: string;
  suggested_price: number | null;
  terapeak_max_price: number | null;
  terapeak_min_price: number | null;
  updated_at: string;
}

export interface Listing {
  approved_for_export_at: string | null;
  auto_pricing_enabled: boolean;
  capture_mode: string | null;
  category_id: string | null;
  condition_id: string | null;
  condition_notes: string | null;
  created_at: string;
  description: string | null;
  ebay_listing_id: string | null;
  ebay_listing_status: string | null;
  ebay_listing_url: string | null;
  ebay_offer_id: string | null;
  ese_eligible: boolean | null;
  estimated_weight_oz: number | null;
  exported_at: string | null;
  handling_days: number | null;
  id: string;
  identity_warnings?: ListingIdentityWarning[] | null;
  image_urls: Json;
  item_specifics: Json;
  last_error_at: string | null;
  last_error_code: string | null;
  last_error_context?: Json | null;
  last_error_message?: string | null;
  listing_id: string;
  listing_type: "single" | "lot" | null;
  merchant_location_key: string | null;
  package_type: string | null;
  price: number | null;
  latest_pricing_research?: ListingLatestPricingResearchSummary | null;
  pricing_analysis_warnings?: PricingAnalysisWarning[];
  r2_delete_after: string | null;
  r2_deleted_at: string | null;
  r2_object_keys: Json;
  r2_retention_policy: string | null;
  seller_hints: string | null;
  shipping_profile: string | null;
  sku: string | null;
  sold_at: string | null;
  status: ListingStatus;
  sub_status: ListingSubStatus;
  title: string | null;
  updated_at: string;
}

export interface ListingsResponse {
  listings: Listing[];
}

export type VariationListingManualPriceAmount = 0.99 | 1.49 | 1.99 | 2.49 | 2.99 | 3.49 | 3.99 | 4.49 | 4.99;
export type VariationListingSkuCategoryCode = "BSKBL" | "BSBL" | "OTHER";
export type VariationListingConditionToken =
  | "NEAR_MINT_OR_BETTER"
  | "EXCELLENT"
  | "VERY_GOOD"
  | "POOR";

export type VariationListingIntakeMode = "idle" | "new_variation" | "duplicate_copy";

export type VariationListingPendingPair = {
  pairId: string;
  mode: "new_variation";
  targetGroupId: string;
  targetVariationId: null;
  conditionToken: null;
  priceAmount: VariationListingManualPriceAmount;
  priceCurrency: "USD";
  frontSourceRef: string;
  startedAt: string;
  expectedDesiredRevision: number;
} | {
  pairId: string;
  mode: "duplicate_copy";
  targetGroupId: string;
  targetVariationId: string;
  conditionToken: VariationListingConditionToken;
  priceAmount: VariationListingManualPriceAmount;
  priceCurrency: "USD";
  frontSourceRef: string;
  startedAt: string;
  expectedDesiredRevision: number;
};

export type VariationListingIntakeProcessingPhase =
  | "waiting_for_back"
  | "generating_identity"
  | "saving"
  | "ready"
  | "failed";

export interface VariationListingIntakeProcessingStatus {
  captureSourceKey: string;
  targetGroupId: string;
  pairId: string;
  phase: VariationListingIntakeProcessingPhase;
  completionKind: "new_variation" | "duplicate_copy";
  message: string | null;
  /** Optional for status payloads emitted before F3 failure classification. */
  failureKind?: "gemini" | "storage" | "gemini_and_storage" | "persistence" | null;
  /** Optional for legacy status payloads; missing means not retryable. */
  retryable?: boolean;
  /** Optional for legacy status payloads; missing means no retry has been requested. */
  retryRequested?: boolean;
  updatedAt: string;
}

export interface VariationListingIntakeSession {
  captureSourceKey: string;
  mode: VariationListingIntakeMode;
  targetGroupId: string | null;
  targetVariationId: string | null;
  copyConditionToken: VariationListingConditionToken | null;
  stickyPriceAmount: VariationListingManualPriceAmount;
  stickyPriceCurrency: "USD";
  pendingPair: VariationListingPendingPair | null;
  /**
   * Progress telemetry is omitted by older Sidecar responses. Treat a missing
   * value as idle while newer responses provide an explicit status or null.
   */
  processingStatus?: VariationListingIntakeProcessingStatus | null;
  createdAt: string;
  updatedAt: string;
}

export function isVariationListingIntakeSession(value: unknown): value is VariationListingIntakeSession {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<VariationListingIntakeSession>;
  return (
    typeof candidate.captureSourceKey === "string" &&
    candidate.captureSourceKey.trim().length > 0 &&
    (candidate.mode === "idle" || candidate.mode === "new_variation" || candidate.mode === "duplicate_copy") &&
    (candidate.targetGroupId === null || typeof candidate.targetGroupId === "string") &&
    (candidate.targetVariationId === null || typeof candidate.targetVariationId === "string") &&
    (candidate.copyConditionToken === null || typeof candidate.copyConditionToken === "string") &&
    typeof candidate.stickyPriceAmount === "number" &&
    Number.isFinite(candidate.stickyPriceAmount) &&
    candidate.stickyPriceCurrency === "USD" &&
    "pendingPair" in candidate &&
    (candidate.pendingPair === null || typeof candidate.pendingPair === "object") &&
    (candidate.processingStatus === undefined || candidate.processingStatus === null || typeof candidate.processingStatus === "object") &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.updatedAt === "string"
  );
}

export type VariationListingCaptureWorkspace = "standard" | "variation";

export interface VariationListingIntakeSessionResponse {
  session: VariationListingIntakeSession | null;
  captureWorkspace: VariationListingCaptureWorkspace;
}

export type UpdateVariationListingCaptureWorkspaceInput = {
  captureWorkspace: VariationListingCaptureWorkspace;
};

export type ConfigureVariationListingIntakeInput =
  | {
      captureWorkspace: VariationListingCaptureWorkspace;
      mode: "idle";
      targetGroupId: null;
      targetVariationId: null;
      copyConditionToken: null;
      stickyPriceAmount: VariationListingManualPriceAmount;
    }
  | {
      captureWorkspace: VariationListingCaptureWorkspace;
      mode: "new_variation";
      targetGroupId: string;
      targetVariationId: null;
      copyConditionToken: null;
      stickyPriceAmount: VariationListingManualPriceAmount;
    }
  | {
      captureWorkspace: VariationListingCaptureWorkspace;
      mode: "duplicate_copy";
      targetGroupId: string;
      targetVariationId: string;
      copyConditionToken: VariationListingConditionToken;
      stickyPriceAmount: VariationListingManualPriceAmount;
    };

export interface CreateVariationListingGroupInput {
  skuCategoryCode: VariationListingSkuCategoryCode;
  skuBucketToken: string;
  conditionId: string;
  conditionToken: VariationListingConditionToken;
}

export interface VariationListingCreationDefaults {
  fulfillmentPolicyId: string;
  marketplaceId: string;
  merchantLocationKey: string;
  paymentPolicyId: string;
  returnPolicyId: string;
}

export interface UpdateVariationListingRepresentativeCopyInput {
  expectedDesiredRevision: number;
  copyId: string;
}

export interface UpdateVariationListingPriceInput {
  expectedDesiredRevision: number;
  priceAmount: number;
}

export interface UpdateVariationListingQuantityAdjustmentInput {
  expectedDesiredRevision: number;
  delta: -1 | 1;
}

export interface StageVariationListingPermanentRemovalInput {
  expectedDesiredRevision: number;
  remove: boolean;
}

export interface VariationListingQuantityStatusVariation {
  variationId: string;
  sku: string;
  ebayQuantity: number;
  pendingAdjustment: number;
  afterPublish: number;
  /** True only when fresh eBay Item and Offer quantities both equal zero. */
  soldOutRemovalEligible?: boolean;
}

export interface VariationListingQuantityStatus {
  groupId: string;
  desiredRevision: number;
  lastConfirmedRevision: number;
  variations: VariationListingQuantityStatusVariation[];
}

export interface UpdateVariationListingSelectorValueInput {
  expectedDesiredRevision: number;
  selectorValue: string;
}

export interface UpdateVariationListingReviewDraftInput {
  expectedDesiredRevision: number;
  title: string;
  description: string;
  derivedCommonEbayAspects: JsonObject;
}

export interface VariationListingGeneratedReviewDraft {
  groupId: string;
  expectedDesiredRevision: number;
  title: string;
  description: string;
  derivedCommonEbayAspects: JsonObject;
  readiness: {
    ready: boolean;
    blockers: string[];
  };
  warnings: string[];
}

export type VariationListingActionRouteName =
  | "publish"
  | "publish-changes"
  | "reconcile"
  | "retry"
  | "withdraw"
  | "abandon"
  | "cleanup"
  | "return-to-review";

export type VariationListingActionName =
  | "publish"
  | "publish_changes"
  | "reconcile"
  | "retry"
  | "withdraw"
  | "abandon"
  | "cleanup"
  | "return_to_review";

export interface VariationListingActionIssue {
  code?: string;
  field?: string;
  message: string;
  resource?: string;
}

export interface VariationListingActionStatus {
  action: VariationListingActionName;
  affected: {groupId: string; variationId?: string; sku?: string};
  category: "validation" | "state" | "remote" | "reconciliation" | "terminal" | "system";
  code: string;
  diagnostic?: string;
  issues: VariationListingActionIssue[];
  operationKey?: string;
  recommendedActions: string[];
  remoteState: "known_unchanged" | "known_changed" | "unknown";
  requiresReconciliation: boolean;
  retryStatus: "not_applicable" | "safe_to_retry" | "reconciliation_required" | "retry_exhausted";
  revisionId?: string;
  severity: "error" | "warning";
  stage: string;
  summary: string;
  userActionRequired: boolean;
}

export interface VariationListingRevisionActionInput {
  expectedDesiredRevision: number;
}

export type VariationListingActionInput =
  | VariationListingRevisionActionInput
  | Record<string, never>;

export interface VariationListingActionResponse {
  action: unknown;
  group: VariationListingGroup | null;
  warning?: VariationListingActionStatus;
}

export interface VariationListingCopy {
  copyId: string;
  availabilityState: "available" | "unavailable";
  conditionToken: string;
  conditionNotes: string | null;
  frontR2Key: string;
  backR2Key: string;
  frontImageUrl: string | null;
  backImageUrl: string | null;
  captureSourceKey: string;
  capturePairId: string;
  capturedAt: string;
  createdAt: string;
  updatedAt: string;
  isRepresentative: boolean;
}

export interface VariationListingVariation {
  variationId: string;
  position: number;
  inventorySerial: number;
  sku: string;
  selectorValue: string;
  priceAmount: VariationListingManualPriceAmount;
  priceCurrency: "USD";
  quantityAdjustmentCounter: number;
  /** null/absent when confirmed price/quantity evidence cannot be trusted. */
  pendingPriceOrQuantityChange?: boolean | null;
  pendingRemovalAt?: string | null;
  representativeCopyId: string | null;
  copyCount: number;
  variationMetadata: JsonObject;
  copies: VariationListingCopy[];
  createdAt: string;
  updatedAt: string;
}

export interface VariationListingValidation {
  blockers: string[];
  initialPublicationReady: boolean;
  hasPendingChanges: boolean;
}

export interface VariationListingJournalOperationSummary {
  operationKey: string;
  operationKind: string;
  state: string;
  observedRemoteState: string | null;
  attemptNumber: number;
  checkpointNumber: number;
}

export interface VariationListingLatestRevisionSummary {
  revisionId: string;
  capturedDesiredRevision: number;
  operationCount: number;
  capturedAt: string;
  hasUnknownOutcome: boolean;
  retryExhausted: boolean;
  recovery?: VariationListingRecoverySummary;
  operations: VariationListingJournalOperationSummary[];
}

export interface VariationListingRecoverySummary {
  operationKey?: string;
  revisionId: string;
  requiresReconciliation: boolean;
  reconciliationSupported?: boolean;
  remoteState: "known_unchanged" | "known_changed" | "unknown";
  recommendedActions: string[];
  retryStatus: "not_applicable" | "safe_to_retry" | "reconciliation_required" | "retry_exhausted";
}

export interface VariationListingCopyDiscard {
  reservationId: string;
  groupId: string;
  variationId: string;
  copyId: string;
  expectedDesiredRevision: number;
  reservedDesiredRevision: number;
  state: "reserved" | "cleanup_started" | "cleanup_unknown" | "complete";
  parentAction: "retain" | "delete";
  quantityDelta: -1 | 0;
  replacementRepresentativeCopyId: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
}

export interface VariationListingCopyDiscardResponse {
  copyDiscard: VariationListingCopyDiscard;
  aggregate: VariationListingGroup | null;
}

export interface VariationListingGroup {
  groupId: string;
  groupKey: string;
  /** Confirmed remote listing identity from the terminal publication journal evidence. */
  listingId: string | null;
  listingUrl: string | null;
  lifecycleState: string;
  desiredRevision: number;
  lastConfirmedRevision: number | null;
  title: string | null;
  description: string | null;
  derivedCommonEbayAspects: JsonObject;
  categoryId: string;
  marketplaceId: string;
  listingFormat: string;
  merchantLocationKey: string;
  fulfillmentPolicyId: string;
  paymentPolicyId: string;
  returnPolicyId: string;
  conditionId: string;
  conditionToken: string;
  conditionDescription: string | null;
  conditionDescriptors: Json[];
  selectorName: string;
  skuNamespace: {
    categoryCode: string;
    bucketToken: string;
    nextInventorySerial: number;
  };
  draftDiscardCandidateCopyIds?: string[];
  activeCopyDiscard?: VariationListingCopyDiscard | null;
  variationCount: number;
  variations: VariationListingVariation[];
  validation: VariationListingValidation;
  journal: {
    latestRevision: VariationListingLatestRevisionSummary | null;
  };
  createdAt: string;
  updatedAt: string;
}

export interface VariationListingGroupsResponse {
  groups: VariationListingGroup[];
}

export interface AbandonListingResponse {
  abandoned: true;
  listingId: string;
}

export interface DeleteSandboxListingResponse {
  deleted: true;
  listingId: string;
  sku: string;
  remoteOutcome: {
    deletedInventoryItem: boolean;
    deletedOfferCount: number;
    endedListingCount: number;
    missingResourceCount: number;
    status: "deleted" | "skipped";
  };
  localOutcome: {
    databaseDeleted: true;
    r2ObjectCount: number;
    status: "deleted";
    watcherDirectoryRemoved: true;
  };
}

export interface EnqueueGenerateAiResponse {
  alreadyQueued: boolean;
  job: Json;
  listing: Listing;
}

export interface PricingModifierOptions {
  excludeAutographs?: boolean;
  excludeGraded?: boolean;
  excludeVariants?: boolean;
}

export interface BrowsePricingOptions {
  skipBrowse?: boolean;
  minPriceMultiplier?: number;
  maxPriceMultiplier?: number;
}

export interface RetryPublishListingResponse {
  alreadyQueued: boolean;
  job: Json;
  listing: Listing;
  workflow: "generate_ai" | "publish";
}

export interface RetryPricingAnalysisResponse {
  job?: Json;
  listing?: Listing;
  message?: string;
}

export interface RetryPricingResponse {
  alreadyQueued: boolean;
  job: Json;
  listing: Listing;
  workflow: "research_price";
}

export interface DismissPricingAnalysisWarningsResponse {
  listing: Listing;
}

export type PricingProviderMode = "off" | "soldcomps" | "apify";

export interface UpdateListingInput {
  categoryId?: string | null;
  conditionId?: string | null;
  conditionNotes?: string | null;
  description?: string | null;
  itemSpecifics?: Json;
  price?: number | null;
  browsePricingOptions?: BrowsePricingOptions;
  pricingModifierOptions?: PricingModifierOptions;
  sellerHints?: string | null;
  title?: string | null;
}

export interface UpdateListingImageUrlsInput {
  imageUrls: string[];
}

export interface UpdateListingWorkflowStateInput {
  status: ListingStatus;
  subStatus: ListingSubStatus;
}

export interface UpdateAppSettingsInput {
  pricingProviderMode?: PricingProviderMode;
  pricingServiceEnabled?: boolean;
}

export interface AppSettings {
  capture_mode: string | null;
  default_fulfillment_policy_id: string | null;
  default_package_type: string | null;
  default_payment_policy_id: string | null;
  default_return_policy_id: string | null;
  default_shipping_profile: string | null;
  ebay_marketplace_id: string | null;
  gemini_daily_limit: number | null;
  handling_days: number | null;
  id: string;
  incoming_folder_path: string | null;
  max_order_syncs_per_day: number | null;
  merchant_location_key: string | null;
  office_location_name: string | null;
  pricing_provider_mode: PricingProviderMode;
  processed_folder_path: string | null;
  pricing_service_enabled: boolean;
  r2_retention_days_after_sold: number | null;
  soldcomps_usage: SoldCompsUsageSummary | null;
  updated_at: string;
}

export interface EbayEnvironment {
  environment: "sandbox" | "production";
  marketplace_id: string;
  api_base_url: string;
  oauth_base_url: string;
}

export interface SidecarValidationErrorDetail {
  message: string;
  path: string;
}

export interface SidecarErrorResponse {
  error: "invalid_request" | "not_found" | "server_error" | string;
  message?: string;
  details?: SidecarValidationErrorDetail[];
  status?: VariationListingActionStatus;
}
