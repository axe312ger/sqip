import sharp from 'sharp'
import lqipModern from 'lqip-modern'
import { sqip, resolvePlugins } from 'sqip'
import type { SqipImageMetadata } from 'sqip'
import type { VariantConfig } from '../src/data/variants.js'
import { resolveVariantPlugins } from './variant-inputs.js'

function dataURItoBuffer(dataURI: string): Buffer {
  const base64Match = dataURI.match(/^data:[^;]+;base64,(.+)$/)
  if (base64Match) {
    return Buffer.from(base64Match[1], 'base64')
  }
  const svgMatch = dataURI.match(/^data:[^,]+,(.+)$/)
  if (svgMatch) {
    return Buffer.from(decodeURIComponent(svgMatch[1]))
  }
  throw new Error('Unsupported variant data URI')
}

export async function runVariant(
  variant: VariantConfig,
  imagePath: string,
): Promise<Buffer> {
  if (variant.thumbnail) {
    const buf = await sharp(imagePath).resize(300).jpeg({ quality: 80 }).toBuffer()
    return buf
  }

  if (variant.lqipModern) {
    const result = await lqipModern(imagePath, variant.lqipModern)
    return result.content
  }

  // sqip variant
  const plugins = resolveVariantPlugins(variant.sqipConfig!)
  const result = await sqip({ input: imagePath, plugins, silent: true })
  const { content, metadata } = Array.isArray(result) ? result[0] : result

  // Blurhash outputs a JPEG as dataURIBase64; SVG plugins output dataURI
  const dataURI = (metadata.dataURIBase64 || metadata.dataURI) as string | undefined
  if (dataURI) {
    return dataURItoBuffer(dataURI)
  }

  return content
}

/**
 * For variants with `deriveFrom`, apply only the variant's own plugins
 * (e.g. blur, svgo, data-uri) on a cached base SVG buffer.
 * This ensures non-deterministic plugins like primitive run only once.
 */
export async function runDerivedVariant(
  variant: VariantConfig,
  baseSvg: Buffer,
  baseMetadata: SqipImageMetadata
): Promise<Buffer> {
  let buffer: Buffer = Buffer.from(baseSvg)

  // Clone metadata so plugin mutations (e.g. data-uri setting dataURI)
  // don't leak between variants
  const metadata: SqipImageMetadata = { ...baseMetadata }

  const plugins = await resolvePlugins(resolveVariantPlugins(variant.sqipConfig!))

  for (const { options: pluginOptions, Plugin } of plugins) {
    const plugin = new Plugin({
      sqipConfig: { input: '', plugins: [], silent: true },
      pluginOptions: pluginOptions || {},
      options: {},
    })
    buffer = await plugin.apply(buffer, metadata)
  }

  // Check if data-uri plugin set a dataURI on the metadata
  const dataURI = (metadata.dataURIBase64 || metadata.dataURI) as string | undefined
  if (dataURI) {
    return dataURItoBuffer(dataURI)
  }

  return buffer
}

export async function runBlurTestBase(imagePath: string) {
  const result = await sqip({ input: imagePath, plugins: ['primitive'], silent: true })
  const { content, metadata } = Array.isArray(result) ? result[0] : result
  return { svg: content, metadata }
}
