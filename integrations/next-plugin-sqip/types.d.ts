declare module '*?sqip' {
  import type { SqipImageMetadata } from 'sqip'

  const preview: {
    metadata: SqipImageMetadata & {
      dataURI: `data:image/svg+xml,${string}`
    }
    svg: string
  }
  export default preview
}
