import preview from '../../../../.cache/next-preview/preview.json'
import { counts, Gallery, type BenchmarkParams } from '../../gallery'

export const dynamicParams = false
export const generateStaticParams = counts

export default async function Page({ params }: BenchmarkParams) {
  return (
    <Gallery
      count={Number((await params).count)}
      imageProps={() => ({
        placeholder: 'blur',
        blurDataURL: preview.blurDataURL
      })}
    />
  )
}
