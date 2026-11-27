import {NextResponse} from "next/server";

import {discardVariationListingCopy, SidecarApiError} from "@/lib/sidecar-api";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{groupId: string; variationId: string; copyId: string}>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const {groupId, variationId, copyId} = await context.params;
    const input: unknown = await request.json().catch(() => null);
    if (!input || typeof input !== "object" || Array.isArray(input) ||
        Object.keys(input).length !== 1 || !("expectedDesiredRevision" in input) ||
        typeof input.expectedDesiredRevision !== "number" ||
        !Number.isSafeInteger(input.expectedDesiredRevision) || input.expectedDesiredRevision < 0) {
      return NextResponse.json({error: "invalid_request", message: "A valid expected desired revision is required."}, {status: 400});
    }
    return NextResponse.json(await discardVariationListingCopy(groupId, variationId, copyId, input.expectedDesiredRevision));
  } catch (error) {
    if (error instanceof SidecarApiError) {
      return NextResponse.json(error.response ?? {error: error.message}, {status: error.status});
    }
    console.error("Variation copy discard request failed.");
    return NextResponse.json({error: "discard_request_failed", message: "Discard outcome could not be verified. Refresh and retry the same copy."}, {status: 500});
  }
}
