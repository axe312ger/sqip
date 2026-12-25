declare module '@gatsbyjs/potrace' {
  export interface PotraceDefaultOptions {
    turnPolicy: string
    turdSize: number
    alphaMax: number
    optCurve: boolean
    optTolerance: number
    threshold: number
    blackOnWhite: boolean
    color: string
    background: string
  }
  export interface PotracePosterizeOptions extends PotraceDefaultOptions {
    steps: number | number[]
  }

  export function trace(
    image: Buffer,
    options: PotraceDefaultOptions,
    cb: (err: Error, val: string) => void
  ): string

  export function posterize(
    image: Buffer,
    options: PotracePosterizeOptions,
    cb: (err: Error, val: string) => void
  ): string

  export const Potrace: any
}
