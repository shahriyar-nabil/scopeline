import type { NextConfig } from "next";

const config: NextConfig = {
  // The quote email builds its PDF on the server, which needs the fonts.
  outputFileTracingIncludes: { "/api/quotes/send": ["./public/fonts/**/*"] },
  // Only the enquiry form may be shown inside another website.
  headers: () => [{ source: "/((?!enquire/).*)", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'self'" }] }],
};
export default config;
