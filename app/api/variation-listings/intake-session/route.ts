import {NextResponse} from "next/server";

import {
  configureVariationListingIntakeEnvelope,
  discardVariationListingPendingPair,
  getVariationListingIntakeSession,
  retryVariationListingPendingPair,
  SidecarApiError,
  type ConfigureVariationListingIntakeInput,
  type UpdateVariationListingCaptureWorkspaceInput,
  updateVariationListingCaptureWorkspace,
} from "@/lib/sidecar-api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getVariationListingIntakeSession());
  } catch (error) {
    if (!(error instanceof SidecarApiError)) {
      console.error("Failed to load variation listing intake session.", error);
    }

    return NextResponse.json(
      {
        error:
          error instanceof SidecarApiError
            ? error.message
            : "An unexpected error occurred while loading the intake session.",
      },
      {status: error instanceof SidecarApiError ? error.status : 500},
    );
  }
}

export async function PATCH(request: Request) {
  try {
    let rawInput: unknown;
    try {
      rawInput = await request.json();
    } catch {
      return NextResponse.json(
        {error: "invalid_request", message: "Intake session request body must be valid JSON."},
        {status: 400},
      );
    }
    if (!rawInput || typeof rawInput !== "object" || Array.isArray(rawInput)) {
      return NextResponse.json(
        {error: "invalid_request", message: "Intake session request body must be a JSON object."},
        {status: 400},
      );
    }
    const input = rawInput as ConfigureVariationListingIntakeInput | UpdateVariationListingCaptureWorkspaceInput;
    if (!("mode" in input)) {
      return NextResponse.json(
        await updateVariationListingCaptureWorkspace(input.captureWorkspace),
      );
    }
    return NextResponse.json(await configureVariationListingIntakeEnvelope(input));
  } catch (error) {
    if (error instanceof SidecarApiError) {
      return NextResponse.json(error.response ?? {error: error.message}, {status: error.status});
    }

    console.error("Failed to configure variation listing intake.", error);
    return NextResponse.json(
      {
        error: "An unexpected error occurred while configuring the intake session.",
      },
      {status: 500},
    );
  }
}

export async function POST() {
  try {
    return NextResponse.json({session: await retryVariationListingPendingPair()});
  } catch (error) {
    if (!(error instanceof SidecarApiError)) {
      console.error("Failed to retry variation listing pending pair.", error);
    }
    return NextResponse.json(
      {
        error:
          error instanceof SidecarApiError
            ? error.message
            : "An unexpected error occurred while requesting capture retry.",
      },
      {status: error instanceof SidecarApiError ? error.status : 500},
    );
  }
}

export async function DELETE() {
  try {
    return NextResponse.json({session: await discardVariationListingPendingPair()});
  } catch (error) {
    if (!(error instanceof SidecarApiError)) {
      console.error("Failed to discard variation listing pending pair.", error);
    }

    return NextResponse.json(
      {
        error:
          error instanceof SidecarApiError
            ? error.message
            : "An unexpected error occurred while discarding the pending pair.",
      },
      {status: error instanceof SidecarApiError ? error.status : 500},
    );
  }
}
