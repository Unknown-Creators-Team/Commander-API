import { Block, Entity, EquipmentSlot } from "@minecraft/server";
import config from "data/config.js";
import { ItemStackUtils } from "script-box-mc";
import * as v from "valibot";
import { flattenObject, parseFormat, removeTagsStartsWith } from "utils.js";
import { GetItemSchema } from "../schema.js";

export default function main(source: Entity | Block | undefined, message: string) {
    if (!source?.isPlayer()) throw new Error("Cannot run command as a non-player entity.");

    const parsed = parseFormat(message, source);
    const object = v.parse(GetItemSchema, parsed);
    object.slot ??= source.selectedSlotIndex;
    object.minimize ??= true;

    const item = getItem(source, object.slot);
    if (!item) return;

    const json = object.minimize ? ItemStackUtils.minimizeJSON(ItemStackUtils.toJSON(item)) : ItemStackUtils.toJSON(item);
    if (!json) throw new Error("Failed to convert item stack to JSON.");

    removeTagsStartsWith(source, `capi:${config.scriptevents.get_item.name}.`);

    source.addTagWillRemove(`capi:${config.scriptevents.get_item.name}`);

    for (const [key, value] of Object.entries(flattenObject(json))) {
        const text = `${config.scriptevents.get_item.name}.${key}:${value?.toString()}`;
        source.addTag(text);
        source.addTagWillRemove(text);
        console.log(text);
    }
}

function getItem(source: Entity, slot: number) {
    const equip = source.getComponent("equippable");
    if (slot == -1) {
        return equip?.getEquipment(EquipmentSlot.Offhand);
    } else if (slot >= 36 && slot <= 39) {
        return equip?.getEquipment([EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet][slot - 36]);
    } else if (slot >= 0 && slot <= 35) {
        return source.container?.getItem(slot);
    }

    throw new RangeError(`Invalid slot: ${slot}`);
}
