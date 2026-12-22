# Theming study

Status: **draft, not reviewed. Nothing here is built.** Question: can KanaType take user
customisation (corner radius, UI colours), at what cost, and with what limits?

Numbers were counted in `src/app/App.css` and `src/` on the 2.3.2 branch. They are text counts,
good to within a few, not an AST analysis.

## Verdict

**Go, in a narrow form:** a fixed list of accent colours, and possibly three corner steps. No free
colour picker and no custom CSS. The palette is already mostly variables; the accent and the corners
are not real tokens yet, and making them so is the first and only risky step.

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
- Only 2 colour functions in the rules are not behind a token; the other literals are the token
  definitions and shadows, plus `#fff` four times.
- The Android system bars are transparent and the page draws behind them. The native side only picks
  light or dark icons (`SystemBars.tsx`), so an accent needs **no** native change.

## What blocks it

### 1. The accent is not a role

`--red` and `--red-text` are used directly (51 and 25 times). `--primary` (13), `--accent` (1) and
`--destructive` (7) all alias the red. Changing `--primary` recolours very little, and accent and
"delete" are the same colour in the code.

Needed:

| Token | Meaning | Changes with the accent |
|---|---|---|
| `--accent-fill` | fills, borders, scrollbar, the selected state | yes |
| `--accent-text` | accent-coloured text and icons on the page (lighter in dark) | yes |
| `--accent-on-fill` | text on a fill | yes |
| `--destructive` | delete, wrong, errors | **no, stays red** |

This means reading each of the roughly 90 uses and deciding "brand accent" or "danger". It cannot be
done by search and replace. (`--accent` is already a shadcn name with another meaning, hence
`--accent-fill`.)

The logo mark and the app icon stay red: they are the brand, not the theme.

### 2. Corners are not a token

`--radius` is `0rem` and 4 rules read it. There are 14 hard `border-radius` declarations (11 force
`0`, 2 are circles, 1 is `2px`), and 12 `rounded` utility uses in components. Setting `--radius`
alone would round a random subset.

The look also depends on hard offset shadows (14 token uses, 5 literal). They suit square boxes and
look wrong on round ones, so a corner step has to carry its shadow style with it.

### 3. Smaller points

- 14 `color-mix` calls are written against the red; they follow once they name the accent token.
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
  test over the CSS variables, as `darkTheme.test.ts` already does.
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
| 1 | Accent becomes its own tokens; destructive separated | computed styles identical in light and dark | the large one |
| 2 | Corners become tokens, default unchanged | computed styles identical | medium |
| 3 | Presets, preference, Settings rows, en and pt-BR | contrast test, privacy inventory | medium |
| 4 | Screens checked at 360 px, desktop, Android | screenshots per preset | small |

Steps 1 and 3 give accent colours without step 2. **Recommendation:** ship accents first and decide
on corners after seeing them, since corners change the character of the design.

## For the reviewer

Points worth attacking:

1. Is a preset list enough for what users will ask, or is this work for little demand?
2. Is step 1 worth its regression risk if only accents ship?
3. Should corners be dropped outright?
4. Does a non-red accent weaken the product's identity?
5. Is "danger stays red" clear enough next to a red-adjacent accent (orange, pink)?
6. Do the counts above hold? They are text counts.
