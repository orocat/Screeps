var expansion = require('expansion');

var entourage = {
    gather_range: 4,   // forming: wait this close to the home spawn
    leash: 3,          // marching: the leader waits if anyone is further than this

    find_leader: function(members){
        return _.find(members, (member) => member.memory.kind == 'claimer') ||
               _.find(members, (member) => member.memory.kind == 'builder') ||
               members[0];
    },

    go_to_room: function(creep, room_name){
        creep.moveTo(new RoomPosition(25, 25, room_name), {
            range: 20,
            reusePath: 20,
            routeCallback: expansion.route_callback
        });
    },

    // Forming: wait beside the home spawn
    gather: function(creep){
        var home_room = Game.rooms[creep.memory.home];
        var home_spawn = home_room ? home_room.find(FIND_MY_SPAWNS)[0] : null;
        if(!home_spawn) return;

        if(creep.pos.roomName != home_spawn.pos.roomName || creep.pos.getRangeTo(home_spawn) > this.gather_range){
            creep.moveTo(home_spawn, {range: this.gather_range});
        }
    },

    // Marching: the leader sets the pace, everyone else follows
    march: function(creep, group){
        var members = expansion.members(group);
        var leader = this.find_leader(members);
        if(!leader) return;

        if(creep.name != leader.name){
            if(creep.pos.roomName != leader.pos.roomName || creep.pos.getRangeTo(leader) > 1){
                creep.moveTo(leader, {range: 1, reusePath: 5, visualizePathStyle: {stroke: '#ff00ff'}});
            }
            return;
        }

        // Leader waits for stragglers
        var someone_behind = _.some(members, (member) =>
            member.name != creep.name &&
            (member.spawning || member.pos.roomName != creep.pos.roomName || member.pos.getRangeTo(creep) > this.leash)
        );
        if(someone_behind) return;

        if(creep.room.name != group.target){
            this.go_to_room(creep, group.target);
            return;
        }

        var controller = creep.room.controller;
        if(!controller) return;

        if(creep.memory.kind == 'claimer'){
            var result = creep.claimController(controller);
            if(result == ERR_NOT_IN_RANGE){
                creep.moveTo(controller, {visualizePathStyle: {stroke: '#ff00ff'}});
            }
            else if(result != OK){
                console.log('Entourage: claimController failed with', result);
            }
        }
        else if(creep.pos.getRangeTo(controller) > 3){
            creep.moveTo(controller, {range: 3});
        }
    },

    // The source closest to where the new spawn will stand
    find_work_source: function(creep){
        var tile = expansion.find_spawn_tile(creep.room);
        var anchor = tile ? new RoomPosition(tile.x, tile.y, creep.room.name) : creep.pos;
        return anchor.findClosestByRange(FIND_SOURCES);
    },

    harvester_work: function(creep){
        var source = Game.getObjectById(creep.memory.source);
        if(!source){
            source = this.find_work_source(creep);
            if(!source) return;
            creep.memory.source = source.id;
        }

        if(creep.harvest(source) == ERR_NOT_IN_RANGE){
            creep.moveTo(source, {visualizePathStyle: {stroke: '#ffaa00'}});
        }
    },

    // Picks energy off the ground and hands it to the builder, or to the spawn once it exists
    carrier_work: function(creep, group){
        var room = creep.room;
        var new_spawn = room.find(FIND_MY_SPAWNS)[0];
        var builder = _.find(expansion.members(group), (member) => member.memory.kind == 'builder');

        if(creep.memory.delivering && creep.store.getUsedCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.delivering = false;
        }
        if(!creep.memory.delivering && creep.store.getFreeCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.delivering = true;
        }

        if(creep.memory.delivering){
            var recipient = (new_spawn && new_spawn.store.getFreeCapacity(RESOURCE_ENERGY) > 0) ? new_spawn : builder;
            if(!recipient) return;

            if(recipient.store.getFreeCapacity(RESOURCE_ENERGY) == 0){
                if(creep.pos.getRangeTo(recipient) > 2) creep.moveTo(recipient, {range: 2});
                return;   // recipient is full, wait beside it
            }

            if(creep.transfer(recipient, RESOURCE_ENERGY) == ERR_NOT_IN_RANGE){
                creep.moveTo(recipient, {visualizePathStyle: {stroke: '#ffffff'}});
            }
            return;
        }

        var pile = creep.pos.findClosestByRange(FIND_DROPPED_RESOURCES, {
            filter: (resource) => resource.resourceType == RESOURCE_ENERGY
        });
        if(pile){
            if(creep.pickup(pile) == ERR_NOT_IN_RANGE){
                creep.moveTo(pile, {visualizePathStyle: {stroke: '#ffaa00'}});
            }
            return;
        }

        var harvester = _.find(expansion.members(group), (member) => member.memory.kind == 'harvester');
        if(harvester && creep.pos.getRangeTo(harvester) > 2){
            creep.moveTo(harvester, {range: 2});
        }
    },

    // Places the spawn site, builds it, and keeps itself supplied
    builder_work: function(creep){
        var room = creep.room;
        var new_spawn = room.find(FIND_MY_SPAWNS)[0];
        var spawn_site = room.find(FIND_MY_CONSTRUCTION_SITES, {
            filter: (site) => site.structureType == STRUCTURE_SPAWN
        })[0];

        if(!new_spawn && !spawn_site){
            var tile = expansion.find_spawn_tile(room);
            if(tile){
                var result = room.createConstructionSite(tile.x, tile.y, STRUCTURE_SPAWN, 'Outpost_' + room.name);
                if(result != OK) console.log('Entourage: spawn site failed with', result);
            }
            return;
        }

        if(creep.memory.building && creep.store.getUsedCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.building = false;
        }
        if(!creep.memory.building && creep.store.getFreeCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.building = true;
        }

        if(creep.memory.building){
            if(spawn_site){
                if(creep.build(spawn_site) == ERR_NOT_IN_RANGE){
                    creep.moveTo(spawn_site, {visualizePathStyle: {stroke: '#ffffff'}});
                }
            }
            else if(room.controller && creep.upgradeController(room.controller) == ERR_NOT_IN_RANGE){
                creep.moveTo(room.controller);
            }
            return;
        }

        var pile = creep.pos.findClosestByRange(FIND_DROPPED_RESOURCES, {
            filter: (resource) => resource.resourceType == RESOURCE_ENERGY
        });
        if(pile){
            if(creep.pickup(pile) == ERR_NOT_IN_RANGE){
                creep.moveTo(pile, {visualizePathStyle: {stroke: '#ffaa00'}});
            }
            return;
        }

        var source = this.find_work_source(creep);
        if(source && creep.harvest(source) == ERR_NOT_IN_RANGE){
            creep.moveTo(source, {visualizePathStyle: {stroke: '#ffaa00'}});
        }
    },

    claimer_work: function(creep){
        var controller = creep.room.controller;
        if(!controller) return;

        if(!controller.my){
            if(creep.claimController(controller) == ERR_NOT_IN_RANGE) creep.moveTo(controller);
        }
        else if(creep.pos.getRangeTo(controller) > 3){
            creep.moveTo(controller, {range: 3});
        }
    },

    run: function(creep){
        if(creep.spawning) return;

        creep.memory.last_ttl = creep.ticksToLive;
        creep.memory.last_room = creep.room.name;

        var group = Memory.expansion ? Memory.expansion.group : null;

        // The group no longer exists: join the home economy
        if(!group || creep.memory.group != group.id){
            expansion.adopt(creep, creep.memory.home);
            return;
        }

        if(group.phase == 'forming') return this.gather(creep);
        if(group.phase == 'marching') return this.march(creep, group);

        // Founding: replacements built later arrive alone, so send everyone to the target first
        if(creep.room.name != group.target){
            this.go_to_room(creep, group.target);
            return;
        }

        var work = this[creep.memory.kind + '_work'];
        if(work) work.call(this, creep, group);
    }
};

module.exports = entourage;