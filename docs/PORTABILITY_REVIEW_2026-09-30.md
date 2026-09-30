# Windows release-verification portability review

## Scope and baseline

This bounded local pass starts from `8aeac3dd994a269198b9286892a9b884ea2061ba`.
Public main matched that commit at the start and final remote-ref check. No open
pull requests were returned. The original `/home/lloyd/sinter` checkout has
concurrent document and campaign UI work; this change uses an isolated clone and
does not include those edits. Applicable home instructions were read; the Sinter
checkout has no `AGENTS.md` or `.agents/skills`. Available local Codex memory had
no Sinter-specific entry.

The current [quality run](https://github.com/neuroforge-io/Sinter/actions/runs/36705944734)
failed both Windows Python 3.10 and 3.13 jobs and skipped the verified-package
job. The Python 3.13 log reported **15 failed, 1,745 passed, 166 skipped**:
ten missing-`os.geteuid` fixture failures, one licence-glob failure, one fixture
digest failure, and three Bash release-plan failures. Linux and macOS core jobs
passed in that upstream run; that is separate evidence from this local change.

## Exact change

- The disposable installer simulation creates its mocked `os.geteuid` even when
  that Unix-only API is absent. It compares the Docker sentinel as native `Path`
  values. A new regression still rejects unqualified installers before any
  package operation when the host API is missing. Production installation guards
  are unchanged.
- The licence test enumerates actual files and requires exactly the three
  original cryptography notices. It compares each file with the upstream bytes
  and retains the existing inventory/digest checks. Case-insensitive Windows
  globbing previously included the `licenses` directory itself.
- A fixture-specific Git attribute keeps the pinned public contract JSON in LF
  form. The fixture and its expected SHA-256 are unchanged.
- The workflow's release plan delegates to a standard-library Python helper.
  Stable-version eligibility, the read-only `gh release view` command, existing
  release exclusion, and appended Actions outputs remain in place. The lookup
  has a 30-second timeout. Tests execute the actual workflow-wired entry point,
  retain the original cases, and add existing-release and prerelease cases.
  A subprocess regression verifies checkout version selection from another
  working directory with no shell or `gh` on PATH.

No test is skipped or weakened to accommodate Windows. No credentials, account
security, billing, application version, release identity, or native installer
qualification scope is changed.

## Reproduction and validation

Controlled Linux reproductions showed the following before/after results:

| Mechanism | Before | After |
| --- | --- | --- |
| Delete the host's `os.geteuid` before installer fixture tests | 10 failed | 11 passed |
| Emulate case-insensitive `LICENSE*` matching | 1 failed: directory plus 3 files | 1 passed: exact files and original bytes |
| Actual `git -c core.autocrlf=true checkout-index` of contract JSON | Pinned digest failed; 3,536 CRLF lines | Pinned digest retained; zero CRLF lines |
| Workflow planning | Current Windows jobs fail launching Bash | Python entry point and source-launch regression pass |

The preserved fixture SHA-256 is
`711feb4f774674d4e4c6ab7dbe77dada7668004d4be0014445256a03a0f5edc4`.
Replay commands and detailed evidence are retained locally in
`test-results/portability-reproduction.md`.

Local validation uses Linux and Python 3.12.3 with the original checkout's
existing virtualenv; its installed dependencies were not changed:

- Affected regression suite: **98 passed**.
- Aggregate suite: **1,930 passed, 5 skipped**. The skips are existing Windows
  `.bat` wrapper checks reserved for their native CI platform. Final receipt:
  `test-results/results.xml`; output: `test-results/pytest-aggregate.log`.
- CI lint gate and full lint on the new helper/workflow test passed.
- Public-boundary check, offline self-audit, source CLI version, zipapp build,
  and `python -I -S dist/sinter.pyz --version` passed.
- Isolated source-distribution and wheel build passed with hatchling 1.32.4.
- Direct planning of the checkout's development version produced
  `tag=v0.5.4rc3.dev0` and `publish=false` without a GitHub lookup.
- Whitespace review passed.

The first aggregate attempt encountered sandbox loopback socket restrictions
(39 failed, 75 errors); its receipt is `test-results/results-sandbox.xml`.
The suite passed after allowing local HTTP fixtures. The first isolated build
could not resolve its build dependency under restricted networking; the build
passed with network access to temporary isolated build environments. Neither
restriction was worked around by changing tests or runtime code.

## Next publication step

With approval, push the reviewed branch/open a pull request and run the full
quality matrix on its exact commit, especially Windows Python 3.10 and 3.13.
Actual Windows/macOS execution, browser/speech/RKC workflow reruns, and native
installer qualification were not performed locally. Qualify future installers
on their own targets before any publication. The completed Linux rc2 publication
and its download path remain outside this pass.
