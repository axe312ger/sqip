# `sqip-plugin-palette`

Recolour an SVG placeholder to a palette you choose. Put `palette` after an SVG generator like `pixels`, `shapes`, `primitive`, `triangle` or `potrace`, and after `shape-transform` if you use it. It needs SVG input, not a raster image.

## Install

```sh
npm install sqip sqip-plugin-pixels sqip-plugin-palette
```

## Use

```js
import { sqip } from 'sqip'

const preview = await sqip({
  input: 'photo.jpg',
  plugins: [
    'pixels',
    {
      name: 'palette',
      options: { palette: ['#182c43', '#426e79', '#cb895c', '#f5e1b5'] }
    },
    'svgo',
    'data-uri'
  ]
})
```

With `sqip-cli` and the plugins installed:

```sh
sqip -i photo.jpg -p pixels -p palette -p svgo -p data-uri \
  --palette-palette '#182c43,#426e79,#cb895c,#f5e1b5'
```

`palette` must contain at least one `#rgb` or `#rrggbb` colour or an exact swatch name from the source image's `metadata.palette`, such as `Muted`. An unset palette or a malformed entry is an error as soon as the plugin is created. A swatch that a flat or low-colour image does not have falls back to the detected background colour, like in the other plugins.

List colours from shadows to highlights. The plugin maps each paint's weighted RGB brightness to one of equally wide bands across the full brightness range. It uses palette order, not RGB distance, and does not rescale brightness per image. With one entry, all supported colours map to it.

The plugin replaces hex, `rgb()`/`rgba()` and named CSS colours in the `fill`, `stroke`, `stop-color` and `flood-color` attributes and inline `style` declarations. Alpha and opacity stay the same. `none`, `currentColor`, `url()` paints (including fallbacks), and paints in stylesheets are not changed. Leave SVGO's optional `colorLevels` unset if you want to keep your exact palette.

Only the paints are replaced: overlapping translucent shapes from `shapes` or `primitive` can still blend into colours between palette entries. Use `pixels` or `triangle` for flat colours. Adjacent plain pixel cells with the same mapped paint can merge into one rectangle before SVGO. Run `svgo` after `palette`: the plugin rewrites the SVG, which makes chains without SVGO slightly larger.
