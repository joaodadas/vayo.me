import { ImageResponse } from "next/og";
import type { Folder } from "../page";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Image metadata
export const alt = "Acervo";
export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

// Image generation
export default async function Image({
  params,
}: {
  params: Promise<{ folderId: string }>;
}) {
  const { folderId } = await params;

  const res = await fetch(
    `${process.env.NEXT_PUBLIC_SERVER_URL}/api/getFolderById?folderId=${folderId}`
  );

  if (!res.ok) {
    return new Response("Folder not found", { status: 404 });
  }

  const folder = (await res.json()) as Folder;

  const geistSemiBold = await readFile(
    join(process.cwd(), "assets/Geist-SemiBold.ttf")
  );

  return new ImageResponse(
    (
      <div tw="flex flex-col w-full h-full items-end justify-end bg-[#171717] relative py-20 px-24">
        <div tw="absolute top-20 right-24 flex items-center justify-center">
          <span style={{ color: "#606060", fontSize: 38 }}>Acervo</span>
        </div>

        <div tw="flex flex-col w-full">
          <h2 tw="flex flex-col font-semibold tracking-tight text-left">
            <span tw="text-white text-5xl">{folder.icon}</span>
            <span
              tw="text-white mt-12 text-6xl"
              style={{ fontFamily: "Geist", fontWeight: "600" }}
            >
              {folder.name}
            </span>
          </h2>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        {
          name: "Geist",
          data: geistSemiBold,
          style: "normal",
          weight: 600,
        },
      ],
    }
  );
}
