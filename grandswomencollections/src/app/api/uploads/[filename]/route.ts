import { promises as fs } from "node:fs";
import { NextResponse } from "next/server";
import { getMimeTypeForExtension, getUploadFilePath } from "@/lib/server/catalog-store";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ filename: string }> },
) {
  const { filename } = await context.params;
  const filePath = getUploadFilePath(filename);
  if (!filePath) {
    return NextResponse.json({ error: "Invalid file path." }, { status: 400 });
  }

  try {
    const bytes = await fs.readFile(filePath);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": getMimeTypeForExtension(filename),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }
}
