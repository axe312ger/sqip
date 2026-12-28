# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [1.0.0-beta.9](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo%401.0.0-beta.8...sqip-plugin-svgo%401.0.0-beta.9) (2026-12-28)

### Bug Fixes

* a last step after SVGO writes previews so that many of them compress better: 14 % smaller for `shapes`, 33 % for custom shapes, 37 % for `triangle`, 18 % for `pixels` on a page with brotli. Ellipses can move by up to 0.7 units, `floatPrecision: 2` keeps them exact
* `colorLevels: 16` also rounds opacities to 16 levels, so that both fit into `#rgba`
* no more gaps in `pixels` previews in Firefox (`mergePaths` is off)

# [1.0.0-beta.8](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo%401.0.0-beta.7...sqip-plugin-svgo%401.0.0-beta.8) (2026-12-27)

### Bug Fixes

* remove the unused `xmlns:xlink` that SVGO adds back
* write rotated ellipses shorter: default previews are 5 to 6 % smaller after compression

# [1.0.0-beta.7](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo%401.0.0-beta.6...sqip-plugin-svgo%401.0.0-beta.7) (2026-12-26)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-beta.6](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo%401.0.0-beta.5...sqip-plugin-svgo%401.0.0-beta.6) (2026-12-26)

### Bug Fixes

* remove redundant passes, the output stays the same ([#440](https://github.com/axe312ger/sqip/issues/440)) ([a73c444](https://github.com/axe312ger/sqip/commit/a73c444e80d6eb85508608a0564d0b164dc1b96f))


# [1.0.0-beta.5](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo%401.0.0-beta.4...sqip-plugin-svgo%401.0.0-beta.5) (2026-12-25)

### Bug Fixes

* `colorLevels` also handles styles with strings or comments ([850d822](https://github.com/axe312ger/sqip/commit/850d82275fb84fefb6392f3ae1ad5fe3f9eabaaa))


# [1.0.0-beta.4](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo%401.0.0-beta.3...sqip-plugin-svgo%401.0.0-beta.4) (2026-12-24)

### Features

* smaller pages with many previews (colorLevels, groupPreviews) ([#436](https://github.com/axe312ger/sqip/issues/436)) ([acc5b7d](https://github.com/axe312ger/sqip/commit/acc5b7d5951d58f0413302b17173f5d95dba8603))


# [1.0.0-beta.3](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo%401.0.0-beta.2...sqip-plugin-svgo%401.0.0-beta.3) (2026-12-23)

* chore!: require Node.js 22.22, update semver and mime ([977e715](https://github.com/axe312ger/sqip/commit/977e715d2d28f67a6aed8e149b770f9cfe975fc2))

### Bug Fixes

* **deps:** update dependency svgo to v4.0.1 [security] ([3e04e27](https://github.com/axe312ger/sqip/commit/3e04e27d2afc373e098229e6428663b8e95617c0))
* **svgo:** reduce transform precision to 2 decimals ([633c394](https://github.com/axe312ger/sqip/commit/633c3945c8ddc6790edc05e6f6edc2630e4be8f2)), closes [#89](https://github.com/axe312ger/sqip/issues/89)

### Features

* add shapes and shape-transform plugins ([#435](https://github.com/axe312ger/sqip/issues/435)) ([4ca64c1](https://github.com/axe312ger/sqip/commit/4ca64c1b0002289ed71b4537de9d43be3f17409e))

### BREAKING CHANGES

* Node.js >= 22.22 is required.


# [1.0.0-beta.2](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.54...sqip-plugin-svgo@1.0.0-beta.2) (2026-03-03)

### Features

- interactive Astro demo app with plugin comparison ([#374](https://github.com/axe312ger/sqip/issues/374)) ([9dbea31](https://github.com/axe312ger/sqip/commit/9dbea31b20c8ed30d07e7a373575a373db1b2019))

# [1.0.0-alpha.54](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.53...sqip-plugin-svgo@1.0.0-alpha.54) (2024-03-28)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.53](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.52...sqip-plugin-svgo@1.0.0-alpha.53) (2024-03-25)

### Bug Fixes

- keep dimensions in svgs for better preview quality ([4d63b17](https://github.com/axe312ger/sqip/commit/4d63b17fd10364604df53cc85f847a2b8f910d42))

# [1.0.0-alpha.52](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.51...sqip-plugin-svgo@1.0.0-alpha.52) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.51](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.50...sqip-plugin-svgo@1.0.0-alpha.51) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.50](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.49...sqip-plugin-svgo@1.0.0-alpha.50) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.49](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.48...sqip-plugin-svgo@1.0.0-alpha.49) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.48](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.47...sqip-plugin-svgo@1.0.0-alpha.48) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.47](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.46...sqip-plugin-svgo@1.0.0-alpha.47) (2024-03-21)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.46](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.45...sqip-plugin-svgo@1.0.0-alpha.46) (2024-03-02)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.45](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.44...sqip-plugin-svgo@1.0.0-alpha.45) (2024-02-24)

### Features

- make SVGO more aggressive ([5127915](https://github.com/axe312ger/sqip/commit/5127915c1677427e8bd362ca3b08afbb3d6de38b))

# [1.0.0-alpha.44](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.43...sqip-plugin-svgo@1.0.0-alpha.44) (2024-01-25)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.43](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.42...sqip-plugin-svgo@1.0.0-alpha.43) (2023-04-06)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.40](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.39...sqip-plugin-svgo@1.0.0-alpha.40) (2022-05-09)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.39](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.38...sqip-plugin-svgo@1.0.0-alpha.39) (2022-03-24)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.38](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.37...sqip-plugin-svgo@1.0.0-alpha.38) (2022-03-11)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.37](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.36...sqip-plugin-svgo@1.0.0-alpha.37) (2022-01-13)

### Bug Fixes

- **svgo:** align code for changes in v2.8 ([29cf90f](https://github.com/axe312ger/sqip/commit/29cf90f7d9b6934dc5f4f3171a43b9aa961e8a68))

# [1.0.0-alpha.36](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.35...sqip-plugin-svgo@1.0.0-alpha.36) (2022-01-13)

### Bug Fixes

- uses sqip version ^1.0.0-alpha.34 in svgo plugin ([afc01a5](https://github.com/axe312ger/sqip/commit/afc01a54764811bb26db9c41614acc7c1a40d4f2))

# [1.0.0-alpha.35](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.34...sqip-plugin-svgo@1.0.0-alpha.35) (2021-11-01)

### Bug Fixes

- **deps:** update dependency svgo to v2 ([58206d1](https://github.com/axe312ger/sqip/commit/58206d1454986ed05f80fa0b2a6a82a24ee19958))
- **svgo:** use proper v2 plugin config ([52c30fe](https://github.com/axe312ger/sqip/commit/52c30feeba170060575d317f2ca1c24b85d947e4))

# [1.0.0-alpha.34](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.33...sqip-plugin-svgo@1.0.0-alpha.34) (2021-10-31)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.33](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.32...sqip-plugin-svgo@1.0.0-alpha.33) (2020-06-21)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.32](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.31...sqip-plugin-svgo@1.0.0-alpha.32) (2019-12-26)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.31](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.30...sqip-plugin-svgo@1.0.0-alpha.31) (2019-12-23)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.30](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.29...sqip-plugin-svgo@1.0.0-alpha.30) (2019-12-23)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.29](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.28...sqip-plugin-svgo@1.0.0-alpha.29) (2019-11-16)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.28](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.27...sqip-plugin-svgo@1.0.0-alpha.28) (2019-08-13)

**Note:** Version bump only for package sqip-plugin-svgo

# [1.0.0-alpha.27](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.26...sqip-plugin-svgo@1.0.0-alpha.27) (2019-06-17)

### Bug Fixes

- **dependencies:** ensure debug is included when installing ([15a9f11](https://github.com/axe312ger/sqip/commit/15a9f11))

# [1.0.0-alpha.26](https://github.com/axe312ger/sqip/compare/sqip-plugin-svgo@1.0.0-alpha.25...sqip-plugin-svgo@1.0.0-alpha.26) (2019-06-17)

**Note:** Version bump only for package sqip-plugin-svgo
