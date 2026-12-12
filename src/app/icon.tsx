import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default async function Icon() {
  const logo = await readFile(join(process.cwd(), "public", "icon.png"));

  return new ImageResponse(
    <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
      {/* ImageResponse renders this embedded asset directly into the favicon. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="" src={`data:image/png;base64,${logo.toString("base64")}`} width={44} height={44}
        style={{ position: "absolute", top: -6, left: -6 }} />
    </div>,
    size,
  );
}
