---
title: My list
status: live
summary: The passwords the reader keeps, each with its hint, on the Passwords page's testing column.
platformDoc: docs/platform/10-passwords.md#testing
sources: [src/components/SelectedList.tsx, src/components/ListEntry.tsx, src/state/selectedStore.ts, src/state/origin.ts, src/state/storage.ts]
---

Reached from a suggestion's add button on the Passwords page; the list sits in the right-hand column, under the
password tester.

## What it does

A suggestion added to the list keeps its password and its hint, scored again each time it is shown, with zxcvbn's
reading worked out once when it is added. An entry can be removed, made the password under test, or the whole list
cleared. A change another tab makes to the list shows at once.

## Edges

The list is stored only on the app's own origin (a local server, or a host named at build time); on the shared GitHub
Pages origin it lives in memory for the visit, and the list says so.
