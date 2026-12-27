# 关中粮道

把凤翔府和大散关连成一局：粮队、援兵、沿路村县、林木、渡口与游兵。依赖 `fengxiang` 和 `sanguan`。

- 做法和依据见[两地相连](../../docs/两地相连.md)、[沿路山河村落](../../docs/沿路山河村落.md)和[关中村县](../../docs/关中村县.md)。
- `sim.mjs` 里的 `signUp` 把每分钟要做的事登记到公共时钟，**次序是规则的一部分**。
- 发出的事件：`guanzhong/war`、`settled`、`arrive`、`raid`、`held`、`home`、`station`、`alarm`、`news`、`short`、`city` 等，内容是 `{text, tone}`。
- 实玩检查：`node tools/check-supply.mjs`、`check-country.mjs`、`check-trees.mjs`。改数值后用 `node tools/balance.mjs` 重测难度。
