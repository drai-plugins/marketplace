# Eval suite

Four cases, each targeting a rule the skill exists to enforce.

| Case | Rule under test |
| --- | --- |
| `no-radix-import` | No `@radix-ui` — every primitive is in-house |
| `semantic-tokens` | Semantic tokens, never raw Tailwind colors |
| `form-primitives` | `darkraise-ui/forms` primitives, and the `errors` object shape |
| `subpath-imports` | Subpath entry points, not the barrel |

## Status: written, not run yet

Each case is a folder with a `prompt.md` and a `graders/criteria.md`. The grader files
hold prose alone; add frontmatter where `claude plugin eval` asks for it.

## Running it

Each run calls a paid model.

```bash
cd plugins/darkraise-ui
claude plugin eval --ablation with-without --runs 1 --max-cost-usd 5
```

`--ablation with-without` is the point of the exercise: it runs a no-plugin
baseline arm and reports the score delta, which is the only direct measure of
whether the skill changed behaviour. **A case with a zero delta is not measuring
the skill** — rewrite its prompt so the un-skilled baseline actually fails it.
