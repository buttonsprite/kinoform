# Contributing to KinoForm

Use Node.js 24, Chrome and FFmpeg including ffprobe. Run `npm ci`, `npm run doctor` and `npm test` from the project root. On a Mac with Metal and Command Line Tools, run `KINO_METAL=1 node test/scene-e2e.ts` to include native rendering, cache reuse and stale input checks.

Keep fixtures reproducible from code or use an original asset with documented provenance. Put private material in `.local/`. Never include private footage, credentials, client names, local paths or session histories in a commit, screenshot or bug report.

Add a regression test for each behavior change. Check both preview and export. When adding a motion, test it with different source dimensions, timing and a missing target. Editable projects can contain file references. Reusable styles must exclude source names, content and object positions. Imported projects are data only.

For a pull request, describe the workflow, expected behavior and checks performed. Use a synthetic example to reproduce a problem. Existing catalog IDs are immutable. Create a new version to change their contents.
