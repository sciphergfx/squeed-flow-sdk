# SDK compatibility and verification

Local review on 2026-12-18 against the working tree based on `bf381cc`.
These are local results. Hosted checks and manual accessibility review remain open.

## What changed

- The root package accepts matching React and React DOM 18 or 19. Development defaults to 18.3.1. React 19.3.1 was exercised in a separate checkout. Both used Chakra 3.36.1. This version was pinned in the clean host because automatic resolution requested an unavailable Ark UI release.
- Four peers remain. React and React DOM share the host runtime. Chakra and Emotion React share provider and theme context. Emotion Styled, React Icons and Markdown are external imports installed as dependencies. The SDK had no direct Framer Motion imports and the installed Chakra version does not require it.
- The existing root exports remain available. The document helpers in `@squeed/flow-sdk/core` and the position calculator in `@squeed/flow-sdk/layout` have no runtime imports. The [standalone controls example](../examples/core-controls/index.html) passed a separate browser test with only the HTML and core module allowed to load. The diagram renderer and built-in controls still use Chakra. The package still requests renderer peers, including for consumers of the core subpath.
- The workflow runs type, unit, build, clean consumer, browser and production audit checks. It does not publish. A local run cannot verify GitHub branch protection or hosted CI execution.

## Local results

| Check | React 18.3.1 | React 19.3.1 |
| --- | --- | --- |
| TypeScript and production build | Passed | Passed |
| Unit suite | 42/42 | 42/42 |
| Strict tarball install, ESM, CommonJS and consumer types | Passed | Passed |
| Full Chromium suite, one worker, no retries | 108/108 | 108/108 |

Both runs use the same source and fixtures. The React 19 run uses an isolated project copy with matching React DOM and type packages. The browser suite includes native controls, keyboard navigation, accessibility scans, and desktop and mobile viewport sizes.

The production dependency audit reported zero vulnerabilities after updating DOMPurify to 3.5.1. The React 18 main ES module measured 202.56 kB gzip versus 201.66 kB on the original build. These figures exclude external packages and lazy chunks.

## Regression baseline

The original checkout could not run the unit suite because tests and examples imported renamed document modules. A clean install also needed TypeScript library definitions for existing uses of `Array.at` and `String.at`. The original renderer was built separately using those definitions and the repaired browser fixture. It passed 73 of 103 Chromium tests. Browser failure counts vary with timing, especially for hidden grid containers.

The fixes preserve an explicit zero corner radius, restore missing content labels from the document address, include HTML in the fullscreen gallery, support source edits and read-only gallery navigation, and restore compact views on deselection. Collapse-all recognizes default icon labels and remains active while one item is inspected. Markdown uses the packaged Markdown icon.

The interaction tests now select the node surface separately from the editable label. The form fixture supplies a change handler for editable structured fields. Tests check the current toolbar order, headerless content, preview controls, and scaled border positions. No browser test was skipped or marked as an expected failure.

React 19 exposed a reduced-motion update loop when an edge completed while node sequencing was disabled. Completion now updates sequence state only when node sequencing is enabled. The regression test checks the original animation and stroke assertions and captures uncaught page errors.

## Accessibility

The Chromium fixture runs axe-core on editable and read-only diagrams with a toolbar. The initial scan flagged three invalid uses of `aria-expanded` and low contrast on the direction indicator. The updated node groups and direction colors cleared both scans. The label editor now exposes an accessible name. Reports are attached to Playwright results. Only critical scanner findings fail the automated scan. An additional keyboard test reaches a named node with Tab, opens the configuration dialog with Enter, checks a required-field error and invalid state, scans the open dialog, and verifies Escape returns focus to the same node. This is automated coverage. A manual screen-reader audit and review of alternatives to drag gestures are still outstanding. These results do not establish WCAG conformance.

## Performance observations

Chromium 151, Apple M2 Pro, 1440 × 900, React 18.3.1, production fixture with simple custom text nodes. Times start at graph replacement in an already mounted diagram and end two animation frames after the last node has geometry and the SDK reports layout completion. The pan and zoom samples measure frame intervals after engine calls. These measurements exclude initial app loading and pointer dragging.

| Nodes | Chain | Binary tree | Higher connectivity |
| ---: | ---: | ---: | ---: |
| 100 | 711 ms | 714 ms | 860 ms |
| 500 | 1,334 ms | 1,209 ms | 3,478 ms |
| 1,000 | 2,552 ms | 1,756 ms | Layout timeout |

The 100-node row uses medians of three samples per case. Larger cases had one measured run per case after warmup. The 1,000-node case with 5,969 edges exceeded the 30-second layout limit. Other jobs ran concurrently. These are smoke measurements only. Repeat on an idle host before setting thresholds or drawing conclusions about capacity. See the [100-node samples](benchmarks/react18-100.json), [larger samples](benchmarks/react18-large.json) and [reproduction instructions](../CONTRIBUTING.md).

### Opt-in layered layout

The same 1,000-node graph generator completed all three cases with `layout: "layered"`.
The [raw samples](benchmarks/react18-layered.json) include one warmup followed by three recorded runs per shape. Each row below shows the median recorded time in milliseconds.

| Graph | Edges | Graph update to layout event and node geometry | Two frames later |
| --- | ---: | ---: | ---: |
| Chain | 999 | 1,573 | 1,585 |
| Binary tree | 999 | 1,195 | 1,210 |
| Higher connectivity | 5,969 | 7,535 | 7,549 |

This opt-in mode uses topological ranks and preserves input order within a rank. These times include browser rendering work. The default Dagre baseline and layered runs used different sample counts and background loads, so a speedup ratio would be misleading.

## Community baseline

The [public repository](https://github.com/sciphergfx/squeed-flow-sdk) displayed 3 stars and 2 forks at review time. The [npm downloads API](https://api.npmjs.org/downloads/point/2026-11-18:2026-12-17/@squeed%2Fflow-sdk) recorded 5,970 downloads from November 18 through December 17, 2026. Downloads include repeated and automated installations. Independent downstream projects, contributor counts and issue response times remain unverified. Compare the same sources monthly and report opt-in public integrations separately. No outreach was sent.
