# research-archive-in-a-box

[![CI](https://github.com/schuettc/research-archive-in-a-box/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/schuettc/research-archive-in-a-box/actions/workflows/ci.yml) [![Latest release](https://img.shields.io/github/v/release/schuettc/research-archive-in-a-box)](https://github.com/schuettc/research-archive-in-a-box/releases/latest) [![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)

research-archive-in-a-box is a kit for running a research data archive: a place where a research group publishes its datasets so that other people can find, cite and download them. A field station, for example, can use it to check its plot data on a laptop, submit it to its own archive in its own AWS account, have a curator review it, and publish it at a stable address with a search page, a citation and, if it wants, a DOI (a Digital Object Identifier, a permanent link such as `https://doi.org/10.1234/abcd` that keeps resolving even if the archive moves).

![The search page of an example archive, the Invented Research Cooperative: its introduction, a search box, filters by access, licence and format, and the first of its six published datasets.](docs/images/demo-browse.png)

This 95-second video, with captions and no sound, follows one dataset from a laptop to a published page: an agent checks, fixes and submits it, a curator approves it, and it is published with a citation.

https://github.com/user-attachments/assets/4042458b-b19b-4407-bef0-152918983721

| If you are                         | Start with                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Deciding whether to run an archive | [What a dataset looks like here](#what-a-dataset-looks-like-here), then [Running cost](docs/guide/running-cost.md) |
| Deploying one                      | [Run an archive](#run-an-archive), then [Deploying](docs/guide/deploying.md)                                       |

If you are submitting a dataset to an archive someone else runs, start with [the Claude Code plugin](#use-the-claude-code-plugin), which checks, fixes and submits a package with you; [docs/guide/packages.md](docs/guide/packages.md) explains what a package is and shows each check as a typed command.

## What a dataset looks like here

A dataset travels as a package. A package is a plain folder holding the data files, a manifest called `datapackage.json` that describes them (title, description, contributors, licence, and every column of every table), and `checksums.sha256`, which records a SHA-256 checksum of each file so that a changed or damaged file is noticed. The folder [`examples/sample-package`](examples/sample-package) is one: hourly stream temperatures from three invented sites. The manifest follows the [Frictionless Data Package](https://datapackage.org/) standard, so other tools that read Frictionless packages can read it too. [docs/guide/packages.md](docs/guide/packages.md) explains how to make one from a CSV file.

## Three ways in

A dataset's path, in four pictures:

| 1. Claude Code checks a package and drafts a fix                                                                                                                                                                                           | 2. The archive checks it again before upload                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![A Claude Code session with the cruise plugin: it has checked the plot-survey package, reports one error, a missing title, with a drafted title, and one warning, and asks before changing anything.](docs/images/demo-agent-session.png) | ![The Submit a package page: the dataset, its files matching their checksums, Checks before upload with one warning, and the Upload and submit button.](docs/images/demo-submit-checks.png)                                                 |
| **3. A curator reviews it**                                                                                                                                                                                                                | **4. It is published, with every column described and a citation**                                                                                                                                                                          |
| ![The review queue: tabs for Needs a decision, Being checked, Changes requested, Publishing and Finished, with two submissions waiting for a curator.](docs/images/demo-review-queue.png)                                                  | ![A published dataset's page, signed out: the title, description, files, a citation to copy, each column with its type, unit and description, and the dataset's creators, methods, rights and coverage.](docs/images/demo-dataset-page.png) |

### Use the Claude Code plugin

`cruise` is the kit's package checker: it reads a package folder and tells you what the package is missing before anyone else sees it. The `cruise` plugin lets [Claude Code](https://claude.com/claude-code) run cruise for you and work with an archive, so you ask for each step in your own words.

Nothing is written to a manifest or sent to the archive without your yes. You give it the archive's address first, then a package folder, and ask it to check the package. Claude Code checks it with the archive's own rules, which the archive publishes and the plugin reads once it has the address; before it has one, it checks the kit's `core` rules only. It drafts a fix for what it finds, such as a missing description of a column, shows you each draft, and writes into the manifest only the fixes you say yes to. When you ask it to submit, the plugin shows you a dialog with the archive, the number of files and their total size, and sends the package for review only if you accept. A curator, the person who reviews submissions, can ask what is waiting: Claude Code reads a submission, summarises it and drafts a decision and a note, and the decision is sent only when the curator accepts it in a dialog. It can also search the archive and download the files you name.

The plugin needs [uv](https://docs.astral.sh/uv/). In Claude Code:

```
/plugin marketplace add schuettc/research-archive-in-a-box
/plugin install cruise@research-archive-in-a-box
```

On Claude Code 2.1.275 or later, one line does both:

```
/plugin install cruise --marketplace schuettc/research-archive-in-a-box
```

The plugin's MCP server (a small program Claude Code starts to give it the archive's tools; here `archive-mcp`, in `packages/agent`) runs on your own machine and signs in on the archive's own sign-in page, which it opens in your browser. Its skills, `find-data`, `submit-dataset` and `review-submission`, ask for your archive's address the first time they need it.

### Run an archive

An archive is a deployment of this kit: a web site with a search page, a page per dataset, sign-in, a submission form and a review queue, backed by storage and functions in your AWS account. Each copy you deploy is a stage, such as `prod`, or `dev` for trying changes first; every stage gets its own site and its own data. You describe the archive in one file, `archive.yaml`: its name, the profiles and required fields its packages are checked against, its brand (how the site looks), its stages, and any optional modules (DOIs, a custom domain, email through Amazon SES, semantic search).

To run one you need:

- an AWS account the archive will live in, with the AWS CLI signed in to it;
- a fork of this repository on GitHub, with GitHub Actions turned on, and the GitHub CLI (`gh`) signed in;
- Claude Code, which runs the setup with you, unless you run the same commands by hand, as [docs/guide/deploying.md](docs/guide/deploying.md#doing-it-by-hand) shows;
- on your machine, [uv](https://docs.astral.sh/uv/), Node 24 or later and [just](https://just.systems/).

Running an archive incurs AWS costs in your own account; [docs/guide/running-cost.md](docs/guide/running-cost.md) lists what it pays for.

Clone your fork, open it in Claude Code and ask it to set up the archive. Its `deploy-archive` skill (in `.claude/skills/deploy-archive/`) checks these prerequisites, writes `archive.yaml` with you, connects GitHub Actions to your AWS account, and pushes to `main`. From then on CI (the repository's GitHub Actions workflow) deploys every stage on each push to `main`; you never deploy the archive from your laptop. The skill also makes the first admin, publishes a seed dataset and checks the site answers. [docs/guide/deploying.md](docs/guide/deploying.md) walks through each step, and [docs/guide/archive-yaml.md](docs/guide/archive-yaml.md) lists every setting in `archive.yaml`.

Once it runs, people use it through the web app by role. A reader searches and downloads; a contributor submits packages; a curator reviews submissions in the review queue and publishes them; an admin gives people roles and decides who may see restricted data. Anyone can create an account, unless the archive is set to invitation only, and a new account has no role until an admin gives it one. [docs/guide/using-the-archive.md](docs/guide/using-the-archive.md) describes each role's screens, and [docs/guide/running-cost.md](docs/guide/running-cost.md) explains what costs money while it runs.

### Check a package with cruise

These are the same checks without an agent: for a script, for an automated check such as CI, or for someone who prefers a terminal. `cruise` is a command-line tool that runs on your own machine, with no account and no network. Install it with uv, at a release tag:

```
uv tool install "git+https://github.com/schuettc/research-archive-in-a-box@v0.1.3#subdirectory=packages/tool"
cruise --version
```

Your first command checks one package folder. In a clone of this repository, try it on the sample package:

```
cruise diagnose examples/sample-package
```

It groups what it finds under four headings (the package's structure, then three questions: can I find, cite and reuse it, can I understand each column, can I trust the values), showing only those with something to report. It gives each problem a fix, and ends with a score and a verdict. On the sample package the verdict is `publishable, with 4 warnings`; one of them is that the column `battery_v` has no description. `cruise set` writes a fix into the manifest and rewrites `README.md` and `checksums.sha256` to match. Copy the sample package somewhere first, so the fix doesn't change the repository:

```
mkdir -p /tmp/guide
cp -R examples/sample-package /tmp/guide/sample-package
cruise set /tmp/guide/sample-package description "Logger battery voltage at each reading, in volts." --resource logger --column battery_v
```

`cruise audit <folders>` ranks every package under some folders, worst first, so you can see where to start. [docs/guide/packages.md](docs/guide/packages.md) covers all three commands, with their output.

## Documentation

The guide, for people deploying and using an archive:

- [Packages](docs/guide/packages.md): what a package is, how to make one, and `cruise diagnose`, `audit` and `set`.
- [archive.yaml](docs/guide/archive-yaml.md): every setting, with its type, default and an example.
- [Deploying](docs/guide/deploying.md): setting up an archive with the skill and CI, or with the same commands by hand, updating it from upstream, and tearing a stage down.
- [After installing](docs/guide/after-installing.md): the first steps for an archive installed from a template, with no fork.
- [Using the archive](docs/guide/using-the-archive.md): the web app for readers, contributors, curators and admins.
- [Running cost](docs/guide/running-cost.md): what an archive pays for, and what costs almost nothing when idle.
- [For your archive's users](docs/guide/for-your-users.md): which page to send a reader, a contributor and a curator, and a welcome text for contributors.
- [Troubleshooting](docs/guide/troubleshooting.md): what to do when the setup, the first deploy or a first submission goes wrong.

The optional modules and curating:

- [DOIs](docs/dois.md): giving each published version a DataCite DOI.
- [A custom domain](docs/domain.md): serving a stage on its own name through Route 53.
- [Email through SES](docs/email.md): sending account emails from the stage's own domain.
- [Curating published datasets](docs/curating.md): corrections, withdrawal and restore, embargoes and download counts.
- [Terms](docs/terms.md): the definition of `ancillaryOf`, the one term of its own that the archive's EML metadata export uses.

For people changing the kit: [Architecture](docs/architecture.md), the packages and how a submission becomes a published dataset, and [CONTRIBUTING.md](CONTRIBUTING.md), the repository's layout, setting up a clone, checking a change and opening a pull request.

## License

MIT
