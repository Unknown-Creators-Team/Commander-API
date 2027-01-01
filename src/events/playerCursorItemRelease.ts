import { world } from "@minecraft/server";
import config from "data/config.js";
import { addTagsArray } from "utils";

world.afterEvents.playerCursorItemRelease.subscribe((playerCursorItemRelease) => {
    const { player, item } = playerCursorItemRelease;

    const data = {
        id: item.typeId,
        name: item.nameTag,
        amount: item.amount.toString(),
        lore: item.getLore(),
    };

    player.addTagWillRemove(`capi:${config.events.playerCursorItemRelease.name}`);
    addTagsArray(player, config.events.playerCursorItemRelease.name, data);

    console.log(`Player ${player.name} released item:`, data);
});