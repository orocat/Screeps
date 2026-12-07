var expansion = require('expansion');
var cache = require('cache');

var spawner = {
    healer_min_rcl: 3,
    lead_time_margin: 20,
    starvation_wait: 50,

    all_rounder_body: [WORK, CARRY, MOVE],
    scout_body: [MOVE],

    levels: [
        {
            energy: 300,
            storage_silos: 1,
            harvester_sources: 1,
            carrier_ratio: 2,
            upgrader_count: 2,
            builder_count: 2,
            repairer_count: 1,
            soldier_count: 1,
            soldier_max: 2,
            healer_count: 0,
            harvester: [MOVE, WORK, WORK],
            carrier: [MOVE, CARRY, CARRY],
            upgrader: [MOVE, CARRY, WORK],
            builder: [MOVE, CARRY, WORK, WORK],
            repairer: [MOVE, CARRY, WORK],
            soldier: [MOVE, MOVE, RANGED_ATTACK],   
            healer: [MOVE, HEAL]
        }
    ],

    level_plan: [
        {energy: 550,   carriers: 2, upgraders: 3, builders: 3, repairers: 1, soldiers: 1, soldier_max: 3, healers: 0, silos: 2},
        {energy: 800,   carriers: 2, upgraders: 3, builders: 3, repairers: 1, soldiers: 1, soldier_max: 3, healers: 1, silos: 2},
        {energy: 1300,  carriers: 2, upgraders: 3, builders: 2, repairers: 1, soldiers: 1, soldier_max: 4, healers: 1, silos: 3},
        {energy: 1800,  carriers: 2, upgraders: 2, builders: 2, repairers: 1, soldiers: 2, soldier_max: 4, healers: 1, silos: 4},
        {energy: 2300,  carriers: 2, upgraders: 2, builders: 2, repairers: 1, soldiers: 2, soldier_max: 5, healers: 2, silos: 5},
        {energy: 5300,  carriers: 2, upgraders: 2, builders: 2, repairers: 1, soldiers: 2, soldier_max: 5, healers: 2, silos: 5},
        {energy: 12300, carriers: 2, upgraders: 1, builders: 2, repairers: 1, soldiers: 2, soldier_max: 6, healers: 2, silos: 5}
    ],

    body_recipes: {
        harvester: {fixed: [MOVE],         repeat: [WORK],              filler: [],     max_repeats: 5,  max_parts: 6},
        carrier:   {fixed: [],             repeat: [CARRY, MOVE],       filler: [],     max_repeats: 10, max_parts: 20},
        upgrader:  {fixed: [CARRY, MOVE],  repeat: [WORK], filler: [CARRY], max_repeats: 6,  max_parts: 24},
        builder:   {fixed: [],             repeat: [WORK, CARRY, MOVE], filler: [MOVE, WORK], max_repeats: 6,  max_parts: 24},
        repairer:  {fixed: [],             repeat: [WORK, CARRY, MOVE], filler: [],     max_repeats: 3,  max_parts: 9},
        soldier:   {fixed: [TOUGH, TOUGH], repeat: [RANGED_ATTACK, MOVE], filler: [], max_repeats: 10, max_parts: 22},
        healer:    {fixed: [],             repeat: [HEAL, MOVE],        filler: [],     max_repeats: 6,  max_parts: 12},

        // Expedition bodies: one MOVE per other part, so the whole group moves at the same speed
        entourage_harvester: {fixed: [], repeat: [WORK, MOVE],        filler: [], max_repeats: 3, max_parts: 6},
        entourage_carrier:   {fixed: [], repeat: [CARRY, MOVE],       filler: [], max_repeats: 4, max_parts: 8},
        entourage_builder:   {fixed: [], repeat: [WORK, CARRY, MOVE], filler: [], max_repeats: 3, max_parts: 9}
    },

    build_body: function(role, energy){
        var recipe = this.body_recipes[role];
        var body = recipe.fixed.slice();
        var cost = this.body_cost(body);
        var repeat_cost = this.body_cost(recipe.repeat);
        var repeats = 0;

        while(repeats < recipe.max_repeats &&
              cost + repeat_cost <= energy &&
              body.length + recipe.repeat.length <= recipe.max_parts){
            body = body.concat(recipe.repeat);
            cost += repeat_cost;
            repeats++;
        }

        for(var i = 0; i < recipe.filler.length; i++){
            var filler_cost = this.body_cost([recipe.filler[i]]);
            while(cost + filler_cost <= energy && body.length < recipe.max_parts){
                body.push(recipe.filler[i]);
                cost += filler_cost;
            }
        }

        return body;
    },

    generate_levels: function(){
        for(var i = 0; i < this.level_plan.length; i++){
            var plan = this.level_plan[i];

            this.levels.push({
                energy: plan.energy,
                storage_silos: plan.silos,
                harvester_sources: Infinity,
                carrier_ratio: plan.carriers,
                upgrader_count: plan.upgraders,
                builder_count: plan.builders,
                repairer_count: plan.repairers,
                soldier_count: plan.soldiers,
                soldier_max: plan.soldier_max,
                healer_count: plan.healers,
                harvester: this.build_body('harvester', plan.energy),
                carrier: this.build_body('carrier', plan.energy),
                upgrader: this.build_body('upgrader', plan.energy),
                builder: this.build_body('builder', plan.energy),
                repairer: this.build_body('repairer', plan.energy),
                soldier: this.build_body('soldier', plan.energy),
                healer: this.build_body('healer', plan.energy)
            });
        }
    },

    // The room a creep belongs to. Creeps spawned before rooms were tracked belong to the main room.
    home_of: function(creep){
        return creep.memory.home || Memory.main_room;
    },

    // Counts creeps of a role at or above min_level. With room_name, only that room's creeps count.
    amount_of_this_role: function(role, min_level, room_name){
        min_level = min_level || 0;
        return _.filter(cache.creeps_of_role(role), (creep) =>
            (creep.memory.level || 0) >= min_level &&
            (!room_name || this.home_of(creep) == room_name)
        ).length;
    },

    body_cost: function(body){
        return _.sum(body, (part) => BODYPART_COST[part]);
    },

    find_hostile_amount: function(room){
        return cache.find(room, FIND_HOSTILE_CREEPS).length;
    },

    find_tower_amount: function(room){
        return cache.find(room, FIND_MY_STRUCTURES, 'towers', (structure) =>
            structure.structureType == STRUCTURE_TOWER
        ).length;
    },

    source_slots: function(source){
        Memory.source_slots = Memory.source_slots || {};

        if(Memory.source_slots[source.id] === undefined){
            var terrain = source.room.getTerrain();
            var open_tiles = 0;

            for(var x_offset = -1; x_offset <= 1; x_offset++){
                for(var y_offset = -1; y_offset <= 1; y_offset++){
                    if(x_offset == 0 && y_offset == 0) continue;

                    var tile_x = source.pos.x + x_offset;
                    var tile_y = source.pos.y + y_offset;

                    if(tile_x < 0 || tile_x > 49 || tile_y < 0 || tile_y > 49) continue;
                    if(terrain.get(tile_x, tile_y) !== TERRAIN_MASK_WALL) open_tiles++;
                }
            }

            Memory.source_slots[source.id] = open_tiles;
        }

        return Memory.source_slots[source.id];
    },

    path_length_to: function(spawn, source){
        Memory.source_distance = Memory.source_distance || {};

        if(Memory.source_distance[source.id] === undefined){
            Memory.source_distance[source.id] =
                spawn.pos.findPathTo(source, {ignoreCreeps: true, range: 1}).length;
        }

        return Memory.source_distance[source.id];
    },

    harvesters_for_source: function(source, level){
        var work_parts_per_harvester = _.filter(this.levels[level].harvester, (part) => part == WORK).length;
        if(work_parts_per_harvester == 0) return 0;

        var work_parts_needed = source.energyCapacity / ENERGY_REGEN_TIME / HARVEST_POWER;
        var harvesters_needed = Math.ceil(work_parts_needed / work_parts_per_harvester);

        return Math.min(this.source_slots(source), harvesters_needed);
    },

    target_sources: function(spawn, level){
        return cache.once('targets:' + spawn.room.name + ':' + level, () => {
            var source_limit = this.levels[level].harvester_sources;
            var sources_closest_first = _.sortBy(cache.find(spawn.room, FIND_SOURCES), (source) => spawn.pos.getRangeTo(source));

            return sources_closest_first.slice(0, source_limit);
        });
    },

    harvester_target: function(spawn, level){
        return _.sum(this.target_sources(spawn, level), (source) => this.harvesters_for_source(source, level));
    },

    carrier_target: function(spawn, level){
        var harvester_total = this.harvester_target(spawn, level);
        return Math.max(1, Math.ceil(harvester_total * this.levels[level].carrier_ratio));
    },

    harvester_lead_time: function(spawn, level, source){
        var body = this.levels[level].harvester;
        var work_parts = _.filter(body, (part) => part == WORK).length;
        var move_parts = _.filter(body, (part) => part == MOVE).length;

        var ticks_per_tile = Math.max(1, Math.ceil(work_parts / Math.max(1, move_parts)));
        var spawn_time = body.length * CREEP_SPAWN_TIME;

        return spawn_time + this.path_length_to(spawn, source) * ticks_per_tile + this.lead_time_margin;
    },

    is_harvester_dying: function(spawn, level, harvester){
        if(harvester.ticksToLive === undefined) return false;

        var source = Game.getObjectById(harvester.memory.source);
        if(!source) return false;

        return harvester.ticksToLive <= this.harvester_lead_time(spawn, level, source);
    },

    amount_of_working_harvesters: function(spawn, level){
        var room_name = spawn.room.name;

        return _.filter(cache.creeps_of_role('harvester'), (creep) =>
            this.home_of(creep) == room_name &&
            (creep.memory.level || 0) >= level &&
            !this.is_harvester_dying(spawn, level, creep)
        ).length;
    },

    working_harvesters_on: function(spawn, level, source){
        return _.filter(cache.creeps_of_role('harvester'), (creep) =>
            creep.memory.source == source.id &&
            !this.is_harvester_dying(spawn, level, creep)
        ).length;
    },

    find_source_needing_harvester: function(spawn, level){
        var sources_by_gap = _.sortBy(this.target_sources(spawn, level), (source) =>
            -(this.harvesters_for_source(source, level) - this.working_harvesters_on(spawn, level, source))
        );

        var best_source = sources_by_gap[0];
        if(!best_source) return null;

        var is_short = this.working_harvesters_on(spawn, level, best_source) < this.harvesters_for_source(best_source, level);
        return is_short ? best_source : null;
    },

    // Repairers, soldiers, healers, scouts and expedition creeps never block a level-up
    level_complete: function(spawn, level){
        return cache.once('complete:' + spawn.room.name + ':' + level, () => {
            var current_standards = this.levels[level];
            var room_name = spawn.room.name;

            return this.amount_of_this_role('harvester', level, room_name) >= this.harvester_target(spawn, level) &&
                this.amount_of_this_role('carrier', level, room_name) >= this.carrier_target(spawn, level) &&
                this.amount_of_this_role('upgrader', level, room_name) >= current_standards.upgrader_count &&
                this.amount_of_this_role('builder', level, room_name) >= current_standards.builder_count;
        });
    },

    // Each room keeps its own level
    get_level: function(spawn){
        var room_name = spawn.room.name;
        var max_energy = spawn.room.energyCapacityAvailable;

        Memory.room_levels = Memory.room_levels || {};
        var level = Memory.room_levels[room_name];
        if(level === undefined){
            level = (room_name == Memory.main_room ? Memory.current_level : 0) || 0;
        }

        if(level > this.levels.length - 1) level = this.levels.length - 1;

        while(level > 0 && max_energy < this.levels[level].energy){
            level--;
        }

        while(level < this.levels.length - 1 &&
              max_energy >= this.levels[level + 1].energy &&
              this.level_complete(spawn, level)){
            level++;
        }

        Memory.room_levels[room_name] = level;
        if(room_name == Memory.main_room) Memory.current_level = level;
        return level;
    },

    next_spawn_role: function(spawn, level){
        var current_standards = this.levels[level];
        var room_name = spawn.room.name;
        var harvester_max = this.harvester_target(spawn, level);
        var carrier_max = this.carrier_target(spawn, level);

        var harvester_amount = this.amount_of_working_harvesters(spawn, level);
        var carrier_amount = this.amount_of_this_role('carrier', level, room_name);
        var upgrader_amount = this.amount_of_this_role('upgrader', level, room_name);
        var builder_amount = this.amount_of_this_role('builder', level, room_name);
        var repairer_amount = this.amount_of_this_role('repairer', level, room_name);
        var soldier_amount = this.amount_of_this_role('soldier', 0, room_name);
        var healer_amount = this.amount_of_this_role('healer', 0, room_name);

        // 0a. Recovery: nobody in this room can harvest or carry
        if(this.amount_of_this_role('harvester', 0, room_name) == 0 &&
           this.amount_of_this_role('carrier', 0, room_name) == 0 &&
           this.amount_of_this_role('all_rounder', 0, room_name) == 0){
            return 'all_rounder';
        }

        // 0b. Invasion
        var hostile_amount = this.find_hostile_amount(spawn.room);
        if(hostile_amount > 0 && soldier_amount < Math.min(hostile_amount, current_standards.soldier_max)){
            return 'soldier';
        }

        // 1. Economy core: a harvester, a carrier, then one harvester on every target source
        if(harvester_amount < 1) return 'harvester';
        if(carrier_amount < 1) return 'carrier';

        var target_source_amount = this.target_sources(spawn, level).length;
        if(harvester_amount < Math.min(target_source_amount, harvester_max)) return 'harvester';

        // 2. Carriers at carrier_ratio per harvester
        var carrier_ratio = current_standards.carrier_ratio;

        if(harvester_amount < harvester_max && (harvester_amount * carrier_ratio <= carrier_amount || carrier_amount >= carrier_max)){
            return 'harvester';
        }
        if(carrier_amount < carrier_max){
            return 'carrier';
        }

        // 3. Upgraders and builders
        if(upgrader_amount < current_standards.upgrader_count) return 'upgrader';
        if(builder_amount < current_standards.builder_count) return 'builder';

        // 4. Scout (main room only)
        if(expansion.needs_scout(spawn)) return 'scout';

        // 5. Repairers, unless a tower already does the job
        var repairers_wanted = current_standards.repairer_count;
        if(repairer_amount < repairers_wanted) return 'repairer';

        // 6. Standing guard
        if(soldier_amount < current_standards.soldier_count) return 'soldier';

        // 7. Healers
        var healers_allowed = spawn.room.controller && spawn.room.controller.level >= this.healer_min_rcl;
        if(healers_allowed && healer_amount < current_standards.healer_count) return 'healer';

        // 8. Expedition group. Reaching this point means every role above is filled.
        //    It also needs the level complete, no hostiles and a completely full spawner.
        var spawner_is_full = spawn.room.energyAvailable >= spawn.room.energyCapacityAvailable;
        if(spawner_is_full && hostile_amount == 0 &&
           this.level_complete(spawn, level) &&
           expansion.next_entourage_kind(spawn)){
            return 'entourage';
        }

        return null;
    },

    body_for: function(role, level){
        if(role == 'all_rounder') return this.all_rounder_body;
        if(role == 'scout') return this.scout_body;
        return this.levels[level][role];
    },

    clear_dead_memory: function(){
        for(var creep_name in Memory.creeps){
            if(!Game.creeps[creep_name]){
                expansion.record_death(Memory.creeps[creep_name]);
                delete Memory.creeps[creep_name];
                console.log("Deleting", creep_name);
            }
        }
    },

    // Chooses the body and memory for a role, or returns null if it should wait
    prepare_spawn: function(spawn, level, role_to_spawn){
        var energy_available = spawn.room.energyAvailable;
        var room_name = spawn.room.name;

        // Expedition creeps: the next missing kind, sized to the full spawner
        if(role_to_spawn == 'entourage'){
            var kind = expansion.next_entourage_kind(spawn);
            if(!kind) return null;

            var entourage_body = kind == 'claimer'
                ? expansion.claimer_body
                : this.build_body('entourage_' + kind, spawn.room.energyCapacityAvailable);

            if(this.body_cost(entourage_body) > energy_available) return null;

            var group = expansion.ensure_group(spawn);
            return {
                body: entourage_body,
                level: 0,
                memory: {role: 'entourage', kind: kind, group: group.id, target: group.target, home: room_name}
            };
        }

        var spawn_level = level;
        var body = this.body_for(role_to_spawn, level);

        if(!body || body.length == 0){
            console.log('Spawner: no body defined for', role_to_spawn);
            return null;
        }

        if(this.body_cost(body) > energy_available){
            Memory.spawn_wait = Memory.spawn_wait || {};
            if(!Memory.spawn_wait[room_name]) Memory.spawn_wait[room_name] = Game.time;
            var ticks_waited = Game.time - Memory.spawn_wait[room_name];

            var is_core_role = role_to_spawn == 'harvester' || role_to_spawn == 'carrier';
            var has_level_bodies = this.levels[0][role_to_spawn] !== undefined;
            var is_emergency = this.amount_of_this_role('harvester', 0, room_name) == 0 ||
                               this.amount_of_this_role('carrier', 0, room_name) == 0 ||
                               (role_to_spawn == 'soldier' && this.find_hostile_amount(spawn.room) > 0);

            if(Game.time % 20 == 0){
                console.log('Spawner', room_name, 'waiting for', role_to_spawn, 'cost', this.body_cost(body),
                            'energy', energy_available + '/' + spawn.room.energyCapacityAvailable,
                            'waited', ticks_waited);
            }

            if(is_core_role && ticks_waited >= this.starvation_wait && energy_available >= 200){
                body = this.build_body(role_to_spawn, energy_available);
                spawn_level = Math.max(0, level - 1);
            }
            else if(has_level_bodies && is_emergency){
                var found_affordable_body = false;
                for(var lower_level = level - 1; lower_level >= 0; lower_level--){
                    var lower_level_body = this.levels[lower_level][role_to_spawn];

                    if(this.body_cost(lower_level_body) <= energy_available){
                        spawn_level = lower_level;
                        body = lower_level_body;
                        found_affordable_body = true;
                        break;
                    }
                }
                if(!found_affordable_body) return null;
            }
            else{
                return null;
            }
        }

        var creep_memory = {role: role_to_spawn, level: spawn_level, home: room_name};

        if(role_to_spawn == 'harvester'){
            var source_needing_harvester = this.find_source_needing_harvester(spawn, level);
            if(source_needing_harvester) creep_memory.source = source_needing_harvester.id;
        }

        return {body: body, memory: creep_memory, level: spawn_level};
    },

    tick: function(spawn){
        if(Game.time % 10 == 0) this.clear_dead_memory();

        if(spawn.spawning) return;
        if(Game.time % 3 != 0) return;

        var room_name = spawn.room.name;
        var level = this.get_level(spawn);
        var role_to_spawn = this.next_spawn_role(spawn, level);

        if(!role_to_spawn){
            if(Memory.spawn_wait) delete Memory.spawn_wait[room_name];
            return;
        }

        var plan;
        try{
            plan = this.prepare_spawn(spawn, level, role_to_spawn);
        }
        catch(error){
            console.log('Spawner: error preparing', role_to_spawn, error.stack);
            return;
        }

        if(!plan) return;

        var spawn_result = ERR_NAME_EXISTS;
        for(var attempt = 0; attempt < 3 && spawn_result == ERR_NAME_EXISTS; attempt++){
            var creep_name = role_to_spawn + '_' + Game.time + (attempt > 0 ? '_' + attempt : '');
            spawn_result = spawn.spawnCreep(plan.body, creep_name, {memory: plan.memory});
        }

        if(spawn_result == OK){
            cache.add_stat('spent', this.body_cost(plan.body));
            if(Memory.spawn_wait) delete Memory.spawn_wait[room_name];
            console.log('Spawning', role_to_spawn, plan.memory.kind || '', 'in', room_name,
                        'level', plan.level, 'cost', this.body_cost(plan.body));
        }
        else{
            console.log('Spawn failed:', role_to_spawn, 'result', spawn_result,
                        'body', plan.body.length, 'parts, cost', this.body_cost(plan.body),
                        'energy', spawn.room.energyAvailable);
        }
    },

    validate_levels: function(){
        var required_keys = ['energy', 'harvester_sources', 'carrier_ratio', 'upgrader_count', 'builder_count',
                             'repairer_count', 'soldier_count', 'soldier_max', 'healer_count', 'storage_silos',
                             'harvester', 'carrier', 'upgrader', 'builder', 'repairer', 'soldier', 'healer'];
        var roles = ['harvester', 'carrier', 'upgrader', 'builder', 'repairer', 'soldier', 'healer'];

        for(var i = 0; i < this.levels.length; i++){
            var level_config = this.levels[i];

            for(var k = 0; k < required_keys.length; k++){
                if(level_config[required_keys[k]] === undefined){
                    console.log('Level', i, 'is missing', required_keys[k]);
                }
            }

            for(var r = 0; r < roles.length; r++){
                var body = level_config[roles[r]];
                if(!body) continue;
                if(this.body_cost(body) > level_config.energy){
                    console.log('Level', i, roles[r], 'costs', this.body_cost(body), 'over level energy', level_config.energy);
                }
                if(body.length > 50){
                    console.log('Level', i, roles[r], 'has', body.length, 'parts, the limit is 50');
                }
            }

            if(i > 0 && level_config.energy <= this.levels[i - 1].energy){
                console.log('Level', i, 'energy should be higher than level', i - 1);
            }
        }
    }
};

spawner.generate_levels();

module.exports = spawner;