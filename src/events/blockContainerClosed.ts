import { world } from "@minecraft/server";
import config from "data/config.js";
import { ScoreboardUtils } from "script-box-mc";

world.afterEvents.blockContainerClosed.subscribe((blockContainerClosed) => {
    const { closeSource, block } = blockContainerClosed;
    const { entity: player } = closeSource;
    if (!player?.isPlayer()) return;

    ScoreboardUtils.setScore(player, `capi:${config.events.blockContainerClosed.name}_x`, block.location.x);
    ScoreboardUtils.setScore(player, `capi:${config.events.blockContainerClosed.name}_y`, block.location.y);
    ScoreboardUtils.setScore(player, `capi:${config.events.blockContainerClosed.name}_z`, block.location.z);

    player.addTagWillRemove(`capi:${config.events.blockContainerClosed.name}`);

    console.log(`Player ${player.name} closed block container at (${block.location.x}, ${block.location.y}, ${block.location.z})`);
});
