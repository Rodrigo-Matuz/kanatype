# Theming study

Status: **built for 2.4.** The owner chose more than this study proposed: any accent, background and
card colour (light and dark apart) and three corner steps, in Settings > Appearance.

How it keeps text readable, instead of limiting the choice to presets:

- A light background or card is kept above a luminance floor and a dark one under a ceiling.
- Accent, muted and error text are moved towards black or white until they reach 4.5:1 on both
  surfaces; an accent fill until it stands out 1.8:1; the text on it is black or white.
- Danger fills stay red; the logo mark in the header follows the accent (the app icon does not). No custom CSS, fonts or layout choices.

`src/lib/appearance/theme.ts` does this and `theme.test.ts` checks it over a grid of picks. The
applied values are cached in `kanatype-appearance-vars` so `public/theme-boot.js` sets them before
the first paint. Corners are the `--corner` token; a test fails on a bordered rule without it.

The study below is kept as it was written, before the choice.

## Verdict

**Go, in a narrow form:** a fixed list of accent colours, and possibly three corner steps. No free
colour picker and no custom CSS.

## The stylesheet today

| | |
|---|---|
| Size | 1,338 lines, 114 KB (about 21 KB gzipped in the build) |
| Rules / `@media` blocks | about 1,000 / 42 |
| `var(--…)` uses | 578 |
| Pixel `font-size` declarations | 209, of 19 distinct sizes |
| Order | by specificity since Biome 2.6 (`noDescendingSpecificity`), not by feature |

The file is large and hard to navigate, but it is not the obstacle to theming.

## What already works

- Surfaces and text are roles (`--background`, `--foreground`, `--card`, `--muted`,
  `--muted-foreground`, `--border`, `--ring`), used 19 to 80 times each.
- The dark theme is one block redefining the same names. A further palette is another block.
- Few colours in the rules are literals: the token definitions, shadows, the scrollbar thumb, `#fff`
  in the Plus banner and `#888` in the select arrow.
- The Android system bars are transparent and the page draws behind them. The native side only picks
  light or dark icons (`SystemBars.tsx`), so an accent needs **no** native change.

## Colour roles (built for 2.4)

Rules use a role, never the red itself; `colorRoles.test.ts` fails on a raw `--red` in a rule.

| Token | Meaning | Changes with the accent |
|---|---|---|
| `--accent-fill` | fills, borders, scrollbar, the selected state | yes |
| `--accent-text` | accent-coloured text and icons on the page (lighter in dark) | yes |
| `--accent-on-fill` | text on a fill | yes |
| `--danger-fill`, `--danger-text`, `--danger-on-fill` | delete, wrong, errors, warnings, misses | **no, stays red** |
| `--brand` | the logo mark and the 404 sun | yes (owner, 2.4) |

`--red` and `--red-text` are the palette behind them. The shadcn names alias the roles (`--primary`
and `--accent` the accent, `--destructive` the danger). A preset therefore overrides three tokens.

Still open before presets ship:

- The scrollbar thumb, the Plus banner and the select arrow use literal colours.
- `--accent` means "brand accent" here, while shadcn components expect a quiet hover surface.
- `--input` is used as a border colour by shadcn utilities in `button.tsx`.
- Roles are not all exposed as Tailwind colours (only `accent-text` and `danger-text`).
- Forced-colours mode shows no selected state at all, with any accent.

## What blocks corners

### Corners are not a token

`--radius` is `0rem` and only the four `@theme inline` radius mappings read it. There are 14 hard `border-radius` declarations (11 force
`0`, 2 are circles, 1 is `2px`), and 12 `rounded` utility uses in components. Setting `--radius`
alone would round a random subset.

The look also depends on hard offset shadows (14 token uses, 5 literal). They suit square boxes and
look wrong on round ones, so a corner step has to carry its shadow style with it.

### 3. Smaller points

- There are 14 `color-mix` calls, 9 of them against the red; those now name a role and follow it.
- Type sizes are not tokens. Out of scope.
- 15 tests read `App.css` as text. Splitting the file means updating them.

## Should the file be split?

Not for theming, and not first. A split helps reading, but the cascade order now matters rule by
rule, so it could only be cut into consecutive blocks in today's order, which would not group by
feature. If it is wanted later: move the token blocks to `tokens.css` (safe, they are first), and
prove the rest with the computed-style comparison in both themes, zero differences.

CSS modules per component would be a rewrite with no user-visible gain.

## Proposal

Two local preferences, each a short validated string, absent meaning today's look, applied as
attributes on `<html>` beside `class="dark"`:

1. **Accent** (`data-accent`): 6 presets, red by default. Each has a light and a dark set of the
   three accent tokens, written in CSS. No colour maths at run time.
2. **Corners** (`data-corners`): square (default), soft (4 px), round (10 px), each with its shadow.

Settings gets one "Appearance" group next to the theme choice.

### Limits

- Presets only. A free picker is reconsidered only if contrast can be enforced automatically.
- Every preset passes WCAG AA in light and dark (4.5:1 text, 3:1 fills and borders), checked by a
  test over the CSS variables. `darkTheme.test.ts` does this today for dark text on surfaces only:
  light, borders, fills and icons need their own cases.
- Correct, wrong and destructive colours never follow the accent. A green accent must not make a
  wrong answer look right, and a red one must not be the only sign of an error.
- Kana and kanji are always `--foreground` on the surface.
- Layout, spacing, fonts and type sizes do not change. No font files.
- Nothing is sent anywhere. No theme download or sharing.
- Motion stays its own setting; a theme adds no animation.
- At most 6 accents x 3 corner steps x light/dark = 36 combinations to check.

## Order of work, and rough size

| Step | What | Proof | Size |
|---|---|---|---|
| 1 | Accent becomes its own tokens; destructive separated (**done**, 2.4) | computed colours identical in light and dark | done |
| 2 | Corners become tokens, default unchanged | computed styles identical | medium |
| 3 | Presets, preference, Settings rows, en and pt-BR | contrast test, privacy inventory | medium |
| 4 | Screens checked at 360 px, desktop, Android | screenshots per preset | small |

Steps 1 and 3 give accent colours without step 2. **Recommendation:** ship accents first and decide
on corners after seeing them, since corners change the character of the design.

## For the reviewer

Points worth attacking:

1. Is a preset list enough for what users will ask, or is this work for little demand?
2. Answered: step 1 is built, as groundwork.
3. Should corners be dropped outright?
4. Does a non-red accent weaken the product's identity?
5. Is "danger stays red" clear enough next to a red-adjacent accent (orange, pink)?
6. Answered: the review confirmed the counts and corrected three statements, fixed above.
