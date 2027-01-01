import { EntitySwingSource, world } from "@minecraft/server";
import config from "data/config.js";
import { ScoreboardUtils } from "script-box-mc";

world.afterEvents.playerSwingStart.subscribe((playerSwingStart) => {
    const { player, swingSource: source } = playerSwingStart;
    // None,Build,Mine,Interact,Attack,UseItem,ThrowItem,DropItem,Event
    const sourceIndex = Object.values(EntitySwingSource).indexOf(source);

    player.addTagWillRemove(`capi:${config.events.playerSwingStart.name}`);
    ScoreboardUtils.setScore(player, `capi:${config.events.playerSwingStart.name}`, sourceIndex);

    console.log(`Player ${player.name} swung with source ${source}`);
});