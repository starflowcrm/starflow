import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/inbox",
    name: "Starflow",
    short_name: "Starflow",
    description: "One inbox for all your Telegram fan chats.",
    start_url: "/inbox",
    scope: "/",
    display: "standalone",
    theme_color: process.env.BRAND_INDIGO,
    background_color: process.env.BRAND_INDIGO,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
