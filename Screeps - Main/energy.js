var silos = require('silos');
var cache = require('cache');
var move = require('move');

var energy = {
    spawn_pile_range: 4,    // dropped energy this close to the spawn counts as "near spawn"
    minimum_pile_size: 10,  // elsewhere, ignore tiny piles

    piles_near_spawn: function(room){
        var spawn = cache.spawn(room);
        if(!spawn) return [];

        return cache.once('piles_near_spawn:' + room.name, () =>
            spawn.pos.findInRange(FIND_DROPPED_RESOURCES, this.spawn_pile_range, {
                filter: (resource) => resource.resourceType == RESOURCE_ENERGY
            })
        );
    },

    piles_elsewhere: function(room){
        return cache.once('piles_elsewhere:' + room.name, () =>
            room.find(FIND_DROPPED_RESOURCES, {
                filter: (resource) =>
                    resource.resourceType == RESOURCE_ENERGY &&
                    resource.amount >= this.minimum_pile_size
            })
        );
    },

    pick_up: function(creep, pile){
        if(creep.pickup(pile) == ERR_NOT_IN_RANGE){
            move.to(creep, pile, 1);
        }
    },

    // Priority: dropped energy near spawn, silos, dropped energy elsewhere, then wait near the spawn
    collect: function(creep){
        var pile_near_spawn = creep.pos.findClosestByRange(this.piles_near_spawn(creep.room));
        if(pile_near_spawn){
            this.pick_up(creep, pile_near_spawn);
            return;
        }

        var silo_with_energy = silos.find_with_energy(creep);
        if(silo_with_energy){
            if(creep.withdraw(silo_with_energy, RESOURCE_ENERGY) == ERR_NOT_IN_RANGE){
                move.to(creep, silo_with_energy, 1);
            }
            return;
        }

        var pile_elsewhere = creep.pos.findClosestByRange(this.piles_elsewhere(creep.room));
        if(pile_elsewhere){
            this.pick_up(creep, pile_elsewhere);
            return;
        }

        var spawn = cache.spawn(creep.room);
        if(spawn && creep.pos.getRangeTo(spawn) > 3){
            move.to(creep, spawn, 3);
        }
    }
};

module.exports = energy;