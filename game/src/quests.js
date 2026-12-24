// Wanderfall quests: a six-leg main story that walks the player
// around the whole island, then endless courier commissions from
// the notice boards so the world stays worth crossing.

import { landmark, dist } from "./world.js";

export const MAIN_QUESTS = [
  {
    id: "parcel", title: "A Parcel for the Port",
    giver: "village", giverName: "Elder Maren",
    target: "port", targetName: "Harbormaster Cole",
    item: "sealed parcel",
    brief: "Elder Maren needs this parcel at Port Azure before the tide turns.",
    thanks: "Right on time, courier. The tide thanks you too.",
    coins: 40, rep: 1,
  },
  {
    id: "lamp-oil", title: "Oil for the Great Lamp",
    giver: "port", giverName: "Harbormaster Cole",
    target: "lighthouse", targetName: "Keeper Wren",
    item: "cask of lamp oil",
    brief: "The lighthouse is running dry. Carry this oil down the coast road.",
    thanks: "The lamp will burn bright tonight because of you.",
    coins: 55, rep: 1,
  },
  {
    id: "herbs", title: "Pinewood Herbs",
    giver: "lighthouse", giverName: "Keeper Wren",
    target: "farm", targetName: "Farmer June",
    item: "bundle of shore herbs",
    brief: "June at Sunspire Farm brews these into tonic for the harvest hands.",
    thanks: "Fresh as the sea breeze. Take these coins, and an apple.",
    coins: 70, rep: 1,
  },
  {
    id: "frost-crystal", title: "A Crystal from Frostpeak",
    giver: "farm", giverName: "Farmer June",
    target: "frostpeak", targetName: "Miner Bram",
    item: "letter of credit",
    brief: "Bram mines frost crystals up north. My letter will settle the price.",
    thanks: "June's credit is good as gold. The crystal is yours to carry on.",
    coins: 90, rep: 2,
  },
  {
    id: "relic", title: "The Dune Relic",
    giver: "frostpeak", giverName: "Miner Bram",
    target: "ruins", targetName: "Scholar Ilya",
    item: "frost crystal",
    brief: "Ilya studies the Dune Ruins. A frost crystal will open the sealed door.",
    thanks: "It fits! Behind that door lay the Ember Relic, warm as a heartbeat.",
    coins: 120, rep: 2,
  },
  {
    id: "beacon", title: "Light the Ember Beacon",
    giver: "ruins", giverName: "Scholar Ilya",
    target: "volcano", targetName: "the Ember Shrine",
    item: "Ember Relic",
    brief: "Carry the relic to the shrine on Emberfall and light the beacon for all Aurel.",
    thanks: "The beacon burns. Every road on the island leads home tonight.",
    coins: 200, rep: 3,
  },
];

const COMMISSION_ITEMS = [
  "crate of apples", "bundle of letters", "sack of wheat", "jar of honey",
  "roll of sailcloth", "box of tools", "basket of eggs", "cask of cider",
  "stack of firewood", "bag of seed grain", "wheel of cheese", "tin of tea",
];

const COMMISSION_PEOPLE = {
  village: "Elder Maren", port: "Harbormaster Cole", lighthouse: "Keeper Wren",
  farm: "Farmer June", frostpeak: "Miner Bram", ruins: "Scholar Ilya",
  volcano: "Shrinekeeper Ash",
};

let commissionSerial = 0;

// A repeatable delivery between two different landmarks, priced by
// the distance so long crossings pay better than short hops.
export function makeCommission(rng, fromId) {
  const ids = Object.keys(COMMISSION_PEOPLE).filter((id) => id !== fromId);
  const target = ids[Math.floor(rng() * ids.length)];
  const from = landmark(fromId), to = landmark(target);
  const metres = Math.round(dist(from.x, from.y, to.x, to.y) / 10);
  commissionSerial += 1;
  const item = COMMISSION_ITEMS[Math.floor(rng() * COMMISSION_ITEMS.length)];
  return {
    id: "commission-" + commissionSerial,
    title: "Commission: " + item,
    giver: fromId, giverName: COMMISSION_PEOPLE[fromId],
    target, targetName: COMMISSION_PEOPLE[target],
    item,
    brief: "A paying delivery from " + from.name + " to " + to.name + ".",
    thanks: "Delivered in good order. The board speaks well of you.",
    coins: 25 + Math.round(metres / 4),
    rep: 1,
    repeatable: true,
  };
}

function npcPoint(name, villagers) {
  if (!villagers) return null;
  const npc = villagers.find((v) => v.name === name);
  return npc ? { x: npc.x, y: npc.y } : null;
}

export function questTargetPoint(quest, villagers) {
  const l = landmark(quest.target);
  // Emberfall's landmark point is the crater itself; the beacon
  // delivery goes to the shrine on its southern shoulder instead.
  if (quest.target === "volcano" && quest.targetName === "the Ember Shrine")
    return { x: l.x, y: l.y + 260, name: l.name };
  const npc = npcPoint(quest.targetName, villagers);
  if (npc) return { x: npc.x, y: npc.y, name: l.name };
  if (quest.target === "volcano") return { x: 4350, y: 1215, name: l.name };
  return { x: l.x, y: l.y + 60, name: l.name };
}

export function questGiverPoint(quest, villagers) {
  const l = landmark(quest.giver);
  const npc = npcPoint(quest.giverName, villagers);
  if (npc) return { x: npc.x, y: npc.y, name: l.name };
  if (quest.giver === "volcano") return { x: 4350, y: 1215, name: l.name };
  return { x: l.x, y: l.y + 60, name: l.name };
}

// What the tracker should say right now, in one readable line.
export function trackerLine(state) {
  if (state.commission && state.activeQuest)
    return "Deliveries: " + state.activeQuest.item + " + " +
      state.commission.item + " (route shows the nearer)";
  if (state.commission && state.questIndex >= MAIN_QUESTS.length)
    return "Deliver the " + state.commission.item + " to " +
      state.commission.targetName + " at " + landmark(state.commission.target).name + ".";
  const q = state.activeQuest;
  if (!q) {
    if (state.questIndex >= MAIN_QUESTS.length)
      return "Story complete — take commissions from any notice board (B).";
    const next = MAIN_QUESTS[state.questIndex];
    return "Next: speak with " + next.giverName + " at " + landmark(next.giver).name + ".";
  }
  if (state.questStage === "carrying")
    return "Deliver the " + q.item + " to " + q.targetName + " at " + landmark(q.target).name + ".";
  return q.title;
}

export function rankForRep(rep) {
  if (rep >= 14) return "Legend of the Roads";
  if (rep >= 9) return "Master Courier";
  if (rep >= 5) return "Trusted Courier";
  if (rep >= 2) return "Road Courier";
  return "New Courier";
}
