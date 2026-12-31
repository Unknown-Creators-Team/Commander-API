import { world } from "@minecraft/server";
import config from "data/config.js";
import { ScoreboardUtils } from "script-box-mc";

world.afterEvents.blockContainerOpened.subscribe((blockContainerOpened) => {
    const { openSource, block } = blockContainerOpened;
    const { entity: player } = openSource;
    if (!player?.isPlayer()) return;

    ScoreboardUtils.setScore(player, `capi:${config.events.blockContainerOpened.name}_x`, block.location.x);
    ScoreboardUtils.setScore(player, `capi:${config.events.blockContainerOpened.name}_y`, block.location.y);
    ScoreboardUtils.setScore(player, `capi:${config.events.blockContainerOpened.name}_z`, block.location.z);

    player.addTagWillRemove(`capi:${config.events.blockContainerOpened.name}`);

    console.log(`Player ${player.name} opened block container at (${block.location.x}, ${block.location.y}, ${block.location.z})`);
});
