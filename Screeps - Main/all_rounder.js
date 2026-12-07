var all_rounder = {
    run: function(creep){
        if(creep.memory.delivering && creep.store.getUsedCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.delivering = false;
        }
        if(!creep.memory.delivering && creep.store.getFreeCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.delivering = true;
        }

        if(creep.memory.delivering){
            var delivery_target = creep.pos.findClosestByPath(FIND_MY_STRUCTURES, {
                filter: (structure) =>
                    (structure.structureType == STRUCTURE_SPAWN || structure.structureType == STRUCTURE_EXTENSION) &&
                    structure.store.getFreeCapacity(RESOURCE_ENERGY) > 0
            });

            if(delivery_target){
                if(creep.transfer(delivery_target, RESOURCE_ENERGY) == ERR_NOT_IN_RANGE){
                    creep.moveTo(delivery_target, {visualizePathStyle: {stroke: '#ffffff'}});
                }
            }
            else if(creep.room.controller){
                // Spawn and extensions are full, so put the energy into the controller
                if(creep.upgradeController(creep.room.controller) == ERR_NOT_IN_RANGE){
                    creep.moveTo(creep.room.controller, {visualizePathStyle: {stroke: '#ffffff'}});
                }
            }
        }
        else{
            var nearest_source = creep.pos.findClosestByPath(FIND_SOURCES_ACTIVE);
            if(nearest_source && creep.harvest(nearest_source) == ERR_NOT_IN_RANGE){
                creep.moveTo(nearest_source, {visualizePathStyle: {stroke: '#ffaa00'}});
            }
        }
    }
};

module.exports = all_rounder;