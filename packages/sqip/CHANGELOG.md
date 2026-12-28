# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [1.0.0-beta.9](https://github.com/axe312ger/sqip/compare/sqip%401.0.0-beta.8...sqip%401.0.0-beta.9) (2026-12-28)

### Features

* `plugins` accepts an imported plugin: `{ name, Plugin, options }`. Bundlers can trace it, so previews work in bundled servers such as Next.js on Vercel
* `metadata.drawnBackgroundColor`: the color a preview is really drawn on

### Bug Fixes

* the default preview is blurred in Safari too, and about 12 % smaller on a page with many previews
* `groupPreviews` puts similar previews next to each other, which compresses better

# [1.0.0-beta.8](https://github.com/axe312ger/sqip/compare/sqip%401.0.0-beta.7...sqip%401.0.0-beta.8) (2026-12-27)

### Bug Fixes

* `groupPreviews` output is about 15 % smaller for sqip results before compression, same pixels

# [1.0.0-beta.7](https://github.com/axe312ger/sqip/compare/sqip%401.0.0-beta.6...sqip%401.0.0-beta.7) (2026-12-26)

### ⚠ BREAKING CHANGES

* the default preview now uses `shapes` instead of `primitive`: about a quarter smaller on a page, several times faster and the same on every run. `npm install sqip` no longer brings the 21 MB of `sqip-plugin-primitive`

# [1.0.0-beta.6](https://github.com/axe312ger/sqip/compare/sqip%401.0.0-beta.5...sqip%401.0.0-beta.6) (2026-12-26)

**Note:** Version bump only for package sqip


# [1.0.0-beta.5](https://github.com/axe312ger/sqip/compare/sqip%401.0.0-beta.4...sqip%401.0.0-beta.5) (2026-12-25)

### Bug Fixes

* **palette:** fall back for missing swatches, validate early, share style rewriter with svgo ([850d822](https://github.com/axe312ger/sqip/commit/850d82275fb84fefb6392f3ae1ad5fe3f9eabaaa))
* **sqip:** mergeRects returns sparse input with a huge grid unchanged ([6040099](https://github.com/axe312ger/sqip/commit/604009953de8f91cd0edf4ac0691417f9e9bf525))

### Features

* **palette:** recolour SVG paints to an ordered palette ([09b5160](https://github.com/axe312ger/sqip/commit/09b5160b671735ac5c1b08aea2e409686436ba55))
* **sqip:** mergeRects helper merges equal neighbouring rects ([0a54819](https://github.com/axe312ger/sqip/commit/0a5481921dc951de1810da840fdc4cc8286c7a5a))


# [1.0.0-beta.4](https://github.com/axe312ger/sqip/compare/sqip%401.0.0-beta.3...sqip%401.0.0-beta.4) (2026-12-24)

### Features

* smaller pages with many previews (colorLevels, groupPreviews) ([#436](https://github.com/axe312ger/sqip/issues/436)) ([acc5b7d](https://github.com/axe312ger/sqip/commit/acc5b7d5951d58f0413302b17173f5d95dba8603))


# [1.0.0-beta.3](https://github.com/axe312ger/sqip/compare/sqip%401.0.0-beta.2...sqip%401.0.0-beta.3) (2026-12-23)

* chore!: require Node.js 22.22, update semver and mime ([977e715](https://github.com/axe312ger/sqip/commit/977e715d2d28f67a6aed8e149b770f9cfe975fc2))

### Bug Fixes

* **core:** never overwrite any of the input images, also through hardlinks ([ce4db3f](https://github.com/axe312ger/sqip/commit/ce4db3f53814619fc1c8e02e3a77e1a2c51bb368))
* **core:** never overwrite the input image and name directory outputs by MIME type ([d0c9758](https://github.com/axe312ger/sqip/commit/d0c9758701db46a128a8ae80c0257f60a544034e))
* **core:** skip non-image files in folder inputs ([184eabb](https://github.com/axe312ger/sqip/commit/184eabb9ee5821dd67dbf64ab42136f9164fdaed))
* **image-input:** fall back to detected background for missing palette keys ([010b241](https://github.com/axe312ger/sqip/commit/010b24188ab97dc837d534a9a0fee9407925a035))
* return all results for multiple files and correct plugin metadata ([de919fe](https://github.com/axe312ger/sqip/commit/de919fecd40466da39a99638a273d229e695fafb))
* **sqip:** normalize EXIF orientation before processing ([be525be](https://github.com/axe312ger/sqip/commit/be525bebee897cfdef3f6f3204b889d9b332a4e7))

### Features

* accept stdin as image input for CLI ([7e4d76b](https://github.com/axe312ger/sqip/commit/7e4d76b872fde38665ddb0424225af46e1e8449b)), closes [#334](https://github.com/axe312ger/sqip/issues/334)
* add shapes and shape-transform plugins ([#435](https://github.com/axe312ger/sqip/issues/435)) ([4ca64c1](https://github.com/axe312ger/sqip/commit/4ca64c1b0002289ed71b4537de9d43be3f17409e))
* **sqip-cli:** read redirected and spawned stdin, support "--input -" ([9664627](https://github.com/axe312ger/sqip/commit/9664627b526d24a95c4d8deeb500145941fa1f4d)), closes [#334](https://github.com/axe312ger/sqip/issues/334)

### BREAKING CHANGES

* Node.js >= 22.22 is required.


# [1.0.0-beta.2](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.51...sqip@1.0.0-beta.2) (2026-03-03)

### Bug Fixes

- **deps:** update dependency debug to v4.4.3 ([86ad406](https://github.com/axe312ger/sqip/commit/86ad406bce24f0049688c7996e0079372e93edda))
- fix all unit and e2e test failures ([65fa7f8](https://github.com/axe312ger/sqip/commit/65fa7f8568639b1ae75755f8b48411aad73e7e34))
- typos, broken links, toHex bug, and test cleanup ([8085204](https://github.com/axe312ger/sqip/commit/8085204e155132d6747b4227edea0379728d8c06))
- typos, hyphenation, and parseableOutput test assertion ([af9eafc](https://github.com/axe312ger/sqip/commit/af9eafc7587ac5b7a005af0850eb6b6375ae5225))

# [1.0.0-alpha.51](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.50...sqip@1.0.0-alpha.51) (2024-03-28)

### Features

- sqip now can naively detect the image background color and the pixels blugin supports setting background color which will be handled as transparent pixels ([f4b7748](https://github.com/axe312ger/sqip/commit/f4b774859591390be3e80c6f3f8b0ec062af4716))

# [1.0.0-alpha.50](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.49...sqip@1.0.0-alpha.50) (2024-03-22)

### Bug Fixes

- avoid multiple instances of svgdom/svg.js ([71108f3](https://github.com/axe312ger/sqip/commit/71108f34bdb344085fd0339599ef29eab3faf2a8))

# [1.0.0-alpha.49](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.48...sqip@1.0.0-alpha.49) (2024-03-22)

### Bug Fixes

- dynamic imports seem to have double default - the ESM situation in JS is still madness ([dced6a8](https://github.com/axe312ger/sqip/commit/dced6a88aad5d4d9e738b0f6a18de8680ba2415d))

# [1.0.0-alpha.48](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.47...sqip@1.0.0-alpha.48) (2024-03-22)

### Bug Fixes

- BREAKING - up minimum node version to 18.12.1 and configure typescript to output for that node version ([f1e051f](https://github.com/axe312ger/sqip/commit/f1e051f4962e094308116a9bbf47f063abf7dc8b))

# [1.0.0-alpha.47](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.46...sqip@1.0.0-alpha.47) (2024-03-22)

**Note:** Version bump only for package sqip

# [1.0.0-alpha.46](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.45...sqip@1.0.0-alpha.46) (2024-03-22)

### Bug Fixes

- ensure svgdom is imported dynamically to support old node versions ([9a93204](https://github.com/axe312ger/sqip/commit/9a9320450abe8f0cab69ef1cb4f85b0493398c91))

# [1.0.0-alpha.45](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.44...sqip@1.0.0-alpha.45) (2024-03-21)

**Note:** Version bump only for package sqip

# [1.0.0-alpha.44](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.43...sqip@1.0.0-alpha.44) (2024-03-02)

**Note:** Version bump only for package sqip

# [1.0.0-alpha.43](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.42...sqip@1.0.0-alpha.43) (2024-02-24)

### Features

- add triangle plugin and include filename and mime type into metadata ([f8838de](https://github.com/axe312ger/sqip/commit/f8838dead30932e59bc5f00cb2e2e9e20bf70a40))
- improve debug information when a plugin throws an error ([8cff60b](https://github.com/axe312ger/sqip/commit/8cff60b1ae57f8e1bdd7f01bb7b130d54ffdddaa))
- show actual error when loading a plugin fails ([6c868ae](https://github.com/axe312ger/sqip/commit/6c868aef4d0f4038ec417a7d7ae574e77dff204c))

# [1.0.0-alpha.42](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.41...sqip@1.0.0-alpha.42) (2024-01-25)

### Bug Fixes

- fix TS error detection ([7fe1981](https://github.com/axe312ger/sqip/commit/7fe19814b38bdf016ed0e6251a640dae738327d2))
- **deps:** update dependency sharp to v0.32.0 ([a039471](https://github.com/axe312ger/sqip/commit/a039471f2268ae2acf044a1894d9144595b55253))

### Features

- add new --print parameter to output SVG to CLI ([2cb641c](https://github.com/axe312ger/sqip/commit/2cb641c44f1339e5233cf70ed3aac59d9b2129f8))

# [1.0.0-alpha.41](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.40...sqip@1.0.0-alpha.41) (2023-04-06)

### Features

- export more types to simplify usage with typescript ([a9c8524](https://github.com/axe312ger/sqip/commit/a9c8524848767b029ad7dd34a6498b3aa0752868))

# [1.0.0-alpha.38](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.37...sqip@1.0.0-alpha.38) (2022-05-09)

### Features

- properly apply detected background colors and support transparent backgrounds ([9769d45](https://github.com/axe312ger/sqip/commit/9769d4597fdfca877d1caef1c3f2cd68347fd223))

# [1.0.0-alpha.37](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.36...sqip@1.0.0-alpha.37) (2022-03-24)

**Note:** Version bump only for package sqip

# [1.0.0-alpha.36](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.35...sqip@1.0.0-alpha.36) (2022-03-11)

### Bug Fixes

- **deps:** update dependency sharp to v0.30.0 ([82ca7f4](https://github.com/axe312ger/sqip/commit/82ca7f476c805b518eddb31a56683062c6efcc4f))

# [1.0.0-alpha.35](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.34...sqip@1.0.0-alpha.35) (2022-01-13)

**Note:** Version bump only for package sqip

# [1.0.0-alpha.34](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.33...sqip@1.0.0-alpha.34) (2021-11-01)

### Bug Fixes

- export sqip named instead of default ([9ff25c9](https://github.com/axe312ger/sqip/commit/9ff25c921719f47d19f92729fd1e0198bdced6ab))
- **deps:** update dependency fs-extra to v10 ([f054fdb](https://github.com/axe312ger/sqip/commit/f054fdb81ff06d6bdb9d05b9c31c5be4c8d049d9))
- **deps:** update dependency sharp to ^0.29.0 ([6db66e0](https://github.com/axe312ger/sqip/commit/6db66e0a1126fd0386895d722047b69beaeaf8c6))

# [1.0.0-alpha.33](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.32...sqip@1.0.0-alpha.33) (2021-10-31)

**Note:** Version bump only for package sqip

# [1.0.0-alpha.32](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.31...sqip@1.0.0-alpha.32) (2020-06-21)

### Features

- **api:** Support buffers as input ([0a23c6a](https://github.com/axe312ger/sqip/commit/0a23c6a8d265418713d00be9d0c698b982a5acbe))

# [1.0.0-alpha.31](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.30...sqip@1.0.0-alpha.31) (2019-12-26)

### Features

- **sqip:** Show svg content when visual preview is not possible ([d3ef44d](https://github.com/axe312ger/sqip/commit/d3ef44dd4bf30d0866efaaf32a2ad9e7f4b6051f))

# [1.0.0-alpha.30](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.29...sqip@1.0.0-alpha.30) (2019-12-23)

**Note:** Version bump only for package sqip

# [1.0.0-alpha.29](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.28...sqip@1.0.0-alpha.29) (2019-12-23)

### Features

- **potrace:** implement potrace with intelligent color defaults and posterize function ([0fe2503](https://github.com/axe312ger/sqip/commit/0fe2503c92486b07a01382638ac92b475dead67d))

# [1.0.0-alpha.28](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.27...sqip@1.0.0-alpha.28) (2019-11-16)

### Bug Fixes

- **input-file-parsing:** allow non-rgb images via probe-image-size ([4a8cc83](https://github.com/axe312ger/sqip/commit/4a8cc83c405c893f69bf151d237fb3dfd60d18ca))

# [1.0.0-alpha.27](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.26...sqip@1.0.0-alpha.27) (2019-08-13)

### Bug Fixes

- **sqip:** delete preview file after displaying ([30ca417](https://github.com/axe312ger/sqip/commit/30ca417))

# [1.0.0-alpha.26](https://github.com/axe312ger/sqip/compare/sqip@1.0.0-alpha.25...sqip@1.0.0-alpha.26) (2019-06-17)

### Features

- **globbing:** enhance usage and support directory paths, ~, ~+ and more ([1b81040](https://github.com/axe312ger/sqip/commit/1b81040))
- **output:** svg preview and metadata table ([731d888](https://github.com/axe312ger/sqip/commit/731d888))
