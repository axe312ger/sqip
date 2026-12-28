# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [1.0.0-beta.9](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur%401.0.0-beta.7...sqip-plugin-blur%401.0.0-beta.9) (2026-12-28)

### Bug Fixes

* blur works in Safari: an SVG filter replaces CSS `blur()`, which Safari ignores inside of an SVG. `styleBlur` and lengths like `1rem` still use CSS
* the background is drawn behind the blurred group instead of in it

# [1.0.0-beta.7](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur%401.0.0-beta.6...sqip-plugin-blur%401.0.0-beta.7) (2026-12-26)

### Bug Fixes

* reuse the background of the preview, so no other color shines through at the borders

# [1.0.0-beta.6](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur%401.0.0-beta.5...sqip-plugin-blur%401.0.0-beta.6) (2026-12-26)

### Bug Fixes

* `--blur-blur` accepts CSS lengths ([#440](https://github.com/axe312ger/sqip/issues/440)) ([a73c444](https://github.com/axe312ger/sqip/commit/a73c444e80d6eb85508608a0564d0b164dc1b96f))
* `undefined` keeps the default, negative values mean no blur ([#440](https://github.com/axe312ger/sqip/issues/440)) ([a73c444](https://github.com/axe312ger/sqip/commit/a73c444e80d6eb85508608a0564d0b164dc1b96f))


# [1.0.0-beta.5](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur%401.0.0-beta.4...sqip-plugin-blur%401.0.0-beta.5) (2026-12-25)

**Note:** Version bump only for package sqip-plugin-blur





# [1.0.0-beta.4](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur%401.0.0-beta.3...sqip-plugin-blur%401.0.0-beta.4) (2026-12-24)

**Note:** Version bump only for package sqip-plugin-blur





# [1.0.0-beta.3](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur%401.0.0-beta.2...sqip-plugin-blur%401.0.0-beta.3) (2026-12-23)

* chore!: require Node.js 22.22, update semver and mime ([977e715](https://github.com/axe312ger/sqip/commit/977e715d2d28f67a6aed8e149b770f9cfe975fc2))

### Bug Fixes

* **image-input:** fall back to detected background for missing palette keys ([010b241](https://github.com/axe312ger/sqip/commit/010b24188ab97dc837d534a9a0fee9407925a035))

### Features

* add shapes and shape-transform plugins ([#435](https://github.com/axe312ger/sqip/issues/435)) ([4ca64c1](https://github.com/axe312ger/sqip/commit/4ca64c1b0002289ed71b4537de9d43be3f17409e))

### BREAKING CHANGES

* Node.js >= 22.22 is required.


# [1.0.0-beta.2](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.53...sqip-plugin-blur@1.0.0-beta.2) (2026-03-03)

### Bug Fixes

- typos, broken links, toHex bug, and test cleanup ([8085204](https://github.com/axe312ger/sqip/commit/8085204e155132d6747b4227edea0379728d8c06))
- update CI config, blur snapshots, and normalize e2e help output ([3327986](https://github.com/axe312ger/sqip/commit/3327986e3405d4bda0f572093bd3588bc7dfd371))

# [1.0.0-alpha.53](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.52...sqip-plugin-blur@1.0.0-alpha.53) (2024-03-28)

### Features

- blur plugin now uses css blur while the legacy SVG Gaussian Blur is still optionally available ([5ffeab5](https://github.com/axe312ger/sqip/commit/5ffeab5f1486edc9fe735a1127d78343ec237319))

# [1.0.0-alpha.52](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.51...sqip-plugin-blur@1.0.0-alpha.52) (2024-03-22)

### Bug Fixes

- avoid multiple instances of svgdom/svg.js ([71108f3](https://github.com/axe312ger/sqip/commit/71108f34bdb344085fd0339599ef29eab3faf2a8))

# [1.0.0-alpha.51](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.50...sqip-plugin-blur@1.0.0-alpha.51) (2024-03-22)

### Bug Fixes

- dynamic imports seem to have double default - the ESM situation in JS is still madness ([dced6a8](https://github.com/axe312ger/sqip/commit/dced6a88aad5d4d9e738b0f6a18de8680ba2415d))

# [1.0.0-alpha.50](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.49...sqip-plugin-blur@1.0.0-alpha.50) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.49](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.48...sqip-plugin-blur@1.0.0-alpha.49) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.48](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.47...sqip-plugin-blur@1.0.0-alpha.48) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.47](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.46...sqip-plugin-blur@1.0.0-alpha.47) (2024-03-22)

### Bug Fixes

- ensure svgdom is imported dynamically to support old node versions ([9a93204](https://github.com/axe312ger/sqip/commit/9a9320450abe8f0cab69ef1cb4f85b0493398c91))

# [1.0.0-alpha.46](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.45...sqip-plugin-blur@1.0.0-alpha.46) (2024-03-21)

### Features

- avoid blur creating bleed at the edges of the images and make sure blur supports pixel plugin ([f501170](https://github.com/axe312ger/sqip/commit/f50117090d5facf0bf750d13ef50a4617153f051))

# [1.0.0-alpha.45](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.44...sqip-plugin-blur@1.0.0-alpha.45) (2024-03-02)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.44](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.43...sqip-plugin-blur@1.0.0-alpha.44) (2024-02-24)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.43](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.42...sqip-plugin-blur@1.0.0-alpha.43) (2024-01-25)

### Bug Fixes

- blur plugin now works with transparent primitive backgrounds ([528f600](https://github.com/axe312ger/sqip/commit/528f600b777c38662e369978d514f4304cc3d7ca))

# [1.0.0-alpha.42](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.41...sqip-plugin-blur@1.0.0-alpha.42) (2023-04-06)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.39](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.38...sqip-plugin-blur@1.0.0-alpha.39) (2022-05-09)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.38](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.37...sqip-plugin-blur@1.0.0-alpha.38) (2022-03-24)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.37](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.36...sqip-plugin-blur@1.0.0-alpha.37) (2022-03-11)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.36](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.35...sqip-plugin-blur@1.0.0-alpha.36) (2022-01-13)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.35](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.34...sqip-plugin-blur@1.0.0-alpha.35) (2021-11-01)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.34](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.33...sqip-plugin-blur@1.0.0-alpha.34) (2021-10-31)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.33](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.32...sqip-plugin-blur@1.0.0-alpha.33) (2020-06-21)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.32](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.31...sqip-plugin-blur@1.0.0-alpha.32) (2019-12-26)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.31](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.30...sqip-plugin-blur@1.0.0-alpha.31) (2019-12-23)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.30](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.29...sqip-plugin-blur@1.0.0-alpha.30) (2019-12-23)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.29](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.28...sqip-plugin-blur@1.0.0-alpha.29) (2019-11-16)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.28](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.27...sqip-plugin-blur@1.0.0-alpha.28) (2019-08-13)

**Note:** Version bump only for package sqip-plugin-blur

# [1.0.0-alpha.27](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.26...sqip-plugin-blur@1.0.0-alpha.27) (2019-06-17)

### Bug Fixes

- **dependencies:** ensure debug is included when installing ([15a9f11](https://github.com/axe312ger/sqip/commit/15a9f11))

# [1.0.0-alpha.26](https://github.com/axe312ger/sqip/compare/sqip-plugin-blur@1.0.0-alpha.25...sqip-plugin-blur@1.0.0-alpha.26) (2019-06-17)

**Note:** Version bump only for package sqip-plugin-blur
