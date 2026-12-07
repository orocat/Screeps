var spawner = require('spawner');
var silos = require('silos');
var depot = require('depot');
var sources = require('sources');
var cache = require('cache');
var move = require('move');

var carrier = {
    tower_fill_fraction: 0.8,
    drop_pile_cap: 1000,
    drop_pile_range: 3,
    retarget_interval: 10,   // keep a delivery target this long before choosing again

    choose_source: function(creep){
        var spawn = cache.spawn(creep.room);
        if(!spawn) return null;

        var creep_level = creep.memory.level || 0;
        var candidate_sources = spawner.target_sources(spawn, creep_level);

        var harvesters_per_source = _.countBy(
            _.filter(cache.creeps_of_role('harvester'), (other_creep) => other_creep.memory.source),
            (other_creep) => other_creep.memory.source
        );

        var other_carriers_per_source = _.countBy(
            _.filter(cache.creeps_of_role('carrier'), (other_creep) =>
                other_creep.memory.source && other_creep.name != creep.name
            ),
            (other_creep) => other_creep.memory.source
        );

        var sources_most_in_need_first = _.sortBy(candidate_sources, (source) =>
            -((harvesters_per_source[source.id] || 0) - (other_carriers_per_source[source.id] || 0))
        );

        return sources_most_in_need_first[0] || null;
    },

    // The source container and the biggest dropped pile beside the source
    find_source_energy: function(source){
        return cache.once('source_energy:' + source.id, () => {
            var piles = source.pos.findInRange(FIND_DROPPED_RESOURCES, 2, {
                filter: (resource) => resource.resourceType == RESOURCE_ENERGY
            });

            return {
                container: sources.find_container(source),
                pile: _.sortBy(piles, (pile) => -pile.amount)[0] || null
            };
        });
    },

    find_tower_needing_energy: function(creep){
        var towers = cache.find(creep.room, FIND_MY_STRUCTURES, 'towers', (structure) =>
            structure.structureType == STRUCTURE_TOWER
        );
        var needing_energy = _.filter(towers, (tower) =>
            tower.store[RESOURCE_ENERGY] < tower.store.getCapacity(RESOURCE_ENERGY) * this.tower_fill_fraction
        );
        return creep.pos.findClosestByRange(needing_energy);
    },

    // Order: (towers during an invasion), spawn/extensions, towers, controller container, spawn-area silos
    find_delivery_target: function(creep){
        var invasion = cache.find(creep.room, FIND_HOSTILE_CREEPS).length > 0;

        if(invasion){
            var urgent_tower = this.find_tower_needing_energy(creep);
            if(urgent_tower) return urgent_tower;
        }

        var spawn_and_extensions = cache.find(creep.room, FIND_MY_STRUCTURES, 'fillable', (structure) =>
            (structure.structureType == STRUCTURE_SPAWN || structure.structureType == STRUCTURE_EXTENSION) &&
            structure.store.getFreeCapacity(RESOURCE_ENERGY) > 0
        );
        var spawn_or_extension = creep.pos.findClosestByRange(spawn_and_extensions);
        if(spawn_or_extension) return spawn_or_extension;

        var tower = this.find_tower_needing_energy(creep);
        if(tower) return tower;

        var controller_depot = depot.find_built(creep.room);
        if(controller_depot && controller_depot.store.getFreeCapacity(RESOURCE_ENERGY) > 0){
            return controller_depot;
        }

        return silos.find_with_space(creep);
    },

    // Everything is full: drop the energy right next to the spawn for builders and upgraders
    drop_near_spawn: function(creep){
        var spawn = cache.spawn(creep.room);
        if(!spawn) return;

        var energy_near_spawn = _.sum(
            spawn.pos.findInRange(FIND_DROPPED_RESOURCES, this.drop_pile_range, {
                filter: (resource) => resource.resourceType == RESOURCE_ENERGY
            }),
            'amount'
        );
        if(energy_near_spawn >= this.drop_pile_cap){
            if(creep.pos.getRangeTo(spawn) > 3){
                move.to(creep, spawn, {range: 3});
            }
            return;
        }

        if(creep.pos.getRangeTo(spawn) > 1){
            move.to(creep, spawn, {range: 1, visualizePathStyle: {stroke: '#ffffff'}});
            return;
        }

        creep.drop(RESOURCE_ENERGY);
    },

    deliver: function(creep){
        var target = Game.getObjectById(creep.memory.delivery_target);
        var expired = Game.time - (creep.memory.delivery_time || 0) >= this.retarget_interval;
        var still_valid = target && target.store && target.store.getFreeCapacity(RESOURCE_ENERGY) > 0;

        if(!still_valid || expired){
            target = this.find_delivery_target(creep);
            creep.memory.delivery_target = target ? target.id : null;
            creep.memory.delivery_time = Game.time;
        }

        if(!target){
            this.drop_near_spawn(creep);
            return;
        }

        var result = creep.transfer(target, RESOURCE_ENERGY);
        if(result == ERR_NOT_IN_RANGE){
            move.to(creep, target, {visualizePathStyle: {stroke: '#ffffff'}});
        }
        else if(result == ERR_FULL){
            creep.memory.delivery_target = null;   // choose another next tick
        }
    },

    collect: function(creep){
        var assigned_source = Game.getObjectById(creep.memory.source);
        if(!assigned_source){
            assigned_source = this.choose_source(creep);
            if(!assigned_source) return;
            creep.memory.source = assigned_source.id;
        }

        var found = this.find_source_energy(assigned_source);
        var container_energy = found.container ? found.container.store[RESOURCE_ENERGY] : 0;
        var pile_energy = found.pile ? found.pile.amount : 0;

        if(container_energy == 0 && pile_energy == 0){
            if(creep.pos.getRangeTo(assigned_source) > 2){
                move.to(creep, assigned_source, {range: 2});
            }
            return;
        }

        if(pile_energy >= container_energy){
            if(creep.pickup(found.pile) == ERR_NOT_IN_RANGE){
                move.to(creep, found.pile, {visualizePathStyle: {stroke: '#ffaa00'}});
            }
        }
        else if(creep.withdraw(found.container, RESOURCE_ENERGY) == ERR_NOT_IN_RANGE){
            move.to(creep, found.container, {visualizePathStyle: {stroke: '#ffaa00'}});
        }
    },

    run: function(creep){
        if(creep.memory.delivering && creep.store.getUsedCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.delivering = false;
        }
        if(!creep.memory.delivering && creep.store.getFreeCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.delivering = true;
        }

        if(creep.memory.delivering) this.deliver(creep);
        else this.collect(creep);
    }
};

module.exports = carrier;