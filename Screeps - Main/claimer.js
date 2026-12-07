var claimer = {
    run: function(creep){
        var target_room_name = creep.memory.target;
        if(!target_room_name) return;

        if(creep.room.name != target_room_name){
            creep.moveTo(new RoomPosition(25, 25, target_room_name), {
                range: 20,
                reusePath: 20,
                visualizePathStyle: {stroke: '#ff00ff'}
            });
            return;
        }

        var controller = creep.room.controller;
        if(!controller) return;

        var result = creep.claimController(controller);
        if(result == ERR_NOT_IN_RANGE){
            creep.moveTo(controller, {visualizePathStyle: {stroke: '#ff00ff'}});
        }
        else if(result != OK){
            console.log('Claimer: claimController failed with', result);
        }
    }
};

module.exports = claimer;