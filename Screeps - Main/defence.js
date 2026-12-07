var cache = require('cache');

var defence = {
    danger_range: 10,              // hostiles this close to the spawn count
    confirm_ticks: 3,              // the danger must last this many ticks before safe mode is used
    spawn_hits_fraction: 0.5,      // spawn below this health: safe mode at once
    overwhelmed_ratio: 1.2,        // threat must exceed our defence by this factor
    tower_damage_estimate: 300,    // average damage per tower per tick (150 far, 600 close)
    ramparts_min_rcl: 3,           // ramparts only once a tower can top up fresh ones

    // Hits that ramparts are kept at, by controller level
    rampart_targets: {1: 0, 2: 5000, 3: 20000, 4: 50000, 5: 100000, 6: 200000, 7: 500000, 8: 1000000},

    rampart_target_hits: function(room){
        var level = room.controller ? room.controller.level : 1;
        return this.rampart_targets[level] || 0;
    },

    threat_of: function(hostile){
        var threat = 0;
        for(var i = 0; i < hostile.body.length; i++){
            var part = hostile.body[i];
            if(part.hits <= 0) continue;
            if(part.type == ATTACK) threat += 30;
            else if(part.type == RANGED_ATTACK) threat += 10;
            else if(part.type == WORK) threat += 50;   // dismantling
        }
        return threat;
    },

    defence_of: function(room){
        var total = 0;

        _.forEach(cache.creeps_of_role('soldier'), (soldier) => {
            if(soldier.room.name != room.name || soldier.spawning) return;
            total += soldier.getActiveBodyparts(RANGED_ATTACK) * 10 + soldier.getActiveBodyparts(ATTACK) * 30;
        });

        var towers = cache.find(room, FIND_MY_STRUCTURES, 'towers', (structure) =>
            structure.structureType == STRUCTURE_TOWER
        );
        _.forEach(towers, (tower) => {
            if(tower.store[RESOURCE_ENERGY] >= TOWER_ENERGY_COST) total += this.tower_damage_estimate;
        });

        return total;
    },

    // Last resort: safe mode when the room is losing
    run: function(room){
        var controller = room.controller;
        if(!controller || !controller.my) return;

        var hostiles = cache.find(room, FIND_HOSTILE_CREEPS);
        if(hostiles.length == 0){
            if(room.memory.danger_ticks) room.memory.danger_ticks = 0;
            return;
        }

        if(controller.safeMode || controller.safeModeCooldown || !controller.safeModeAvailable) return;

        var spawn = cache.spawn(room);
        if(!spawn) return;

        var spawn_damaged = spawn.hits < spawn.hitsMax * this.spawn_hits_fraction;

        // NPC invaders are left to the soldiers and towers unless they damage the spawn
        var player_hostiles = _.filter(hostiles, (hostile) =>
            hostile.owner.username != 'Invader' && hostile.pos.getRangeTo(spawn) <= this.danger_range
        );
        var threat = _.sum(player_hostiles, (hostile) => this.threat_of(hostile));
        var overwhelmed = threat > 0 && threat > this.defence_of(room) * this.overwhelmed_ratio;

        room.memory.danger_ticks = overwhelmed ? (room.memory.danger_ticks || 0) + 1 : 0;

        if(spawn_damaged || room.memory.danger_ticks >= this.confirm_ticks){
            var result = controller.activateSafeMode();
            console.log('Defence: safe mode in', room.name, 'result', result,
                        '| threat', threat, 'defence', this.defence_of(room), 'spawn damaged', spawn_damaged);
        }
    },

    // Ramparts over the spawn and towers, once a tower exists
    plan: function(room){
        if(!room.controller || room.controller.level < this.ramparts_min_rcl) return;

        var towers = cache.find(room, FIND_MY_STRUCTURES, 'towers', (structure) =>
            structure.structureType == STRUCTURE_TOWER
        );
        if(towers.length == 0) return;

        var protected_structures = room.find(FIND_MY_SPAWNS).concat(towers);

        for(var i = 0; i < protected_structures.length; i++){
            var position = protected_structures[i].pos;
            var has_rampart = _.some(position.lookFor(LOOK_STRUCTURES), (structure) =>
                structure.structureType == STRUCTURE_RAMPART
            );
            var has_site = _.some(position.lookFor(LOOK_CONSTRUCTION_SITES), (site) =>
                site.structureType == STRUCTURE_RAMPART
            );

            if(!has_rampart && !has_site){
                room.createConstructionSite(position, STRUCTURE_RAMPART);
            }
        }
    }
};

module.exports = defence;