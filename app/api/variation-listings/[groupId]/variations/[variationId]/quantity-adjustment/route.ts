import {NextResponse} from "next/server";

import {
  SidecarApiError,
  updateVariationListingQuantityAdjustment,
  type UpdateVariationListingQuantityAdjustmentInput,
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
        {error: "invalid_request", message: "Quantity adjustment request body must be valid JSON."},
        {status: 400},
      );
    }
    if (!rawInput || typeof rawInput !== "object" || Array.isArray(rawInput)) {
      return NextResponse.json(
        {error: "invalid_request", message: "Quantity adjustment request body must be a JSON object."},
        {status: 400},
      );
    }
    const input = rawInput as UpdateVariationListingQuantityAdjustmentInput;
    return NextResponse.json(
      await updateVariationListingQuantityAdjustment(groupId, variationId, input),
    );
  } catch (error) {
    if (error instanceof SidecarApiError) {
      return NextResponse.json(error.response ?? {error: error.message}, {status: error.status});
    }

    console.error("Failed to stage variation quantity adjustment.", error);
    return NextResponse.json(
      {
        error: "An unexpected error occurred while staging the quantity adjustment.",
      },
      {status: 500},
    );
  }
}
