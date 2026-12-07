var expansion = require('expansion');

var pioneer = {
    run: function(creep){
        var target_room_name = creep.memory.target;
        if(!target_room_name) return;

        if(creep.room.name != target_room_name){
            creep.moveTo(new RoomPosition(25, 25, target_room_name), {
                range: 20,
                reusePath: 20,
                visualizePathStyle: {stroke: '#ffff00'}
            });
            return;
        }

        var room = creep.room;

        if(creep.memory.working && creep.store.getUsedCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.working = false;
        }
        if(!creep.memory.working && creep.store.getFreeCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.working = true;
        }

        if(!creep.memory.working){
            var nearest_source = creep.pos.findClosestByPath(FIND_SOURCES_ACTIVE);
            if(nearest_source && creep.harvest(nearest_source) == ERR_NOT_IN_RANGE){
                creep.moveTo(nearest_source, {visualizePathStyle: {stroke: '#ffaa00'}});
            }
            return;
        }

        var new_spawn = room.find(FIND_MY_SPAWNS)[0];

        if(!new_spawn){
            var spawn_site = room.find(FIND_MY_CONSTRUCTION_SITES, {
                filter: (site) => site.structureType == STRUCTURE_SPAWN
            })[0];

            if(!spawn_site){
                var tile = expansion.find_spawn_tile(room);
                if(tile) room.createConstructionSite(tile.x, tile.y, STRUCTURE_SPAWN, 'Outpost');
            }
            else{
                if(creep.build(spawn_site) == ERR_NOT_IN_RANGE){
                    creep.moveTo(spawn_site, {visualizePathStyle: {stroke: '#ffffff'}});
                }
                return;
            }
        }
        else if(new_spawn.store.getFreeCapacity(RESOURCE_ENERGY) > 0){
            // The new spawn starts empty and needs energy before it can build anything
            if(creep.transfer(new_spawn, RESOURCE_ENERGY) == ERR_NOT_IN_RANGE){
                creep.moveTo(new_spawn, {visualizePathStyle: {stroke: '#ffffff'}});
            }
            return;
        }

        // Nothing else to do: upgrade, which also keeps the controller from downgrading
        if(room.controller && creep.upgradeController(room.controller) == ERR_NOT_IN_RANGE){
            creep.moveTo(room.controller, {visualizePathStyle: {stroke: '#ffffff'}});
        }
    }
};

module.exports = pioneer;