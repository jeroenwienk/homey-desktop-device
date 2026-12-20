# Desktop Device

The [Homey app](apps/homey) and [desktop companion](apps/desktop) share a development checkout. Each app keeps its own dependencies, version and build output. This branch is a build preview of the existing apps. It still uses legacy dependencies and permissions, including Electron 22. Keep the resulting packages out of the public update feed.

## From a fresh clone

Use the Node.js version in `.nvmrc` and its bundled npm. With nvm, run `nvm install` in this directory. Then run the following in the repository root.

```sh
npm run setup
npm run check
```

Setup installs the pinned Homey CLI at the root and runs a clean install in each app. The checks run offline from Homey and require no signing credentials. Electron packaging can download platform binaries. These commands do not start either app, access a Homey or publish anything.

| Command | Use it for |
|---|---|
| `npm test` | Fast Homey tests with simulated sockets |
| `npm run check:homey` | Tests, publish-level validation, build and inspection of the resulting app |
| `npm run package:desktop` | Package the Electron application for this machine under `apps/desktop/out` |
| `npm run make:desktop` | Make native installers under `apps/desktop/out/make` |

On Ubuntu, the DEB and RPM makers need `fakeroot` and `rpm`. For a DEB alone, use `npm run make:desktop -- --targets=@electron-forge/maker-deb` with `fakeroot` and `dpkg`.

On macOS, install the Xcode command line tools and Python 3 before setup. The desktop pins a modern `node-gyp` for the DMG maker’s native dependencies. The older copy bundled through Electron Forge needs Python’s removed `distutils` module. If npm silently skips the DMG maker, rerun `npm --prefix apps/desktop ci --foreground-scripts` to see the compiler output.

The [Homey workflow](.github/workflows/homey.yml) and [desktop workflow](.github/workflows/desktop.yml) run on relevant pull requests, pushes to master and manual dispatch. Desktop jobs build independently on Windows, Linux and both Mac architectures. Preview artifacts expire after seven days. A green build establishes packaging only. Paired devices, saved Flows, OS integration and upgrades still need runtime checks.

## Why separate installs?

Homey CLI 4.6.5 collects production dependencies relative to the app. In the initial npm workspace trial, validation passed but the full build tried to copy the workspace into itself. Keep the Homey CLI working directory inside `apps/homey`. Run validation before building because validation alone does not populate the production dependency tree.

## Release identities

Homey uses `.homeycompose/app.json` and `.homeychangelog.json` inside its directory. Its legacy npm package version differs from the Store version. The desktop uses its own `package.json`. Desktop 1.0.7 reads the repository’s [latest release](https://github.com/jeroenwienk/homey-desktop-device/releases/latest) and expects a tag like `v1.0.7`. Reserve that feed for complete stable desktop releases. Use separate `homey-vX.Y.Z` tags for Homey without publishing a GitHub Release.
