# Documentation

All project guides live in this wiki/ directory alongside the src/ and build/ directories in the repository.

| Guide                             | What it covers                                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------------ |
| [Configuration](configuration.md) | Module metadata, local Foundry configuration, build settings, and project conventions      |
| [Development](development.md)     | Source and output layout, development builds, linking, the local launcher, and compendiums |
| [Module API](api.md)              | Public methods, readiness, remote calls, and examples for macros and integrations          |
| [Runtime](runtime.md)             | Lifecycle, settings, public API, optional wrappers, and Foundry smoke tests                |
| [Releasing](releasing.md)         | Changelog preparation, exact-tag artifacts, release descriptions, and installation         |
| [Upstream](upstream.md)           | Checking for changes in the template used to create your module                            |

Start with the [project README](../README.md) for setup and the command overview. The [build tools reference](../build/README.md) documents the npm commands for development and release packaging.

See [verification](verification.md) for automated release checks and Foundry runtime validation requirements.

The documentation directory is copied into built modules. Developer utilities remain repository tools and are excluded from the installed package.
