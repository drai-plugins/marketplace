# drai-plugins marketplace

**One link for all [drai-plugins](https://github.com/drai-plugins), for Claude Code and Codex. Add it once, then install the plugins you want.**

[![Check](https://github.com/drai-plugins/marketplace/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/drai-plugins/marketplace/actions/workflows/check.yml)
[![License: MIT](https://img.shields.io/github/license/drai-plugins/marketplace)](LICENSE)

## Plugins

| Plugin | What it does | Release |
| --- | --- | --- |
| [dforge](https://github.com/drai-plugins/dforge) | Plans work with you, has the plan reviewed, builds it in short sessions, and reports each thing you asked for as done, not verified or missing. | [![dforge](https://img.shields.io/github/v/release/drai-plugins/dforge?label=)](https://github.com/drai-plugins/dforge/releases) |
| [dagents](https://github.com/drai-plugins/dagents) | Writes a plan of scored tasks, gives each one to an agent on a model that fits its score, and has another agent review the result. | [![dagents](https://img.shields.io/github/v/release/drai-plugins/dagents?label=)](https://github.com/drai-plugins/dagents/releases) |
| [darkraise-ui](plugins/darkraise-ui/README.md) | Teaches coding agents to write React code with the `darkraise-ui` package. | [here](https://github.com/drai-plugins/marketplace/releases) |
| [darkraise-win32ui](plugins/darkraise-win32ui/README.md) | Teaches coding agents to write Windows desktop code with the `Darkraise.Win32UI` package. | [here](https://github.com/drai-plugins/marketplace/releases) |

**dforge or dagents?** They are two ways of doing the same job; turn on one of them per project.
With dforge your main session builds, from a short plan. With dagents each task has its own agent,
a score and a review.

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://github.com/drai-plugins/dforge"><picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/dforge-dark.png">
        <img src="docs/images/dforge-light.png" alt="dforge in Claude Code's terminal: on the left the agent writes a test and code, on the right the cockpit shows a plan with two of four phases built and an auto run.">
      </picture></a>
    </td>
    <td width="50%" valign="top">
      <a href="https://github.com/drai-plugins/dagents"><picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/dagents-dark.png">
        <img src="docs/images/dagents-light.png" alt="dagents in Claude Code's terminal: on the left one agent has built task 3 and another has reviewed it, on the right the cockpit shows three of six tasks done and the agent that builds the fourth.">
      </picture></a>
    </td>
  </tr>
  <tr>
    <td align="center"><sub>dforge, in an auto run</sub></td>
    <td align="center"><sub>dagents, building task 4 of 6</sub></td>
  </tr>
</table>

<sub>The real programs. The project, the account and the answers are made up.</sub>

## Install

The lines name dforge. For another plugin, put its name in place of `dforge`.

### Claude Code

```text
/plugin marketplace add drai-plugins/marketplace
/plugin install dforge@drai-plugins
```

Then start a new session, or run `/reload-plugins`.

### Codex

In a shell:

```text
codex plugin marketplace add https://github.com/drai-plugins/marketplace.git
codex plugin add dforge@drai-plugins
```

Then start a new session.

## Update and remove

An installed plugin keeps its version until you update it.

| | Claude Code, in a shell | Codex, in a shell |
| --- | --- | --- |
| Update dforge or dagents | `claude plugin update dforge@drai-plugins` | `codex plugin add dforge@drai-plugins` |
| Update a UI plugin | `claude plugin update darkraise-ui@drai-plugins` | `codex plugin marketplace upgrade drai-plugins` |
| Remove | `claude plugin uninstall dforge@drai-plugins` | `codex plugin remove dforge@drai-plugins` |

- **To have Claude Code update for you**, open `/plugin`, go to **Marketplaces**, choose
  `drai-plugins` and turn on auto-update.
- **In Codex**, `marketplace upgrade` alone does not bring a new dforge or dagents: it looks for
  changes in this repository, and their releases change nothing here.

## What is in this repository

Two lists of the same four plugins, `.claude-plugin/marketplace.json` for Claude Code and
`.agents/plugins/marketplace.json` for Codex, and the two small UI plugins themselves. dforge and
dagents live in repositories of their own. The lists point to the `stable` branch there, which moves
only when that plugin is released, and your app installs the plugin's own folder, not the tests
around it.

## Support

Report a problem with dforge or dagents in its own repository
([dforge](https://github.com/drai-plugins/dforge/issues),
[dagents](https://github.com/drai-plugins/dagents/issues)), and one with installing or with the UI
plugins [here](https://github.com/drai-plugins/marketplace/issues). Report a security problem
privately, on the **Security** tab of the plugin's repository.

Changes are welcome: [CONTRIBUTING.md](CONTRIBUTING.md) says how.

## License

[MIT](LICENSE) © 2026 Darkraise
