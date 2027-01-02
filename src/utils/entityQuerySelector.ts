import { Block, Container, Entity, EntityQueryOptions, EquipmentSlot, ItemStack, Vector3, world } from "@minecraft/server";
import * as v from "valibot";
import { EntityQueryOptionsSchema, type EntitySelectorQuery } from "../schema.js";
import { parsePos3 } from "../utils.js";

export type SelectorVariable = "a" | "e" | "p" | "r" | "s";
export type EntitySelector = EntitySelectorQuery & { variable: SelectorVariable };

type Source = Entity | Block | undefined;
type HasItemCondition = EntitySelectorQuery["hasItem"][number];
type Range = HasItemCondition["quantity"];

/**
 * "@e[type=zombie,r=10]" のようなセレクタに一致するエンティティを返す。
 * @param source 相対座標や @s の基準になる実行元
 */
export function entityQuerySelector(selector: string, source: Source): Entity[] {
    const { variable, options, position, hasItem, requireNoTags, requireAnyTag } = parseEntitySelector(selector);
    // 件数の制限は、API にない条件で絞り込んだ後に適用する
    const { closest, farthest, ...filter } = options;
    let count = closest ?? farthest;
    if (count === undefined && (variable === "p" || variable === "r")) count = 1;

    const needsOrigin =
        Object.values(position).some((coordinate) => coordinate !== undefined) ||
        filter.maxDistance !== undefined ||
        filter.minDistance !== undefined ||
        filter.volume !== undefined ||
        (variable !== "r" && variable !== "s" && count !== undefined);
    if (needsOrigin) filter.location = resolveOrigin(position, source);

    const entities = queryEntities(variable, filter, source).filter((entity) => {
        if (requireNoTags && entity.getTags().length > 0) return false;
        if (requireAnyTag && entity.getTags().length === 0) return false;
        return hasItem.every((condition) => matchesItem(entity, condition));
    });

    if (variable === "s" || count === undefined) return entities;
    if (variable === "r") return shuffle(entities).slice(0, count);

    const origin = filter.location!;
    const distance = ({ location }: Entity) => Math.hypot(location.x - origin.x, location.y - origin.y, location.z - origin.z);
    entities.sort((a, b) => distance(a) - distance(b));
    if (farthest !== undefined) entities.reverse();
    return entities.slice(0, count);
}

export function parseEntitySelector(selector: string): EntitySelector {
    const input = selector.trim();
    const head = /^@([aeprs])/.exec(input);
    if (!head) throw new Error(`Invalid selector: ${selector}`);
    let index = head[0].length;

    const fail = (reason: string): never => {
        throw new Error(`Invalid selector "${selector}": ${reason} (at ${index})`);
    };
    const skipSpaces = () => {
        while (input[index] === " ") index++;
    };
    const eat = (char: string): boolean => {
        skipSpaces();
        if (input[index] !== char) return false;
        index++;
        return true;
    };

    const readScalar = (terminators: string): string => {
        const negation = eat("!") ? "!" : "";
        if (!eat('"')) {
            const start = index;
            while (index < input.length && !terminators.includes(input[index])) index++;
            return negation + input.slice(start, index).trim();
        }
        let text = "";
        while (index < input.length && input[index] !== '"') {
            if (input[index] === "\\") index++;
            text += input[index++] ?? "";
        }
        if (input[index++] !== '"') fail("Unterminated string");
        return negation + text;
    };

    const readList = <T>(close: string, readItem: () => T): T[] => {
        const items: T[] = [];
        if (eat(close)) return items;
        do items.push(readItem());
        while (eat(","));
        if (!eat(close)) fail(`Expected "${close}"`);
        return items;
    };

    const readPairs = (close: string): Record<string, unknown> => {
        const pairs = new Map<string, unknown[]>();
        for (const [key, value] of readList(close, readPair)) {
            pairs.set(key, [...(pairs.get(key) ?? []), value]);
        }
        return Object.fromEntries([...pairs].map(([key, values]) => [key, values.length === 1 ? values[0] : values]));
    };

    const readPair = (): [string, unknown] => {
        const key = readScalar("=,]}");
        if (!key || !eat("=")) fail("Expected key=value");
        return [key, readValue()];
    };

    const readValue = (): unknown => {
        if (eat("{")) return readPairs("}");
        if (eat("[")) return readList("]", readValue);
        return readScalar(",]}");
    };

    const args = eat("[") ? readPairs("]") : {};
    skipSpaces();
    if (index < input.length) fail("Unexpected characters");

    const variable = head[1] as SelectorVariable;
    const query = v.parse(EntityQueryOptionsSchema, args);
    if (variable === "a" && (query.options.type || query.options.excludeTypes)) fail("type cannot be used with @a");

    return { variable, ...query };
}

function resolveOrigin(position: EntitySelector["position"], source: Source): Vector3 {
    const coordinates = [position.x, position.y, position.z];
    // 省略した座標は実行元の位置になる。^ は3軸そろえる必要がある
    const omitted = coordinates.some((coordinate) => coordinate?.startsWith("^")) ? "^" : source ? "~" : "0";
    return parsePos3(
        coordinates.map((coordinate) => coordinate ?? omitted),
        source,
    );
}

function queryEntities(variable: SelectorVariable, filter: EntityQueryOptions, source: Source): Entity[] {
    if (variable === "s") return source?.isEntity() && source.matches(filter) ? [source] : [];

    const playersOnly = variable === "a" || (variable !== "e" && !filter.type && !filter.excludeTypes);
    // 位置の条件がなければ全ディメンションが対象
    if (!filter.location) {
        if (playersOnly) return world.getPlayers(filter);
        return ["overworld", "nether", "the_end"].flatMap((id) => world.getDimension(id).getEntities(filter));
    }

    const dimension = source?.dimension ?? world.getDimension("overworld");
    return playersOnly ? dimension.getPlayers(filter) : dimension.getEntities(filter);
}

function isInRange(value: number, { min, max, exclude }: Range): boolean {
    return ((min === undefined || value >= min) && (max === undefined || value <= max)) !== exclude;
}

function matchesItem(entity: Entity, { item, quantity, location, slot }: HasItemCondition): boolean {
    const total = getItems(entity, location)
        .filter(([index, stack]) => stack?.typeId === item && (!slot || isInRange(index, slot)))
        .reduce((sum, [, stack]) => sum + stack!.amount, 0);
    return isInRange(total, quantity);
}

/** [location 内のスロット番号, アイテム] の一覧を返す */
function getItems(entity: Entity, location: HasItemCondition["location"]): [number, ItemStack | undefined][] {
    const fromContainer = (container: Container | undefined, start = 0, end = Infinity): [number, ItemStack | undefined][] => {
        if (!container) return [];
        const length = Math.max(Math.min(end, container.size) - start, 0);
        return Array.from({ length }, (_, i) => [i, container.getItem(start + i)]);
    };
    const equipped = (...slots: EquipmentSlot[]): [number, ItemStack | undefined][] => {
        const equippable = entity.getComponent("equippable");
        return slots.map((slot) => [0, equippable?.getEquipment(slot)]);
    };
    const inventory = () => entity.getComponent("inventory")?.container;

    switch (location) {
        case "slot.weapon.mainhand":
            return equipped(EquipmentSlot.Mainhand);
        case "slot.weapon.offhand":
            return equipped(EquipmentSlot.Offhand);
        case "slot.armor.head":
            return equipped(EquipmentSlot.Head);
        case "slot.armor.chest":
            return equipped(EquipmentSlot.Chest);
        case "slot.armor.legs":
            return equipped(EquipmentSlot.Legs);
        case "slot.armor.feet":
            return equipped(EquipmentSlot.Feet);
        case "slot.armor.body":
            return equipped(EquipmentSlot.Body);
        case "slot.hotbar":
            return fromContainer(inventory(), 0, 9);
        case "slot.inventory":
            return fromContainer(inventory(), entity.isPlayer() ? 9 : 0);
        case "slot.enderchest":
            return fromContainer(entity.getComponent("ender_inventory")?.container);
        default: {
            const slots = [EquipmentSlot.Offhand, EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet, EquipmentSlot.Body];
            // プレイヤーのメインハンドはインベントリに含まれる
            if (!entity.isPlayer()) slots.push(EquipmentSlot.Mainhand);
            return [...fromContainer(inventory()), ...equipped(...slots)];
        }
    }
}

function shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}
