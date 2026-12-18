# Flow SDK readiness plan

See the [verification report](docs/verification.md) for local results, limitations and benchmark data. The [contributor guide](CONTRIBUTING.md) covers reproduction.

## Implemented on the migration branch

- [x] Add React 19 support alongside React 18 and test both against the packed SDK.
- [x] Reduce required peers from eight to four and exercise strict consumer installs.
- [x] Expose document helpers and layered layout without runtime UI imports. Keep the Chakra renderer and Dagre defaults for existing apps.
- [x] Add a [GitHub Actions matrix](.github/workflows/sdk.yml) with regression checks and a production dependency audit.
- [x] Record graph benchmarks, including a dense graph with 1,000 nodes and 5,969 edges.
- [x] Add keyboard, focus restoration and automated accessibility checks.
- [x] Document a dated baseline for repository activity and downloads.

## Before release

- [ ] Verify both hosted matrix jobs and the audit on the proposed release commit. Confirm required checks block merging on failure.
- [ ] Review screen-reader navigation, keyboard alternatives to dragging, focus visibility and contrast across themes. Record findings and retest fixes.
- [ ] Repeat the graph benchmarks on an idle host using equal sample counts for both layouts. Investigate the dense Dagre timeout before setting performance budgets.

## Follow-up

- [ ] Evaluate separate packaging for consumers who need no renderer peers. Verify existing root imports and provider behavior before changing the package boundary.
- [ ] Track monthly downloads, independent integrations, contributors and issue response times. Obtain permission before featuring downstream users.
