const mockWorldGetPlayers = jest.fn();
const mockGetPlayers = jest.fn();
const mockGetEntities = jest.fn();
const mockGetDimension = jest.fn((_id: string) => ({ getPlayers: mockGetPlayers, getEntities: mockGetEntities }));

jest.mock(
    "@minecraft/server",
    () => ({
        world: { getDimension: (id: string) => mockGetDimension(id), getPlayers: (options: unknown) => mockWorldGetPlayers(options) },
        GameMode: { Survival: "Survival", Creative: "Creative", Adventure: "Adventure", Spectator: "Spectator" },
        EquipmentSlot: {},
        Entity: class {},
    }),
    { virtual: true },
);
jest.mock("../../src/lib/Macro.js", () => ({ Macro: {} }));
jest.mock("bedrock-eson", () => ({}), { virtual: true });

import { entityQuerySelector, parseEntitySelector } from "../../src/utils/entityQuerySelector.js";

function createEntity(x: number, items: { typeId: string; amount: number }[] = [], tags: string[] = []): any {
    return {
        location: { x, y: 0, z: 0 },
        getTags: () => tags,
        isEntity: () => true,
        isPlayer: () => false,
        getComponent: (id: string) =>
            id === "inventory" ? { container: { size: items.length, getItem: (slot: number) => items[slot] } } : undefined,
    };
}

function createSource(): any {
    return { ...createEntity(0), dimension: { getPlayers: mockGetPlayers, getEntities: mockGetEntities } };
}

beforeEach(() => {
    jest.clearAllMocks();
});

describe("parseEntitySelector", () => {
    it("converts selector arguments into EntityQueryOptions", () => {
        const { variable, options, position } = parseEntitySelector(
            '@e[x=~,y=64, r=10,rm=2,c=-3,type=!player,type=!item,name="a,b]",tag=a,tag=!b,m=!c,l=30,lm=10,scores={capi:health=5..,"my obj"=!..3}]',
        );

        expect(variable).toBe("e");
        expect(position).toEqual({ x: "~", y: "64", z: undefined });
        expect(options).toEqual({
            maxDistance: 10,
            minDistance: 2,
            farthest: 3,
            excludeTypes: ["player", "item"],
            name: "a,b]",
            tags: ["a"],
            excludeTags: ["b"],
            excludeGameModes: ["Creative"],
            maxLevel: 30,
            minLevel: 10,
            scoreOptions: [
                { objective: "capi:health", minScore: 5, exclude: false },
                { objective: "my obj", maxScore: 3, exclude: true },
            ],
        });
    });

    it("converts has_property and hasitem conditions", () => {
        const { options, hasItem } = parseEntitySelector(
            "@e[has_property={property=!a:b,a:c=1..2,a:d=!true},hasitem=[{item=apple},{item=a:stick,quantity=0}]]",
        );

        expect(options.propertyOptions).toEqual([
            { propertyId: "a:b", exclude: true },
            { propertyId: "a:c", value: { lowerBound: 1, upperBound: 2 }, exclude: false },
            { propertyId: "a:d", value: true, exclude: true },
        ]);
        expect(hasItem).toEqual([
            { item: "minecraft:apple", quantity: { min: 1, max: undefined, exclude: false } },
            { item: "a:stick", quantity: { min: 0, max: 0, exclude: false } },
        ]);
    });

    it.each(["Steve", "@x", "@e[", "@e[foo=1]", "@e[c=0]", "@e[r=]", "@e[type=cow,type=pig]", "@a[type=cow]", '@e[name="a]', "@e[r=1]x"])(
        "rejects %s",
        (selector) => {
            expect(() => parseEntitySelector(selector)).toThrow();
        },
    );
});

describe("entityQuerySelector", () => {
    it("searches every dimension only when no positional argument is given", () => {
        mockGetEntities.mockReturnValue([]);
        entityQuerySelector("@e", createSource());
        expect(mockGetDimension.mock.calls.map(([id]) => id)).toEqual(["overworld", "nether", "the_end"]);

        mockGetDimension.mockClear();
        entityQuerySelector("@e[r=5]", createSource());
        expect(mockGetDimension).not.toHaveBeenCalled();
        expect(mockGetEntities).toHaveBeenLastCalledWith({ maxDistance: 5, location: { x: 0, y: 0, z: 0 } });
    });

    it("applies the count limit after item and tag filters", () => {
        const near = createEntity(1);
        const middle = createEntity(2, [{ typeId: "minecraft:apple", amount: 2 }]);
        const far = createEntity(3, [{ typeId: "minecraft:apple", amount: 5 }], ["x"]);
        mockGetEntities.mockImplementation(() => [far, near, middle]);

        expect(entityQuerySelector("@e[c=1,hasitem={item=apple}]", createSource())).toEqual([middle]);
        expect(entityQuerySelector("@e[c=-1]", createSource())).toEqual([far]);
        expect(entityQuerySelector("@e[c=1,tag=!]", createSource())).toEqual([far]);
        expect(entityQuerySelector("@e[r=9,hasitem={item=apple,quantity=!3..}]", createSource())).toEqual([near, middle]);
    });

    it("selects the nearest player with @p", () => {
        const near = createEntity(1);
        mockGetPlayers.mockReturnValue([createEntity(9), near]);

        expect(entityQuerySelector("@p", createSource())).toEqual([near]);
    });

    it("returns the source for @s only when it matches", () => {
        const source = { ...createSource(), matches: (options: { type?: string }) => options.type !== "cow" };

        expect(entityQuerySelector("@s", source)).toEqual([source]);
        expect(entityQuerySelector("@s[type=cow]", source)).toEqual([]);
        expect(entityQuerySelector("@s", undefined)).toEqual([]);
    });
});
