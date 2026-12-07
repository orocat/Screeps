var expansion = {
    stale_after: 5000,
    minimum_rcl: 2,
    claimer_body: [CLAIM, MOVE],
    claimer_cost: BODYPART_COST[CLAIM] + BODYPART_COST[MOVE],   // 650

    tower_avoid_duration: 20000,   // ticks a room with a hostile tower is avoided
    death_avoid_duration: 10000,   // ticks a room is avoided after repeated deaths
    death_limit: 2,                // deaths within the window that trigger avoidance
    death_window: 10000,
    old_age_ttl: 30,               // a creep with less life than this died of old age, not violence

    state: function(){
        Memory.expansion = Memory.expansion || {};
        var expansion_state = Memory.expansion;
        if(expansion_state.target === undefined) expansion_state.target = null;
        if(expansion_state.group === undefined) expansion_state.group = null;
        expansion_state.captured = expansion_state.captured || [];
        expansion_state.spawn_tiles = expansion_state.spawn_tiles || {};
        Memory.intel = Memory.intel || {};
        Memory.avoid = Memory.avoid || {};
        Memory.death_log = Memory.death_log || {};
        return expansion_state;
    },

    count: function(role){
        return _.filter(Game.creeps, (creep) => creep.memory.role == role).length;
    },

    owned_room_amount: function(){
        return _.filter(Game.rooms, (room) => room.controller && room.controller.my).length;
    },

    is_claimed: function(room_name){
        var room = Game.rooms[room_name];
        return !!(room && room.controller && room.controller.my);
    },

    is_enterable: function(room_name){
        if(!Game.map.getRoomStatus) return true;
        var status = Game.map.getRoomStatus(room_name).status;
        return status != 'closed';   // normal, novice and respawn rooms can all be scouted
    },

    // ---------- Avoidance ----------

    is_avoided: function(room_name){
        this.state();
        var entry = Memory.avoid[room_name];
        return !!(entry && entry.until > Game.time);
    },

    avoid_room: function(room_name, reason, duration){
        this.state();
        var entry = Memory.avoid[room_name];
        var until = Game.time + duration;

        if(!entry || entry.until <= Game.time){
            console.log('Expansion: avoiding', room_name, 'because of', reason, 'for', duration, 'ticks');
        }
        if(!entry || entry.until < until){
            Memory.avoid[room_name] = {until: until, reason: reason};
        }
    },

    // Called with the memory of a creep that just died
    record_death: function(dead_memory){
        if(!dead_memory) return;
        if(dead_memory.role != 'scout' && dead_memory.role != 'entourage') return;

        var room_name = dead_memory.last_room;
        if(!room_name || room_name == dead_memory.home) return;
        if(Memory.room_levels && Memory.room_levels[room_name] !== undefined) return;   // one of our rooms
        if((dead_memory.last_ttl || 0) < this.old_age_ttl) return;                      // old age

        this.state();
        var log = Memory.death_log[room_name] || {deaths: 0, last: 0};

        if(Game.time - log.last > this.death_window) log.deaths = 0;
        log.deaths++;
        log.last = Game.time;
        Memory.death_log[room_name] = log;

        console.log('Expansion: a', dead_memory.role, 'died in', room_name, '(' + log.deaths + ' recent deaths)');

        if(log.deaths >= this.death_limit){
            this.avoid_room(room_name, 'repeated deaths', this.death_avoid_duration);
        }
    },

    // Used as routeCallback in moveTo, so creeps never path through an avoided room
    route_callback: function(room_name){
        if(expansion.is_avoided(room_name)) return Infinity;
    },

    // ---------- Intel ----------

    neighbor_names: function(room_name){
        var exits = Game.map.describeExits(room_name) || {};
        var names = [];

        for(var direction in exits){
            var neighbor = exits[direction];
            if(this.is_enterable(neighbor)){
                names.push(neighbor);
            }
            else if(Game.time % 500 == 0){
                console.log('Expansion: skipping', neighbor, 'status', Game.map.getRoomStatus(neighbor).status);
            }
        }

        return names;
    },

    record_room: function(room){
        this.state();
        var controller = room.controller;
        var is_mine = !!(controller && controller.my);

        var hostile_towers = room.find(FIND_HOSTILE_STRUCTURES, {
            filter: (structure) => structure.structureType == STRUCTURE_TOWER
        }).length;
        var hostile_defences = room.find(FIND_HOSTILE_STRUCTURES, {
            filter: (structure) =>
                structure.structureType == STRUCTURE_TOWER ||
                structure.structureType == STRUCTURE_SPAWN
        }).length;

        Memory.intel[room.name] = {
            time: Game.time,
            sources: room.find(FIND_SOURCES).length,
            has_controller: !!controller,
            owner: (controller && controller.owner) ? controller.owner.username : null,
            reserved_by: (controller && controller.reservation) ? controller.reservation.username : null,
            keeper_lairs: room.find(FIND_STRUCTURES, {
                filter: (structure) => structure.structureType == STRUCTURE_KEEPER_LAIR
            }).length,
            invader_core: room.find(FIND_HOSTILE_STRUCTURES, {
                filter: (structure) => structure.structureType == STRUCTURE_INVADER_CORE
            }).length > 0,
            towers: hostile_towers,
            defences: hostile_defences,
            hostiles: room.find(FIND_HOSTILE_CREEPS).length
        };

        if(is_mine) return;

        if(hostile_towers > 0){
            this.avoid_room(room.name, 'hostile tower', this.tower_avoid_duration);
        }
        else{
            // We can see the room and there is no tower, so a tower-based avoidance no longer applies
            var entry = Memory.avoid[room.name];
            if(entry && entry.reason == 'hostile tower'){
                delete Memory.avoid[room.name];
                console.log('Expansion: no tower in', room.name, 'any more, no longer avoided');
            }
        }
    },

    record_visible_rooms: function(){
        for(var room_name in Game.rooms){
            this.record_room(Game.rooms[room_name]);
        }
    },

    mark_unreachable: function(room_name){
        this.state();
        Memory.intel[room_name] = {time: Game.time, unreachable: true, sources: 0};
    },

    // Neighbors that are neither scouted nor avoided
    unscouted: function(home_name){
        this.state();
        return _.filter(this.neighbor_names(home_name), (name) =>
            !Memory.intel[name] && !this.is_avoided(name)
        );
    },

    rooms_to_scout: function(home_name){
        this.state();
        return _.filter(this.neighbor_names(home_name), (name) => {
            if(this.is_avoided(name)) return false;
            var intel = Memory.intel[name];
            return !intel || Game.time - intel.time > this.stale_after;
        });
    },

    // Unowned, controllable, undefended, and nothing dangerous
    is_claimable: function(intel, my_name){
        return !intel.unreachable &&
               intel.has_controller &&
               !intel.owner &&
               (!intel.reserved_by || intel.reserved_by == my_name) &&
               intel.keeper_lairs == 0 &&
               !intel.invader_core &&
               !intel.towers &&
               !intel.defences &&
               intel.hostiles == 0 &&
               intel.sources > 0;
    },

    // The claimable, non-avoided neighbor with the most sources
    choose_target: function(home_name, my_name){
        var candidates = _.filter(this.neighbor_names(home_name), (name) =>
            !this.is_avoided(name) &&
            Memory.intel[name] &&
            this.is_claimable(Memory.intel[name], my_name)
        );
        var best_first = _.sortBy(candidates, (name) => -Memory.intel[name].sources);

        return best_first[0] || null;
    },

    needs_scout: function(spawn){
        if(spawn.room.name != Memory.main_room) return false;
        if(!spawn.room.controller || spawn.room.controller.level < this.minimum_rcl) return false;
        if(this.count('scout') > 0) return false;

        return this.rooms_to_scout(spawn.room.name).length > 0;
    },

    // ---------- Expedition group ----------

    kinds_for: function(claimed){
        return claimed ? ['harvester', 'carrier', 'builder'] : ['harvester', 'carrier', 'builder', 'claimer'];
    },

    members: function(group){
        return _.filter(Game.creeps, (creep) =>
            creep.memory.role == 'entourage' && creep.memory.group == group.id
        );
    },

    kinds_missing: function(group, claimed){
        var existing_kinds = _.map(this.members(group), (creep) => creep.memory.kind);
        return _.filter(this.kinds_for(claimed), (kind) => existing_kinds.indexOf(kind) == -1);
    },

    ensure_group: function(spawn){
        var expansion_state = this.state();
        if(!expansion_state.group){
            expansion_state.group = {id: Game.time, target: expansion_state.target, phase: 'forming', started: Game.time};
        }
        return expansion_state.group;
    },

    next_entourage_kind: function(spawn){
        var expansion_state = this.state();

        if(!expansion_state.target || spawn.room.name != Memory.main_room) return null;
        if(this.is_avoided(expansion_state.target)) return null;
        if(!spawn.room.controller || spawn.room.controller.level < this.minimum_rcl) return null;

        var claimed = this.is_claimed(expansion_state.target);
        if(!claimed){
            if(Game.gcl.level <= this.owned_room_amount()) return null;
            if(spawn.room.energyCapacityAvailable < this.claimer_cost) return null;
        }

        var group = expansion_state.group;
        if(group && group.phase == 'marching') return null;

        var missing = group ? this.kinds_missing(group, claimed) : this.kinds_for(claimed);
        return missing[0] || null;
    },

    adopt: function(creep, room_name){
        var role_for_kind = {harvester: 'harvester', carrier: 'carrier', builder: 'all_rounder'};
        var new_role = role_for_kind[creep.memory.kind];

        if(!new_role){
            creep.memory = {role: 'retired'};
            return;
        }

        var source = creep.memory.kind == 'harvester' ? creep.memory.source : undefined;
        creep.memory = {role: new_role, level: 0, home: room_name};
        if(source) creep.memory.source = source;
    },

    manage_group: function(){
        var expansion_state = this.state();
        var group = expansion_state.group;
        if(!group) return;

        var members = this.members(group);
        var claimed = this.is_claimed(group.target);

        // The target became too dangerous before it was claimed: stand the group down
        if(!claimed && this.is_avoided(group.target)){
            console.log('Expansion: target', group.target, 'is now avoided, group stands down');
            for(var m = 0; m < members.length; m++){
                this.adopt(members[m], members[m].memory.home);
            }
            expansion_state.group = null;
            expansion_state.target = null;
            return;
        }

        var missing = this.kinds_missing(group, claimed);
        var anyone_spawning = _.some(members, (creep) => creep.spawning);
        var all_in_target = members.length > 0 &&
            _.every(members, (creep) => !creep.spawning && creep.room.name == group.target);

        if(group.phase == 'forming'){
            if(missing.length == 0 && !anyone_spawning){
                group.phase = 'marching';
                console.log('Expansion: group marching to', group.target);
            }
        }
        else if(group.phase == 'marching'){
            if(missing.length > 0){
                group.phase = 'forming';
                console.log('Expansion: lost a member, regrouping at home');
            }
            else if(claimed && all_in_target){
                group.phase = 'founding';
                console.log('Expansion: claimed', group.target, ', building the spawn');
            }
        }
        else if(group.phase == 'founding'){
            var target_room = Game.rooms[group.target];

            if(target_room && target_room.find(FIND_MY_SPAWNS).length > 0){
                for(var i = 0; i < members.length; i++){
                    this.adopt(members[i], group.target);
                }
                expansion_state.captured.push(group.target);
                console.log('Expansion:', group.target, 'is self-sufficient, group handed over');
                expansion_state.group = null;
                expansion_state.target = null;
            }
        }
    },

    find_spawn_tile: function(room){
        var expansion_state = this.state();
        var cached = expansion_state.spawn_tiles[room.name];
        if(cached) return cached;

        var terrain = room.getTerrain();
        var anchors = room.find(FIND_SOURCES);
        if(room.controller) anchors.push(room.controller);

        var best_tile = null;
        var best_score = Infinity;

        for(var tile_x = 8; tile_x <= 41; tile_x++){
            for(var tile_y = 8; tile_y <= 41; tile_y++){
                var blocked = false;
                for(var x_offset = -1; x_offset <= 1 && !blocked; x_offset++){
                    for(var y_offset = -1; y_offset <= 1; y_offset++){
                        if(terrain.get(tile_x + x_offset, tile_y + y_offset) == TERRAIN_MASK_WALL){
                            blocked = true;
                            break;
                        }
                    }
                }
                if(blocked) continue;

                var position = new RoomPosition(tile_x, tile_y, room.name);
                if(_.some(anchors, (anchor) => position.getRangeTo(anchor) < 3)) continue;

                var score = _.sum(anchors, (anchor) => position.getRangeTo(anchor));
                if(score >= best_score) continue;
                if(room.lookForAt(LOOK_STRUCTURES, tile_x, tile_y).length > 0) continue;

                best_score = score;
                best_tile = {x: tile_x, y: tile_y};
            }
        }

        if(best_tile) expansion_state.spawn_tiles[room.name] = best_tile;
        return best_tile;
    },

    run: function(spawn){
        var expansion_state = this.state();

        if(Game.time % 25 == 0) this.record_visible_rooms();
        this.manage_group();

        if(Game.time % 25 != 0) return;

        var my_name = spawn.owner.username;
        var home_name = spawn.room.name;

        // Drop expired avoidances
        for(var avoided_name in Memory.avoid){
            if(Memory.avoid[avoided_name].until <= Game.time){
                delete Memory.avoid[avoided_name];
                console.log('Expansion:', avoided_name, 'is no longer avoided, it can be scouted again');
            }
        }

        // Re-check the target only while no group is committed to it
        if(expansion_state.target && !expansion_state.group && !this.is_claimed(expansion_state.target)){
            var intel = Memory.intel[expansion_state.target];
            if(!intel || !this.is_claimable(intel, my_name) || this.is_avoided(expansion_state.target)){
                console.log('Expansion: target', expansion_state.target, 'is no longer usable');
                expansion_state.target = null;
            }
        }

        if(!expansion_state.target && this.unscouted(home_name).length == 0){
            expansion_state.target = this.choose_target(home_name, my_name);
            if(expansion_state.target){
                console.log('Expansion: target is', expansion_state.target,
                            'with', Memory.intel[expansion_state.target].sources, 'sources');
            }
        }

        if(Game.time % 500 == 0 && expansion_state.target && !expansion_state.group){
            if(Game.gcl.level <= this.owned_room_amount()){
                console.log('Expansion: waiting on GCL (level', Game.gcl.level, ', owned rooms',
                            this.owned_room_amount() + ')');
            }
            if(spawn.room.energyCapacityAvailable < this.claimer_cost){
                console.log('Expansion: waiting on', this.claimer_cost, 'energy capacity (room has',
                            spawn.room.energyCapacityAvailable + ')');
            }
        }
    }
};

module.exports = expansion;