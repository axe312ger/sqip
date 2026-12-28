import { resolve } from 'path'
import { defaultPlugins, sqip, type PluginType, type SqipResult } from 'sqip'

describe('drawnBackgroundColor', () => {
  const svgo16 = { name: 'svgo', options: { colorLevels: 16 } }
  const run = async (plugins: PluginType[]) => {
    const { content, metadata } = (await sqip({
      input: resolve(__dirname, '../../../../__tests__/fixtures/beach.jpg'),
      silent: true,
      plugins
    })) as SqipResult
    // the first fill is the background
    const fill = /fill="([^"]+)"/.exec(content.toString())?.[1]
    return { fill, drawn: metadata.drawnBackgroundColor }
  }

  test.each<[string, PluginType[]]>([
    ['shapes', ['shapes']],
    ['the default chain', defaultPlugins],
    ['colorLevels', ['shapes', svgo16]],
    [
      'a palette',
      [
        'shapes',
        { name: 'palette', options: { palette: ['#123', '#789', '#fed'] } },
        svgo16
      ]
    ]
  ])('is the background in the svg with %s', async (_, plugins) => {
    const { fill, drawn } = await run(plugins)
    expect(drawn).toMatch(/^#([0-9a-f]{3}|[0-9a-f]{6})$/)
    expect(drawn).toBe(fill)
  })

  test('is hex for black and not set without a background', async () => {
    const shapesOn = (background: string) => ({
      name: 'shapes',
      options: { background }
    })
    expect((await run([shapesOn('#000'), svgo16])).drawn).toBe('#000')
    expect((await run([shapesOn('#ffffff00'), svgo16])).drawn).toBeUndefined()
  })
})
