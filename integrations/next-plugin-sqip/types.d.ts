declare module '*?sqip' {
  import type { SqipImageMetadata } from 'sqip'

  const preview: {
    metadata: SqipImageMetadata & {
      dataURI: `data:image/${string}`
    }
    svg: string
  }
  export default preview
}
