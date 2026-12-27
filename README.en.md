# Aevora

[中文](README.md). The Chinese version is authoritative.

Aevora is a history strategy game in the making, set across five thousand years of the whole world. Today it is a playable map prototype: terrain, towns, realms and technology through time, one city to run, one mountain pass to defend, and the road and villages between them. It runs from a single offline HTML file.

```bash
npm ci
npm run build
```

You need Node.js 22.12 or later. Open the resulting `Aevora.html` in Google Chrome. The interface is in Chinese for now.

**Want to add something?** Gameplay lives in mods that players can switch on and off. Copy `mods/_template/`, read the [mod guide](docs/en/mod-guide.md), and send a PR. AI-written work is welcome; say which model you used. See [Contributing](CONTRIBUTING.en.md).

Code is released under [GPL v3](LICENSE). Data keeps the licence of its source, listed in [数据许可](docs/数据许可.md).
