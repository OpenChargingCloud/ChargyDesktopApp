# Verification Reports

A verification report is a file that carries the original charging records together with the
result of their verification. Whoever receives it can replay the verification offline and
compare the findings, without having to believe the sender.

| File | Content |
| --- | --- |
| `.vep` | Verification Evidence Package: original files, report, decision log and the policy used |
| `.vepl` | The same package within a chain of signed statements and timestamps of others |

The formats and the verification are part of
[ChargyCore.TS](https://github.com/OpenChargingCloud/ChargyCore.TS), the view is part of
`@open-charging-cloud/chargy-gui`.


## Opening a report

Load it like any other file: from the start screen or by dragging it onto the window. A report
replaces the whole screen, so it is opened alone. Together with other files it is refused with a
message instead of being merged with them.

- An unsigned package opens and is shown as unsigned.
- Signatures within a `.vepl` are listed as **not checked**: the application has no list of
  verification services it trusts, and never takes keys from the file itself.
- A signer whose own findings differ from the report is marked, because such a signature is a
  refusal, however valid it is.
- *Replay offline* verifies the contained files again, with the rules of this application and not
  those of the archive.
- A file that was changed or damaged does not open. The message of the library is shown as well,
  since only it tells a damaged file from one of a newer version.

On the command line and via the HTTP API there is no screen to show a report on, and nothing has
changed there.


## Creating a report

*Create verification report* appears next to *Export* once a charging record is shown. The
original bytes are copied before anything parses them, and the report is a verification of its own
of exactly these files: what the screen shows from other sources, such as price or station data
fetched online, is not part of it.

The button is missing where no such report can be made: for a running live link, when a file could
not be read, when the files exceed 50 MiB, or when the record was read from an SVG picture.

The back button returns from the report to the record it was created from. From a report opened as
a file it leads to the start screen.

Nothing is signed and nothing is sent. The application has no key that identifies who uses it.
Sending a report to a verification service is not implemented.


## What the application says about itself

Every report names the application that created it. These are **claims**: a modified build can copy
all of them. They say which release has to be obtained independently in order to compare it.

| Field | Value |
| --- | --- |
| Name, version | `ChargyDesktopApp` and the version from `package.json` |
| Commit | `CHARGY_COMMIT` of the build, a full commit hash; otherwise none is stated |
| Components | the exact versions of `chargy-gui` and `chargy-core` |
| Runtime | versions of Electron, Chromium and Node.js, and the platform |
| Files | path, size, SHA-256 and SHA-512 of the scripts, pages, styles and settings below `src/` |

The files are read when the report is created, from the installed application (`app.asar`) or from
the checkout. Pictures, fonts, source maps, the TypeScript sources (they are part of the bundle)
and the modules the main process loads from `node_modules` are not listed. A checkout with Windows
line endings has other digests than one without.
