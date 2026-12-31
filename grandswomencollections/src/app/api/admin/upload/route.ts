import { NextResponse } from "next/server";
import { getAdminSession, requireAdminApi } from "@/lib/server/admin-auth";
import { recordAuditEvent } from "@/lib/server/audit-log";
import { uploadImageToCloudinary } from "@/lib/server/cloudinary";
import { isSameOrigin } from "@/lib/server/security";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden cross-origin request." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const unauthorized = await requireAdminApi();
  if (unauthorized) {
    await recordAuditEvent({
      request,
      action: "upload.create",
      resource: "/api/admin/upload",
      outcome: "denied",
    });
    return unauthorized;
  }

  try {
    const formData = await request.formData();
    const files = formData
      .getAll("images")
      .concat(formData.getAll("image"))
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);

    if (files.length === 0) {
      return NextResponse.json(
        { error: "Please select at least one image (JPG, PNG, or WebP)." },
        { status: 400 },
      );
    }
    if (files.length > 12) {
      return NextResponse.json(
        { error: "You can upload up to 12 images at a time." },
        { status: 400 },
      );
    }

    const urls: string[] = [];
    for (const file of files) {
      const url = await uploadImageToCloudinary(file);
      urls.push(url);
    }

    const session = await getAdminSession();
    await recordAuditEvent({
      request,
      actorEmail: session?.email,
      role: session?.role,
      action: "upload.create",
      resource: "/api/admin/upload",
      outcome: "success",
      details: { count: urls.length },
    });

    return NextResponse.json({ urls }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Image upload failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
