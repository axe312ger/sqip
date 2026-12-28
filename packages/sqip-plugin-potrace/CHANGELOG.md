# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [1.0.0-beta.9](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace%401.0.0-beta.7...sqip-plugin-potrace%401.0.0-beta.9) (2026-12-28)

### ⚠ BREAKING CHANGES

* `alphaMax` is now `0`: straight lines instead of curves. Set it to `1` for the old look

### Bug Fixes

* whole pixels for images of 200 px and more. Together about 60 % smaller

# [1.0.0-beta.7](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace%401.0.0-beta.6...sqip-plugin-potrace%401.0.0-beta.7) (2026-12-26)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-beta.6](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace%401.0.0-beta.5...sqip-plugin-potrace%401.0.0-beta.6) (2026-12-26)

### Bug Fixes

* accept a list of `steps` ([#440](https://github.com/axe312ger/sqip/issues/440)) ([a73c444](https://github.com/axe312ger/sqip/commit/a73c444e80d6eb85508608a0564d0b164dc1b96f))
* `--potrace-optCurve false` and `--potrace-blackOnWhite false` turn these options off ([#440](https://github.com/axe312ger/sqip/issues/440)) ([a73c444](https://github.com/axe312ger/sqip/commit/a73c444e80d6eb85508608a0564d0b164dc1b96f))
* use a real colour for blank images ([#440](https://github.com/axe312ger/sqip/issues/440)) ([a73c444](https://github.com/axe312ger/sqip/commit/a73c444e80d6eb85508608a0564d0b164dc1b96f))


# [1.0.0-beta.5](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace%401.0.0-beta.4...sqip-plugin-potrace%401.0.0-beta.5) (2026-12-25)

**Note:** Version bump only for package sqip-plugin-potrace





# [1.0.0-beta.4](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace%401.0.0-beta.3...sqip-plugin-potrace%401.0.0-beta.4) (2026-12-24)

**Note:** Version bump only for package sqip-plugin-potrace





# [1.0.0-beta.3](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace%401.0.0-beta.2...sqip-plugin-potrace%401.0.0-beta.3) (2026-12-23)

* chore!: require Node.js 22.22, update semver and mime ([977e715](https://github.com/axe312ger/sqip/commit/977e715d2d28f67a6aed8e149b770f9cfe975fc2))

### Bug Fixes

* **image-input:** fall back to detected background for missing palette keys ([010b241](https://github.com/axe312ger/sqip/commit/010b24188ab97dc837d534a9a0fee9407925a035))
* **plugins:** report image/svg+xml as the MIME type of SVG results ([9132a0b](https://github.com/axe312ger/sqip/commit/9132a0b9f15614a920fbee022f53fcda998bbd03))
* return all results for multiple files and correct plugin metadata ([de919fe](https://github.com/axe312ger/sqip/commit/de919fecd40466da39a99638a273d229e695fafb))
* ship TypeScript declarations of blurhash, pixels and potrace plugins ([b38468e](https://github.com/axe312ger/sqip/commit/b38468e8bd5d024518a9dabdf4a5debb95f2ec9b))

### BREAKING CHANGES

* Node.js >= 22.22 is required.


# [1.0.0-beta.2](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.23...sqip-plugin-potrace@1.0.0-beta.2) (2026-03-03)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.23](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.22...sqip-plugin-potrace@1.0.0-alpha.23) (2024-03-28)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.22](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.21...sqip-plugin-potrace@1.0.0-alpha.22) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.21](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.20...sqip-plugin-potrace@1.0.0-alpha.21) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.20](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.19...sqip-plugin-potrace@1.0.0-alpha.20) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.19](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.18...sqip-plugin-potrace@1.0.0-alpha.19) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.18](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.17...sqip-plugin-potrace@1.0.0-alpha.18) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.17](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.16...sqip-plugin-potrace@1.0.0-alpha.17) (2024-03-21)

### Bug Fixes

- ensure proper typings are available for updated potrace ([37c8aed](https://github.com/axe312ger/sqip/commit/37c8aed4bcd849b98fe4f5d2a0bac83efa1dda6e))
- typings for potrace ([120d50c](https://github.com/axe312ger/sqip/commit/120d50ce34733df2164c69070ce3cfe748428338))

# [1.0.0-alpha.16](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.15...sqip-plugin-potrace@1.0.0-alpha.16) (2024-03-02)

### Bug Fixes

- properly use new potrace lib ([46454ba](https://github.com/axe312ger/sqip/commit/46454bad88a0254c371cf9c7ca232d0bfa40fb99))

# [1.0.0-alpha.15](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.14...sqip-plugin-potrace@1.0.0-alpha.15) (2024-02-24)

### Features

- add triangle plugin and include filename and mime type into metadata ([f8838de](https://github.com/axe312ger/sqip/commit/f8838dead30932e59bc5f00cb2e2e9e20bf70a40))

# [1.0.0-alpha.14](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.13...sqip-plugin-potrace@1.0.0-alpha.14) (2024-01-25)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.13](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.12...sqip-plugin-potrace@1.0.0-alpha.13) (2023-04-06)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.10](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.9...sqip-plugin-potrace@1.0.0-alpha.10) (2022-05-09)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.9](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.8...sqip-plugin-potrace@1.0.0-alpha.9) (2022-03-24)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.8](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.7...sqip-plugin-potrace@1.0.0-alpha.8) (2022-03-11)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.7](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.6...sqip-plugin-potrace@1.0.0-alpha.7) (2022-01-13)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.6](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.5...sqip-plugin-potrace@1.0.0-alpha.6) (2021-11-01)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.5](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.4...sqip-plugin-potrace@1.0.0-alpha.5) (2021-10-31)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.4](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.3...sqip-plugin-potrace@1.0.0-alpha.4) (2020-06-21)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.3](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.2...sqip-plugin-potrace@1.0.0-alpha.3) (2019-12-26)

**Note:** Version bump only for package sqip-plugin-potrace

# [1.0.0-alpha.2](https://github.com/axe312ger/sqip/compare/sqip-plugin-potrace@1.0.0-alpha.1...sqip-plugin-potrace@1.0.0-alpha.2) (2019-12-23)

**Note:** Version bump only for package sqip-plugin-potrace

# 1.0.0-alpha.1 (2019-12-23)

### Features

- **demo:** readd potrace to demo ([eadedba](https://github.com/axe312ger/sqip/commit/eadedba126ad750b2f02e5b3b37d008e605de505))
- **potrace:** implement potrace with intelligent color defaults and posterize function ([0fe2503](https://github.com/axe312ger/sqip/commit/0fe2503c92486b07a01382638ac92b475dead67d))
- **sqip-plugin-potrace:** initial potrace implementation ([b77ae6e](https://github.com/axe312ger/sqip/commit/b77ae6e4df43ba8bdc4aaa64f854b850f4dd4ade))
