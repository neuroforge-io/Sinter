# Sinter and ERAIS Free

The workbench, local search, task menu, source-only reports and evidence
review run without a model. The optional client uses the public
[NeuroForge catalogue](https://neuroforge.io/v1/models) and chat completions
API. No inference engine, model weights or provider SDK are required by the
core package. The Apache-2.0 licence covers Sinter. The hosted service has its
own availability and terms.

## What was tested

The following small, fictional sample was run on 28 December 2026 in Australia.
The observed model ID was `neuroforge/erais:free`. A successful response means
a call completed with the expected model identity. Correctness was evaluated
separately against a specified target for each question.

| Task | Responses | Observed outcome |
| --- | ---: | --- |
| Select one tool ID from a fixed menu | 8/8 | 0/8 exact IDs. Responses were short phrases. Local search alone ranked the intended tool first in 7/8. |
| Answer questions about supplied funding and meeting notes | 5/5 | 0/5 fully correct. This included a follow-up correcting the eligible amount. |
| Extract keywords or return an ID for eight different tasks in the UI | 8/8 | All eight responses were keyword phrases. Using those phrases for local ranking got 7/8 first choices right, equal to searching the original questions locally. |

On the second set, both approaches chose Meeting minutes for an agenda
request. Giving the requested document type more weight corrected the example.
Replaying the same questions and recorded keywords then gave 8/8 in both modes.
This is a regression check on known inputs. No improvement from ERAIS over
local ranking was demonstrated. Median time from the browser action through the
local response for these eight requests was 485 ms, including discovery.

For example, the fictional notes said that Mina would send an invitation on
Friday if the council approved the venue. Approval was still pending. When
asked what Mina agreed to do and when, the model asked what task to perform.
A separate question about a 75% grant with a ceiling of A$9,000 required both
the maximum and the remaining contribution. The model requested a source even
though the figures were in the message. Check conditional commitments and
calculate amounts from the original evidence before acting on a suggestion.

## Rechecking the integration

The offline tests in `tests/test_free_erais.py` cover admission, credentials,
request scope, model identity, answer validation and errors. The local
`tools/browser_smoke.py` rehearsal uses a simulated suggestion and verifies
that ordinary typing does not send a request, the reply cannot navigate by
itself and editing clears it. Both checks run without a live model.

For a new live comparison, decide the correct tool for each fresh fictional
question first. Record the first local result, explicitly choose **Ask ERAIS
Free**, then record the returned ID or accepted keywords separately from the
tool Sinter ranks using them. Count missing or invalid suggestions as misses.
Use fictional notes only. Do not treat a connection check as a quality test.

## Overview measurements

On the same shared Linux laptop, five fresh Chromium contexts per revision
loaded the loopback source app with an empty temporary workspace. At the first
visible welcome header, browser resource timing showed 77 JavaScript files
(787,187 encoded body bytes) at `83c3261` and 13 (72,243 bytes) at `baa0d4f`.
The median reading of the page clock at that point dropped from 1,025 to
315 ms. Settings reads dropped from two to one. Timings include automation
and shared-host variance. Opening an editor now loads its modules on demand.
These measurements cover Overview startup only. They do not qualify an
installed release, a hosted website or the speed of other workflows.
