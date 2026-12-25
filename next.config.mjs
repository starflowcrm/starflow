import fs from "fs";

// The manifest and theme-color need a plain colour, so read the brand indigo
// from the comment next to its token.
const tokens = fs.readFileSync(new URL("./src/app/tokens.css", import.meta.url), "utf8");
const indigo = tokens.match(/--indigo:[^;]*;\s*\/\*\s*(#[0-9a-f]{6})/i);
if (!indigo) throw new Error("tokens.css has no --indigo colour");

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { BRAND_INDIGO: indigo[1] },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // No plug-ins, no framing, and a page cannot be pointed at another site's base address
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
