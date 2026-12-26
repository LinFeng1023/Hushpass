# Hushpass · 30-second proof check

Double-click `Hushpass-check.html` in a recent Chromium browser and select **Run proof checks**. The single file uses the application’s existing browser proof and issuer-signature verifier. It checks the two matching proof/request pairs and verifies rejection when the first packet keeps its challenge and is presented for the second rule. The public packets and requests are available in the expandable section.

To build from the lab checkout, use the existing dependencies and public artifacts. If the fixture files are absent, first run `npm run setup` and `npm run verifier` from the checkout root. The checker’s build reads the two pairs in `submission/` and writes only its own HTML. Neither the build nor the page needs a server once the dependencies and fixtures are present.

```sh
node judge/build.mjs
node judge/test.mjs
```

To build directly to the main workspace’s backup materials from this lab path, use `node judge/build.mjs ../../../submission/Brainstorm/Hushpass-check.html`. You can also pass that output path to `node judge/test.mjs`.

The test uses an offline `file://` browser context. It checks both positive results, the unchanged-challenge rule mismatch, and a temporary copy with a changed signature and changed public signal. It also checks that the raw packets match the input, no extra resource is fetched, and the narrow layout fits. The synthetic record commitment and signature are linkable public values. The verifier has no private nightly values or salt and establishes neither the record’s device provenance nor when it was signed.
