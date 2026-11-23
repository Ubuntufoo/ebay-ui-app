import {NextResponse} from "next/server";

import {
  SidecarApiError,
  stageVariationListingPermanentRemoval,
  type StageVariationListingPermanentRemovalInput,
} from "@/lib/sidecar-api";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{groupId: string; variationId: string}>;
};

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const {groupId, variationId} = await context.params;
    let rawInput: unknown;
    try {
      rawInput = await request.json();
    } catch {
      return NextResponse.json(
        {error: "invalid_request", message: "Permanent removal request body must be valid JSON."},
        {status: 400},
      );
    }
    if (!rawInput || typeof rawInput !== "object" || Array.isArray(rawInput)) {
      return NextResponse.json(
        {error: "invalid_request", message: "Permanent removal request body must be a JSON object."},
        {status: 400},
      );
    }
    const input = rawInput as StageVariationListingPermanentRemovalInput;
    if (!input || !Number.isSafeInteger(input.expectedDesiredRevision) ||
        input.expectedDesiredRevision < 0 || typeof input.remove !== "boolean") {
      return NextResponse.json({error: "A valid revision and removal intent are required."}, {status: 400});
    }
    return NextResponse.json(await stageVariationListingPermanentRemoval(groupId, variationId, input));
  } catch (error) {
    if (error instanceof SidecarApiError) {
      return NextResponse.json(error.response ?? {error: error.message}, {status: error.status});
    }

    console.error("Failed to stage/cancel variation sold-out removal.", error);
    return NextResponse.json(
      {error: "An unexpected error occurred while updating sold-out removal."},
      {status: 500},
    );
  }
}
