# Contributing

dforge and dagents have repositories of their own, with their own page like this one
([dforge](https://github.com/drai-plugins/dforge/blob/main/CONTRIBUTING.md),
[dagents](https://github.com/drai-plugins/dagents/blob/main/CONTRIBUTING.md)). Here are the two
lists and the two UI plugins. Fixes and better words are welcome; for a new plugin
[open an issue](https://github.com/drai-plugins/marketplace/issues) first.

1. Branch from `main`. You need Git and Node.js 22 or newer.
2. Make the change, with the page that tells of it.
3. Run `node scripts/check.mjs`, a second. When you changed a list or `scripts/`, run it with
   `--all`, under a minute: Claude Code and Codex then also install every plugin from your
   checkout, each in an empty home. It asks no model and leaves your own settings alone.
4. Open a pull request. Say what changed and why, and what you checked. Commits have the form
   `fix(darkraise-ui): what is different now`, with no AI attribution: the
   check turns red over anything else.

## What has to hold

- **Both lists agree:** the same plugins, in the same order, at the same places.
- **A plugin from another repository is listed at its branch `stable`,** never at `main`: people
  get only what is released. A release there changes nothing here.
- **A plugin that lives here has one version and one description** in both manifests, and the same
  description in the list for Claude Code.
- **The pictures in `docs/images` are copies** from dforge and dagents, so that README.md never waits
  for another repository. Copy them again when the plugins get new ones.
- **Nobody writes a version by hand.** Once a change of a UI plugin is on `main` and the check is
  green, it is released with the next number: a commit `feat` raises the middle one, `!` before the
  colon the first, any other the last.
- **What a script or test starts ends by itself,** and never touches the real home.

What you contribute is under the [MIT License](LICENSE).
