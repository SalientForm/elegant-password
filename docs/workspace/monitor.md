---
title: Monitor
summary: The environment you are looking at, and what build is running there.
---

# Monitor

## What Monitor answers

Monitor answers "which environment am I looking at, and what is running there?" It lists the product's environments
and shows what the selected one reports about its running build. Elegant Passwords has one deployed environment, the
web app on GitHub Pages, and no API: it runs entirely in the browser. Its build information would be a small file the
deploy writes beside the app (`build-info.json`), which it does not write yet, so the Build section is a placeholder
that says why, and shows the same sample for every environment: treat it as a preview of the layout, not as a fact
about the deployment.

## How to read Monitor

The Environments section lists the environments as chips; choose one to make it the subject of the page. You can
add, edit and remove environments, and the list is kept in your browser, so your changes are yours alone and survive
a reload. Reset to defaults restores the built-in list. The Build section shows what the selected environment
reports about its running build. No skill owns this area, and nothing checks it, because the list is yours to edit.
The built-in list and the build-info file it reads, with whether that file is still a placeholder, are set in the
workspace config (`areas.monitor`); a malformed environment or endpoint there stops the workspace from loading until
it is fixed.
