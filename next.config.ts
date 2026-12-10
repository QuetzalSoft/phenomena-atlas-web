import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// The interface language is not part of the URL: it comes from the account, a cookie or the
// browser (ADR 0025), so routes stay as they are.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  reactStrictMode: true,
};

export default withNextIntl(nextConfig);
