var silos = require('silos');
var energy = require('energy');
var defence = require('defence');
var carrier = require('carrier');
var cache = require('cache');

var repairer = {
    repair_below_fraction: 0.75,
    fresh_rampart_hits: 1000,

    needs_repair: function(structure, rampart_target){
        if(structure.structureType == STRUCTURE_RAMPART){
            return structure.my && structure.hits < Math.min(rampart_target, structure.hitsMax);
        }
        return structure.hits < structure.hitsMax * this.repair_below_fraction;
    },

    is_fully_repaired: function(structure, rampart_target){
        if(structure.structureType == STRUCTURE_RAMPART){
            return structure.hits >= Math.min(rampart_target, structure.hitsMax);
        }
        return structure.hits >= structure.hitsMax;
    },

    // Lower score = repaired first
    score_of: function(structure, rampart_target){
        if(structure.structureType == STRUCTURE_RAMPART){
            if(structure.hits < this.fresh_rampart_hits) return 0;
            return 20 + structure.hits / rampart_target;
        }
        return 10 + structure.hits / structure.hitsMax;
    },

    find_structure_to_repair: function(creep){
        var rampart_target = defence.rampart_target_hits(creep.room);

        var candidates = cache.find(creep.room, FIND_STRUCTURES, 'repairable', (structure) =>
            (structure.structureType == STRUCTURE_ROAD ||
             structure.structureType == STRUCTURE_CONTAINER ||
             structure.structureType == STRUCTURE_RAMPART) &&
            this.needs_repair(structure, rampart_target)
        );

        return _.sortBy(candidates, (structure) => this.score_of(structure, rampart_target))[0] || null;
    },

    get_repair_target: function(creep){
        var rampart_target = defence.rampart_target_hits(creep.room);
        var current_target = Game.getObjectById(creep.memory.repair_target);

        if(current_target && !this.is_fully_repaired(current_target, rampart_target)){
            return current_target;
        }

        var new_target = this.find_structure_to_repair(creep);
        creep.memory.repair_target = new_target ? new_target.id : null;
        return new_target;
    },

    // Silos first, then the shared pickup order used by builders and upgraders
    collect_energy: function(creep){
        var silo_to_withdraw_from = silos.find_with_energy(creep);

        if(silo_to_withdraw_from){
            if(creep.withdraw(silo_to_withdraw_from, RESOURCE_ENERGY) == ERR_NOT_IN_RANGE){
                creep.moveTo(silo_to_withdraw_from, {visualizePathStyle: {stroke: '#ffaa00'}});
            }
            return;
        }

        energy.collect(creep);
    },

    run: function(creep){
        if(creep.memory.repairing && creep.store.getUsedCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.repairing = false;
        }
        if(!creep.memory.repairing && creep.store.getFreeCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.repairing = true;
        }

        var structure_to_repair = this.get_repair_target(creep);

        // Nothing to repair: work as a temporary carrier
        if(!structure_to_repair){
            carrier.run(creep);
            return;
        }

        if(creep.memory.repairing){
            if(creep.repair(structure_to_repair) == ERR_NOT_IN_RANGE){
                creep.moveTo(structure_to_repair, {visualizePathStyle: {stroke: '#00ff00'}});
            }
        }
        else{
            this.collect_energy(creep);
        }
    }
};

module.exports = repairer;