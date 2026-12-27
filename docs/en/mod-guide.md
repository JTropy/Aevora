# Mod guide

[中文](../模组指南.md). The Chinese version is authoritative.

New gameplay, scenarios and interface go into mods. A mod is one folder in `mods/`, and players can switch it on or off at any time.

## Make one in six steps

1. Copy `mods/_template/` to `mods/<id>/`. Use only lower-case letters, digits and hyphens.
2. Edit `mod.json`. The `id` must match the folder name.
3. Put rules in `sim.mjs` with tests in `sim.test.mjs`. Put drawing and interface in `index.mjs`.
4. Run `npm test`, `npm run mods` and `npm run build`.
5. Run `npm run try <id>`. It opens your mod in Chrome, switches it on and off repeatedly and saves pictures to `.work/`.
6. Open `Aevora.html`. Choose 图层 (layers, top right) → 功能模组 (mods) → 开放实验区 (allow experiments), then tick your mod.

**There is no shared list to edit.** The build finds new folders by itself.

## mod.json

| Field | Meaning |
| --- | --- |
| `id`, `version` | Write the version as `0.1.0` |
| `name`, `about` | Both need `zh` and `en`. `about` is one sentence |
| `api` | Currently `1` |
| `authors` | GitHub user names |
| `ai` | Models used, such as `["Claude Opus 5.6"]`. Use `[]` if written by hand |
| `history` | `sourced`, `mixed` (fact and invention) or `fiction` |
| `years` | Optional `[from, to]`. BC years are negative. There is no year 0 |
| `requires` | Ids of mods it depends on |
| `provides` | Names of roles it fills, such as `diplomacy`. Only one mod per role can run |

## ctx

The entry point is `export default function start(ctx)`. Whatever you register through `ctx` is undone when the mod is turned off. If a callback throws, only that mod stops.

| Call | Use |
| --- | --- |
| `ctx.on(target, event, fn)` | Page events, instead of `addEventListener` |
| `ctx.cleanup(fn)` | Work you must undo yourself, such as an animation loop |
| `ctx.expose(name, value)` | Puts a value on `aevoraLand` for check scripts |
| **Map** | |
| `ctx.map.year()` `mode()` `shown()` | Year, map mode, and whether close-up content belongs on screen |
| `ctx.map.marker({at, text, open, years, minZoom})` | A sign. `open` is a panel id or a function |
| `ctx.map.tour({title, items, go})` | A group of jumps in the close-up menu |
| `ctx.map.jump({at, year, zoom, tilt})` | Take the player there |
| `ctx.map.site(object)` | A place to enter, with its own tab. Follow `mods/fengxiang/view.mjs` |
| `ctx.map.changed(fn)` | Called when year, mode or layers change |
| `ctx.map.season(fn)` | Return a month to set the season of plants |
| `ctx.map.raw` | The MapLibre map. Its listeners are removed for you |
| **Land** | |
| `ctx.land.height(x, y)` `world([lng, lat])` | Ground height and coordinates |
| `ctx.land.attach(site)` | A site with models |
| `ctx.land.travellers(fn)` | Carts, banners, boats and fires on the road, per frame |
| `ctx.land.country(fn)` `woods(fn)` | State of village houses and trees |
| `ctx.land.villages(rows, bare)` `ferries` `veterans` | Fixed villages, ferries and named trees |
| **Interface** | |
| `ctx.ui.panel({id, title, draw})` | A card. Returns `show`, `hide` and `redraw` |
| `ctx.ui.note(text)` | A short notice |
| `ctx.ui.style(css)` `mount(element)` | Styles and elements of your own |
| `ctx.ui.keys(fn, active)` | Shortcuts. Return `true` if you used the key |
| **Time** | |
| `ctx.clock.daily(f)` `watch(f)` `minute(f)` | Each day, each two hours, each minute |
| `ctx.clock.every(minutes, f, {order})` | When order matters. Lower runs first |
| `ctx.clock.play(rate)` | Game minutes per real second, `0` stops. It yields when time runs elsewhere |
| `ctx.clock.date()` | Year to minute. 30 days a month, 360 a year |
| **Other** | |
| `ctx.save.open({version, fresh, migrate})` | Returns your state. Written every five days, on leaving and on turning off. `ctx.save.write()` writes now |
| `ctx.events.on('mod/event', f)` `emit(name, value)` | Hear others, tell others |
| `ctx.services.offer(value)` `get(id)` | Share or use abilities. Declare them in `requires` first |
| `ctx.random(seed)` | Repeatable random numbers |

## Pitfalls

### Time

- **The public clock moves other mods too.** When it runs, Fengxiang lives on and the siege of Dasanguan begins. The template calls `play` only as a demonstration.
- To skip months, or to play in turns of your own, keep your own calendar in your state and move it with a button. Leave `ctx.clock` alone.
- Use `daily` and the like only to live in step with the city and the pass.
- **`ctx.clock.date()` has nothing to do with `ctx.map.year()`.** The first counts from January 1100, or from the save of Fengxiang while that mod is on. The second is the year chosen on the timeline. Never assume the clock starts at 0.

### Map and cards

- A `panel` without an `id` is called `main`, hence `open:'main'` in the template. One card shows at a time.
- `years` in `mod.json` only feeds `ctx.map.shown()` and the description. **It hides nothing by itself.** Pass `years` to each marker.
- A `marker` appears from zoom 5 unless you set `minZoom`. Its text cannot change.
- To close a card outside its years: `ctx.map.changed(() => { if (!ctx.map.shown()) panel.hide() })`.
- Each of a `tour`'s `items` is `{name, about}` plus fields of your own. `go` receives the item that was clicked.
- `jump` goes to zoom 14 and tilts unless told otherwise, and keeps the year. It returns a promise.
- Put buttons side by side in `<div class="acts">`, with small print in `<small>`. The global `i` tag is styled for icons, so use `span` for text.

### Saves

**Change the object from `save.open` in place.** A new object assigned to your variable is not saved. To start over, write `Object.assign(state, fresh())`.

### Carts and boats

The `travellers` function runs every frame from zoom 12.8. Return `{kind: list of numbers}`, eight numbers for each item:

`x, y, ground height, heading, red, green, blue, size`

`x` and `y` are metres east and north of the `frame` origin. The heading is in radians, 0 is east, counterclockwise. Colours run from 0 to 1. The kinds are `cart`, `banner`, `post` (a relay station), `deck` (a bridge deck) and `boat`. `fire` differs: four numbers each, `x, y, height, any number`.

```js
const at = ctx.land.world([107.551, 34.47])
ctx.land.travellers((cam, frame) => {
  const h = ctx.land.height(...at)
  if (h === null) return null            // the ground is still loading
  return {cart: [(at[0] - frame.x) * frame.metre, (frame.y - at[1]) * frame.metre, h, 0, .6, .45, .3, 1]}
})
```

## Rules

- **Touch only your own folder.** Changes to the base need a separate PR.
- Use another mod only through its `api.mjs`, and list it in `requires`.
- No network, no `localStorage`, no code loaded at run time.
- Rules never read real time or call `Math.random`.
- State in `README.md` what is invented. Historical data needs sources.
- Keep the folder under 2 MB if you can.

`npm run mods` checks these. It catches slips and does not replace review.

## Changing the save

When the shape of your data changes, raise `version` and add a migration.

```js
ctx.save.open({version: 2, fresh, migrate: {1: old => ({...old, cash: 0})}})
```

An old save that cannot be read is set aside, never lost.

## Tiers

Tiers live in `mods/status.json`. **Only the maintainer changes them.** Anything not listed is experimental and off by default.

| Tier | Default | Meaning |
| --- | --- | --- |
| 实验 experimental | off | Where every mod starts. Similar mods may coexist |
| 正式 official | on | Chosen after play-testing |
| 核心 core | on | Maintained by this project, and still switchable |
| 停用 retired | not built | Players' saves are kept |

Moving a mod changes that one line and leaves saves alone. Core and official mods cannot depend on experimental ones.
