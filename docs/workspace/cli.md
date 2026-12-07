---
title: CLI
summary: The guide to tep, the Elegant Passwords command line, one page per command.
---

# CLI

## What CLI answers

CLI answers "how do I make passwords from a terminal, and what does each command and flag do?" for anyone who runs
`tep`, the command line that ships with Elegant Passwords. It covers installing and removing it, every command with
its flags and defaults, the config file the wizard writes, and the exit codes a script can test. It describes the
command line as it is today, from its own help text; the browser app is in Platform, and the library the app and the
command line share is a feature in Features.

## How to read CLI

The sidebar lists the pages in reading order: an overview first, then one page per command. Use `⌘K` to jump to a
command or a flag. The reviewed date in the header is the last time the pages were checked against `tep help`, so a
recent date means the flags described here are the ones the command accepts. The pages come from `docs/cli/` and the
date is `areas.cli.reviewedAt` in the workspace config; the area is the kit's Platform module under another slug, so a
page missing its title, order or summary stops the workspace from loading until it is fixed.

## Why there is no API

Elegant Passwords has no HTTP API, so the header leaves the API area out and shows CLI in its place. The config keeps
`areas.api` as a placeholder, which the kit requires; when an HTTP API with an OpenAPI document arrives, `assess-api`
fills it and the area returns to the header beside CLI.
