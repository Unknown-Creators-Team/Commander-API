import { world } from "@minecraft/server";
import config from "data/config.js";
import { addTagsArray } from "utils.js";

world.afterEvents.entityItemPickup.subscribe((entityItemPickup) => {
    const { entity: player, items } = entityItemPickup;
    if (!player.isPlayer()) return;

    const data = {
        length: items.length,
        items: items.map((item) => ({
            id: item.typeId,
            amount: item.amount,
        })),
    };

    player.addTagWillRemove(`capi:${config.events.entityItemPickup.name}`);
    addTagsArray(player, config.events.entityItemPickup.name, data);

    console.log(`Player ${player.name} picked up items: ${JSON.stringify(data)}`);
});
