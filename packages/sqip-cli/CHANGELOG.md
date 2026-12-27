# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [1.0.0-beta.7](https://github.com/axe312ger/sqip/compare/sqip-cli%401.0.0-beta.6...sqip-cli%401.0.0-beta.7) (2026-12-26)

### ⚠ BREAKING CHANGES

* the default preview now uses `shapes` instead of `primitive`. For `-p primitive`, and its options `-n` and `-m`, install `sqip-plugin-primitive`

# [1.0.0-beta.6](https://github.com/axe312ger/sqip/compare/sqip-cli%401.0.0-beta.5...sqip-cli%401.0.0-beta.6) (2026-12-26)

### Bug Fixes

* `--blur-blur` accepts CSS lengths ([#440](https://github.com/axe312ger/sqip/issues/440)) ([a73c444](https://github.com/axe312ger/sqip/commit/a73c444e80d6eb85508608a0564d0b164dc1b96f))


# [1.0.0-beta.5](https://github.com/axe312ger/sqip/compare/sqip-cli%401.0.0-beta.4...sqip-cli%401.0.0-beta.5) (2026-12-25)

**Note:** Version bump only for package sqip-cli





# [1.0.0-beta.4](https://github.com/axe312ger/sqip/compare/sqip-cli%401.0.0-beta.3...sqip-cli%401.0.0-beta.4) (2026-12-24)

### Features

* smaller previews with fewer colours (`--svgo-colorLevels`) ([#436](https://github.com/axe312ger/sqip/issues/436)) ([acc5b7d](https://github.com/axe312ger/sqip/commit/acc5b7d5951d58f0413302b17173f5d95dba8603))


# [1.0.0-beta.3](https://github.com/axe312ger/sqip/compare/sqip-cli%401.0.0-beta.2...sqip-cli%401.0.0-beta.3) (2026-12-23)

* chore!: require Node.js 22.22, update semver and mime ([977e715](https://github.com/axe312ger/sqip/commit/977e715d2d28f67a6aed8e149b770f9cfe975fc2))

### Bug Fixes

* **cli:** store results per file in the current folder and reject unknown options ([92f6603](https://github.com/axe312ger/sqip/commit/92f660357aab38831fbaa23f16fea6f06fc792c1))

### Features

* accept stdin as image input for CLI ([7e4d76b](https://github.com/axe312ger/sqip/commit/7e4d76b872fde38665ddb0424225af46e1e8449b)), closes [#334](https://github.com/axe312ger/sqip/issues/334)
* **sqip-cli:** read redirected and spawned stdin, support "--input -" ([9664627](https://github.com/axe312ger/sqip/commit/9664627b526d24a95c4d8deeb500145941fa1f4d)), closes [#334](https://github.com/axe312ger/sqip/issues/334)

### BREAKING CHANGES

* Node.js >= 22.22 is required.


# [1.0.0-beta.2](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.58...sqip-cli@1.0.0-beta.2) (2026-03-03)

### Bug Fixes

- fix all unit and e2e test failures ([65fa7f8](https://github.com/axe312ger/sqip/commit/65fa7f8568639b1ae75755f8b48411aad73e7e34))
- include trailing-whitespace normalization in help test ([78ee9cb](https://github.com/axe312ger/sqip/commit/78ee9cb693ce4594a1d1032a9f727df88bff29aa))
- normalize e2e help snapshot by collapsing whitespace and stripping ANSI codes ([645dadb](https://github.com/axe312ger/sqip/commit/645dadb120b5131f0aa77104cbf75deb23ed6f3d))
- update CI config, blur snapshots, and normalize e2e help output ([3327986](https://github.com/axe312ger/sqip/commit/3327986e3405d4bda0f572093bd3588bc7dfd371))
- update e2e help snapshot to match trailing-whitespace normalization ([04f6267](https://github.com/axe312ger/sqip/commit/04f62673b4c2fc724c59675b6d619780f91f33f9))

# [1.0.0-alpha.58](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.57...sqip-cli@1.0.0-alpha.58) (2024-03-28)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.57](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.56...sqip-cli@1.0.0-alpha.57) (2024-03-25)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.56](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.55...sqip-cli@1.0.0-alpha.56) (2024-03-22)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.55](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.54...sqip-cli@1.0.0-alpha.55) (2024-03-22)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.54](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.53...sqip-cli@1.0.0-alpha.54) (2024-03-22)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.53](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.52...sqip-cli@1.0.0-alpha.53) (2024-03-22)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.52](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.51...sqip-cli@1.0.0-alpha.52) (2024-03-22)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.51](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.50...sqip-cli@1.0.0-alpha.51) (2024-03-22)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.50](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.49...sqip-cli@1.0.0-alpha.50) (2024-03-21)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.49](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.48...sqip-cli@1.0.0-alpha.49) (2024-03-02)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.48](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.47...sqip-cli@1.0.0-alpha.48) (2024-02-24)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.47](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.46...sqip-cli@1.0.0-alpha.47) (2024-01-25)

### Bug Fixes

- blur plugin now works with transparent primitive backgrounds ([528f600](https://github.com/axe312ger/sqip/commit/528f600b777c38662e369978d514f4304cc3d7ca))

### Features

- add new --print parameter to output SVG to CLI ([2cb641c](https://github.com/axe312ger/sqip/commit/2cb641c44f1339e5233cf70ed3aac59d9b2129f8))

# [1.0.0-alpha.46](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.45...sqip-cli@1.0.0-alpha.46) (2023-04-06)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.43](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.42...sqip-cli@1.0.0-alpha.43) (2022-05-09)

### Features

- properly apply detected background colors and support transparent backgrounds ([9769d45](https://github.com/axe312ger/sqip/commit/9769d4597fdfca877d1caef1c3f2cd68347fd223))

# [1.0.0-alpha.42](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.41...sqip-cli@1.0.0-alpha.42) (2022-03-24)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.41](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.40...sqip-cli@1.0.0-alpha.41) (2022-03-11)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.40](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.39...sqip-cli@1.0.0-alpha.40) (2022-01-13)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.39](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.38...sqip-cli@1.0.0-alpha.39) (2022-01-13)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.38](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.37...sqip-cli@1.0.0-alpha.38) (2021-11-01)

### Bug Fixes

- **deps:** update dependency execa to v5.1.1 ([5c45a1a](https://github.com/axe312ger/sqip/commit/5c45a1aee249f758b037d6a7959dd20617eea94c))
- **deps:** update dependency fs-extra to v10 ([f054fdb](https://github.com/axe312ger/sqip/commit/f054fdb81ff06d6bdb9d05b9c31c5be4c8d049d9))

# [1.0.0-alpha.37](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.36...sqip-cli@1.0.0-alpha.37) (2021-10-31)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.36](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.35...sqip-cli@1.0.0-alpha.36) (2020-06-21)

### Features

- **CLI:** always write svg file even when skipping output ([69321da](https://github.com/axe312ger/sqip/commit/69321da69d135079e85ffb158fc09e0d02f45564))

# [1.0.0-alpha.35](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.34...sqip-cli@1.0.0-alpha.35) (2019-12-26)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.34](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.33...sqip-cli@1.0.0-alpha.34) (2019-12-23)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.33](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.32...sqip-cli@1.0.0-alpha.33) (2019-12-23)

**Note:** Version bump only for package sqip-cli

# [1.0.0-alpha.32](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.31...sqip-cli@1.0.0-alpha.32) (2019-11-24)

### Features

- **primitive:** add support for rep, alpha, background and cores primitive configs ([2de9294](https://github.com/axe312ger/sqip/commit/2de92941ee660127cc2a32cc5cd9e2c1f6cd3eca)), closes [#54](https://github.com/axe312ger/sqip/issues/54) [#22](https://github.com/axe312ger/sqip/issues/22)

# [1.0.0-alpha.31](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.30...sqip-cli@1.0.0-alpha.31) (2019-11-16)

### Bug Fixes

- **input-file-parsing:** allow non-rgb images via probe-image-size ([4a8cc83](https://github.com/axe312ger/sqip/commit/4a8cc83c405c893f69bf151d237fb3dfd60d18ca))

# [1.0.0-alpha.30](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.29...sqip-cli@1.0.0-alpha.30) (2019-08-13)

### Bug Fixes

- **sqip-cli:** pass given result width further to library. Fixes [#92](https://github.com/axe312ger/sqip/issues/92) ([c79ce73](https://github.com/axe312ger/sqip/commit/c79ce73))

### Features

- **sqip-cli:** improve debug output ([1178e4e](https://github.com/axe312ger/sqip/commit/1178e4e))
- **sqip-cli:** improve help output through upgrading dependency ([15ed7a3](https://github.com/axe312ger/sqip/commit/15ed7a3))

# [1.0.0-alpha.29](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.28...sqip-cli@1.0.0-alpha.29) (2019-06-17)

### Bug Fixes

- **sqip-cli:** depend on plugins used in default config ([3705e0e](https://github.com/axe312ger/sqip/commit/3705e0e))

# [1.0.0-alpha.28](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.27...sqip-cli@1.0.0-alpha.28) (2019-06-17)

### Bug Fixes

- **dependencies:** ensure debug is included when installing ([15a9f11](https://github.com/axe312ger/sqip/commit/15a9f11))

# [1.0.0-alpha.27](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.26...sqip-cli@1.0.0-alpha.27) (2019-06-17)

### Bug Fixes

- **sqip-cli:** register cli as binary ([46984ab](https://github.com/axe312ger/sqip/commit/46984ab))

# [1.0.0-alpha.26](https://github.com/axe312ger/sqip/compare/sqip-cli@1.0.0-alpha.25...sqip-cli@1.0.0-alpha.26) (2019-06-17)

### Features

- **output:** svg preview and metadata table ([731d888](https://github.com/axe312ger/sqip/commit/731d888))
