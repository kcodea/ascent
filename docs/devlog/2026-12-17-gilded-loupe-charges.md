# The Gilded Loupe has 2 charges

Owner: "give gilded loupe 2 charges too", on top of its cost of 1 (`2026-12-17-gilded-loupe-cost.md`). It keeps its extra
Special Ruby, so two uses give two.

`EquipmentDefinition.gildedCharges` is the charges the Gilded version starts from each turn (absent = 1). `equipmentCapacityOf`
is the only reader, so Tool Belt, Grand Architect and extra copies still add on top: a Gilded Lapidary beside a plain one is 3.
