# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [1.0.0-beta.7](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels%401.0.0-beta.6...sqip-plugin-pixels%401.0.0-beta.7) (2026-12-26)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-beta.6](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels%401.0.0-beta.5...sqip-plugin-pixels%401.0.0-beta.6) (2026-12-26)

### Bug Fixes

* match `backgroundColor` values like `#fff` and `#ffffffff`, and detected semi-transparent backgrounds ([#440](https://github.com/axe312ger/sqip/issues/440)) ([a73c444](https://github.com/axe312ger/sqip/commit/a73c444e80d6eb85508608a0564d0b164dc1b96f))


# [1.0.0-beta.5](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels%401.0.0-beta.4...sqip-plugin-pixels%401.0.0-beta.5) (2026-12-25)

### Bug Fixes

* **pixels:** no lines between pixels when scaled ([188c9fe](https://github.com/axe312ger/sqip/commit/188c9fe4a8e13de9e27e868e5a9217c592ef0cc8))

### Features

* **pixels:** v2 with merged rects, cellRatio, merge option and validation ([1c1c613](https://github.com/axe312ger/sqip/commit/1c1c6131979e1a71690b0f2d7153998e6a741231))


# [1.0.0-beta.4](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels%401.0.0-beta.3...sqip-plugin-pixels%401.0.0-beta.4) (2026-12-24)

**Note:** Version bump only for package sqip-plugin-pixels





# [1.0.0-beta.3](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels%401.0.0-beta.2...sqip-plugin-pixels%401.0.0-beta.3) (2026-12-23)

* chore!: require Node.js 22.22, update semver and mime ([977e715](https://github.com/axe312ger/sqip/commit/977e715d2d28f67a6aed8e149b770f9cfe975fc2))

### Bug Fixes

* **image-input:** fall back to detected background for missing palette keys ([010b241](https://github.com/axe312ger/sqip/commit/010b24188ab97dc837d534a9a0fee9407925a035))
* **plugins:** report image/svg+xml as the MIME type of SVG results ([9132a0b](https://github.com/axe312ger/sqip/commit/9132a0b9f15614a920fbee022f53fcda998bbd03))
* ship TypeScript declarations of blurhash, pixels and potrace plugins ([b38468e](https://github.com/axe312ger/sqip/commit/b38468e8bd5d024518a9dabdf4a5debb95f2ec9b))

### BREAKING CHANGES

* Node.js >= 22.22 is required.


# [1.0.0-beta.2](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.53...sqip-plugin-pixels@1.0.0-beta.2) (2026-03-03)

### Bug Fixes

- typos, broken links, toHex bug, and test cleanup ([8085204](https://github.com/axe312ger/sqip/commit/8085204e155132d6747b4227edea0379728d8c06))
- typos, hyphenation, and parseableOutput test assertion ([af9eafc](https://github.com/axe312ger/sqip/commit/af9eafc7587ac5b7a005af0850eb6b6375ae5225))

# [1.0.0-alpha.53](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.52...sqip-plugin-pixels@1.0.0-alpha.53) (2024-03-28)

### Features

- sqip now can naively detect the image background color and the pixels plugin supports setting background color which will be handled as transparent pixels ([f4b7748](https://github.com/axe312ger/sqip/commit/f4b774859591390be3e80c6f3f8b0ec062af4716))
- the outer pixels now overlap the viewport to allow css blur without ugly borders ([6295d54](https://github.com/axe312ger/sqip/commit/6295d54731af88903c4fc92640df1e8791bed784))

# [1.0.0-alpha.52](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.51...sqip-plugin-pixels@1.0.0-alpha.52) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-alpha.51](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.50...sqip-plugin-pixels@1.0.0-alpha.51) (2024-03-22)

### Bug Fixes

- avoid multiple instances of svgdom/svg.js ([71108f3](https://github.com/axe312ger/sqip/commit/71108f34bdb344085fd0339599ef29eab3faf2a8))

# [1.0.0-alpha.50](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.49...sqip-plugin-pixels@1.0.0-alpha.50) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-alpha.49](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.48...sqip-plugin-pixels@1.0.0-alpha.49) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-alpha.48](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.47...sqip-plugin-pixels@1.0.0-alpha.48) (2024-03-22)

### Bug Fixes

- ensure svgdom is imported dynamically to support old node versions ([89b7e2a](https://github.com/axe312ger/sqip/commit/89b7e2acc110c943e79b219df3c080adf6780521))

# [1.0.0-alpha.47](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.46...sqip-plugin-pixels@1.0.0-alpha.47) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-alpha.46](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.45...sqip-plugin-pixels@1.0.0-alpha.46) (2024-03-22)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-alpha.45](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.44...sqip-plugin-pixels@1.0.0-alpha.45) (2024-03-21)

### Bug Fixes

- calculate pixel size on longest axis, simplifying whole pixel placement logic ([e00e959](https://github.com/axe312ger/sqip/commit/e00e9592d74e6bf29a2995a9a68ceefcb634fb7c))
- only use RGBA when necessary ([a63dd44](https://github.com/axe312ger/sqip/commit/a63dd449451ddf39680ce484773bd24dfa4ea473))
- pixels now properly scale and avoid gaps on view port border ([2dba75b](https://github.com/axe312ger/sqip/commit/2dba75b67d176bd97c6d8a4b28cbd5ed487a256c))
- properly calc pixel size for longest axis ([09d113d](https://github.com/axe312ger/sqip/commit/09d113db90bd3c43aa931b1fac9de0086f901e62))

### Features

- pixels plugin now supports transparency ([cdc4fd9](https://github.com/axe312ger/sqip/commit/cdc4fd9e71f7e57825369937359e8b38f8d0bb8f))

# [1.0.0-alpha.44](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.43...sqip-plugin-pixels@1.0.0-alpha.44) (2024-03-02)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-alpha.43](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.42...sqip-plugin-pixels@1.0.0-alpha.43) (2024-02-24)

### Features

- add triangle plugin and include filename and mime type into metadata ([f8838de](https://github.com/axe312ger/sqip/commit/f8838dead30932e59bc5f00cb2e2e9e20bf70a40))

# [1.0.0-alpha.42](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.41...sqip-plugin-pixels@1.0.0-alpha.42) (2024-01-25)

### Bug Fixes

- **deps:** update dependency sharp to v0.32.0 ([a039471](https://github.com/axe312ger/sqip/commit/a039471f2268ae2acf044a1894d9144595b55253))

# [1.0.0-alpha.41](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.40...sqip-plugin-pixels@1.0.0-alpha.41) (2023-04-06)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-alpha.38](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.37...sqip-plugin-pixels@1.0.0-alpha.38) (2022-05-09)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-alpha.37](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.36...sqip-plugin-pixels@1.0.0-alpha.37) (2022-03-24)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-alpha.36](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.35...sqip-plugin-pixels@1.0.0-alpha.36) (2022-03-11)

### Bug Fixes

- **deps:** update dependency @types/sharp to ^0.30.0 ([2ef8810](https://github.com/axe312ger/sqip/commit/2ef88105871ccb1c64b8947015fbf41794833c17))
- **deps:** update dependency sharp to v0.30.0 ([82ca7f4](https://github.com/axe312ger/sqip/commit/82ca7f476c805b518eddb31a56683062c6efcc4f))

# [1.0.0-alpha.35](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.34...sqip-plugin-pixels@1.0.0-alpha.35) (2022-01-13)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-alpha.34](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.33...sqip-plugin-pixels@1.0.0-alpha.34) (2021-11-01)

### Bug Fixes

- **deps:** update dependency sharp to ^0.29.0 ([6db66e0](https://github.com/axe312ger/sqip/commit/6db66e0a1126fd0386895d722047b69beaeaf8c6))

# [1.0.0-alpha.33](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.32...sqip-plugin-pixels@1.0.0-alpha.33) (2021-10-31)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-alpha.32](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.31...sqip-plugin-pixels@1.0.0-alpha.32) (2020-06-21)

### Bug Fixes

- **squip-plugin-pixels:** fix colormapping since sharp converts to srgb ([e802c5d](https://github.com/axe312ger/sqip/commit/e802c5d5f233e4f2bdb1100c097a4b7d57f6edca))

# [1.0.0-alpha.31](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.30...sqip-plugin-pixels@1.0.0-alpha.31) (2019-12-26)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-alpha.30](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.29...sqip-plugin-pixels@1.0.0-alpha.30) (2019-12-23)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-alpha.29](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.28...sqip-plugin-pixels@1.0.0-alpha.29) (2019-12-23)

### Features

- **pixels:** allow configuration and add minimal readme ([b880161](https://github.com/axe312ger/sqip/commit/b880161faa0a53601cd98bc81c899542070587aa))

# [1.0.0-alpha.28](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.27...sqip-plugin-pixels@1.0.0-alpha.28) (2019-11-16)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-alpha.27](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.26...sqip-plugin-pixels@1.0.0-alpha.27) (2019-08-13)

**Note:** Version bump only for package sqip-plugin-pixels

# [1.0.0-alpha.26](https://github.com/axe312ger/sqip/compare/sqip-plugin-pixels@1.0.0-alpha.25...sqip-plugin-pixels@1.0.0-alpha.26) (2019-06-17)

**Note:** Version bump only for package sqip-plugin-pixels
