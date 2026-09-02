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
    const input = (await request.json()) as CreateVariationListingGroupInput;
    const group = await createVariationListingGroup(input);
    return NextResponse.json(group, {status: 201});
  } catch (error) {
    if (!(error instanceof SidecarApiError)) {
      console.error("Failed to create variation listing group.", error);
    }

    return NextResponse.json(
      {
        error:
          error instanceof SidecarApiError
            ? error.message
            : "An unexpected error occurred while creating the variation listing group.",
      },
      {status: error instanceof SidecarApiError ? error.status : 500},
    );
  }
}
