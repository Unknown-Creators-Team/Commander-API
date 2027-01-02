import { Entity, GameMode, type EntityQueryOptions, type EntityQueryPropertyOptions, type EntityQueryScoreOptions } from "@minecraft/server";
import * as v from "valibot";

// ========================================
// Utility Schemas
// ========================================

const LocationSchema = v.tuple([v.union([v.number(), v.string()]), v.union([v.number(), v.string()]), v.union([v.number(), v.string()])]);
const VectorSchema = v.tuple([v.number(), v.number(), v.number()]);

// ========================================
// Entity Selector Schemas
// ========================================

const SELECTOR_NUMBER = String.raw`-?(\d+(\.\d+)?|\.\d+)`;

const SelectorNumberSchema = v.pipe(
    v.union([v.number(), v.pipe(v.string(), v.regex(new RegExp(`^${SELECTOR_NUMBER}$`)), v.transform(Number))]),
    v.finite(),
);
const SelectorDistanceSchema = v.pipe(SelectorNumberSchema, v.minValue(0));
const SelectorLevelSchema = v.pipe(SelectorNumberSchema, v.integer(), v.minValue(0));
const SelectorCountSchema = v.pipe(
    SelectorNumberSchema,
    v.integer(),
    v.check((count) => count !== 0, "c must not be 0"),
);
const SelectorCoordinateSchema = v.pipe(
    v.union([v.number(), v.string()]),
    v.transform(String),
    v.regex(new RegExp(`^([~^](${SELECTOR_NUMBER})?|${SELECTOR_NUMBER})$`), "Invalid coordinate"),
);

// "tag=a,tag=!b" のように同じ引数を複数指定できる
const SelectorListSchema = v.pipe(
    v.union([v.string(), v.array(v.string())]),
    v.transform((value) => [value].flat()),
);
const SelectorNamesSchema = v.pipe(
    SelectorListSchema,
    v.check((list) => list.every((item) => item !== "" && item !== "!"), "Value must not be empty"),
);
const SelectorSingleNameSchema = v.pipe(
    SelectorNamesSchema,
    v.check((list) => list.filter((item) => !item.startsWith("!")).length <= 1, "Only one non-negated value is allowed"),
);

// "5", "5..10", "5..", "..10", "!5..10"
const SelectorRangeSchema = v.pipe(
    v.union([v.number(), v.string()]),
    v.transform(String),
    v.regex(/^!?(-?\d+(\.\.(-?\d+)?)?|\.\.-?\d+)$/, "Invalid range"),
    v.transform((raw) => {
        const exclude = raw.startsWith("!");
        const [min, max = min] = (exclude ? raw.slice(1) : raw).split("..");
        return { min: min ? Number(min) : undefined, max: max ? Number(max) : undefined, exclude };
    }),
);

const HasItemSchema = v.pipe(
    v.strictObject({
        item: v.pipe(
            v.string(),
            v.nonEmpty(),
            v.transform((item) => (item.includes(":") ? item : `minecraft:${item}`)),
        ),
        quantity: v.optional(SelectorRangeSchema, "1.."),
        location: v.optional(
            v.picklist([
                "slot.weapon.mainhand",
                "slot.weapon.offhand",
                "slot.armor.head",
                "slot.armor.chest",
                "slot.armor.legs",
                "slot.armor.feet",
                "slot.armor.body",
                "slot.hotbar",
                "slot.inventory",
                "slot.enderchest",
            ]),
        ),
        slot: v.optional(SelectorRangeSchema),
    }),
    v.check((condition) => condition.slot === undefined || condition.location !== undefined, "slot requires location"),
);

const PropertyValueSchema = v.union([v.string(), v.number(), v.boolean()]);
const HasPropertySchema = v.record(
    v.string(),
    v.pipe(
        v.union([PropertyValueSchema, v.array(PropertyValueSchema)]),
        v.transform((value) => [value].flat().map(String)),
    ),
);

const GAME_MODES: Record<string, keyof typeof GameMode> = {
    "0": "Survival",
    s: "Survival",
    survival: "Survival",
    "1": "Creative",
    c: "Creative",
    creative: "Creative",
    "2": "Adventure",
    a: "Adventure",
    adventure: "Adventure",
    "6": "Spectator",
    spectator: "Spectator",
};

function splitNegated(list: string[] = []) {
    return {
        include: list.filter((item) => !item.startsWith("!")),
        exclude: list.filter((item) => item.startsWith("!")).map((item) => item.slice(1)),
    };
}

function toPropertyOption(key: string, raw: string): EntityQueryPropertyOptions {
    const exclude = raw.startsWith("!");
    const body = exclude ? raw.slice(1) : raw;
    // "property=ns:id" はプロパティの有無だけを調べる
    if (key === "property") return { propertyId: body, exclude };
    if (body === "true" || body === "false") return { propertyId: key, value: body === "true", exclude };

    const range = new RegExp(`^(${SELECTOR_NUMBER})?(\\.\\.)?(${SELECTOR_NUMBER})?$`).exec(body);
    const [min, dots, max] = [range?.[1], range?.[4], range?.[5]];
    if (min && max && dots) return { propertyId: key, value: { lowerBound: Number(min), upperBound: Number(max) }, exclude };
    if (min && dots) return { propertyId: key, value: { greaterThanOrEquals: Number(min) }, exclude };
    if (max && dots) return { propertyId: key, value: { lessThanOrEquals: Number(max) }, exclude };
    if (min && !max) return { propertyId: key, value: { equals: Number(min) }, exclude };
    return { propertyId: key, value: body, exclude };
}

/**
 * マイクラのセレクタ引数を EntityQueryOptions に変換する。
 * x, y, z は実行元に依存するため position に、API にない条件は個別のフィールドに出力する。
 */
export const EntityQueryOptionsSchema = v.pipe(
    v.strictObject({
        x: v.optional(SelectorCoordinateSchema),
        y: v.optional(SelectorCoordinateSchema),
        z: v.optional(SelectorCoordinateSchema),
        r: v.optional(SelectorDistanceSchema),
        rm: v.optional(SelectorDistanceSchema),
        dx: v.optional(SelectorNumberSchema),
        dy: v.optional(SelectorNumberSchema),
        dz: v.optional(SelectorNumberSchema),
        c: v.optional(SelectorCountSchema),
        type: v.optional(SelectorSingleNameSchema),
        name: v.optional(SelectorSingleNameSchema),
        family: v.optional(SelectorNamesSchema),
        namespace: v.optional(SelectorNamesSchema),
        tag: v.optional(SelectorListSchema),
        m: v.optional(
            v.pipe(
                SelectorSingleNameSchema,
                v.check((list) => list.every((mode) => Object.keys(GAME_MODES).includes(mode.replace(/^!/, ""))), "Invalid game mode"),
            ),
        ),
        l: v.optional(SelectorLevelSchema),
        lm: v.optional(SelectorLevelSchema),
        rx: v.optional(SelectorNumberSchema),
        rxm: v.optional(SelectorNumberSchema),
        ry: v.optional(SelectorNumberSchema),
        rym: v.optional(SelectorNumberSchema),
        scores: v.optional(v.record(v.string(), SelectorRangeSchema)),
        hasitem: v.optional(v.union([HasItemSchema, v.array(HasItemSchema)])),
        has_property: v.optional(v.union([HasPropertySchema, v.array(HasPropertySchema)])),
    }),
    v.transform((args) => {
        const options: EntityQueryOptions = {};

        if (args.r !== undefined) options.maxDistance = args.r;
        if (args.rm !== undefined) options.minDistance = args.rm;
        if (args.dx !== undefined || args.dy !== undefined || args.dz !== undefined) {
            options.volume = { x: args.dx ?? 0, y: args.dy ?? 0, z: args.dz ?? 0 };
        }
        if (args.c !== undefined) {
            if (args.c > 0) options.closest = args.c;
            else options.farthest = -args.c;
        }

        const type = splitNegated(args.type);
        if (type.include.length) options.type = type.include[0];
        if (type.exclude.length) options.excludeTypes = type.exclude;

        const name = splitNegated(args.name);
        if (name.include.length) options.name = name.include[0];
        if (name.exclude.length) options.excludeNames = name.exclude;

        const family = splitNegated(args.family);
        if (family.include.length) options.families = family.include;
        if (family.exclude.length) options.excludeFamilies = family.exclude;

        const namespace = splitNegated(args.namespace);
        if (namespace.include.length) options.namespaces = namespace.include;
        if (namespace.exclude.length) options.excludeNamespaces = namespace.exclude;

        // "tag=" はタグなし、"tag=!" はタグありを意味する
        const tag = splitNegated(args.tag);
        const tags = tag.include.filter(Boolean);
        const excludeTags = tag.exclude.filter(Boolean);
        if (tags.length) options.tags = tags;
        if (excludeTags.length) options.excludeTags = excludeTags;

        const mode = splitNegated(args.m);
        if (mode.include.length) options.gameMode = GameMode[GAME_MODES[mode.include[0]]];
        if (mode.exclude.length) options.excludeGameModes = mode.exclude.map((m) => GameMode[GAME_MODES[m]]);

        if (args.l !== undefined) options.maxLevel = args.l;
        if (args.lm !== undefined) options.minLevel = args.lm;
        if (args.rx !== undefined) options.maxVerticalRotation = args.rx;
        if (args.rxm !== undefined) options.minVerticalRotation = args.rxm;
        if (args.ry !== undefined) options.maxHorizontalRotation = args.ry;
        if (args.rym !== undefined) options.minHorizontalRotation = args.rym;

        if (args.scores) {
            options.scoreOptions = Object.entries(args.scores).map(
                ([objective, { min, max, exclude }]): EntityQueryScoreOptions => ({
                    objective,
                    exclude,
                    ...(min !== undefined && { minScore: min }),
                    ...(max !== undefined && { maxScore: max }),
                }),
            );
        }
        if (args.has_property) {
            options.propertyOptions = [args.has_property]
                .flat()
                .flatMap((properties) => Object.entries(properties))
                .flatMap(([key, values]) => values.map((value) => toPropertyOption(key, value)));
        }

        return {
            options,
            position: { x: args.x, y: args.y, z: args.z },
            hasItem: args.hasitem ? [args.hasitem].flat() : [],
            requireNoTags: tag.include.includes(""),
            requireAnyTag: tag.exclude.includes(""),
        };
    }),
);

// ========================================
// Form Schemas
// ========================================

// Form Actions
const AddTagActionSchema = v.object({
    typ: v.union([v.literal("at"), v.literal("add_t"), v.literal("add_tag")]),
    val: v.string(),
});

const RemoveTagActionSchema = v.object({
    typ: v.union([v.literal("rt"), v.literal("rem_t"), v.literal("remove_tag")]),
    val: v.string(),
});

const SetScoreActionSchema = v.object({
    typ: v.union([v.literal("ss"), v.literal("set_s"), v.literal("set_score")]),
    val: v.object({
        tgt: v.optional(v.string()),
        obj: v.string(),
        val: v.number(),
    }),
});

const AddScoreActionSchema = v.object({
    typ: v.union([v.literal("as"), v.literal("add_s"), v.literal("add_score")]),
    val: v.object({
        tgt: v.optional(v.string()),
        obj: v.string(),
        val: v.number(),
    }),
});

const RunCmdActionSchema = v.object({
    typ: v.union([v.literal("r"), v.literal("run"), v.literal("run_cmd"), v.literal("run_command")]),
    val: v.string(),
});

export const FormActionsSchema = v.variant("typ", [
    AddTagActionSchema,
    RemoveTagActionSchema,
    SetScoreActionSchema,
    AddScoreActionSchema,
    RunCmdActionSchema,
]);

// Form Button
const FormButtonSchema = v.object({
    txt: v.string(),
    img: v.optional(v.string()),
    act: v.optional(FormActionsSchema),
});

// Form Action
const ActionFormSchema = v.object({
    typ: v.optional(v.union([v.literal("act"), v.literal("action")])),
    ttl: v.string(),
    bdy: v.optional(v.string()),
    btn: v.array(FormButtonSchema),
});

// Form Message
export const MessageFormSchema = v.object({
    typ: v.union([v.literal("msg"), v.literal("message")]),
    ttl: v.string(),
    bdy: v.string(),
    bt1: v.object({
        txt: v.string(),
        act: v.optional(FormActionsSchema),
    }),
    bt2: v.object({
        txt: v.string(),
        act: v.optional(FormActionsSchema),
    }),
});

// Form Modal Contents
const DropdownContentSchema = v.object({
    typ: v.union([v.literal("dd"), v.literal("dropdown")]),
    lbl: v.string(),
    opt: v.array(v.string()),
    def: v.optional(v.number()),
    act: v.optional(v.string()),
});

const SliderContentSchema = v.object({
    typ: v.union([v.literal("s"), v.literal("slider")]),
    lbl: v.string(),
    min: v.number(),
    max: v.number(),
    stp: v.number(),
    def: v.optional(v.number()),
    act: v.optional(v.string()),
});

const TextFieldContentSchema = v.object({
    typ: v.union([v.literal("tf"), v.literal("textField")]),
    lbl: v.string(),
    plh: v.string(),
    def: v.optional(v.string()),
    act: v.optional(v.string()),
});

const ToggleContentSchema = v.object({
    typ: v.union([v.literal("t"), v.literal("toggle")]),
    lbl: v.string(),
    def: v.optional(v.boolean()),
    act: v.optional(v.string()),
});

const ModalContentSchema = v.variant("typ", [DropdownContentSchema, SliderContentSchema, TextFieldContentSchema, ToggleContentSchema]);

// Form Modal
const ModalFormSchema = v.object({
    typ: v.union([v.literal("mdl"), v.literal("modal")]),
    ttl: v.string(),
    cnt: v.array(ModalContentSchema),
});

export const FormSchema = v.variant("typ", [ActionFormSchema, MessageFormSchema, ModalFormSchema]);

// ========================================
// Script Event Schemas
// ========================================

export const ExplosionSchema = v.object({
    radius: v.number(),
    location: v.optional(LocationSchema),
    dimension: v.optional(v.string()),
    options: v.optional(
        v.object({
            allow_under_water: v.optional(v.boolean()),
            breaks_blocks: v.optional(v.boolean()),
            causes_fire: v.optional(v.boolean()),
        }),
    ),
});

export const ImpulseSchema = v.object({
    clear_velocity: v.optional(v.boolean()),
    vector: VectorSchema,
});

export const KnockbackSchema = v.object({
    horizontal_force: v.tuple([v.number(), v.number()]),
    vertical_strength: v.number(),
});

export const TeleportSchema = v.object({
    location: LocationSchema,
    rotation: v.optional(v.tuple([v.union([v.number(), v.string()]), v.union([v.number(), v.string()])])),
    dimension: v.optional(v.string()),
});

export const SpawnEntitySchema = v.object({
    id: v.string(),
    name: v.optional(v.string()),
    location: LocationSchema,
    dimension: v.optional(v.string()),
    fire: v.optional(v.number()),
});

const EnchantmentSchema = v.object({
    name: v.string(),
    level: v.optional(v.number()),
});

export const SpawnItemSchema = v.object({
    item: v.string(),
    name: v.optional(v.string()),
    amount: v.optional(v.number()),
    lore: v.optional(v.array(v.string())),
    enchants: v.optional(v.array(EnchantmentSchema)),
    can_place_on: v.optional(v.array(v.string())),
    can_destroy: v.optional(v.array(v.string())),
    lock: v.optional(v.string()),
    keep_on_death: v.optional(v.boolean()),
    location: LocationSchema,
    dimension: v.optional(v.string()),
    clear_velocity: v.optional(v.boolean()),
});

const ShootBaseEntries = {
    id: v.string(),
    nameTag: v.optional(v.string()),
    fire: v.optional(v.number()),
    location: LocationSchema,
    vector: VectorSchema,
    facing: LocationSchema,
    speed: v.optional(v.number()),
    dimension: v.optional(v.string()),
};

export const ShootSchema = v.union([
    v.object({
        ...ShootBaseEntries,
        facing: v.optional(v.never()),
    }),
    v.object({
        ...ShootBaseEntries,
        vector: v.optional(v.never()),
    }),
]);

export const TitleSchema = v.object({
    title: v.string(),
    subtitle: v.optional(v.string()),
    options: v.optional(
        v.object({
            in: v.number(),
            out: v.number(),
            stay: v.number(),
        }),
    ),
});

export const SetItemSchema = v.object({
    id: v.string(),
    name: v.optional(v.string()),
    amount: v.optional(v.number()),
    slot: v.optional(v.number()),
    lore: v.optional(v.array(v.string())),
    enchants: v.optional(v.array(EnchantmentSchema)),
    can_place_on: v.optional(v.array(v.string())),
    can_destroy: v.optional(v.array(v.string())),
    lock: v.optional(v.string()),
    keep_on_death: v.optional(v.boolean()),
});

export const GetItemSchema = v.object({
    slot: v.optional(v.number()),
    minimize: v.optional(v.boolean()),
});

export const CallSchema = v.object({
    name: v.string(),
    args: v.optional(v.record(v.string(), v.any())),
});

export const DelaySchema = v.object({
    command: v.string(),
    ticks: v.number(),
});

export const ScreenSchema = v.variant("type", [
    v.object({
        type: v.union([v.literal("r"), v.literal("l")]),
        text: v.optional(v.string()),
    }),
    v.object({
        type: v.union([v.literal("tl"), v.literal("t"), v.literal("tr"), v.literal("bl"), v.literal("br")]),
        index: v.optional(v.pipe(v.number(), v.minValue(1), v.maxValue(5))),
        text: v.optional(v.string()),
    }),
    v.object({
        type: v.literal("bb"),
        index: v.optional(v.pipe(v.number(), v.minValue(1), v.maxValue(5))),
        current: v.optional(v.union([v.string(), v.pipe(v.number(), v.minValue(0), v.maxValue(255))])),
        text: v.optional(v.string()),
    }),
    v.object({
        type: v.literal("ca"),
    }),
]);

export const ParticleVector3Schema = v.object({
    x: v.number(),
    y: v.number(),
    z: v.number(),
});

export const ParticleRgbaSchema = v.object({
    r: v.number(),
    g: v.number(),
    b: v.number(),
    a: v.optional(v.number()),
});

export const ParticleSchema = v.object({
    id: v.string(),
    location: v.optional(LocationSchema),
    variables: v.optional(v.record(v.string(), v.union([v.number(), ParticleRgbaSchema, ParticleVector3Schema]))),
});

// ========================================
// Macro Schemas
// ========================================

// Tag Macro
export const TagMacroSchema = v.object({
    tag: v.string(),
});

// Score Macro
export const ScoreMacroSchema = v.object({
    score: v.string(),
});

// Velocity Macro
export const VelocityMacroSchema = v.object({
    velocity: v.union([v.literal("x"), v.literal("y"), v.literal("z"), v.literal("xy"), v.literal("xz"), v.literal("yz"), v.literal("xyz")]),
});

// Calc Macro
export const CalcMacroSchema = v.object({
    calc: v.string(),
});

// Selector Macro
export const SelectorMacroSchema = v.object({
    selector: v.string(),
});

// If (Conditional) Macro
export const IfMacroSchema = v.object({
    if: v.tuple([
        v.pipe(v.string(), v.regex(/(.*?)(=|<|<=|!=)(.*)/, "Invalid condition format: =, <, <=, !=")), // condition
        v.union([v.string(), v.number(), v.boolean()]), // true value
        v.optional(v.union([v.string(), v.number(), v.boolean()])), // false value
    ]),
});

// Repeat Macro
export const RepeatMacroSchema = v.object({
    repeat: v.tuple([
        v.string(), // text
        v.number(), // count
    ]),
});

// Match Macro
export const MatchMacroSchema = v.object({
    match: v.tupleWithRest([v.number()], v.union([v.string(), v.number(), v.boolean()])),
});

// Pos Macro
export const PosMacroSchema = v.object({
    pos: v.union([v.string(), v.tuple([v.string(), v.number(), v.number(), v.number()]), v.tuple([v.string(), v.number()])]),
});

// Void Macro
export const VoidMacroSchema = v.object({
    void: v.string(),
});

// Fallback Macro
export const FallbackMacroSchema = v.object({
    fallback: v.tuple([
        v.union([v.string(), v.number(), v.boolean()]), // macro to expand
        v.union([v.string(), v.number(), v.boolean()]), // fallback value
    ]),
});

/**
 * - at
 * - concat
 * - starts_with
 * - ends_with
 * - includes
 * - index_of
 * - repeat
 * - replace
 * - replace_all
 * - slice
 * - lower_case
 * - upper_case
 * - trim
 * - trim_end
 * - trim_start
 * - pad_start
 * - pad_end
 * - length
 */
export const StrMacroAtSchema = v.strictTuple([v.string(), v.literal("at"), v.number()]);
export const StrMacroConcatSchema = v.tupleWithRest([v.string(), v.literal("concat")], v.string());
export const StrMacroStartsWithSchema = v.strictTuple([v.string(), v.literal("starts_with"), v.string(), v.string(), v.optional(v.string())]);
export const StrMacroEndsWithSchema = v.strictTuple([v.string(), v.literal("ends_with"), v.string(), v.string(), v.optional(v.string())]);
export const StrMacroIncludesSchema = v.strictTuple([v.string(), v.literal("includes"), v.string(), v.string(), v.optional(v.string())]);
export const StrMacroIndexOfSchema = v.strictTuple([v.string(), v.literal("index_of"), v.string()]);
export const StrMacroRepeatSchema = v.strictTuple([v.string(), v.literal("repeat"), v.number()]);
export const StrMacroReplaceSchema = v.strictTuple([v.string(), v.literal("replace"), v.string(), v.string()]);
export const StrMacroReplaceAllSchema = v.strictTuple([v.string(), v.literal("replace_all"), v.string(), v.string()]);
export const StrMacroSliceSchema = v.strictTuple([v.string(), v.literal("slice"), v.number(), v.optional(v.number())]);
export const StrMacroLowerCaseSchema = v.strictTuple([v.string(), v.literal("lower_case")]);
export const StrMacroUpperCaseSchema = v.strictTuple([v.string(), v.literal("upper_case")]);
export const StrMacroTrimSchema = v.strictTuple([v.string(), v.literal("trim")]);
export const StrMacroTrimEndSchema = v.strictTuple([v.string(), v.literal("trim_end")]);
export const StrMacroTrimStartSchema = v.strictTuple([v.string(), v.literal("trim_start")]);
export const StrMacroPadStartSchema = v.strictTuple([
    v.union([v.string(), v.number()]),
    v.literal("pad_start"),
    v.number(),
    v.optional(v.union([v.string(), v.number()])),
]);
export const StrMacroPadEndSchema = v.strictTuple([
    v.union([v.string(), v.number()]),
    v.literal("pad_end"),
    v.number(),
    v.optional(v.union([v.string(), v.number()])),
]);
export const StrMacroLengthSchema = v.strictTuple([v.string(), v.literal("length")]);

export const StrMacroSchema = v.object({
    str: v.union([
        StrMacroAtSchema,
        StrMacroConcatSchema,
        StrMacroStartsWithSchema,
        StrMacroEndsWithSchema,
        StrMacroIncludesSchema,
        StrMacroIndexOfSchema,
        StrMacroRepeatSchema,
        StrMacroReplaceSchema,
        StrMacroReplaceAllSchema,
        StrMacroSliceSchema,
        StrMacroLowerCaseSchema,
        StrMacroUpperCaseSchema,
        StrMacroTrimSchema,
        StrMacroTrimEndSchema,
        StrMacroTrimStartSchema,
        StrMacroPadStartSchema,
        StrMacroPadEndSchema,
        StrMacroLengthSchema,
    ]),
});

// ========================================
// Slash Command Schemas
// ========================================

// se Command
export const ScriptEventCommandSchema = v.tupleWithRest(
    [v.string()], // id
    v.string(), // args
);

// exec Command
export const ExecCommandSchema = v.tupleWithRest(
    [v.custom<Entity[]>((e) => ((e as Entity[]).length > 0 ? (e as Entity[])[0] instanceof Entity : true)), v.string()], // target, id
    v.string(), // args
);

// ========================================
// Type Exports
// ========================================

export type FormActions = v.InferOutput<typeof FormActionsSchema>;
export type Form = v.InferOutput<typeof FormSchema>;
export type Explosion = v.InferOutput<typeof ExplosionSchema>;
export type Impulse = v.InferOutput<typeof ImpulseSchema>;
export type Knockback = v.InferOutput<typeof KnockbackSchema>;
export type Teleport = v.InferOutput<typeof TeleportSchema>;
export type SpawnEntity = v.InferOutput<typeof SpawnEntitySchema>;
export type SpawnItem = v.InferOutput<typeof SpawnItemSchema>;
export type Shoot = v.InferOutput<typeof ShootSchema>;
export type Title = v.InferOutput<typeof TitleSchema>;
export type SetItem = v.InferOutput<typeof SetItemSchema>;
export type GetItem = v.InferOutput<typeof GetItemSchema>;
export type Call = v.InferOutput<typeof CallSchema>;
export type Delay = v.InferOutput<typeof DelaySchema>;
export type Screen = v.InferOutput<typeof ScreenSchema>;
export type EntitySelectorQuery = v.InferOutput<typeof EntityQueryOptionsSchema>;
export type TagMacro = v.InferOutput<typeof TagMacroSchema>;
export type ScoreMacro = v.InferOutput<typeof ScoreMacroSchema>;
export type VelocityMacro = v.InferOutput<typeof VelocityMacroSchema>;
export type CalcMacro = v.InferOutput<typeof CalcMacroSchema>;
export type SelectorMacro = v.InferOutput<typeof SelectorMacroSchema>;
export type IfMacro = v.InferOutput<typeof IfMacroSchema>;
export type RepeatMacro = v.InferOutput<typeof RepeatMacroSchema>;
export type MatchMacro = v.InferOutput<typeof MatchMacroSchema>;
export type PosMacro = v.InferOutput<typeof PosMacroSchema>;
export type FallbackMacro = v.InferOutput<typeof FallbackMacroSchema>;
export type ScriptEventCommand = v.InferOutput<typeof ScriptEventCommandSchema>;
export type ExecCommand = v.InferOutput<typeof ExecCommandSchema>;
