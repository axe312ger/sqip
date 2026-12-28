import { vi, type MockedFunction } from 'vitest'
import { optimize } from 'svgo'
import SvgoPlugin from '../../src/sqip-plugin-svgo.js'

vi.mock('svgo', () => ({
  optimize: vi.fn()
}))

const mockedSVGOOptimize = optimize as MockedFunction<typeof optimize>

mockedSVGOOptimize.mockImplementation(() => ({
  data: 'mocked'
}))

const mockedConfig = {
  input: 'mocked',
  output: 'mocked',
  plugins: ['svgo']
}

test('runSVGO', () => {
  const svgoPlugin = new SvgoPlugin({
    pluginOptions: {},
    options: {},
    sqipConfig: mockedConfig
  })
  const inputSVG = Buffer.from('<svg />')
  svgoPlugin.apply(inputSVG)

  // The second call only runs our own rewrites
  expect(mockedSVGOOptimize).toHaveBeenCalledTimes(2)
  expect(mockedSVGOOptimize.mock.calls[0][0]).toBe(inputSVG.toString())
  expect(mockedSVGOOptimize.mock.calls[0]).toMatchSnapshot()
})
