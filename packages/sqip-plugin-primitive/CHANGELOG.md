# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [1.0.0-beta.9](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive%401.0.0-beta.7...sqip-plugin-primitive%401.0.0-beta.9) (2026-12-28)

### Bug Fixes

* writes plain ellipses and polygons in whole pixels, about a third smaller. The shapes are no longer wrapped in groups, and rotated rects are polygons, so `sqip-plugin-shape-transform` no longer rotates its shape with them

# [1.0.0-beta.7](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive%401.0.0-beta.6...sqip-plugin-primitive%401.0.0-beta.7) (2026-12-26)

**Note:** Version bump only for package sqip-plugin-primitive

# [1.0.0-beta.6](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive%401.0.0-beta.5...sqip-plugin-primitive%401.0.0-beta.6) (2026-12-26)

### Bug Fixes

* accept short hex backgrounds, reject invalid ones with a clear error ([#440](https://github.com/axe312ger/sqip/issues/440)) ([a73c444](https://github.com/axe312ger/sqip/commit/a73c444e80d6eb85508608a0564d0b164dc1b96f))


# [1.0.0-beta.5](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive%401.0.0-beta.4...sqip-plugin-primitive%401.0.0-beta.5) (2026-12-25)

**Note:** Version bump only for package sqip-plugin-primitive





# [1.0.0-beta.4](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive%401.0.0-beta.3...sqip-plugin-primitive%401.0.0-beta.4) (2026-12-24)

**Note:** Version bump only for package sqip-plugin-primitive





# [1.0.0-beta.3](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive%401.0.0-beta.2...sqip-plugin-primitive%401.0.0-beta.3) (2026-12-23)

* chore!: require Node.js 22.22, update semver and mime ([977e715](https://github.com/axe312ger/sqip/commit/977e715d2d28f67a6aed8e149b770f9cfe975fc2))

### Bug Fixes

* **image-input:** fall back to detected background for missing palette keys ([010b241](https://github.com/axe312ger/sqip/commit/010b24188ab97dc837d534a9a0fee9407925a035))
* **native-plugins:** ship Linux ARM64 binaries and repair PATH lookup ([72d01a3](https://github.com/axe312ger/sqip/commit/72d01a32ec2979dfab41851f2bdac1415557dc36))
* **plugins:** report image/svg+xml as the MIME type of SVG results ([9132a0b](https://github.com/axe312ger/sqip/commit/9132a0b9f15614a920fbee022f53fcda998bbd03))

### BREAKING CHANGES

* Node.js >= 22.22 is required.


# [1.0.0-beta.2](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.53...sqip-plugin-primitive@1.0.0-beta.2) (2026-03-03)

### Bug Fixes

- fix all unit and e2e test failures ([65fa7f8](https://github.com/axe312ger/sqip/commit/65fa7f8568639b1ae75755f8b48411aad73e7e34))

# [1.0.0-alpha.53](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.52...sqip-plugin-primitive@1.0.0-alpha.53) (2024-03-28)

### Bug Fixes

- use Muted as default everywhere for Primitive ([622b262](https://github.com/axe312ger/sqip/commit/622b262de0b1d6ccaeaed627479b0063ed0bf6c4))

### Features

- add option to primitive to remove the background rectangle/element ([a30d166](https://github.com/axe312ger/sqip/commit/a30d166e712c218f476b6fbf8465fac07e37edff))

# [1.0.0-alpha.52](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.51...sqip-plugin-primitive@1.0.0-alpha.52) (2024-03-22)

### Bug Fixes

- avoid multiple instances of svgdom/svg.js ([71108f3](https://github.com/axe312ger/sqip/commit/71108f34bdb344085fd0339599ef29eab3faf2a8))

# [1.0.0-alpha.51](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.50...sqip-plugin-primitive@1.0.0-alpha.51) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-primitive

# [1.0.0-alpha.50](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.49...sqip-plugin-primitive@1.0.0-alpha.50) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-primitive

# [1.0.0-alpha.49](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.48...sqip-plugin-primitive@1.0.0-alpha.49) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-primitive

# [1.0.0-alpha.48](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.47...sqip-plugin-primitive@1.0.0-alpha.48) (2024-03-22)

### Bug Fixes

- ensure svgdom is imported dynamically to support old node versions ([9a93204](https://github.com/axe312ger/sqip/commit/9a9320450abe8f0cab69ef1cb4f85b0493398c91))

# [1.0.0-alpha.47](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.46...sqip-plugin-primitive@1.0.0-alpha.47) (2024-03-21)

**Note:** Version bump only for package sqip-plugin-primitive

# [1.0.0-alpha.46](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.45...sqip-plugin-primitive@1.0.0-alpha.46) (2024-03-02)

**Note:** Version bump only for package sqip-plugin-primitive

# [1.0.0-alpha.45](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.44...sqip-plugin-primitive@1.0.0-alpha.45) (2024-02-24)

### Features

- add triangle plugin and include filename and mime type into metadata ([f8838de](https://github.com/axe312ger/sqip/commit/f8838dead30932e59bc5f00cb2e2e9e20bf70a40))

# [1.0.0-alpha.44](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.43...sqip-plugin-primitive@1.0.0-alpha.44) (2024-01-25)

### Bug Fixes

- blur plugin now works with transparent primitive backgrounds ([528f600](https://github.com/axe312ger/sqip/commit/528f600b777c38662e369978d514f4304cc3d7ca))
- **deps:** update dependency sharp to v0.32.0 ([a039471](https://github.com/axe312ger/sqip/commit/a039471f2268ae2acf044a1894d9144595b55253))

# [1.0.0-alpha.43](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.42...sqip-plugin-primitive@1.0.0-alpha.43) (2023-04-06)

**Note:** Version bump only for package sqip-plugin-primitive

# [1.0.0-alpha.40](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.39...sqip-plugin-primitive@1.0.0-alpha.40) (2022-05-09)

### Features

- properly apply detected background colors and support transparent backgrounds ([9769d45](https://github.com/axe312ger/sqip/commit/9769d4597fdfca877d1caef1c3f2cd68347fd223))

# [1.0.0-alpha.39](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.38...sqip-plugin-primitive@1.0.0-alpha.39) (2022-03-24)

**Note:** Version bump only for package sqip-plugin-primitive

# [1.0.0-alpha.38](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.37...sqip-plugin-primitive@1.0.0-alpha.38) (2022-03-11)

**Note:** Version bump only for package sqip-plugin-primitive

# [1.0.0-alpha.37](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.36...sqip-plugin-primitive@1.0.0-alpha.37) (2022-01-13)

**Note:** Version bump only for package sqip-plugin-primitive

# [1.0.0-alpha.36](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.35...sqip-plugin-primitive@1.0.0-alpha.36) (2021-11-01)

### Bug Fixes

- **deps:** update dependency execa to v5.1.1 ([5c45a1a](https://github.com/axe312ger/sqip/commit/5c45a1aee249f758b037d6a7959dd20617eea94c))
- **deps:** update dependency fs-extra to v10 ([f054fdb](https://github.com/axe312ger/sqip/commit/f054fdb81ff06d6bdb9d05b9c31c5be4c8d049d9))

# [1.0.0-alpha.35](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.34...sqip-plugin-primitive@1.0.0-alpha.35) (2021-10-31)

**Note:** Version bump only for package sqip-plugin-primitive

# [1.0.0-alpha.34](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.33...sqip-plugin-primitive@1.0.0-alpha.34) (2020-06-21)

**Note:** Version bump only for package sqip-plugin-primitive

# [1.0.0-alpha.33](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.32...sqip-plugin-primitive@1.0.0-alpha.33) (2019-12-26)

**Note:** Version bump only for package sqip-plugin-primitive

# [1.0.0-alpha.32](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.31...sqip-plugin-primitive@1.0.0-alpha.32) (2019-12-23)

**Note:** Version bump only for package sqip-plugin-primitive

# [1.0.0-alpha.31](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.30...sqip-plugin-primitive@1.0.0-alpha.31) (2019-12-23)

### Features

- **potrace:** implement potrace with intelligent color defaults and posterize function ([0fe2503](https://github.com/axe312ger/sqip/commit/0fe2503c92486b07a01382638ac92b475dead67d))

# [1.0.0-alpha.30](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.29...sqip-plugin-primitive@1.0.0-alpha.30) (2019-11-24)

### Features

- **primitive:** add support for rep, alpha, background and cores primitive configs ([2de9294](https://github.com/axe312ger/sqip/commit/2de92941ee660127cc2a32cc5cd9e2c1f6cd3eca)), closes [#54](https://github.com/axe312ger/sqip/issues/54) [#22](https://github.com/axe312ger/sqip/issues/22)

# [1.0.0-alpha.29](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.28...sqip-plugin-primitive@1.0.0-alpha.29) (2019-11-16)

**Note:** Version bump only for package sqip-plugin-primitive

# [1.0.0-alpha.28](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.27...sqip-plugin-primitive@1.0.0-alpha.28) (2019-08-13)

### Bug Fixes

- **sqip-plugin-primitive:** use .exe file extension for windows. fixes [#94](https://github.com/axe312ger/sqip/issues/94) ([206f683](https://github.com/axe312ger/sqip/commit/206f683))

### Features

- **sqip-plugin-primitive:** help user when go is not installed ([acef377](https://github.com/axe312ger/sqip/commit/acef377))

# [1.0.0-alpha.27](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.26...sqip-plugin-primitive@1.0.0-alpha.27) (2019-06-17)

### Bug Fixes

- **dependencies:** ensure debug is included when installing ([15a9f11](https://github.com/axe312ger/sqip/commit/15a9f11))

# [1.0.0-alpha.26](https://github.com/axe312ger/sqip/compare/sqip-plugin-primitive@1.0.0-alpha.25...sqip-plugin-primitive@1.0.0-alpha.26) (2019-06-17)

### Features

- **globbing:** enhance usage and support directory paths, ~, ~+ and more ([1b81040](https://github.com/axe312ger/sqip/commit/1b81040))
