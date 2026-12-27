import { fstatSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

import commandLineArgs from 'command-line-args'
import commandLineUsage from 'command-line-usage'
import Debug from 'debug'
import fs from 'fs-extra'

import {
  sqip,
  resolvePlugins,
  SqipCliOptionDefinition,
  SqipOptions,
  defaultPlugins
} from 'sqip'

const debug = Debug('sqip-cli')

const defaultOptionList: SqipCliOptionDefinition[] = [
  {
    name: 'help',
    alias: 'h',
    description: 'Show help'
  },
  {
    name: 'version',
    description: 'Show version number'
  },
  {
    name: 'plugins',
    alias: 'p',
    type: String,
    multiple: true,
    description: 'One or more plugins. E.g. "-p primitive blur"'
  },
  {
    name: 'input',
    alias: 'i',
    type: String,
    description:
      'Input file path. Use "-" or pipe data into sqip to read the image from stdin: command | sqip'
  },
  {
    name: 'output',
    alias: 'o',
    type: String,
    description:
      'Define the path of the resulting file. By default SQIP will guess the output file name.'
  },
  {
    name: 'width',
    alias: 'w',
    type: Number,
    defaultValue: 300,
    description:
      'Width of the resulting file. Negative values and 0 will fall back to original image width.'
  },
  {
    name: 'silent',
    type: Boolean,
    description: 'Supress all output. Defaults to true when reading from stdin.'
  },
  {
    name: 'parseable-output',
    type: Boolean,
    defaultValue: false,
    description:
      'Ensure the output is parseable. Will suppress the preview images and the table borders.'
  },
  {
    name: 'copy',
    type: Boolean,
    description: 'Copy a single resulting SVG to the clipboard.'
  },
  {
    name: 'print',
    type: Boolean,
    description:
      'Print resulting svg to stdout. Defaults to true when reading from stdin without --output.'
  }
]

function showHelp({ optionList }: { optionList: SqipCliOptionDefinition[] }) {
  const sections = [
    {
      header: 'sqip CLI',
      content:
        'Usage: sqip --input [path]\n       command | sqip\n\n"SQIP" (pronounced \\skwɪb\\ like the non-magical folk of magical descent) is a SVG-based LQIP technique - https://github.com/technopagan/sqip'
    },
    {
      header: 'Options',
      optionList
    },
    {
      header: 'Examples',
      content: `Output input.jpg image as SQIP
$ sqip --input /path/to/input.jpg

Save input.jpg as result.svg with 25 shapes and no blur
$ sqip -i input.jpg --shapes-numberOfShapes 25 -b 0 -o result.svg

Process an image from stdin
$ curl -s https://example.com/image.jpg | sqip -p pixels blur svgo

Read stdin explicitly and save the result to a file
$ sqip -i - -o result.svg < input.jpg`
    }
  ]
  const usage = commandLineUsage(sections)
  console.log(usage)
}

// Checks if something other than a terminal is attached to stdin: a shell
// pipe (cmd | sqip), a redirected file (sqip < file) or a socket (how Node.js
// passes piped stdio to child processes on POSIX systems).
function stdinHasData(): boolean {
  try {
    const stats = fstatSync(0)
    return stats.isFIFO() || stats.isFile() || stats.isSocket()
  } catch {
    // fd 0 is closed or can not be inspected (e.g. on some Windows shells)
    return false
  }
}

// Reads the whole stdin into a buffer. When not explicitly requested via
// "--input -", stdin is only read when data is piped or redirected into it.
async function readStdin(explicit: boolean): Promise<Buffer | undefined> {
  if (!explicit && !stdinHasData()) {
    return undefined
  }

  const chunks: Buffer[] = await process.stdin.toArray()
  const buffer = Buffer.concat(chunks)

  return buffer.length > 0 ? buffer : undefined
}

export default async function sqipCLI(): Promise<undefined> {
  const pluginDetectionArgs = commandLineArgs(defaultOptionList, {
    partial: true
  })

  if ('version' in pluginDetectionArgs) {
    const __dirname = path.dirname(fileURLToPath(import.meta.url))
    const packageJSONPath = path.resolve(__dirname, '..', 'package.json')
    const { version } = await fs.readJSON(packageJSONPath)
    console.log(version)
    return process.exit(0)
  }

  let { plugins } = pluginDetectionArgs
  // The CLI writes a file, so it needs no data URI
  const cliDefaultPlugins = defaultPlugins
    .map((plugin) =>
      typeof plugin === 'string' ? { name: plugin, options: {} } : plugin
    )
    .filter(({ name }) => !plugins && name !== 'data-uri')

  // Default cli plugins
  if (!plugins) {
    plugins = cliDefaultPlugins.map(({ name }) => name)
  }

  debug(`Found plugins:\n`, plugins)
  let resolvedPlugins

  try {
    resolvedPlugins = await resolvePlugins(plugins)
  } catch (err) {
    console.error(err)
    process.exit(1)
  }

  // Add new cli options based on enabled plugins
  const pluginOptions = resolvedPlugins.reduce<SqipCliOptionDefinition[]>(
    (definitions, plugin) => {
      const {
        name,
        Plugin: { cliOptions }
      } = plugin
      if (cliOptions) {
        return [
          ...definitions,
          ...cliOptions.map((option) => ({
            ...option,
            name: `${name}-${option.name}`
          }))
        ]
      }
      return definitions
    },
    []
  )

  const optionList = [...defaultOptionList, ...pluginOptions]

  debug(`Generated CLI options:\n`, optionList)

  let args
  try {
    args = commandLineArgs(optionList)
  } catch (err) {
    // Typos like --widht must not be ignored silently
    console.error(err instanceof Error ? err.message : err)
    return process.exit(1)
  }

  debug(`Parsed CLI args:\n`, args)

  if ('help' in args) {
    showHelp({ optionList })
    return process.exit(0)
  }

  // Read the image from stdin when requested via "--input -" or when no
  // --input is given and data is piped or redirected into the process.
  // A given --input path always takes precedence over stdin.
  if (!args.input || args.input === '-') {
    const explicit = args.input === '-'
    args.input = await readStdin(explicit)

    if (!args.input && explicit) {
      console.error('No image data received on stdin')
      return process.exit(1)
    }
  }

  if (!args.input) {
    showHelp({ optionList })
    console.error(`\nPlease provide the following arguments: input`)
    return process.exit(1)
  }

  const { input, output, width } = args
  const fromStdin = Buffer.isBuffer(input)

  // Build list of plugins with options based on passed arguments
  const pluginsOptions = resolvedPlugins.map(({ name }) => {
    const options = Object.keys(args)
      .filter((args) => args.indexOf(`${name}-`) === 0)
      .reduce(
        (optionMap, argName) => {
          const optionName = argName.substr(`${name}-`.length)
          return { ...optionMap, [optionName]: args[argName] }
        },
        cliDefaultPlugins.find((plugin) => plugin.name === name)?.options ?? {}
      )
    return { name, options }
  })

  const options: SqipOptions = {
    input,
    outputFileName: fromStdin ? 'stdin' : undefined,
    // The library names each file within the current folder, also for globs
    output: fromStdin ? output : output || process.cwd(),
    width,
    plugins: pluginsOptions,
    silent: fromStdin ? (args.silent ?? true) : args.silent || false,
    parseableOutput: args['parseable-output'],
    // Piped input without a target file prints the result, so it can be piped
    // further. With --output the file is written and stdout stays clean.
    print: fromStdin ? (args.print ?? !output) : args.print || false
  }

  debug(`Final sqip options:`, options)

  try {
    const result = await sqip(options)
    if (args.copy) {
      if (Array.isArray(result) || result.metadata.type !== 'svg') {
        throw new Error('--copy requires a single SVG result')
      }
      const svg = new TextDecoder('utf-8', { fatal: true }).decode(
        result.content
      )
      const encoding =
        /^<\?xml\s[^?]*?\bencoding\s*=\s*["']([^"']+)["']/i.exec(svg)?.[1]
      if (svg.includes('\0') || (encoding && !/^utf-?8$/i.test(encoding))) {
        throw new Error('--copy requires UTF-8 encoded SVG text')
      }
      const { default: clipboard } = await import('clipboardy')
      await clipboard.write(svg)
    }
  } catch (err) {
    console.error(err)
    process.exitCode = 1
  }
}
