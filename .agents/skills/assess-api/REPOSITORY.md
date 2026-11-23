# assess-api in Elegant Passwords

The first run's proposal (2026-11-23):

```text
api proposals — no OpenAPI 3 JSON document: keep the placeholder

judged: areas.api.placeholder — say where an OpenAPI document was looked for (tracked *.json with "openapi": "3…")
```

## What was judged

The API area stays a placeholder. Elegant Passwords has no HTTP API: the web app runs entirely in the browser and its
Content-Security-Policy refuses every connection (`connect-src 'none'`, `build/csp.ts`), `tep` runs locally, and no
tracked `*.json` is an OpenAPI 3 document. The placeholder's reason in `wayfinder/src/workspace.config.mts` says so.
The area is filled only if the product gains an API that emits an OpenAPI 3 JSON document.
