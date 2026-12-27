# 大散关攻防

指挥大散关的守军或攻军。战事为假想。做法和依据见[大散关攻防](../../docs/大散关攻防.md)。

- 看效果：打开 `Aevora.html#sanguan`，或在 1085–1103 年点大散关，再点「指挥大散关攻防」。
- `sim.mjs` 是规则，`ai.mjs` 是敌军，`field.mjs` 是战场与寻路。
- 单独开启时只有这一场仗。开启[关中粮道](../guanzhong/README.md)后与凤翔府共用时间、粮草和兵员。
- 别的模组只能用 [api.mjs](api.mjs) 和服务 `sanguan`。
- 实玩检查：`node tools/check-pass.mjs`。
