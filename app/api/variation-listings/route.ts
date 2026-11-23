import {NextResponse} from "next/server";

import {
  SidecarApiError,
  createVariationListingGroup,
  listVariationListingGroups,
  type CreateVariationListingGroupInput,
} from "@/lib/sidecar-api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const groups = await listVariationListingGroups();
    return NextResponse.json({groups});
  } catch (error) {
    if (!(error instanceof SidecarApiError)) {
      console.error("Failed to load variation listing groups.", error);
    }

    return NextResponse.json(
      {
        error:
          error instanceof SidecarApiError
            ? error.message
            : "An unexpected error occurred while loading variation listings.",
      },
      {status: error instanceof SidecarApiError ? error.status : 500},
    );
  }
}

export async function POST(request: Request) {
  try {
    let rawInput: unknown;
    try {
      rawInput = await request.json();
    } catch {
      return NextResponse.json(
        {error: "invalid_request", message: "Variation listing group request body must be valid JSON."},
        {status: 400},
      );
    }
    if (!rawInput || typeof rawInput !== "object" || Array.isArray(rawInput)) {
      return NextResponse.json(
        {error: "invalid_request", message: "Variation listing group request body must be a JSON object."},
        {status: 400},
      );
    }
    const input = rawInput as CreateVariationListingGroupInput;
    const group = await createVariationListingGroup(input);
    return NextResponse.json(group, {status: 201});
  } catch (error) {
    if (error instanceof SidecarApiError) {
      return NextResponse.json(error.response ?? {error: error.message}, {status: error.status});
    }

    console.error("Failed to create variation listing group.", error);
    return NextResponse.json(
      {
        error: "An unexpected error occurred while creating the variation listing group.",
      },
      {status: 500},
    );
  }
}
