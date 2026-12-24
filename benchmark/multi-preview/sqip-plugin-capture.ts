// sqip plugin used only by the benchmark: records the buffer at its position in
// the chain (e.g. the shape plugin's raw output) and passes it on unchanged.
import { SqipPlugin, type SqipPluginOptions } from 'sqip'

type Store = Map<string, Buffer>
const STORE = Symbol.for('sqip-benchmark-capture')

export function captureStore(): Store {
  const g = globalThis as { [STORE]?: Store }
  g[STORE] ??= new Map()
  return g[STORE]
}

export default class CapturePlugin extends SqipPlugin {
  private key: string
  constructor(options: SqipPluginOptions) {
    super(options)
    this.key = String(options.pluginOptions.key)
  }
  apply(imageBuffer: Buffer): Buffer {
    captureStore().set(this.key, Buffer.from(imageBuffer))
    return imageBuffer
  }
}
