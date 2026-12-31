import { world } from "@minecraft/server";
import config from "data/config.js";
import { ScoreboardUtils } from "script-box-mc";

world.afterEvents.entityContainerClosed.subscribe((entityContainerClosed) => {
    const { closeSource, entity } = entityContainerClosed;
    const { entity: player } = closeSource;
    if (!player?.isPlayer()) return;

    ScoreboardUtils.setScore(player, `capi:${config.events.entityContainerClosed.name}_x`, entity.location.x);
    ScoreboardUtils.setScore(player, `capi:${config.events.entityContainerClosed.name}_y`, entity.location.y);
    ScoreboardUtils.setScore(player, `capi:${config.events.entityContainerClosed.name}_z`, entity.location.z);

    player.addTagWillRemove(`capi:${config.events.entityContainerClosed.name}`);
    if (player.id === entity.id) player.addTagWillRemove(`capi:${config.events.entityContainerClosed.name}_self`);

    console.log(`Player ${player.name} closed entity container at (${entity.location.x}, ${entity.location.y}, ${entity.location.z})`);
});
