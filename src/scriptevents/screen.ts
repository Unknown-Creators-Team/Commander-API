import { Block, Entity, Player, system, world } from "@minecraft/server";
import { enqueueScreen, clearAllScreens, Position } from "@commander-api/screen";
import { parseFormat } from "utils.js";
import * as v from "valibot";
import { ScreenSchema } from "schema.js";
import config from "data/config.js";
import { entityQuerySelector } from "utils/entityQuerySelector.js";

export default function main(source: Entity | Block | undefined, message: string) {
    if (!config.others.extensions["Commander-API-Screen"].forceUse && !system.isCapiScreenLoaded)
        throw new Error("Commander API Screen is not loaded.");
    if (!source?.isPlayer()) throw new Error("screen scriptevent can only be used on players.");

    const parsed = parseFormat(message, source);
    const object = v.parse(ScreenSchema, parsed);

    const type = object.type as Position;

    if (object.type === "ca") {
        clearAllScreens(source);
        return;
    }

    let current: number | undefined;
    let index: number | undefined;
    if ("current" in object && object.current !== undefined && typeof object.current === "number") current = object.current;
    if ("index" in object && object.index !== undefined) index = object.index;

    const entities = "current" in object && typeof object.current === "string" ? entityQuerySelector(object.current, source) : undefined;
    if (entities?.[0]) {
        const health = entities[0].getComponent("health");
        if (health) {
            current = (health.currentValue / health.effectiveMax) * 255;
        }
    }

    const params: Parameters<typeof enqueueScreen>[1] = {
        position: type,
        text: object.text,
        index,
        current,
    };

    enqueueScreen(source, params);
}
