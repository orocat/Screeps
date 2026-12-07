# Screeps
Logic code for self-running creeps in the game Screeps: World
Screeps Colony AI

A self-managing colony script for Screeps. It builds and runs its own economy, scales creep bodies as the room grows, defends itself, and can scout and expand to nearby rooms.
Everything is plain JavaScript with no build step. Style is descriptive snake_case names throughout.

Features
Level system. Creep bodies and quotas scale with the room's energy capacity. Level 0 is hand-written for the bootstrap, and levels 1 to 7 are generated from a body recipe table.

Efficient economy. Harvesters saturate each source, carriers run at 1.5 to 2 per harvester, and source containers stop energy decaying on the ground.

Early replacement. A harvester's replacement starts spawning before it dies, timed to its travel distance.

Automatic building. Extensions in rings with free aisles, source containers, a controller container, spawn-area silos, towers, ramparts and roads, in priority order.

Defence. Towers, ranged soldiers with kiting, healers, ramparts, and automatic safe mode as a last resort.

Expansion. A scout maps nearby rooms and avoids towers and repeat death zones. An entourage group (harvester, carrier, builder, claimer) travels together, claims the best room and founds a spawn. Captured rooms then run their own spawner and planner.

Telemetry and CPU tools. Status report with income, spending, upgrade rate, ETA to the next RCL, and a per-section CPU profile.

Installation
Copy every .js file into your Screeps script folder (the in-game editor, or a synced folder).
Keep them in one flat folder. require('spawner') resolves by file name, so no subfolders.
Each file must end with module.exports = <name>;. A missing export line gives X is not a function errors.

The main spawn is expected to be called Hub. If it isn't, the first spawn found is used.
main.js is the entry point. Nothing else needs wiring.

File overview

Core

File	Purpose
main.js	Game loop. Runs defence, spawner, planner, towers and expansion per tick, then every creep, then status. Times each section into global.cpu_profile.

spawner.js	Level configs, body recipes, spawn priority, early harvester replacement, starvation fallback, per-room levels.

planner.js	Staggered construction planning (one step every 5 ticks).

cache.js	Per-tick memoization of find calls, creep lists by role, and spawn lookup.

status.js	Console report and telemetry.

move.js	Wrapper around creep.moveTo that draws a coloured path line per role.

Structures and planning

File	Purpose

extensions.js	Extension rings at distance 2, 4 and 6 from the spawn, with the four straight-line gate tiles left open and aisles at 3 and 5.

sources.js	One container beside each source. Harvesters stand on it.

depot.js	A container beside the controller. Upgraders stand next to it.

silos.js	Spawn-area containers (range 8 to 11 from the spawn) used by builders, upgraders and repairers.

towers.js	Tower placement on aisle corners, plus tower behaviour (attack, heal, repair).

defence.js	Auto safe mode, rampart planning and rampart target hits per RCL.

energy.js	Shared pickup logic for builders, upgraders and repairers.

Creep roles

Role	Behaviour

all_rounder	Recovery role. Harvests, fills the spawn, then upgrades.

harvester	Stands on the source container and mines.

carrier	Collects from source containers and piles. Delivers to spawn and extensions, towers, controller container, then silos. Drops energy beside the spawn if everything is full.

upgrader	Stands at the controller container and upgrades. Falls back to fetching energy if there is no container.

builder	Builds by priority. With nothing to build, it works as a temporary carrier.

repairer	Repairs roads, containers and ramparts. With nothing to repair, it works as a temporary carrier.

soldier	Ranged attacker. Targets healers first, kites melee enemies, uses mass attack when it pays off.

healer	Heals wounded creeps and follows soldiers. Only built from RCL 3.

scout	Visits nearby rooms and records intel. Never routes through avoided rooms.

entourage	Expedition group member (harvester, carrier, builder or claimer kind).

pioneer.js and claimer.js are leftovers from an earlier design. The entourage role replaced both and nothing requires them, so they can be deleted.

How it works

Levels

The current level is stored per room in Memory.room_levels. A room climbs when the current level is fully staffed 
and its energy capacity reaches the next level's requirement. It only drops if capacity falls.
Level	Capacity needed	Typical RCL
0	300	1
1	550	2
2	800	3
3	1,300	4
4	1,800	5
5	2,300	6
6	5,300	7
7	12,300	8

Capacities assume one spawn. To retune a level, edit its row in level_plan in spawner.js. Bodies are built from body_recipes and sized to the level's energy.

A level counts as complete when harvesters, carriers, upgraders and builders meet their quotas. Repairers, soldiers, healers and expedition creeps never block a level-up.

Spawn priority

Recovery: an all_rounder if a room has no harvesters, carriers or all-rounders.

Invasion: soldiers, up to the hostile count and soldier_max.
One harvester, one carrier, then one harvester on every target source.

Carriers and harvesters up to carrier_ratio.

Upgraders, then builders.

Scout (main room, while nearby rooms are unscouted).

Repairers.

Standing guard soldier.

Healers (RCL 3 and up).

Entourage group, only when everything above is filled, the room is hostile-free and the spawner is completely full.

If a harvester or carrier can't be afforded for 50 ticks, a smaller body is built instead so the economy can't deadlock.

Build priority

Builders pick sites in this order:

Source containers

Extensions

Other containers
Towers
Ramparts
Roads and everything else
Containers share the game's cap of 5 per room: one per source, one at the controller, and the rest are silos.
Defence

Towers appear at RCL 3. One is requested at level 0, and every allowed tower at higher levels.
Ramparts go over the spawn and towers once a tower exists. Fresh ramparts are topped up by the tower, then brought to the target hits for the controller level by repairers.
Safe mode is activated if the spawn drops below half health, or if hostile players' attack parts exceed your soldiers and powered towers for three ticks in a row. NPC invaders are left to soldiers and towers.

Expansion

The scout explores rooms within max_jumps and records owner, sources, towers, keeper lairs and hostiles. It records each room on the tick it enters, so tower rooms are noted even if the scout dies.
Rooms with hostile towers are avoided for 20,000 ticks. Two scout or expedition deaths in one room within 10,000 ticks also marks it avoided.
The target is the claimable, undefended room with the most sources.
The entourage group forms at home, marches together, claims the room and builds a spawn there.
Once the spawn exists, the group is adopted into the new room's normal economy, which then runs its own spawner, level and planner.


Requirements: GCL above your owned room count, and 650 energy capacity for the claimer (RCL 3).
The code never attacks other players. Rooms with towers, hostile spawns or invader cores are skipped.
Memory keys
Key	Meaning
Memory.main_room	The home room name
Memory.room_levels	Level per room
Memory.source_slots, Memory.source_distance	Cached terrain facts per source
Memory.source_containers	Chosen container tile per source
Memory.intel	Scouted room data
Memory.avoid, Memory.death_log	Avoided rooms and death counts
Memory.expansion	Target room, current group, captured rooms
Memory.telemetry	Counters and samples used by the status report

Console commands
The Screeps console runs one line at a time, and variables don't persist between lines.
js
// Where is the next spawn decision stuck?
require('spawner').next_spawn_role(Game.spawns['Hub'], Memory.room_levels[Memory.main_room])

// Container and silo positions
JSON.stringify(require('silos').find_built(Game.spawns['Hub'].room).map(function(c){ return [c.pos.x, c.pos.y]; }))

// Scouted rooms and avoided rooms
JSON.stringify(Memory.intel)
JSON.stringify(Memory.avoid)

// Clear stale scouting data
Memory.intel = {}; Memory.avoid = {}; Memory.death_log = {};

// Remove every road construction site
Game.spawns['Hub'].room.find(FIND_MY_CONSTRUCTION_SITES, {filter: function(s){ return s.structureType == STRUCTURE_ROAD; }}).forEach(function(s){ s.remove(); })
Status report
status.js prints a report every 20 ticks with:
Current level, next level requirement, spawn energy, and the next role to spawn
Creep counts per role against targets, with the lowest ticks-to-live
Per-source harvesters, carriers and container contents
Silos, construction sites, controller progress and downgrade timer
Expansion state and avoided rooms
Telemetry: energy harvested and spent per tick, upgrade rate, ETA to the next RCL, and CPU by section
Telemetry needs about 200 ticks to collect data, and it resets its upgrade-rate window when the controller levels up.

Tuning
Goal	Where
Faster RCL	Raise upgraders in the first level_plan rows
Fewer or more carriers	carriers in level_plan (1.5 to 2)
Lower CPU	Fewer builders, set move.visualize = false, build roads
Quicker harvester replacement	Raise lead_time_margin in spawner.js
Safe mode sensitivity	overwhelmed_ratio and confirm_ticks in defence.js
Wider scouting	max_jumps in expansion.js
Allow crossing other players' undefended rooms	transit_owned_without_defences in expansion.js (a gamble)
Known limitations
Scouting and expeditions are launched from the main room only.
Soldiers defend only the room they spawned in. There is no escort for expedition groups.
There are no labs, minerals, links, storage, terminal or observer logic yet.
Level capacities for RCL 7 and 8 assume one spawn, and the real maximums need more.
Spawn-area silos are capped by the container limit and shrink as sources are added.
Safe mode is a heuristic and has a limited number of charges.
Ideas for later
Storage at RCL 4, and links at RCL 5 to cut hauling
An observer at RCL 8 to replace risky scouting
Remote mining of unowned rooms with a reserver role
Per-room expedition launching from captured rooms
An assault role set (tank, healer, dismantler, claim attacker) for clearing defended rooms
