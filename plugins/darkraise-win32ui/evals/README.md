# Eval suite

Four cases, each targeting a rule the skill exists to enforce.

| Case | Rule under test |
| --- | --- |
| `token-resolved-colors` | Every visual resolves from `Tokens.*`; no literals |
| `overlay-hover-step` | `Surface3`, not `Surface2`, on a `SurfaceOverlay` host |
| `current-item-marker` | The standard marker, two signals, never a travelling rail |
| `layout-primitives` | Layout primitives, not manual coordinates |

## Status: written, not run yet

Each case is a folder with a `prompt.md` and a `graders/criteria.md`. The grader files
hold prose alone; add frontmatter where `claude plugin eval` asks for it.

## Running it

Each run calls a paid model.

```bash
cd plugins/darkraise-win32ui
claude plugin eval --ablation with-without --runs 1 --max-cost-usd 5
```

`--ablation with-without` is the point: it runs a no-plugin baseline arm and
reports the score delta, the only direct measure of whether the skill changed
behaviour. **A case with a zero delta is not measuring the skill** — rewrite its
prompt so the un-skilled baseline actually fails it.
