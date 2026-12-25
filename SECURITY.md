# Security policy

## Supported versions

Only the latest version of Clicglove receives security fixes.

## Reporting a vulnerability

Please don't describe a vulnerability in a public issue. [Report it privately on GitHub](https://github.com/Likeur/clicglove/security/advisories/new) instead: only the maintainer can read it. Include:

- the version of Clicglove and of Chrome;
- the steps to reproduce the problem;
- what an attacker could do with it.

Please leave time for a fix before sharing the details. You'll be credited in the changelog if you wish.

## What matters most

Clicglove runs inside the pages people record and handles their camera and microphone. These problems are especially important:

- a website reading a recording, or reaching the extension's private storage;
- anything recorded, or sent over the network, without the user knowing;
- a website running code with the extension's permissions;
- a way to learn which keys were pressed.

See the [privacy policy](PRIVACY.md) for what the extension handles and stores.
