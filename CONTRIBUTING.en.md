# Contributing

[中文](CONTRIBUTING.md). The Chinese version is authoritative.

Code, historical corrections, models, gameplay and documentation are all welcome, in Chinese or English. Work written with AI is welcome too.

**New gameplay goes into mods.** Copy one folder to begin. You do not need to touch shared code. See the [mod guide](docs/en/mod-guide.md).

## Run it

You need Node.js 22.12 or later and Google Chrome.

```bash
git clone https://github.com/JTropy/Aevora.git
cd Aevora
npm ci
npm run build
```

The build writes `Aevora.html`, about 160 MB. Open it in Chrome; no server is needed. Rebuild after changing sources and never edit `Aevora.html` itself.

The offline map pack `AtlasData/` is not in the repository. You can build, test and play without it. Only the tools that survey roads, villages and battlefields again need it.

## Where to start

| To do this | Look at |
| --- | --- |
| Add gameplay, scenarios or interface | [Mod guide](docs/en/mod-guide.md), `mods/_template/` |
| Correct names, dates or borders | [校勘](docs/校勘.md), [城邑](docs/城邑.md), `web/data/*.json` |
| Add records of technology | [技术史](docs/技术史.md), `web/data/tech.json` |
| Change the city, the battle or the roads | `mods/fengxiang/`, `mods/sanguan/`, `mods/guanzhong/` |
| Model houses, people or landforms | `web/land/` |

[AGENTS.md](AGENTS.md) lists every code entry point. Most documents under `docs/` are in Chinese.

## Pull requests

1. Fork the repository and branch from `main`.
2. Send new gameplay straight in as a mod. It enters the experimental tier, where similar mods may coexist. To change the base in `web/`, open an issue first and send a separate PR.
3. One PR does one thing. A mod PR touches only its own folder. Add tests when you change rules or data.
4. Run `npm test`, `npm run mods` and `npm run build`. For a mod, also run `npm run try <id>`. If you changed the picture or the controls of the base, run `npm run smoke`.
5. Add screenshots if the picture changes.
6. Fill in the template. **Name the AI model and tool you used**, and say what you looked at or played yourself. Write "none" if you used no AI.

Tests, mod checks and the build run on every PR. An AI reviews first and may send it back with reasons. Only the maintainer merges.

## Ground rules

- **Give sources.** Cite history by title and volume, or by link. Say what is inferred or invented.
- **Respect licences.** Do not submit data that may not be redistributed, such as CHGIS or Hartwell, or anything taken from commercial maps, games or paid assets. See [数据许可](docs/数据许可.md).
- **Do not scrape online map services.**
- **Keep data and display apart.** Ownership is decided on the original areas, not the smoothed lines. Rules do not depend on the camera or frame rate.
- **Do not commit** `Aevora.html`, `AtlasData/` or `.work/`.

By contributing you confirm that you have the right to provide the material and agree to release code under [GPL v3](LICENSE). Data keeps the licence of its source. You keep your copyright.
