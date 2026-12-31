import { world } from "@minecraft/server";
import config from "data/config.js";
import { ScoreboardUtils } from "script-box-mc";

world.afterEvents.entityContainerOpened.subscribe((entityContainerOpened) => {
    const { openSource, entity } = entityContainerOpened;
    const { entity: player } = openSource;
    if (!player?.isPlayer()) return;

    ScoreboardUtils.setScore(player, `capi:${config.events.entityContainerOpened.name}_x`, entity.location.x);
    ScoreboardUtils.setScore(player, `capi:${config.events.entityContainerOpened.name}_y`, entity.location.y);
    ScoreboardUtils.setScore(player, `capi:${config.events.entityContainerOpened.name}_z`, entity.location.z);

    player.addTagWillRemove(`capi:${config.events.entityContainerOpened.name}`);
    if (player.id === entity.id) player.addTagWillRemove(`capi:${config.events.entityContainerOpened.name}_self`);

    console.log(`Player ${player.name} opened entity container at (${entity.location.x}, ${entity.location.y}, ${entity.location.z})`);
});
