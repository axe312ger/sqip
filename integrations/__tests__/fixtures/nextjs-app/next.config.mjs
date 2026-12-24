import { withSqip } from 'next-plugin-sqip'

/** @type {import('next').NextConfig} */
const nextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: {},
  webpack(config) {
    return config
  }
}

export default withSqip(nextConfig)
