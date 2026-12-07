var expansion = require('expansion');

var scout = {
    run: function(creep){
        // Arrived: record what the room holds, then pick the next one
        if(creep.memory.target_room && creep.room.name == creep.memory.target_room){
            expansion.record_room(creep.room);
            creep.memory.target_room = null;
        }

        if(!creep.memory.target_room){
            creep.memory.target_room = expansion.rooms_to_scout(creep.memory.home)[0] || null;
        }

        var target_room_name = creep.memory.target_room;

        if(!target_room_name){
            // Everything scouted: wait near the spawn
            var home_room = Game.rooms[creep.memory.home];
            var spawn = home_room ? home_room.find(FIND_MY_SPAWNS)[0] : null;
            if(spawn && creep.pos.getRangeTo(spawn) > 5){
                creep.moveTo(spawn, {range: 5});
            }
            return;
        }

        var move_result = creep.moveTo(new RoomPosition(25, 25, target_room_name), {
            range: 20,
            reusePath: 20,
            visualizePathStyle: {stroke: '#00ffff'}
        });

        if(move_result == ERR_NO_PATH){
            creep.memory.path_failures = (creep.memory.path_failures || 0) + 1;

            if(creep.memory.path_failures >= 3){
                expansion.mark_unreachable(target_room_name);
                creep.memory.target_room = null;
                creep.memory.path_failures = 0;
            }
        }
        else{
            creep.memory.path_failures = 0;
        }
    }
};

module.exports = scout;