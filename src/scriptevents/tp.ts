import { Block, Entity, world } from "@minecraft/server";
import * as v from "valibot";
import { Vec3 } from "@bedrock-oss/bedrock-boost";
import { TeleportSchema } from "../schema.js";
import { parseFormat, parsePos, parsePos2, parsePos3 } from "../utils.js";

export default function main(source: Entity | Block | undefined, message: string) {
    if (!source?.isEntity()) throw new Error("Cannot teleport a non-entity.");

    const parsed = parseFormat(message, source);
    const object = v.parse(TeleportSchema, parsed);

    const location = Vec3.from(parsePos3(object.location, source));
    const rotation = parsePos2(object.rotation ?? [0, 0], source);
    
    const dimension = object.dimension ? world.getDimension(object.dimension) : undefined;

    source.teleport(location, { rotation, dimension });
}
