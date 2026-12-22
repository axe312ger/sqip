/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack(config) {
    // Keep the image loader of Next.js away from images handled by sqip
    for (const rule of config.module.rules) {
      if (rule?.loader === 'next-image-loader') {
        rule.resourceQuery = {
          not: [...(rule.resourceQuery?.not ?? []), /sqip/]
        }
      }
    }

    config.module.rules.push({
      test: /\.(jpg|jpeg|png|gif|webp)$/,
      resourceQuery: /sqip/,
      use: [
        {
          loader: 'sqip-webpack-loader',
          options: {
            plugins: [
              {
                name: 'primitive',
                options: { numberOfPrimitives: 4, mode: 0 }
              },
              'blur',
              'svgo',
              'data-uri'
            ],
            width: 128
          }
        }
      ]
    })
    return config
  }
}

export default nextConfig
