# Third-party notices

Postie’s original code and documentation use the [MIT license](LICENSE). Dependencies and assets retain their own licenses. The [lockfile](package-lock.json) records the versions installed by `npm ci`.

## Browser distribution

Keep the following files with the browser assets when redistributing a build. `npm run build` creates them in `dist/assets/`.

| File | Contents |
| --- | --- |
| `LICENSE.txt` | Postie’s MIT license and copyright notice |
| `Swagger-Petstore-LICENSE.txt` | [Swagger Petstore](https://github.com/swagger-api/swagger-petstore), Apache License 2.0 |
| `THIRD_PARTY_LICENSES.md` | Vite’s notices for bundled JavaScript, including React, CodeMirror, Lezer, Lucide, and csv-parse |
| `Inter-OFL.txt` | Inter, copyright 2020 The Inter Project Authors, SIL Open Font License 1.1 |
| `JetBrains-Mono-OFL.txt` | JetBrains Mono, copyright 2020 The JetBrains Mono Project Authors, SIL Open Font License 1.1 |
| `IBM-Plex-Sans-OFL.txt` | IBM Plex Sans, IBM, SIL Open Font License 1.1 |
| `Source-Sans-3-OFL.txt` | Source Sans 3, Adobe, SIL Open Font License 1.1 |
| `Fira-Code-OFL.txt` | Fira Code, The Fira Code Project Authors, SIL Open Font License 1.1 |
| `Source-Code-Pro-OFL.txt` | Source Code Pro, Adobe, SIL Open Font License 1.1 |
| `Geist-OFL.txt` | Geist, The Geist Project Authors, SIL Open Font License 1.1 |
| `Roboto-OFL.txt` | Roboto, The Roboto Project Authors, SIL Open Font License 1.1 |
| `Cascadia-Code-OFL.txt` | Cascadia Code, Microsoft Corporation, SIL Open Font License 1.1 |
| `Geist-Mono-OFL.txt` | Geist Mono, The Geist Project Authors, SIL Open Font License 1.1 |
| `IBM-Plex-Mono-OFL.txt` | IBM Plex Mono, IBM, SIL Open Font License 1.1 |
| `Roboto-Mono-OFL.txt` | Roboto Mono, The Roboto Mono Project Authors, SIL Open Font License 1.1 |

The UI and its screenshots use Lucide icons. The [Lucide and Feather notices](docs/licenses/lucide.txt) accompany the screenshots and tour. Fontsource supplies the locally bundled fonts.

The [Petstore sample](demo/petstore.openapi.yaml) adapts the [Swagger Petstore 1.0.27 definition](https://petstore3.swagger.io/api/v3/openapi.yaml) for Postie’s local simulator. It changes the server, description and example parameter values. The [Apache 2.0 license](docs/licenses/swagger-petstore.txt) accompanies the sample.

## Server and CLI

Postie uses the Postman Collection SDK, Postman Runtime, Newman, @postman/tough-cookie, and YAML. The source checkout installs these through npm. If you distribute an installation that includes dependencies, keep the licenses, copyright notices, and applicable NOTICE files from those packages and their dependencies.

The packaged worker includes [Postman Runtime](https://github.com/postmanlabs/postman-runtime) 7.57.0, copyright 2016 Postdot Technologies, Inc. Postie bundles the runtime and changes its instruction queue to use `setImmediate`. The build includes the Apache License 2.0 in `build/runtime-LICENSE.txt`.

Postman, Newman, and Bruno are referenced for compatibility and comparison. Postie is an independent project.
