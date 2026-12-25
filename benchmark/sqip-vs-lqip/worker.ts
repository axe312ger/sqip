// One worker of run.ts: measures sizes and similarity for each method name it is sent.
import { parentPort } from 'node:worker_threads'

import { loadMethod } from './corpus.ts'
import { measureAll } from './measure.ts'
import { similarity } from './similarity.ts'

const round = (v: number) => Math.round(v * 1e4) / 1e4
const roundSim = <T>(v: T): T =>
  JSON.parse(JSON.stringify(v), (_, x) => (typeof x === 'number' ? round(x) : x))

parentPort?.on('message', async (name: string) => {
  const m = await loadMethod(name)
  parentPort?.postMessage({ name, rows: measureAll([m]), sim: roundSim(await similarity(m)) })
})
parentPort?.postMessage({ ready: true })
