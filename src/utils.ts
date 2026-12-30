/**
 *
 * ░█████╗░░█████╗░███╗░░░███╗███╗░░░███╗░█████╗░███╗░░██╗██████╗░███████╗██████╗░  ░█████╗░██████╗░██╗
 * ██╔══██╗██╔══██╗████╗░████║████╗░████║██╔══██╗████╗░██║██╔══██╗██╔════╝██╔══██╗  ██╔══██╗██╔══██╗██║
 * ██║░░╚═╝██║░░██║██╔████╔██║██╔████╔██║███████║██╔██╗██║██║░░██║█████╗░░██████╔╝  ███████║██████╔╝██║
 * ██║░░██╗██║░░██║██║╚██╔╝██║██║╚██╔╝██║██╔══██║██║╚████║██║░░██║██╔══╝░░██╔══██╗  ██╔══██║██╔═══╝░██║
 * ╚█████╔╝╚█████╔╝██║░╚═╝░██║██║░╚═╝░██║██║░░██║██║░╚███║██████╔╝███████╗██║░░██║  ██║░░██║██║░░░░░██║
 * ░╚════╝░░╚════╝░╚═╝░░░░░╚═╝╚═╝░░░░░╚═╝╚═╝░░╚═╝╚═╝░░╚══╝╚═════╝░╚══════╝╚═╝░░╚═╝  ╚═╝░░╚═╝╚═╝░░░░░╚═╝
 *
 * @LICENSE MIT
 * @AUTHOR Nano
 * @AUTHOR arutaka1220
 * @LINK https://github.com/191225/Commander-API
 */

import * as Minecraft from "@minecraft/server";
import { Macro } from "./lib/Macro.js";
import ESON from "bedrock-eson";

export function bothParse(object: string): any {
    try {
        return JSON.parse(object);
    } catch {
        try {
            return ESON.parse(object);
        } catch {
            throw new Error("Failed to parse object");
        }
    }
}

export function parseFormat<T extends any>(object: string | undefined, source: Minecraft.Entity | Minecraft.Player | Minecraft.Block | undefined): T {
    return bothParse(Macro.format(source, object as any) ?? "{}") as T;
}

export const parsePos = (
    pos: string,
    source: Minecraft.Entity | Minecraft.Block | undefined,
    type: keyof Minecraft.Vector3 | "rx" | "ry",
    localPos?: [string , string, string]
): number => {
    if (pos.length <= 0) throw new Error("Position string is empty");

    const offset = (s: string): number => {
        const n = s.length === 1 ? 0 : Number(s.slice(1));
        if (Number.isNaN(n)) throw new Error(`Invalid position: ${s}`);
        return n;
    };

    // 回転
    if (type === "rx" || type === "ry") {
        if (pos.startsWith("^")) throw new Error("Cannot use ^ for rotation");
        if (pos.startsWith("~")) {
            if (!source?.isEntity()) throw new Error("~ rotation requires an entity");
            return source.getRotation()[type === "rx" ? "x" : "y"] + offset(pos);
        }
    } else if (pos.startsWith("^")) {
        // ローカル座標
        if (!source) throw new Error("^ requires a source");
        if (!localPos || !localPos.every(s => s.startsWith("^"))) {
            throw new Error("^ must be used for all of x, y, z");
        }

        const [left, up, forward] = localPos.map(offset);
        const rot = source.isEntity() ? source.getRotation() : { x: 0, y: 0 };
        const pitch = rot.x * Math.PI / 180;
        const yaw = rot.y * Math.PI / 180;
        const sy = Math.sin(yaw), cy = Math.cos(yaw);
        const sp = Math.sin(pitch), cp = Math.cos(pitch);

        const delta = {
            x: left * cy - up * sy * sp - forward * sy * cp,
            y: up * cp - forward * sp,
            z: left * sy + up * cy * sp + forward * cy * cp,
        };
        return source.location[type] + delta[type];
    } else if (pos.startsWith("~")) {
        // 相対座標
        if (!source) throw new Error("~ requires a source");
        // x, y, z のうち一部だけ ^ になっている場合を弾く
        if (localPos?.some(s => s.startsWith("^"))) throw new Error("Cannot mix ~ and ^");
        return source.location[type] + offset(pos);
    }

    // 絶対指定
    if (localPos?.some(s => s.startsWith("^")) && type !== "rx" && type !== "ry") {
        throw new Error("Cannot mix ^ with absolute coordinates");
    }
    const n = Number(pos);
    if (Number.isNaN(n)) throw new Error(`Invalid position: ${pos}`);
    return n;
};

export function parsePos2(pos: (string | number)[], source: Minecraft.Entity | Minecraft.Block | undefined) {
    if (pos.length !== 2) throw new RangeError("Position must have exactly 2 elements");
    const posStr = pos.map((v) => v.toString()) as [string, string];
    return {
        x: parsePos(posStr[0], source, "rx"),
        y: parsePos(posStr[1], source, "ry",),
    };
}

export function parsePos3(pos: (string | number)[], source: Minecraft.Entity | Minecraft.Block | undefined) {
    if (pos.length !== 3) throw new RangeError("Position must have exactly 3 elements");
    const posStr = pos.map((v) => v.toString()) as [string, string, string];
    return {
        x: parsePos(posStr[0], source, "x", posStr),
        y: parsePos(posStr[1], source, "y", posStr),
        z: parsePos(posStr[2], source, "z", posStr),
    };
}

export function calculate(expression: string): number {
    const operatorPrecedence: { [key: string]: number } = {
        "+": 1,
        "-": 1,
        "*": 2,
        "/": 2,
        "%": 2,
        "//": 2,
        "**": 3,
        "^": 3,
        sqrt: 4,
        sin: 4,
        cos: 4,
        tan: 4,
        asin: 4,
        acos: 4,
        atan: 4,
        abs: 4,
        round: 4,
        floor: 4,
        ceil: 4,
        log10: 4,
        log2: 4,
        rand: 4,
    };

    const operators: { [key: string]: (a: number, b?: number) => number } = {
        "+": (a, b = 0) => a + b,
        "-": (a, b = 0) => a - b,
        "*": (a, b = 0) => a * b,
        "/": (a, b = 1) => a / b,
        "%": (a, b = 1) => a % b,
        "//": (a, b = 1) => Math.floor(a / b),
        "**": (a, b = 1) => Math.pow(a, b),
        "^": (a, b = 1) => Math.pow(a, b),
        sqrt: (a) => Math.sqrt(a),
        sin: (a) => Math.sin(a),
        cos: (a) => Math.cos(a),
        tan: (a) => Math.tan(a),
        asin: (a) => Math.asin(a),
        acos: (a) => Math.acos(a),
        atan: (a) => Math.atan(a),
        abs: (a) => Math.abs(a),
        round: (a) => Math.round(a),
        floor: (a) => Math.floor(a),
        ceil: (a) => Math.ceil(a),
        log10: (a) => Math.log10(a),
        log2: (a) => Math.log2(a),
        rand: () => Math.random(),
    };

    expression = expression.replace(/^-\d+|\(-\d+/g, (match) => "0" + match);
    const tokens = expression.match(/\/\/|sqrt|abs|asin|acos|atan|sin|cos|tan|round|floor|ceil|log10|log2|rand|\*\*|\^|\d*\.?\d+|\S/g);
    if (!tokens) {
        throw new Error("Invalid expression");
    }
    const outputQueue: (number | string)[] = [];
    const operatorStack: string[] = [];

    tokens.forEach((token) => {
        if (!isNaN(Number(token))) {
            outputQueue.push(Number(token));
        } else if (token in operatorPrecedence) {
            while (operatorStack.length && operatorPrecedence[token] <= operatorPrecedence[operatorStack[operatorStack.length - 1]]) {
                outputQueue.push(operatorStack.pop()!);
            }
            operatorStack.push(token);
        } else if (token === "(") {
            operatorStack.push(token);
        } else if (token === ")") {
            while (operatorStack.length && operatorStack[operatorStack.length - 1] !== "(") {
                outputQueue.push(operatorStack.pop()!);
            }
            if (operatorStack.pop() !== "(") {
                throw new Error("Mismatched parentheses");
            }
        } else {
            throw new Error(`Unknown token: ${token}`);
        }
    });

    while (operatorStack.length) {
        const operator = operatorStack.pop();
        if (operator === "(" || operator === ")") {
            throw new Error("Mismatched parentheses");
        }
        outputQueue.push(operator!);
    }

    const calculationStack: number[] = [];

    outputQueue.forEach((token) => {
        if (typeof token === "number") {
            calculationStack.push(token);
        } else if (["sqrt", "abs", "asin", "acos", "atan", "sin", "cos", "tan", "round", "floor", "ceil", "log10", "log2", "rand"].includes(token)) {
            if (token === "rand") {
                const result = Math.random();
                calculationStack.push(result);
            } else {
                const a = calculationStack.pop();
                if (a === undefined) {
                    throw new Error("Invalid operation");
                }
                const result = operators[token](a);
                calculationStack.push(result);
            }
        } else {
            const b = calculationStack.pop();
            const a = calculationStack.pop();
            if (
                b === undefined ||
                (a === undefined &&
                    !["sqrt", "abs", "asin", "acos", "atan", "sin", "cos", "tan", "round", "floor", "ceil", "log10", "log2", "rand"].includes(token))
            ) {
                throw new Error("Invalid operation");
            }
            const result = operators[token](a ?? b, b);
            calculationStack.push(result);
        }
    });

    return calculationStack.pop()!;
}

export function promiseDelay(callback: (...value: any[]) => any, ...value: any[]): void {
    Promise.resolve()
        .then(() => callback(...value))
        .catch((e) => console.error(`${e}\n${e instanceof Error && e.stack}`));
}

export function removeTagsStartsWith(player: Minecraft.Player, ...tags: string[]): void {
    for (const t of player.getTags()) {
        for (const tag of tags) {
            if (t.startsWith(tag)) player.removeTag(t);
        }
    }
}

export function propertyArray(object: Record<string, string | undefined>): string[] {
    return Object.entries(object).map(([key, value]) => `${key}:${value ?? "NULL"}`);
}

export function flattenObject<T extends string | number | boolean | symbol | undefined>(obj: any, parent = ""): Record<string, T> {
    return Object.keys(obj).reduce((acc, key) => {
        const sneaky = key.replace(/[A-Z]/g, (match) => `_${match.toLowerCase()}`);
        const value = obj[key];
        const path = parent ? `${parent}.${sneaky}` : sneaky;
        if (typeof value === "object") {
            return { ...acc, ...flattenObject(value, path) };
        }
        return { ...acc, [path]: value };
    }, {});
}

export function addTagsArray(player: Minecraft.Player, namespace: string, object: any): void {
    removeTagsStartsWith(player, namespace + ".");
    const flattened = flattenObject(object);
    for (const [key, value] of Object.entries(flattened)) {
        if (value === undefined || value === null) continue;
        player.addTagWillRemove(`${namespace}.${key}:${value?.toString()}`);
    }
}