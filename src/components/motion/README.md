# Motion

How the app animates, and the rules a new animation follows. The library is [Motion](https://motion.dev)
(`motion` on npm). Its code loads after the first screen: `MotionProvider` wraps the app in `LazyMotion`
and fetches `features.ts` (animation, gestures, drag, layout) in a chunk of its own, so components use the
small `m` components (`import * as m from "motion/react-m"`), never `motion.*` (`strict` makes that an error).

## The three levels

The learner chooses in Settings > General > Motion (`kanatype-motion`, see `src/lib/core/preferences.ts`).
Nothing stored means the system's setting: Reduced when the system asks for less motion, Full otherwise.

| Level | What plays |
| --- | --- |
| **No motion** | Nothing. Every change is instant; smooth scrolling is off. |
| **Reduced motion** | Only `main` animations, and only fades (no travel, no scale; a shake of 3 px for a wrong answer and the typing caret are the exceptions): windows opening and closing, the menu opening, messages, the page's content when a route opens, the practice character, right and wrong answers, the typing caret. |
| **Full motion** | Everything: `main` and `extra`. Hover lifts, presses, scroll-in, the scroll bar, counting figures, drawn chart lines, list moves, sliding selections, icon swaps, springs. |

`MotionProvider` writes the level on `<html data-motion>` (before the first paint, from `main.tsx`) and
provides it through context. In `App.css`, `[data-motion="none"]` and `[data-motion="reduced"]` switch off
every CSS transition and animation, because those are hover and decoration; Motion-driven main animations
are not CSS and keep playing at Reduced.

## Tiers

- `main`: what the person is looking at or has just asked for. Plays at Reduced and Full.
- `extra`: decoration around it. Plays only at Full.

`allows(level, tier)` in `src/lib/motion/level.ts` is the one rule. Components ask `useAllowed("main" | "extra")`
or take a `tier` prop, and **render the plain element when the answer is no**. Nothing may wait for an
animation that will not play (a window that has to finish an exit before it closes, say): with no motion,
`Dialog` calls `onClose` at once.

## Building blocks

| Piece | Use it for |
| --- | --- |
| `Reveal` | An element that comes in when shown (`kind`, `delay`, `tier`), optionally when scrolled into view (`inView`), lifting on hover (`lift`), sliding when its layout changes (`layout`) and fading out when removed (`leaves`, inside a `Presence`). |
| `Presence`, `Leaving` | Things added and removed while the page is open (messages, banners). |
| `Stagger`, `StaggerItem` | A list whose items come in one after another (Full). |
| `PageMain` | The `<main>` of a page: the page transition. |
| `Verdict`, `VerdictButton` | Shake for a wrong answer, pop for a right one (main). |
| `CardSwap`, `AnswerSwap` | The Presentation page's card (Full): the next or previous card slides in from its side while the old one slips out (no ghosts while scrubbing the slider or holding a key), and showing or hiding the answer swaps with a short fade and rise. |
| `AnimatedDetails` | A `<details>` that opens and closes by height (Full); the reference page's data sources use it. |
| `useThemeChange` | Light/dark/system switch: at Full the new theme spreads from the pressed button (View Transitions, `lib/motion/themeChange.ts`), or cross-fades where the web view has none; otherwise instant. |
| `Dropdown`, `Collapse`, `IconSwap`, `SwitchThumb`, `Headline`, `CountUp`, `DrawnLine` | The specific pieces their names say. |

Pure parts (the starting states, durations, keyframes) are in `src/lib/motion/presets.ts` and tested there;
`motion.test.tsx` renders each piece at each level and checks its first markup.

## Adding an animation

1. Decide the tier. Is it what the person is looking at (`main`), or around it (`extra`)?
2. Use a building block, or write a component that returns the plain element when `useAllowed(tier)` is false.
3. Prefer transforms and opacity. Use the shared durations in `presets.ts` so the app feels like one thing.
4. Add a test: the plain case at No motion, and the starting state at the level where it plays.
5. Look at it in a browser at all three levels. A tab in the background does not run animations; bring it
   to the front first.
