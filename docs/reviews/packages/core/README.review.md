---
path: packages/core/README.md
kind: documentation
lastModified: 2026-12-17
verdict: current
---

## Stale content

None found. Written on 2026-12-08 with the package's build (EP-M1.1, P5): installing from the tarball or a `file:` path,
the configuration, and the API as `src/lib/index.ts` exports and document it. On 2026-12-17 (EP-M2.1) "The catalogue" was
completed: `loadCatalog`, `useCatalog`, `CatalogError` and the catalogue's types, the messages the package carries,
and the constants as the bundled catalogue; the same day the catalogue's domains were added (`loadCatalog`'s
second argument, `loadDomains`, `CatalogDomains`, `DomainName`). Every name it cites is exported by the index.

## Recommendation

Keep it: it is the package's own README, shipped in its tarball, and the API for callers. Update it with any change to
a name `src/lib/index.ts` exports, to the configuration format, or to how the package is installed.
