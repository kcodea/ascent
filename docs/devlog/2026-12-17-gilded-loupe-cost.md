# The Gilded Loupe costs 1

Owner: "for loupe -> if the minion is gilded, make it cost 1 instead of 2." The Gilded Loupe keeps its extra Special Ruby.

An Equipment could only have one cost. `EquipmentDefinition.gildedCost` is the cost printed on the Gilded version, and
`equipmentPrintedCost` is the one place that picks between the two. `equipmentCostOf` starts from it, so every reduction
applies on top, and the rail compares against it, so a Gilded Loupe at 1 does not show the green "discounted" coin.
