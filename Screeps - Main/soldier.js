var soldier = {
    rally_range: 4,       // quiet room: wait this close to the spawn
    kite_distance: 3,     // stay at least this far from armed melee enemies
    attack_range: 3,      // RANGED_ATTACK reaches 3 tiles

    // Healers first, then the closest armed creep, then anything else hostile, then hostile structures
    find_target: function(creep){
        var hostile_creeps = creep.room.find(FIND_HOSTILE_CREEPS);

        var healers = _.filter(hostile_creeps, (hostile) => _.some(hostile.body, (part) => part.type == HEAL));
        if(healers.length > 0) return creep.pos.findClosestByRange(healers);

        var armed = _.filter(hostile_creeps, (hostile) =>
            _.some(hostile.body, (part) => part.type == ATTACK || part.type == RANGED_ATTACK)
        );
        if(armed.length > 0) return creep.pos.findClosestByRange(armed);

        if(hostile_creeps.length > 0) return creep.pos.findClosestByRange(hostile_creeps);

        var hostile_structures = creep.room.find(FIND_HOSTILE_STRUCTURES, {
            filter: (structure) => structure.structureType != STRUCTURE_CONTROLLER
        });
        return creep.pos.findClosestByRange(hostile_structures);
    },

    // Mass attack hits everything within 3 (10 at range 1, 4 at range 2, 1 at range 3 per part).
    // It is worth it when the total beats a single-target shot.
    mass_attack_is_better: function(creep){
        var nearby_hostiles = creep.pos.findInRange(FIND_HOSTILE_CREEPS, this.attack_range);
        if(nearby_hostiles.length < 2) return false;

        var total = _.sum(nearby_hostiles, (hostile) => {
            var range = creep.pos.getRangeTo(hostile);
            return range <= 1 ? 10 : (range == 2 ? 4 : 1);
        });
        return total > 10;
    },

    // Step away from armed melee enemies
    flee_from: function(creep, threats){
        var goals = _.map(threats, (threat) => ({pos: threat.pos, range: this.kite_distance + 1}));
        var result = PathFinder.search(creep.pos, goals, {flee: true, maxRooms: 1});

        if(result.path.length > 0){
            creep.move(creep.pos.getDirectionTo(result.path[0]));
        }
    },

    // Never walk onto an exit tile, or the soldier would leave the room
    is_on_edge: function(pos){
        return pos.x <= 1 || pos.x >= 48 || pos.y <= 1 || pos.y >= 48;
    },

    run: function(creep){
        var target = this.find_target(creep);

        if(!target){
            // Quiet room: wait near the spawn without blocking it
            var spawn = creep.room.find(FIND_MY_SPAWNS)[0];
            if(spawn && creep.pos.getRangeTo(spawn) > this.rally_range){
                creep.moveTo(spawn, {range: this.rally_range});
            }
            return;
        }

        // Shoot first: mass attack if it does more damage, otherwise the chosen target
        var range_to_target = creep.pos.getRangeTo(target);
        if(this.mass_attack_is_better(creep)){
            creep.rangedMassAttack();
        }
        else if(range_to_target <= this.attack_range){
            creep.rangedAttack(target);
        }

        // Then position: back off from melee enemies, close in on everything else
        var close_melee_threats = creep.pos.findInRange(FIND_HOSTILE_CREEPS, this.kite_distance - 1, {
            filter: (hostile) => _.some(hostile.body, (part) => part.type == ATTACK)
        });

        if(close_melee_threats.length > 0){
            this.flee_from(creep, close_melee_threats);
            return;
        }

        if(range_to_target > this.attack_range){
            var next_step_blocked = this.is_on_edge(target.pos);
            if(!next_step_blocked){
                creep.moveTo(target, {range: this.attack_range, visualizePathStyle: {stroke: '#ff0000'}});
            }
        }
    }
};

module.exports = soldier;