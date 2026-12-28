import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Test depuis un téléphone sur le même réseau Wi-Fi (développement seulement).
  allowedDevOrigins: ["192.168.*.*"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
    ];
  },
};

export default config;
