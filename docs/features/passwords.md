---
title: Passwords
status: live
summary: Suggests passwords that read as a sentence and fit a site's rules, with My list and a typing test beside them.
routes: [/]
sources: ['src/{App.tsx,frameGuard.ts,main.tsx,styles.css}', 'src/assets/*', 'src/components/{ApplyBar.tsx,CopyButton.tsx,Difficulty.tsx,ErrorBoundary.tsx,InstantTip.tsx,KeyboardMap.tsx,ListEntry.tsx,NumberField.tsx,PasswordText.tsx,RequirementsForm.tsx,SelectedList.tsx,SentenceMode.tsx,SessionControls.tsx,SiteRules.tsx,SlowNotice.tsx,StrengthPanel.tsx,SuggestionCard.tsx,Tabs.tsx,TwistsPanel.tsx,TypingMode.tsx,TypingTest.tsx,clipboard.ts,columnScroll.ts,icons.tsx,resize.ts,scrollbars.ts,useMediaQuery.ts,useShownProblems.ts,useZxcvbn.ts}', 'src/lib/{budget.ts,checks.ts,choices.ts,common.ts,commonPasswords.ts,difficulty.ts,ease.ts,engine.ts,explain.ts,fluff.ts,fromSentence.ts,generate.ts,grammar.ts,keyboard.ts,lengthModel.ts,mappingSettings.ts,modeProfiles.ts,pipeline.ts,random.ts,readings.ts,requirements.ts,ruleText.ts,score.ts,sitePresets.ts,sort.ts,strength.ts,text.ts,twists.ts,typingTest.ts,validation.ts,words.ts,zxcvbnReading.ts}', 'src/state/{PasswordsProvider.tsx,mappingStore.ts,origin.ts,selectedStore.ts,sessionStore.ts,settingsStore.ts,slow.ts,storage.ts,zxcvbnCheck.ts}']
platformDoc: docs/platform/10-passwords.md
roadmap: [EP-M1.2, EP-M1.3]
---

The app's main page, at its root (`#/`) and the header's "Passwords" link: three columns, Options, Suggestions and
Testing, which shrink to tabs on a narrow screen.

## What it does

The Options column takes the site's rules (presets, pasted rules, each rule by hand), the typing mode and the swaps,
as a draft that Submit changes applies. The Suggestions column lists the passwords made from one sentence, drawn or
the user's own, each with Strength, Raw, Difficulty, Memorability and zxcvbn's reading and a "Why?". The Testing column
times a typed password against the rubric and holds My list, stored only on the app's own origin.

## Edges

Generation runs on the page's thread within the engine's budget; rules that contradict each other are shown, never
generated. The built page carries a Content-Security-Policy with no network, and refuses to run in a frame.
