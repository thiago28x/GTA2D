import { DISCLOSURES, objectiveTriggers } from "../shared/mission-presentation.js";
import { chatterGroups } from "../shared/mission-chatter.js";

// Studio edits only overrides. Untouched lines keep following the shared defaults.
export function appendPresentation(list, step, { filter, index, element, avatar, action, changed, refresh }) {
  const triggers = objectiveTriggers(step);
  if (!triggers) return;
  const groups = chatterGroups(step);
  const showObjectives = !filter || filter === "objective" || filter === "phone";
  const smsOnly = filter === "sms";
  if (!showObjectives && !smsOnly && !(filter === "dialogue" && groups)) return;
  if (smsOnly && !step.presentation?.sms) return;

  function set(section, key, value) {
    const config = step.presentation ??= {};
    const overrides = config[section] ??= {};
    if (value === undefined) delete overrides[key];
    else overrides[key] = value;
    if (!Object.keys(overrides).length) delete config[section];
    if (!Object.keys(config).length) delete step.presentation;
    changed();
  }
  function field(label, value, edit) {
    const input = element("textarea");
    input.setAttribute("aria-label", label);
    input.rows = 2;
    input.maxLength = 240;
    input.value = value;
    input.oninput = () => edit(input.value);
    return input;
  }
  const panel = element("section", null, "presentation");
  const stepName = "Step " + (index + 1);
  if (showObjectives || smsOnly) {
    if (triggers.explicit && !smsOnly) {
      const control = element("label", null, "pickrow");
      const select = element("select");
      for (const key of DISCLOSURES) select.add(new Option(key[0].toUpperCase() + key.slice(1), key));
      select.value = step.presentation?.disclosure ?? "surprise";
      select.onchange = () => {
        const config = step.presentation ??= {};
        if (select.value === "surprise") delete config.disclosure;
        else config.disclosure = select.value;
        if (!Object.keys(config).length) delete step.presentation;
        refresh();
      };
      control.append(element("strong", "Encounter disclosure"), select);
      panel.append(control);
    }
    const updates = element("details");
    updates.open = !!groups || smsOnly;
    updates.append(element("summary", (smsOnly ? "Triggered SMS · " : "Conditional updates · ") + stepName));
    for (const [key, trigger] of Object.entries(triggers)) {
      if (DISCLOSURES.includes(key) || (smsOnly && step.presentation?.sms?.[key] == null)) continue;
      const row = element("div", null, "response");
      const head = element("div", null, "pickrow");
      function draw() {
        const override = step.presentation?.objectives?.[key];
        const value = override ?? trigger.text;
        head.replaceChildren(element("strong", trigger.title));
        const message = step.presentation?.sms?.[key];
        const sms = action(message != null ? "Remove SMS" : "+ SMS", () => {
          set("sms", key, message != null ? undefined : "");
          if (smsOnly && message != null) return refresh();
          draw();
          row.querySelector(".event-sms textarea")?.focus();
        });
        head.append(sms);
        row.replaceChildren(head);
        if (message != null) {
          const label = element("label", null, "event-sms");
          label.append(element("small", "SMS from the mission giver · Once per inbox"),
            field("SMS · " + trigger.title, message, v => set("sms", key, v)));
          row.append(label);
        }
        if (smsOnly) return;
        if (value != null) {
          head.append(action(override != null ? "Reset" : "Edit", () => {
            if (override != null) set("objectives", key, undefined);
            else set("objectives", key, value);
            draw();
            row.querySelector(":scope > textarea")?.select();
          }));
        } else head.append(action("+ Add update", () => {
          set("objectives", key, step.label);
          draw();
          row.querySelector(":scope > textarea").select();
        }));
        if (override != null) row.append(field(trigger.title, value, v => set("objectives", key, v)));
        else if (value) row.append(element("p", value));
      }
      draw();
      updates.append(row);
    }
    panel.append(updates);
  }
  if (groups && (!filter || filter === "dialogue")) {
    const reactions = element("details");
    reactions.append(element("summary", "Reactive dialogue · " + Object.keys(groups).length + " triggers · " + stepName),
      element("p", "One variation plays when triggered. Urgent dialogue takes priority. Remove all variations to mute a trigger.", "hint"));
    for (const [key, group] of Object.entries(groups)) {
      const block = element("details", null, "response");
      const summary = element("summary");
      block.append(summary);
      const lines = () => step.presentation?.chatter?.[key] ?? group.lines;
      function title() {
        const n = lines().length;
        summary.textContent = group.title + " · " + (n ? n + (n === 1 ? " line" : " lines") : "Muted") +
          (group.repeat ? " · Repeatable" : "");
      }
      function draw() {
        title();
        block.replaceChildren(summary);
        if (!block.open) return;
        lines().forEach((line, i) => {
          const row = element("div", null, "variation");
          const who = line.split(" · ")[0];
          const face = who === "Travis" ? avatar("travis-philips") : element("span", who === "You" ? "You" : "NPC", "cast-face");
          const input = field(group.title + " · " + (i + 1), line, text => {
            const next = [...lines()];
            next[i] = text;
            set("chatter", key, next);
          });
          const remove = action("×", () => {
            set("chatter", key, lines().filter((_, j) => i !== j));
            draw();
          });
          remove.setAttribute("aria-label", "Remove variation " + (i + 1));
          row.append(face, input, remove);
          block.append(row);
        });
        if (lines().length < 6) block.append(action("+ Variation", () => {
          set("chatter", key, [...lines(), ""]);
          draw();
          block.querySelectorAll("textarea")[lines().length - 1].focus();
        }));
        block.append(action("Restore defaults", () => { set("chatter", key, undefined); draw(); }));
      }
      title();
      block.ontoggle = draw;
      reactions.append(block);
    }
    panel.append(reactions);
  }
  list.append(panel);
}
