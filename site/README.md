# KinoForm website

Run these steps from the repository root with Node.js 24, zip, unzip and tar.

```sh
npm ci
KINOFORM_PAGES=1 npm run build
node site/build.mjs
node site/verify.mjs
```

Serve the resulting `dist/` as a static site. Without the site step, `npm run build` still produces the standalone offline studio. The Pages workflow runs both steps. The original project catalog stays at `catalog.json`. The website and `registry/catalog.json` share the curated list in `site/catalog.mjs`.

When updating the Agent archive, use the reviewed project installer from `npm run agent:package` in the Agent checkout. Zip its four files at the archive root. Update the version, filename and allowlist together. The site extracts the included techniques to keep examples, files and metadata in sync. No local project directories are copied into the site.

## Public samples

Only Waves & Snow is currently on display. The release build copies an explicit list of its assets and opens Studio without demo footage. Local previews, standalone features and the public catalog of editing tools are independent of that list. To publish another film, update the media allowlist, the relevant page and the checks in `site/verify.mjs` together.

## Homepage playback

The full-size and portrait reels are 12 seconds at 24 fps. The portrait version crops the graded 1080p composite directly. Only an explicit browser data-saver preference selects the smaller 720p file. The promo and edit comparison are separate 1080p encodes.

The comparison uses three 108-frame edits. The timeline follows their original cut points at frames 0, 27 and 64. The two sports edits share a soundtrack. The final clip uses a traveling matte to compare the wave and mountain. Keep the thumbnails, waveform envelopes, keyframes and shot offsets synchronized when replacing the footage.

## Media credits

KinoForm demonstration edits and original artwork. The site license does not relicense third-party footage.

- The archived audience examples and cover adapt [Tug of War, JyotiPN](https://commons.wikimedia.org/wiki/File:Tug_of_War.webm). Excerpted, reordered, cropped, captioned and remixed. The adaptations retain [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- The homepage reel and trailer use excerpts from [Vivaldi, Winter, RV 297, The Modena Chamber Orchestra](https://commons.wikimedia.org/wiki/File:The_Modena_Chamber_Orchestra_-_Vivaldi%27s_Winter,_RV_297_-_I._Allegro_non_molto.ogg). The homepage reel, its stills, the three comparison edits and the trailer use [Mixkit footage](https://mixkit.co/license/).
