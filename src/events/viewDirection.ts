import { Vec3 } from "@bedrock-oss/bedrock-boost";
import { system, world } from "@minecraft/server";
import config from "data/config";
import { ScoreboardUtils } from "script-box-mc";

system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
        if (config.events.viewDirection.enabled) {
            const direction = player.getViewDirection();
            ScoreboardUtils.setScore(player, `capi:${config.events.viewDirection.name}_x`, Math.floor(direction.x * 100));
            ScoreboardUtils.setScore(player, `capi:${config.events.viewDirection.name}_y`, Math.floor(direction.y * 100));
            ScoreboardUtils.setScore(player, `capi:${config.events.viewDirection.name}_z`, Math.floor(direction.z * 100));
        }

        if (config.events.blockFromViewDirection.enabled) {
            const blockIdCache = player.getDynamicProperty("capi:view_block_id") as string;
            const raycast = player.getBlockFromViewDirection();
            if (raycast?.block.isValid) {
                const { block } = raycast;
                const distance = Vec3.from(block.location).distance(player.location);
                ScoreboardUtils.setScore(player, `capi:${config.events.blockFromViewDirection.name}_distance`, Math.floor(distance));
                ScoreboardUtils.setScore(player, `capi:${config.events.blockFromViewDirection.name}_x`, Math.floor(block.location.x));
                ScoreboardUtils.setScore(player, `capi:${config.events.blockFromViewDirection.name}_y`, Math.floor(block.location.y));
                ScoreboardUtils.setScore(player, `capi:${config.events.blockFromViewDirection.name}_z`, Math.floor(block.location.z));
                if (block.typeId !== blockIdCache) {
                    player.removeTag(`${config.events.blockFromViewDirection.name}:${blockIdCache}`);
                    player.addTag(`${config.events.blockFromViewDirection.name}:${block.typeId}`);
                    player.setDynamicProperty("capi:view_block_id", block.typeId);
                }
            } else {
                ScoreboardUtils.resetScore(player, `capi:${config.events.blockFromViewDirection.name}_distance`);
                ScoreboardUtils.resetScore(player, `capi:${config.events.blockFromViewDirection.name}_x`);
                ScoreboardUtils.resetScore(player, `capi:${config.events.blockFromViewDirection.name}_y`);
                ScoreboardUtils.resetScore(player, `capi:${config.events.blockFromViewDirection.name}_z`);
                player.removeTag(`${config.events.blockFromViewDirection.name}:${blockIdCache}`);
                player.setDynamicProperty("capi:view_block_id");
            }
        }

        //? entity from view direction
        if (config.events.entityFromViewDirection.enabled || config.events.playerFromViewDirection.enabled) {
            const entityIdCache = player.getDynamicProperty("capi:view_entity_id") as string;
            const playerNameCache = player.getDynamicProperty("capi:view_player_name") as string;
            const raycast = player.getEntitiesFromViewDirection()[0];
            if (raycast) {
                const { entity, distance } = raycast;
                if (config.events.entityFromViewDirection.enabled) {
                    ScoreboardUtils.setScore(player, `capi:${config.events.entityFromViewDirection.name}_distance`, Math.floor(distance));
                    ScoreboardUtils.setScore(player, `capi:${config.events.entityFromViewDirection.name}_x`, Math.floor(entity.location.x));
                    ScoreboardUtils.setScore(player, `capi:${config.events.entityFromViewDirection.name}_y`, Math.floor(entity.location.y));
                    ScoreboardUtils.setScore(player, `capi:${config.events.entityFromViewDirection.name}_z`, Math.floor(entity.location.z));
                    if (entity.typeId !== entityIdCache) {
                        player.removeTag(`${config.events.entityFromViewDirection.name}:${entityIdCache}`);
                        player.addTag(`${config.events.entityFromViewDirection.name}:${entity.typeId}`);
                        player.setDynamicProperty("capi:view_entity_id", entity.typeId);
                    }
                }
                if (config.events.playerFromViewDirection.enabled) {
                    if (entity.isPlayer()) {
                        if (entity.name !== playerNameCache) {
                            player.removeTag(`${config.events.playerFromViewDirection.name}:${playerNameCache}`);
                            player.addTag(`${config.events.playerFromViewDirection.name}:${entity.name}`);
                            player.setDynamicProperty("capi:view_player_name", entity.name);
                        }
                    } else {
                        player.removeTag(`${config.events.playerFromViewDirection.name}:${playerNameCache}`);
                        player.setDynamicProperty("capi:view_player_name");
                    }
                }
            } else {
                ScoreboardUtils.resetScore(player, `capi:${config.events.entityFromViewDirection.name}_distance`);
                ScoreboardUtils.resetScore(player, `capi:${config.events.entityFromViewDirection.name}_x`);
                ScoreboardUtils.resetScore(player, `capi:${config.events.entityFromViewDirection.name}_y`);
                ScoreboardUtils.resetScore(player, `capi:${config.events.entityFromViewDirection.name}_z`);
                player.removeTag(`${config.events.entityFromViewDirection.name}:${entityIdCache}`);
                player.removeTag(`${config.events.playerFromViewDirection.name}:${playerNameCache}`);
                player.setDynamicProperty("capi:view_player_name");
                player.setDynamicProperty("capi:view_entity_id");
            }
        }
    }
});

world.afterEvents.playerSpawn.subscribe((event) => {
    if (!event.initialSpawn) return;
    const { player } = event;
    const tags = player.getTags();
    const regexp = new RegExp(`^(capi:|)(${config.events.playerFromViewDirection.name}|${config.events.entityFromViewDirection.name}|${config.events.blockFromViewDirection.name})(\.block|\.entity|\.player|):(.*)$`);
    for (const tag of tags) {
        const match = tag.match(regexp);
        if (match) player.removeTag(tag);
    }
});