import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/server/admin-auth";
import { saveUploadedImage } from "@/lib/server/catalog-store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;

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
      const url = await saveUploadedImage(file);
      urls.push(url);
    }

    return NextResponse.json({ urls }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Image upload failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
