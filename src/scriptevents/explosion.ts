import { Block, Entity, ExplosionOptions, world } from "@minecraft/server";
import * as v from "valibot";
import { ExplosionSchema } from "../schema.js";
import { parseFormat, parsePos3 } from "../utils.js";
import { Vec3 } from "@bedrock-oss/bedrock-boost";

export default function main(source: Entity | Block | undefined, message: string) {
    const parsed = parseFormat(message, source);
    const object = v.parse(ExplosionSchema, parsed);

    object.location ??= source ? (Object.values(source.location) as any) : [0, 0, 0];

    const radius = object.radius;
    const location = Vec3.from(parsePos3(object.location ?? [0, 0, 0], source));
    const dimension = world.getDimension(object.dimension ?? source?.dimension.id ?? "overworld");
    const options: ExplosionOptions = {
        allowUnderwater: object.options?.allow_under_water,
        breaksBlocks: object.options?.breaks_blocks,
        causesFire: object.options?.causes_fire,
    };

    dimension.createExplosion(location, radius, options);
}
