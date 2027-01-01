import { world } from "@minecraft/server";
import config from "data/config.js";
import { addTagsArray } from "utils";

world.afterEvents.playerCursorItemGrab.subscribe((playerCursorItemGrab) => {
    const { player, item } = playerCursorItemGrab;

    const data = {
        id: item.typeId,
        name: item.nameTag,
        amount: item.amount.toString(),
        lore: item.getLore(),
    };

    player.addTagWillRemove(`capi:${config.events.playerCursorItemGrab.name}`);

    console.log(`Player ${player.name} grabbed item:`, data);
});