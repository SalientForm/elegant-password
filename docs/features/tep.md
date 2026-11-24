---
title: tep, the command line
status: live
summary: Makes and scores the same passwords as the web app in a terminal, from flags, a config file or a few questions.
sources: ['src/cli/{args.ts,bin.ts,clipboard.ts,clipboardTools.ts,config.ts,configCommand.ts,configModel.ts,configText.ts,constraints.ts,errors.ts,fields.ts,flagList.ts,flags.ts,generate.ts,help.ts,io.ts,main.ts,messages.ts,output.ts,prompter.ts,report.ts,resolve.ts,sources.ts,tepLink.ts,uninstall.ts,wizard.ts,wrap.ts}', 'src/lib/{appModes.ts,budget.ts,checks.ts,choices.ts,common.ts,commonPasswords.ts,consistency.ts,difficulty.ts,ease.ts,engine.ts,explain.ts,fluff.ts,fromSentence.ts,generate.ts,grammar.ts,keyboard.ts,lengthModel.ts,mappingSettings.ts,modeProfiles.ts,pipeline.ts,random.ts,readings.ts,requirements.ts,ruleText.ts,score.ts,sitePresets.ts,sort.ts,strength.ts,text.ts,twists.ts,validation.ts,words.ts}', 'src/lib/config/{check.ts,fields.ts,model.ts,names.ts,text.ts,version.ts,yaml.ts}', 'scripts/linkCli.mjs', tsdown.config.ts]
roadmap: [EP-M1.3]
---

Reached from a terminal: `pnpm link:cli` builds `dist-cli/tep.mjs` and links it onto the PATH as `tep`.

## What it does

`tep g` generates passwords from the defaults, a config file (`./tep.yml` or `-c`) and flags, through the same core
calls as the web app; `tep config` asks the typing mode, the site's rules and the options, and writes the config;
`tep uninstall` removes the links. Settings that contradict each other make no passwords, and every message names
where each value came from.

## Edges

Linux, macOS and WSL. A sentence is read from stdin or a hidden prompt, never an argument. Not published on npm.
