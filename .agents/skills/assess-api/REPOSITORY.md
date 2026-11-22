# assess-api in Elegant Passwords

The first run's proposal (`node .agents/skills/assess-api/scripts/propose.mjs`, 2026-11-22):

```text
api proposals — no OpenAPI 3 JSON document: keep the placeholder

judged: areas.api.placeholder — say where an OpenAPI document was looked for (tracked *.json with "openapi": "3…")
```

## Judged

- **The API area is a placeholder.** Elegant Passwords has no server: the web app runs in the browser and its
  Content-Security-Policy (`build/csp.ts`) allows no network request, `tep` runs locally, and the planned core package
  (EP-M1.1) is a library, not an API. The placeholder's reason says where a document was looked for.
