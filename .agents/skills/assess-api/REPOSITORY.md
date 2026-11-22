# assess-api in Elegant Passwords

The API area is a placeholder. Its reason, as in `areas.api` of `wayfinder/src/workspace.config.mts`: Elegant
Passwords has no API: the web app runs entirely in the browser and tep runs locally, and no tracked `*.json` in this
repository is an OpenAPI 3 document (an `"openapi": "3…"` key).

The first run's proposal (2026-11-22, `node .agents/skills/assess-api/scripts/propose.mjs`) printed no table:

```text
api proposals — no OpenAPI 3 JSON document: keep the placeholder

judged: areas.api.placeholder — say where an OpenAPI document was looked for (tracked *.json with "openapi": "3…")
```

## What was judged

Nothing else: the product makes no network call of its own (README: "Nothing is sent anywhere"), so there is no
consumer to record either. The core package (EP-M1.1) is a library, not an API. Should the product ever serve one, emit
its OpenAPI 3 JSON document and run this skill's first run.

## Verifying

```bash
node .agents/skills/assess-api/scripts/check-api-registry.mjs
```
