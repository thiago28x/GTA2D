const lines = {
  ride: ["Travis · Why does the glove box have a lock on the INSIDE?", "Travis · You smell fish? Good. Keep telling yourself it’s fish."],
  first: ["Travis · Bikes! They want the crate. You drive, I shoot!"],
  lull: ["You · Who the hell were those guys?"],
  wave: ["You · More bikes! Who the hell did you piss off?", "Travis · Oh, good. They brought the whole damn club!"],
  demand: ["Biker · Pull over or we peel this van like a can!", "Biker · Give us the box and keep your teeth!"],
  miss: ["You · That was my mirror, asshole!", "Travis · That one parted my hair!"],
  hit: ["Travis · They’re punching holes in the cooler!", "You · I can see daylight through the door!"],
  down: ["Travis · One down! Watch the road!", "You · There goes his bike!", "Travis · Eat asphalt, jackass!"],
  smoke: ["You · That’s smoke, Travis. We’re losing the engine!"],
  critical: ["Travis · The crate’s coming apart! Get us out!"],
  stuck: ["Travis · Hit the gas! We’re sitting ducks!", "You · I’m trying! Get ’em off my bumper!"],
  lead: ["Travis · We’re pulling away. Floor it!"],
  escaped: ["You · Mirrors are clear. How’s the box?"],
  cleared: ["Travis · That’s the last one. My ears are ringing."],
  finish: ["Travis · There’s Sundial. Park it in the green bay!"],
  hurry: ["Travis · The ice is slush! Move, move, MOVE!"],
  recover: ["Travis · Wrong way! Get back in Redban’s van!"],
};

// Trigger definitions are shared with Studio. The driving adapter supplies
// events, while the cue queue owns priority, expiry and repeat behavior.
const group = (key, title, priority = 1, ttl = 2.5, repeat = false) =>
  ({ title, priority, ttl, repeat, lines: lines[key] });
const delivery = {
  ride: group("ride", "First four seconds of the drive", 1, 7),
  first: group("first", "First ambush", 9, 5),
  lull: group("lull", "First pursuit broken", 7, 2.5),
  wave: group("wave", "Reinforcements", 9, 5),
  demand: group("demand", "Biker within 14 m"),
  miss: group("miss", "Shot misses", 3),
  hit: group("hit", "Cargo hit", 4),
  down: group("down", "Biker down", 6, 3.5, true),
  smoke: group("smoke", "Van at 55% health", 7),
  critical: group("critical", "Cargo at 40%", 8),
  stuck: group("stuck", "Stopped under fire · 12 s cooldown", 5, 2.5, true),
  lead: group("lead", "Pulling away", 3),
  escaped: group("escaped", "Escaped the pursuit", 9, 4),
  cleared: group("cleared", "All attackers defeated", 9, 4),
  finish: group("finish", "Within 58 m after pursuit", 5),
  hurry: group("hurry", "12 seconds left", 7),
  recover: group("recover", "Left the van", 10, 2.5, true),
};
export function chatterGroups(step) {
  return step.modifiers?.docksideStage === "delivery" ? delivery : null;
}
export { delivery as deliveryChatter };

// A single pending cue, scoped to a step. Do not replay stale reactions after
// a pause, a change of scene, or higher-priority dialogue.
export function createReactionQueue(groups, overrides, random = Math.random) {
  const said = new Set(), turns = new Map();
  let pending, next = 0;
  function cue(key, now) {
    const group = groups[key];
    if (!group || said.has(key) || overrides?.[key]?.length === 0) return;
    if (pending && pending.until >= now && pending.priority >= group.priority) return;
    pending = { key, priority: group.priority, until: now + group.ttl };
  }
  function take(now) {
    if (!pending || now < next) return;
    const { key, until } = pending;
    pending = null;
    if (now > until) return;
    const group = groups[key], options = overrides?.[key] ?? group.lines;
    const index = turns.get(key) ?? Math.floor(random() * options.length);
    turns.set(key, (index + 1) % options.length);
    if (!group.repeat) said.add(key);
    next = now + 3.2;
    return { text: options[index], until };
  }
  function interrupt() {
    pending = null;
    next = 0;
  }
  return { cue, take, interrupt };
}
