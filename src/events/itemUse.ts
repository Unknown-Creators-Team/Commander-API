import { world } from "@minecraft/server";
import config from "data/config.js";
import { addTagsArray, flattenObject, removeTagsStartsWith } from "utils.js";

world.afterEvents.itemUse.subscribe((itemUse) => {
    const { source: player, itemStack: item } = itemUse;

    const data = {
        id: item.typeId,
        name: item.nameTag,
        amount: item.amount.toString(),
        lore: item.getLore(),
    };


    player.addTagWillRemove(`capi:${config.events.itemUse.name}`);
    addTagsArray(player, config.events.itemUse.name, data);

    console.log(`Player ${player.name} used item ${item.typeId}`);
});
