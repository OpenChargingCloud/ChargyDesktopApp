# Verification report fixtures

Unchanged copies from `tests/fixtures/VerificationReportFlow/` of
[ChargyCore.TS](https://github.com/OpenChargingCloud/ChargyCore.TS), which creates them and
describes every case. All keys are public TEST keys, all times are simulated.

| File | Case |
| --- | --- |
| `record.chargy` | The charging record. |
| `step1-export.vep` | An unsigned report of it, created by a web application. |
| `step1-tampered.vep` | The same with one byte of the record changed. Does not open. |
| `step2-endorsed.vepl` | A verification service confirms the report. |
| `step2-refused.vepl` | A verification service comes to different findings and refuses. |
