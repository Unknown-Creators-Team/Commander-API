import { Block, Entity, world } from "@minecraft/server";
import * as v from "valibot";
import { ShootSchema } from "../schema.js";
import { parseFormat, parsePos3 } from "../utils.js";
import { Vec3 } from "@bedrock-oss/bedrock-boost";

export default function main(source: Entity | Block | undefined, message: string) {
    const parsed = parseFormat(message, source);
    const object = v.parse(ShootSchema, parsed);

    const location = Vec3.from(parsePos3(object.location, source));
    const vector = (() => {
        if (object.vector) return Vec3.from(object.vector);
        if (object.facing) return Vec3.from(parsePos3(object.facing, source)).subtract(location);
        throw undefined;
    })();
    const dimension = source?.dimension ?? world.getDimension(object.dimension ?? "overworld");
    const speed = object.speed ?? 1;

    if (isNaN(speed)) throw new Error("speed must be a number");
    if (speed <= 0) throw new Error("speed must be greater than 0");

    console.warn("location: " + location.toString());
    console.warn("vector: " + vector.toString());
    const entity = dimension.spawnEntity<string>(object.id, location);
    if (object.fire) entity.setOnFire(object.fire);
    if (object.nameTag) entity.nameTag = object.nameTag;

    entity.applyImpulse(vector.normalize().multiply(speed));
}
