import '../../../../.cache/next-preview/preview.css'
import preview from '../../../../.cache/next-preview/preview.json'
import { counts, Gallery, type BenchmarkParams } from '../../gallery'

export const dynamicParams = false
export const generateStaticParams = counts

export default async function Page({ params }: BenchmarkParams) {
  return (
    <Gallery
      count={Number((await params).count)}
      imageProps={(index) => ({ className: preview.classNames[index] })}
    />
  )
}
