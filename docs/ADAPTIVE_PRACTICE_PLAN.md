# Adaptive practice plan

Two background algorithms, planned for small verified batches. Neither adds visible UI, and **progress stays hidden**: the learner should only notice that practice "feels right". Troubles come back a little more often, and choice questions are not trivially guessable.

- **A. Adaptive review**: records how each prompt goes, in both typing and choice mode, and quietly brings weak prompts back more often.
- **B. Confusable distractors**: choice options are plausible mistakes (look-alike glyphs, near sounds, the learner's own past errors), not random labels.

Both are pure, seedable modules under `src/lib/` (no React, no DOM, no `localStorage`), so the planned mobile build can reuse them unchanged. Storage sits behind a small interface.

## What existing systems do (and what we take from them)

| System | Idea | Taken? |
| --- | --- | --- |
| Leitner boxes / Pimsleur | fixed growing intervals per box | Partly: short relearning steps inside a session |
| Anki SM-2 / [FSRS](https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm) | memory **stability** S, power forgetting curve `R = (1 + 19/81 · t/S)^−0.5` ([FSRS-4.5 form](https://borretti.me/article/implementing-fsrs-in-100-lines)); review when R drops to the desired retention (0.9) | Yes: the forgetting curve and stability growth. Not the full 21-parameter scheduler: FSRS expects self-rated daily reviews with due dates, while KanaType grades answers objectively in a continuous drill. [`ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs) (MIT) stays an option for a future "daily review" mode. |
| Duolingo [half-life regression](https://research.duolingo.com/papers/settles.acl16.pdf) | `p = 2^(−Δ/h)`; the half-life grows with correct answers and shrinks with wrong ones. It beat Leitner and Pimsleur on Duolingo's logs. | Same idea as FSRS stability. Its trained weights need large logs we don't have, so we use fixed, tested constants. |
| Duolingo [Birdbrain](https://blog.duolingo.com/learning-how-to-help-you-learn-introducing-birdbrain) | predicts P(correct) per exercise and keeps learners in a "not too easy, not too hard" zone | Yes: keep recent accuracy around 80–85% by adjusting how much review is mixed in |
| [Bayesian Knowledge Tracing](https://stanbkt.readthedocs.io/en/latest/guide/overview.html) | P(known) updated with **guess** and **slip** probabilities. A right answer on a 4-option question proves little, because guessing alone gives 25%. | **Yes: this answers "a grid pick is not knowing".** |
| Anki [leeches](https://docs.ankiweb.net/manual/leeches) | a card failed 8 times is flagged as a leech, because repeating it the same way is not working | Yes: change tactic after repeated lapses (contrast drill) instead of just repeating |
| Interleaving research ([Kang & Pashler; Birnbaum et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC4141442/)) | alternating similar categories improves *discrimination* between them | Yes: contrast pairs (め right before or after ぬ) |
| Distractor research ([Mitkov 2009](https://aclanthology.org/W09-0207.pdf), [BEA 2020](https://aclanthology.org/2020.bea-1.10.pdf)) | good distractors are close to the answer in form or meaning but unambiguously wrong | Yes: algorithm B |

## Shared foundations

### Prompt identity

A stable key per prompt, independent of array order and UI language: `hiragana:あ`, `katakana:ア`, `kanji-reading:日`, `kanji-meaning:日`. Meaning progress is shared between English and Portuguese, since it is the same concept.

### Outcome events

`Input` and `ChoiceAnswer` already report `onCorrect` / `onWrong` / `onSkip` to `App`. Extend the payload, not the flow:

| Event | Data |
| --- | --- |
| `wrong` | the answer given (typed text or option label) |
| `hint` / `skip` | — |
| `correct` | format (`type`, `choice-4`, `choice-9`), wrong attempts before it, hint used |

Only the **first attempt** of a question is evidence of knowledge. Retries after a wrong answer are practice, not proof.

## A. Adaptive review

### Recognition is not recall

Picking the right answer out of 4 or 9 is **recognition**. Typing it from memory is **recall**, which is harder, and only recall proves the learner knows the item. So each prompt keeps two BKT-style estimates:

| Estimate | Raised by | Lowered by |
| --- | --- | --- |
| `recognize` | first-try choice success | choice or typing failure |
| `recall` | first-try typed success **only** | typing failure; also capped at `recognize` (if you cannot even pick it, you cannot recall it) |

Bayesian update for a first-try result, with guess `g` and slip `s` per format:

```
correct: P' = P(1−s) / (P(1−s) + (1−P)·g)
wrong:   P' = P·s / (P·s + (1−P)(1−g))
then:    P' = P' + (1−P')·learn      (practice itself teaches a little)
```

| Format | guess `g` | Why |
| --- | --- | --- |
| typed | 0.02 | typos aside, you can't guess romaji |
| 3×3 choice | 0.20 | 1/9 by chance, more once obvious wrong options are eliminated |
| 2×2 choice | 0.40 | 1/4 by chance, more with elimination |

Effects:

- A correct 2×2 pick moves `recognize` only modestly, and **never moves `recall`**.
- A wrong pick is strong evidence in any format, because slip is low.
- A learner who only uses the grid never reaches "known". Their prompts are still told apart from each other through `recognize`, capped at 0.6 of the scheduling weight.

### Forgetting between sessions (FSRS curve)

Each prompt has a stability `S` (days). On load: `R = (1 + 19/81 · days / S)^−0.5`, and the effective `recall = recall × R`.

- `S` grows only on **spaced, typed** first-try successes, by ×(1.5–2.5), more when R was low (FSRS: harder retrievals strengthen memory more).
- `S` shrinks on lapses.
- Choice successes do not grow `S`.

### Picking the next prompt

`need = 1 − max(recall, 0.6 × recognize)`: how likely the learner is to fail it right now.

1. **Exclusions**: the last `min(3, pool − 1)` prompts are never repeated.
2. **Relearning steps**: a first-try failure schedules the prompt again after about 4, then 10, then 25 questions (±2 jitter, counted in questions, not minutes).
3. **Due review, capped**: a due prompt is picked with probability 0.6, never twice in a row, and never for more than 30% of the last 10 questions.
4. **Contrast pairs** (interleaving): when a wrong answer belongs to another prompt (typed "nu" for め, which is ぬ's reading), that partner is asked within a few questions.
5. **Leeches**: after 4+ lapses on a prompt, it is shown as a contrast pair more often and gets the hardest look-alike distractors in choice mode. The trouble is usually *telling two things apart*, so repeating the same prompt alone doesn't help.
6. **Otherwise, weighted random**: `weight = clamp(1 + 3·need², 1, 4)`. A weak prompt is at most 4× as likely as a known one, so sessions still feel random.
7. **Difficulty pacing** (Birdbrain-style): if first-try accuracy over the last 20 questions drops below 70%, the due/review share drops to 15% and easier (higher-`need` but recently seen) prompts fill in. Above 90%, it rises to 35%.

Filters still define the pool: progress only reweights prompts inside it.

#### Aggressive mode (Settings > Practice > Adaptive practice)

An opt-in setting, stored as `kanatype-adaptive`. **Normal** is everything above, unchanged. **Aggressive**
makes the algorithm unmistakable: a miss comes back at once and keeps coming back until it is answered
right on the first try, even if that means seeing the same character straight after a mistake.

- A first-try failure is due again after 0, 0, 1 or 2 questions (`AGGRESSIVE_RETRY_GAPS`), every time it is missed,
  with no leech slowdown. One first-try success ends it: there are no further steps to climb.
- A prompt that is due is taken 80% of the time (`OWED_CHANCE`), ignoring the last-3 exclusion, the
  "never twice in a row" rule and the review cap. The other 20% falls through to the normal draw, so it is a
  strong likelihood and never a rule.
- A look-alike picked by mistake is queued 1 to 2 questions out, not 2 to 4, and taken 70% of the time.
- The weighted draw is `clamp(1 + 6·need², 1, 7)` instead of `clamp(1 + 3·need², 1, 4)`.
- The same prompt can be drawn twice in a row, so the session counts a `serial` and the answer area is keyed by
  it (a new question, not the old one still on screen).

In 1000 simulated runs where one prompt is missed once: normal brings it back as the very next question 0% of the
time and within 3 questions 0%; aggressive 54% and 97%. Both bring it back within 6 questions in the large
majority of runs (87% and 100%).

### Storage

```ts
type PromptStats = {
	recognize: number; recall: number; // 0..1
	stability: number;                 // days (FSRS S)
	lapses: number; seen: number;
	lastSeen: number; lastSeenAt: number; // question counter, epoch ms
	dueAt: number | null; step: number;   // relearning
	confusions: Record<string, number>;   // wrong answer label -> count
};
type Progress = { version: 1; counter: number; prompts: Record<string, PromptStats> };
interface ProgressStore { load(): Progress; save(progress: Progress): void }
```

- **Desktop and web**: `localStorage` (`kanatype-progress-v1`), validated on load, debounced saves.
- **Mobile**: swaps in the Tauri store or SQLite.
- **Size**: about 120 bytes per prompt, under 300 kB even after every N1 kanji has been seen.
- **Reset progress** is the only visible control, behind a confirmation. (In 2.0 it moved to Privacy and your data as *Delete all learning data*, which also clears the optional history.)

## B. Confusable distractors

Each candidate gets a similarity score against the correct prompt. Candidates are split into hard (score ≥ 2.5), medium (≥ 0.9) and random bands, and each band is **sampled** with weight `1 + score`, not taken as a fixed top-k, so hard options appear often but vary.

### Data

| Use | Source | Licence | Status |
| --- | --- | --- | --- |
| Look-alike kana (ぬ/め, ね/れ/わ, シ/ツ, ソ/ン, タ/ク/ヌ, ス/ヌ…) | our own curated `src/data/confusables.json`, cross-checked against [Wiktionary's easily confused kana](https://en.wiktionary.org/wiki/Appendix:Easily_confused_Japanese_kana) and learner guides | ours (MIT) | small, written by hand, tested for symmetry |
| Look-alike kanji | [siikamiika/similar-kanji](https://github.com/siikamiika/similar-kanji): human-curated list, 2,902 lines (e.g. `未/味/末/妹…`, `問/門/間/開…`, `日/白/目/旧…`) | MIT | **bundled** (`data/sources/similar-kanji.txt`, pinned revision + checksum) → `src/data/jlpt/similar.json`; 2,136 of 2,211 curriculum kanji have a look-alike |
| Graded look-alike scores (optional) | [kanji-visual-similarity-yomitan](https://github.com/dariyooo/kanji-visual-similarity-yomitan): scores from a handwriting-recognition network | MIT | optional, if the curated list leaves gaps |
| Validation set (offline only) | [Yencken kanji-confusion](https://lars.yencken.org/datasets/kanji-confusion/): human similarity judgements | CC BY 3.0 | used only to test the choices, not shipped |
| Component overlap (optional) | [EDRDG KRADFILE](https://edrdg.org/krad/kradinf.html): every visible part of each kanji | CC BY-SA 4.0 (same licence as the KANJIDIC2 data already used) | not needed if similar-kanji covers the curriculum |
| Stroke count, radical | KANJIDIC2, already bundled | CC BY-SA 4.0 | tie-breaker |

Like the existing data, new sources are pinned by checksum in `data/sources/`, imported by `scripts/generate-jlpt.ts`, and credited in `docs/DATA_SOURCES.md` and the in-app source panel.

### Signals and score

| Answer format | Signals |
| --- | --- |
| Kana (romaji) | look-alike glyph; near sound: same consonant row (ka/ki), same vowel (ka/sa), voicing pair (ka/ga, ha/ba/pa), yōon vs base (kyo/ki) |
| Kanji meanings | **the look-alike kanji's own gloss** (末 "end" offered against 未 "not yet": the learner must read the glyph carefully), same gloss shape ("to …" verbs with verbs, numbers with numbers, similar length), same JLPT level |
| Any | **personal confusions**: what this learner typed or picked wrongly before |

```
score = 4·personal + 3·lookalike + 2·sound + 1·shape + 0.5·sameLevel + noise
```

### Difficulty follows A

- Weak or new prompts (`need > 0.6`): at most 1 hard distractor, the rest medium. Learn first; don't ambush.
- Leeches and well-known prompts: mostly hard distractors.
- Mix as implemented (`MIX` in `src/lib/practice/choices.ts`), hard/medium, rest random:
  - 2×2: easy 1/1, normal 1/2, hard 2/1.
  - 3×3: easy 2/3, normal 3/3, hard 4/3.

### Invariants kept from the current `buildChoices`

Exactly one correct option; no distractor the prompt would also accept (`isCorrectAnswer`, e.g. じ/ぢ); unique labels; small kana only alongside small kana; a random position for the correct answer; fallback tiers so a 3×3 grid always fills.

## Batches (each independently tested)

Status: all five implemented, released in 1.4.0.

1. **Outcome plumbing + progress store**: keys, event payloads, recognition/recall BKT updates, FSRS decay, persistence and validation. No behaviour change. Tests: a 2×2-only learner never exceeds `recall = 0`; a typed success raises `recall`; corrupt storage; decay.
2. **Adaptive picker**: replaces the body of `pickNext` behind the same call sites. Tests with a seeded simulated learner:
   - prompts the learner misses return ≥2× more often than baseline;
   - nothing repeats within 3 questions;
   - review share stays ≤ 35%;
   - perfect play converges to near-uniform;
   - the pacing loop holds accuracy in band.
3. **Kana distractors**: curated look-alikes + computed near sounds. Tests: ぬ offers め in most seeds; variety across seeds; all invariants hold.
4. **Kanji distractors**: import similar-kanji (MIT) through the generator, glosses of look-alikes, gloss shape, personal confusions, difficulty linked to A. Data-sources entry and in-app credit.
5. **Reset progress** in the header menu, with an inline confirmation. Release notes go on the GitHub release when it is cut.

Implementation notes:
- Prompts in relearning skip the weighted draw; their step schedule brings them back within the review cap (10–25% of recent questions by accuracy). Leeches (4+ lapses) restart at the second relearning step.
- Simulated learner (900 questions, 4 prompts always missed): each missed prompt about 41–45 times against about 7 for the rest; reviews 149/900; missed prompts stay under a quarter of all questions.
