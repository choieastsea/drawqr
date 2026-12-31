# Security policy

## Reporting a vulnerability

Please do not open a public issue for a security problem. Send an email to
choieastsea@gmail.com with:

- the package and version,
- the input that triggers the problem, and
- what an attacker gains from it.

You will get a reply within a week. Once a fix is released, the report is
credited in the release notes unless you ask otherwise.

## What counts

drawqr runs in the caller's process and makes no network requests. The cases
that matter most are:

- markup or script reaching the output of `toSvg` through an input value,
- input that makes `createQr` or `fontStrokes` hang or exhaust memory, and
- a `payload` helper producing a string that a scanner reads as something
  other than what was passed in.

A symbol that fails to scan is a bug, not a vulnerability. Report it as an
issue.

## Supported versions

Only the latest release receives fixes.
