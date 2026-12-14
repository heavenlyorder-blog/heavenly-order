---
name: API image-renderer dependencies
description: Why the API server must load Resvg and fontkit from their installed package locations.
---

When the API server is bundled with esbuild, keep `@resvg/resvg-js` and `fontkit` external. Resvg includes native package files, and fontkit's `unicode-properties` dependency loads `data.trie` relative to its installed package. Bundling fontkit into `dist` changes that lookup path and prevents the API server from starting.

**Why:** Restarting the API server after bundling fontkit failed because it looked for `dist/data.trie`; externalizing the renderer packages fixed startup.

**How to apply:** If the API server build or renderer dependencies change, keep package-relative native and data assets outside the bundle and verify the managed server starts.
