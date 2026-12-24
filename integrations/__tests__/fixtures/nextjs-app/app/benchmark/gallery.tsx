import Image from 'next/image'
import type { ImageProps } from 'next/image'

export const counts = () => [{ count: '1' }, { count: '10' }]
export type BenchmarkParams = { params: Promise<{ count: string }> }

export function Gallery({
  count,
  imageProps
}: {
  count: number
  imageProps: (
    index: number
  ) => Pick<ImageProps, 'placeholder' | 'blurDataURL' | 'className'>
}) {
  return (
    <main>
      {Array.from({ length: count }, (_, index) => (
        <Image
          key={index}
          src="/test.jpg"
          alt="Fixture image"
          width={320}
          height={200}
          {...imageProps(index)}
        />
      ))}
    </main>
  )
}
