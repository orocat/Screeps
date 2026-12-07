var energy = require('energy');
var depot = require('depot');
var move = require('move');

var upgrader = {
    // Stationary mode: stand beside the controller container, withdraw and upgrade in the same tick
    run_at_depot: function(creep, controller, controller_depot){
        var energy_carried = creep.store[RESOURCE_ENERGY];

        if(energy_carried > 0){
            if(creep.upgradeController(controller) == ERR_NOT_IN_RANGE){
                move.to(creep, controller, {range: 3});
            }
        }

        if(creep.store.getFreeCapacity(RESOURCE_ENERGY) > 0 && controller_depot.store[RESOURCE_ENERGY] > 0){
            if(creep.pos.isNearTo(controller_depot)){
                creep.withdraw(controller_depot, RESOURCE_ENERGY);
            }
            else if(energy_carried == 0){
                move.to(creep, controller_depot);
            }
        }
        else if(energy_carried == 0 && !creep.pos.isNearTo(controller_depot)){
            move.to(creep, controller_depot);   // empty container: wait beside it
        }
    },

    run: function(creep){
        var controller = creep.room.controller;
        if(!controller) return;

        var controller_depot = depot.find_built(creep.room);
        if(controller_depot){
            this.run_at_depot(creep, controller, controller_depot);
            return;
        }

        // No container yet: fetch energy and walk to the controller
        if(creep.memory.upgrading && creep.store.getUsedCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.upgrading = false;
        }
        if(!creep.memory.upgrading && creep.store.getFreeCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.upgrading = true;
        }

        if(creep.memory.upgrading){
            if(creep.upgradeController(controller) == ERR_NOT_IN_RANGE){
                move.to(creep, controller, {visualizePathStyle: {stroke: '#ffffff'}});
            }
        }
        else{
            energy.collect(creep);
        }
    }
};

module.exports = upgrader;