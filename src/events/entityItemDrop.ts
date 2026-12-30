import { world } from "@minecraft/server";
import config from "data/config.js";
import { addTagsArray } from "utils.js";

world.afterEvents.entityItemDrop.subscribe((entityItemDrop) => {
    const { entity: player, items } = entityItemDrop;
    if (!player.isPlayer()) return;

    const data = {
        length: items.length,
        items: items.map(item => (() => {
            const itemStack = item.getComponent("item")?.itemStack;
            return {
                id: itemStack?.typeId,
                amount: itemStack?.amount
            };
        })())
    };

    player.addTagWillRemove(`capi:${config.events.entityItemDrop.name}`);
    addTagsArray(player, config.events.entityItemDrop.name, data);

    console.log(`Player ${player.name} dropped items: ${JSON.stringify(data)}`);
});
