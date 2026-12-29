# The CSS standard

The rules `assess-css` measures a repository against. They apply to any repository with an HTML user interface,
whatever renders it: React, Angular, Vue, Svelte, web components, server-rendered templates or plain HTML. A finding
against a rule is advice. Nothing in the workspace fails because a repository does not follow this standard, and a
repository that has decided otherwise records that decision, which the skill then respects (`SKILL.md`, "Decisions").

Each rule has an id (`CSS-<n>`) that a finding cites, and says what it applies to:

| Applies to | Means |
| --- | --- |
| every UI | any repository with HTML user interface |
| components | the repository's own components' CSS, shared or not |
| a library | a component library other repositories or apps use |
| Tailwind | an app that uses Tailwind |

The examples use `ds` as the prefix. A repository chooses its own (short, and not one a kit it uses already has) and
records it as the register's `Prefix`.

## Sources

### CSS-1 Hand-written CSS and Tailwind only

**Applies to:** every UI.

Styles are hand-written CSS (CSS Modules for components) and, in apps, Tailwind. No Sass, Less or Stylus, and no
CSS-in-JS (styled-components, Emotion, vanilla-extract). Native CSS does what a preprocessor did: nesting, custom
properties, `@layer`, `color-mix()` and `light-dark()`. PostCSS runs only the module transform and the layer wrap
(CSS-10). A repository with Sass converts it before it adopts the rest of this standard; Sass that is plain CSS in a
`.scss` file is renamed.

**Signals:** `*.scss`, `*.sass`, `*.less`, `*.styl` files; `sass`, `less`, `stylus` or a CSS-in-JS package in a
manifest; `styled.`, `css\`` or `sx=` in component code.

## Tokens

### CSS-2 Tokens in three levels, defined in one file

**Applies to:** every UI.

Design values are CSS custom properties in three levels:

```css
/* tokens.css */
:root {
  /* Palette: raw values. Only this file reads them. */
  --ds-palette-blue-600: oklch(0.55 0.2 260);
  --ds-palette-stone-50: oklch(0.985 0.001 106);
  --ds-palette-stone-900: oklch(0.216 0.006 56);

  /* Semantic: what a value is for. Components read only these. */
  --ds-color-action: var(--ds-palette-blue-600);
  --ds-color-surface: light-dark(var(--ds-palette-stone-50), var(--ds-palette-stone-900));
  --ds-space-1: 0.25rem;
  --ds-space-2: 0.5rem;
  --ds-radius-md: 0.375rem;
}
```

- **Palette** (`--ds-palette-<hue>-<step>`): the raw scale. It changes only when the brand does.
- **Semantic** (`--ds-<kind>-<meaning>`): action, surface, text, border, danger, focus ring, the spacing scale, radii,
  type, shadows, durations. A theme or a mode redefines these and nothing else.
- **Component hook** (`--ds-<component>-<property>`, optional): a variable nothing defines, which a component reads
  with a semantic fallback so an app can tune one component (CSS-4).
- **One file** defines every token. Lint reads it as the list of known properties (CSS-21).

**Signals:** colour literals (`#…`, `rgb(`, `hsl(`, `oklch(`) outside the tokens file; custom properties defined in
several files; no custom properties at all.

### CSS-3 Components read semantic tokens only

**Applies to:** components.

Component CSS uses no raw colour, spacing or radius, and never a palette token. Colours come through tokens
(`transparent`, `currentColor` and `color-mix()` over tokens are fine); margin, padding, gap, inset and radius are a
token, `0` or `auto`.

**Signals:** hex, named colours and colour functions in component CSS; `px` or `rem` in spacing and radius
declarations; `--ds-palette-` outside the tokens file.

### CSS-4 Hooks are read with a semantic fallback

**Applies to:** components.

```css
.root { background: var(--ds-button-bg, var(--ds-color-action)); }   /* the component */
.checkout { --ds-button-bg: var(--ds-color-success); }               /* an app tuning it */
```

A hook is always read with a token as its fallback, never a raw value (`var(--ds-space-1, 4px)` hides a raw value).
Add a hook only when an app needs one: each is public API (CSS-15).

## Light, dark and themes

### CSS-5 Dark mode is the `dark` class on `<html>`

**Applies to:** every UI.

No class means light; `class="dark"` on `<html>` means dark. No other switch: no `.light` class, no `data-mode` or
`data-theme="dark"` for the mode, and no `prefers-color-scheme` media query in token or component CSS. Colour tokens
use `light-dark()`, and the class picks the side through `color-scheme`, so there is one set of colour tokens:

```css
:root { color-scheme: light; }
:root.dark { color-scheme: dark; }
```

A non-colour token that differs by mode (a shadow) is overridden under `:root.dark`; keep those rare. `light-dark()`
is Baseline since May 2024; a repository that supports older browsers defines its colour tokens under `:root` and
`:root.dark` instead, and records that decision.

**Signals:** `.light` selectors, `prefers-color-scheme` in CSS, `data-mode`, a dark class on `<body>` or another
element, colour tokens defined twice for the two modes.

### CSS-6 Who sets the class, and no new switches

**Applies to:** every UI.

- **With a theme switch:** a small script sets `dark` before first paint, from the stored choice or the app's default,
  and the switch adds and removes it.
- **Without one:** the page's one mode is written into the HTML (`<html class="dark">`, or no class) and never
  changes. Following the operating system is a mode too: a script file sets `dark` from
  `matchMedia("(prefers-color-scheme: dark)")` before first paint and when it changes.
- **Adopting this standard never adds a switch.** A repository without one keeps the mode it shows today.

**Signals:** the theme code and the HTML entry pages; a switch that toggles something other than `dark` on `<html>`.

### CSS-7 Themes remap semantic tokens

**Applies to:** every UI with more than one theme.

A theme redefines semantic tokens under `:root[data-theme="<name>"]`, and under `:root[data-theme="<name>"].dark` for
its dark side. Never the palette's meaning, never a component.

## Cascade layers

### CSS-8 Every rule in a layer, the order declared first

**Applies to:** every UI.

The entry stylesheet's first line, before any import, names the layers in order:

| App | First line |
| --- | --- |
| With Tailwind | `@layer theme, base, ds, components, utilities;` |
| Without Tailwind | `@layer reset, ds, app;` |

- **Unlayered CSS beats every layer,** whatever its specificity. An app's own rules outside a layer, or Tailwind's
  utilities imported without `layer()`, win over every layered rule. Put them in a layer, then check the pages
  (CSS-22): unlayered rules that win today may lose afterwards.
- **Declare the order, always.** Layers rank in the order they are first named; without the first line a library's
  layer can land after the app's utilities and beat them.
- A library ships its CSS already layered, `ds.tokens` and `ds.components`, so the app's `ds` slot places both.

**Signals:** the entry stylesheets and what they import; rules outside any `@layer`; `@import` of Tailwind or another
stylesheet without `layer(…)`; no layer order statement.

### CSS-9 `!important` is rare and explained

**Applies to:** components (banned); apps (rare, with a reason, CSS-16).

`!important` reverses the layer order, so it undoes CSS-8. Component CSS never uses it.

**Signals:** `!important`, Tailwind's `!` prefix.

## Components

### CSS-10 One component, one CSS Module, stable names where shared

**Applies to:** components.

```
components/Button/
  Button.module.css    root, parts, variants, states
  Button.md            the public API: variants, hooks, parts, slots, examples   (a library)
  Button.html          the fixture the screenshot tests render: every variant and state   (a library)
```

- A component's CSS is one `*.module.css` file, named after the component, unique in the repository.
- Local class names are camelCase (`.closeButton`), so the class map's keys are identifiers.
- **A library used from more than one stack** compiles its modules to stable names, never hashes: `root` becomes
  `ds-<Component>` and any other local `ds-<Component>__<local>`. A stable name works in a React `className`, an
  Angular template and an HTML page alike. The build fails on a duplicate name and wraps the output in its layers:

  ```js
  // build.mjs: postcss and postcss-modules
  import fs from "node:fs/promises";
  import path from "node:path";
  import postcss from "postcss";
  import modules from "postcss-modules";

  const generateScopedName = (local, file) => {
    const name = path.basename(file, ".module.css");
    return local === "root" ? `ds-${name}` : `ds-${name}__${local}`;
  };
  const layer = (name) => ({
    postcssPlugin: "ds-layer",
    OnceExit(root) {
      const wrap = postcss.atRule({ name: "layer", params: name });
      wrap.append(root.nodes);
      root.append(wrap);
    },
  });
  layer.postcss = true;

  const files = (await fs.readdir("src", { recursive: true }))
    .filter((f) => f.endsWith(".module.css"))
    .map((f) => path.join("src", f));
  const seen = new Map();
  for (const f of files) {
    const n = path.basename(f, ".module.css");
    if (seen.has(n)) throw new Error(`Duplicate component name ${n}: ${seen.get(n)} and ${f}`);
    seen.set(n, f);
  }

  await fs.mkdir("dist", { recursive: true });
  const out = [`@layer ds.tokens {\n${await fs.readFile("src/tokens.css", "utf8")}\n}`];
  for (const f of files) {
    let map;
    const r = await postcss([
      modules({ generateScopedName, getJSON: (_, json) => { map = json; } }),
      layer("ds.components"),
    ]).process(await fs.readFile(f, "utf8"), { from: f });
    out.push(r.css);
    await fs.writeFile(`dist/${path.basename(f, ".module.css")}.classes.json`, JSON.stringify(map, null, 2));
  }
  await fs.writeFile("dist/styles.css", "@layer ds.tokens, ds.components;\n" + out.join("\n"));
  ```

  Nesting stays native and `postcss-modules` renames nested classes. A showcase app can run the same names in
  development with Vite's `css.modules.generateScopedName`. TypeScript class types are generated from the build's
  class maps (`export const Button = { root: "ds-Button", icon: "ds-Button__icon" } as const`).

**Signals:** component styles in global stylesheets; several components in one stylesheet; duplicate module names.

### CSS-11 Own classes only, shallow

**Applies to:** components.

A component's CSS selects only its own classes: never another component's classes, bare elements (`svg`, `span`),
or ids. An icon that needs styling gets a part class. Nesting is at most two levels. `composes:` and `:global` are
banned, since both tie one file to another's internals. Compose in markup: a card holding a button renders the
button's root inside the card's, and each keeps its CSS. Two components that look alike but do different jobs share
tokens, not CSS.

**Signals:** type and id selectors in component CSS; `:global`, `:deep()`, `::ng-deep`, `composes:`; selectors that
name another component's classes.

### CSS-12 No outer margin on a component's root

**Applies to:** components.

The parent owns the space between components (`gap`, or its own margins). Parts inside a component may have margins.

**Signals:** `margin` on `.root`, in any variant or state.

### CSS-13 Variants are attributes, states are native or ARIA

**Applies to:** components.

A variant is a `data-<axis>="<value>"` attribute on the root (`data-variant="quiet"`, `data-size="sm"`). A state is
native or ARIA: `:disabled`, `[aria-pressed="true"]`, `[aria-invalid="true"]`, `[aria-expanded="true"]`. Attributes
are the same in every framework and in plain HTML, and ARIA states keep the visual and the accessible state together.

**Signals:** modifier classes (`.is-active`, `.btn--primary`, `.selected`) and conditional class lists for states.

### CSS-14 Framework wrappers hold no CSS

**Applies to:** components.

A React component, Vue or Svelte component or Angular directive sets classes and attributes on the native element and
holds no CSS of its own, so the CSS is written once:

```tsx
// React
export function Button({ variant, icon, children, ...rest }: ButtonProps) {
  return (
    <button {...rest} className={B.root} data-variant={variant}>
      {icon && <span className={B.icon} aria-hidden="true">{icon}</span>}
      {children}
    </button>
  );
}
```

```ts
// Angular: an attribute directive, so the host is the native element
@Directive({
  selector: "button[dsButton], a[dsButton]",
  host: { class: "ds-Button", "[attr.data-variant]": "variant()" },
})
export class DsButton {
  readonly variant = input<"default" | "quiet">("default");
}
```

- **Angular:** the library's stylesheet loads globally (the app's `styles`); component-scoped styles are encapsulated
  and never reach its classes. Prefer attribute directives on native elements: a `<ds-button>` host sits between the
  parent's layout and the real `<button>`, and breaks `gap`, `:focus-visible` and form semantics.
- **React, Vue, Svelte:** the stylesheet is imported once in the app's entry. `className` or `class` passes through
  only for placement (CSS-17).
- **Web components:** render in the light DOM. Custom properties reach a shadow root but class selectors do not.

**Signals:** inline `style=` with design values; component-scoped style blocks restyling a shared component;
element-selector Angular components wrapping a native control.

### CSS-15 The public API is explicit, and removing from it breaks

**Applies to:** a library.

A component's public API is its classes (root and documented parts), its variants, its hooks, its slots and the
semantic tokens it reads. Everything else is private; private custom properties take a leading underscore
(`--_ds-button-pad`). The build writes an API snapshot (per component its classes, `data-*` attributes and values, and
hooks, plus the token list) and CI compares it with the committed copy: an added name is a minor release, a removed or
renamed one a major release with a migration note.

### CSS-16 An exception carries its reason

**Applies to:** components; apps.

A rule that does not fit gets a lint exception with its reason on the line:

```css
/* stylelint-disable-next-line declaration-no-important -- the vendor script sets an inline colour */
color: var(--ds-color-text) !important;
```

Lint fails an exception without a reason (`reportDescriptionlessDisables`). About three exceptions of one kind mean
the system lacks a variant, a hook or a token: add it and remove the exceptions.

## Tailwind

### CSS-17 Tailwind places, it does not restyle

**Applies to:** Tailwind.

Tailwind is for an app's layout and composition. A library neither depends on it nor needs it. Utilities on a shared
component only place it (margin, grid and flex item properties, width limits); a change to its look is a variant or a
hook. Lint cannot tell placement from restyling in a class list, so this one is read.

**Signals:** long utility class lists on shared components; colour, padding or radius utilities on them.

### CSS-18 Tailwind's theme comes from the tokens

**Applies to:** Tailwind.

```css
@layer theme, base, ds, components, utilities;
@import "tailwindcss";
@import "./tokens.css" layer(ds);   /* or the library's styles.css, already layered */

@theme { --*: initial; }            /* drop Tailwind's palette and scales: only the tokens exist */
@theme inline {
  --color-action: var(--ds-color-action);
  --color-surface: var(--ds-color-surface);
  --spacing: var(--ds-space-1);     /* a multiplier: p-2 = calc(var(--ds-space-1) * 2) */
  --radius-md: var(--ds-radius-md);
  --breakpoint-md: 48rem;
  --text-sm: var(--ds-font-size-sm);
}
```

- `--*: initial` removes every scale: colours, breakpoints, font sizes, radii, shadows. Map back each scale the app
  uses. An unmapped class (`md:grid`, `text-lg`, `rounded-md`) produces no CSS and no error, so CSS-19's lint is what
  makes this safe.
- `@theme inline` writes the `var(--ds-…)` into each utility, so a theme or mode change reaches the utilities.

**Signals:** Tailwind's default palette in use (`bg-blue-500`), a theme that adds to the defaults instead of replacing
them, colour values in `@theme`.

### CSS-19 No arbitrary values, no unknown classes

**Applies to:** Tailwind.

Arbitrary values (`p-[17px]`, `bg-[#fff]`) still compile; lint blocks them, and the classes the theme does not define:

```js
// eslint.config.mjs (the rules part): eslint-plugin-better-tailwindcss, with the stack's template parser
// (@typescript-eslint/parser for JSX, @angular-eslint/template-parser for Angular templates)
const tailwindRules = {
  "better-tailwindcss/no-unknown-classes": ["error", { ignore: ["^ds-"] }],
  "better-tailwindcss/no-restricted-classes": ["error", {
    restrict: [{ pattern: String.raw`\[.*\]`, message: "Arbitrary value: use a token, or add one." }],
  }],
};
const settings = { "better-tailwindcss": { entryPoint: "src/styles.css" } }; // the app's Tailwind entry
```

A class-sorting formatter plugin can stay alongside: it sorts and does not lint.

**Signals:** `-[` in class lists; no Tailwind lint in the ESLint config.

## Kits

### CSS-20 Kits already in use are bridged, not replaced

**Applies to:** every UI that uses a component kit with variables of its own.

Where a repository uses a kit with its own variables (shadcn/ui, Spartan helm, Angular Material, a workspace's theme
tokens), the semantic tokens feed the kit's variables in the theme file, and the kit's components stay as the
repository's rules say:

```css
:root {
  --primary: var(--ds-color-action);
  --background: var(--ds-color-canvas);
  --card: var(--ds-color-surface);
  --radius: var(--ds-radius-md);
}
```

A component of the repository's own replaces a kit's only by a decision of the repository.

**Signals:** the kit's variables set to raw values; the kit's components edited to restyle them.

## Checks

### CSS-21 Stylelint holds component CSS to the rules

**Applies to:** components.

Needs `stylelint` and `stylelint-value-no-unknown-custom-properties` (Stylelint 17 with the plugin's 6.x, Stylelint 18
with its 7.x):

```js
// stylelint.config.mjs
// A token: var(--ds-x), or var(--ds-hook, var(--ds-x)) for a component hook. No raw fallbacks.
const name = String.raw`--ds-[a-z0-9-]+`;
const token = String.raw`var\(${name}(?:,\s*var\(${name}\))?\)`;
const tokens = new RegExp(String.raw`^(?:(?:${token}|0|auto)(?:\s+|$))+$`);

export default {
  plugins: ["stylelint-value-no-unknown-custom-properties"],
  reportDescriptionlessDisables: true,
  reportNeedlessDisables: true,
  rules: {},
  overrides: [{
    files: ["**/*.module.css"],
    rules: {
      "color-no-hex": true,
      "color-named": "never",
      "function-disallowed-list": ["rgb", "rgba", "hsl", "hsla", "hwb", "lab", "lch", "oklab", "oklch", "color"],
      "declaration-property-value-allowed-list": {
        "/^(margin|padding|gap|row-gap|column-gap|inset)/": [tokens],
        "/^border.*radius$/": [tokens],
      },
      "declaration-property-value-disallowed-list": { "/.+/": [/--ds-palette-/] },
      "rule-selector-property-disallowed-list": { "/^\\.root(?:[:\\[][^\\s>+~]*)?$/": ["/^margin/"] },
      "csstools/value-no-unknown-custom-properties": [true, { importFrom: ["src/tokens.css"] }],
      "selector-class-pattern": "^[a-z][a-zA-Z0-9]*$",
      "selector-max-id": 0,
      "selector-max-type": 0,
      "selector-max-compound-selectors": 2,
      "selector-pseudo-class-disallowed-list": ["global", "local"],
      "property-disallowed-list": ["composes"],
      "max-nesting-depth": 2,
      "declaration-no-important": true,
    },
  }],
};
```

It reports raw colours (hex, named, `rgb()`, `lab()`, `hwb()`…), raw spacing and radii, raw fallbacks, palette tokens,
a margin on the root in any variant or state, unknown tokens and hooks without a fallback, ids, type selectors, deep
selectors, `:global`, `composes:`, `!important` and an exception with no reason. It allows a part's margin, a hook with
a token fallback, `color-mix()` over tokens, `transparent`, `currentColor`, `0` and `auto`. Border and outline widths,
offsets, font sizes and line heights are left to review until type tokens exist.

Lint runs on new and changed files first, and on everything once every component has been moved:

```bash
git diff --name-only --diff-filter=ACMR origin/main -- '*.module.css' | xargs -r npx stylelint
```

**Signals:** no Stylelint config, or one without these rules.

### CSS-22 Every style change is tested with screenshots

**Applies to:** every UI.

Lint catches broken rules, not a page that looks wrong. A change to any CSS, token, theme, layer order, Tailwind
mapping or upgrade, or a class list in a template ships with screenshot tests of what it affects, in light and dark:

1. **Before changing anything,** what the change affects has screenshots: the components, variants and states, and
   the pages that use them. If not, add them first and take their baselines from the unchanged code.
2. Make the change, and run the screenshot tests. Every difference is intended or a bug.
3. Update baselines only for intended differences, and commit them with the change, so review shows the before and
   after.
4. A change with no screenshot coverage, or with baselines updated unseen, is not done.

How: Playwright `toHaveScreenshot` over each component's fixture page and the pages that use it, every variant and
state, light and dark, one fixed viewport, fonts loaded, animations off. Run them in the pinned Playwright container
image (`mcr.microsoft.com/playwright:v<version>`), locally and in CI, since font rendering differs by OS. Commit the
baselines and review a change to them like code. Until a repository's CI runs the container, a style change is checked
by a before-and-after comparison of the same pages, run on one machine.

**Signals:** `toHaveScreenshot` or another visual test; committed baselines; the CI job that runs them, and its image.
