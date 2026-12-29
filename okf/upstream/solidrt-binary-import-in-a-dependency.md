---
title: A binary import in a dependency gives a path
description: In a .ts module of a dependency, an import with type binary gives a string and not the bytes, and the build shows no error.
project: SolidRT
versions: 0.0.99
status: unfiled
created: 2026-12-30
---

# A binary import in a dependency gives a path

A package in `node_modules` has a `.ts` module with this import:

```ts
import data from "./file" with { type: "binary" }
```

The bundle builds without a message. But `data` is a string such as
`"./file-tegyhhz6."`, or an empty string.

| Module with the import | Value |
|---|---|
| A module of the app | A `Uint8Array`. |
| A `.tsx` module of a package | A `Uint8Array`. |
| A `.ts` module of a package | A string. |

`agents/assets.md` of `@solidrt/cli` does not tell about this difference.

## What we expect

The bytes, also in a `.ts` module of a dependency. If that is not possible, an error
from the build.

## What it does to the app

Nothing now. remlink imports the server for the tablet in a `.tsx` module.
