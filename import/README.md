# Apple Health sleep import

Unzip the Apple Health archive locally and select `apple_health_export/export.xml`. Keep the export private. The browser module reads a file stream on this device. It does not upload, log or save the file. It only retains sleep intervals for aggregation and returns seven dates and minute totals. The output is unsigned and cannot establish wearable provenance.

```js
import { readAppleHealth } from './import/health.mjs'
const {minutes, dates} = await readAppleHealth(file)
```

## How a night is counted

- Only sleep analysis records with asleep, core, deep, REM or unspecified asleep values count. [Apple's HealthKit categories](https://developer.apple.com/documentation/healthkit/hkcategoryvaluesleepanalysis) distinguish these from in-bed and awake. Both of the latter are ignored. If two sources disagree, any overlapping asleep reports count once.
- Each record's numeric UTC offset determines its actual start and end. The importer then uses one fixed offset from `ExportDate` for the entire week, independent of the browser's zone. If that tag is missing it uses the latest asleep record's end offset and the device's current clock.
- A night covers 18:00 through noon the next day, labeled by the morning date. This heuristic clips intervals at the boundaries. It can include naps and misclassify shift work or travel across time zones. Fixed offsets do not adjust for historical daylight saving changes.
- Only windows that have closed by export time and contain at least one whole minute of reported sleep count. Overlapping reports are merged before truncating duration to whole minutes. A closed window does not guarantee continuous device wear or accurate sensing.
- The newest seven consecutive qualifying windows are returned, oldest to newest, even if a newer partial week exists. Missing nights are never filled. If no run exists, the importer reports a gap. Check the displayed dates against the intended campaign period.

This is a targeted stream reader for UTF-8 Apple XML exports. It skips comments, CDATA and unrelated records, and does not expand entities. It expects the standard numeric-offset timestamps and rejects malformed asleep intervals or single records over 24 hours. It does not validate arbitrary XML. No personal exports are used in tests.

```sh
node --test import/health.test.mjs
```
