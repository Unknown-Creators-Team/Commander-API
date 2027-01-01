import { ButtonState, InputButton, world } from "@minecraft/server";
import config from "data/config.js";
import { addTagsArray } from "utils";

world.afterEvents.playerButtonInput.subscribe((playerButtonInput) => {
    const { player, button, newButtonState: state } = playerButtonInput;

    const data = {
        button: getButton(button),
        state: getButtonState(state)
    };

    player.addTagWillRemove(`capi:${config.events.playerButtonInput.name}`);
    addTagsArray(player, config.events.playerButtonInput.name, data);

    console.log(`Player ${player.name} pressed button ${data.button} with state ${data.state}`);
});

function getButton(button: InputButton) {
    if (button === InputButton.Jump) return "jump";
    if (button === InputButton.Sneak) return "sneak";
    else return "unknown";
}

function getButtonState(state: ButtonState) {
    if (state === ButtonState.Pressed) return "press";
    if (state === ButtonState.Released) return "release";
    else return "unknown";
}