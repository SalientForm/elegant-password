---
title: Monitor
summary: The environment you are looking at, and what build is running there.
---

# Monitor

## What Monitor answers

Monitor answers "which environment am I looking at, and what is running there?" Elegant Passwords has two: the app
deployed on GitHub Pages, and the local dev server. The product has no API, so what Monitor asks each environment
about its running build is a file, `build-info.json`, that the app's build is to write beside the app. Until the build
writes it, the Build section is a placeholder that says why, and every environment shows the same sample: treat it then
as a preview of the layout, not as a fact about any deployment.

## How to read Monitor

The Environments section lists the environments as chips; choose one to make it the subject of the page. You can
add, edit and remove environments, and the list is kept in your browser, so your changes are yours alone and survive
a reload. Reset to defaults restores the built-in list. The Build section shows what the selected environment
reports about its running build. No skill owns this area, and nothing checks it, because the list is yours to edit.
The built-in list and the build-info file it asks for, with whether that is still a placeholder, are set in the
workspace config (`areas.monitor`); a malformed environment there stops the workspace from loading until it is fixed.
