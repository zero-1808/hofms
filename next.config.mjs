/** @type {import('next').NextConfig} */
const allowedDevOrigins = (process.env.HOFMS_ALLOWED_DEV_ORIGINS ?? "192.168.*.*,10.*.*.*,172.*.*.*,localhost,*.localhost")
  .split(",")
  .map((v) => v.trim())
  .filter(Boolean)

const nextConfig = {
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    unoptimized: true,
  },
  allowedDevOrigins,
}

export default nextConfig
