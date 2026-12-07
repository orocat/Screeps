var healer = {
    rally_range: 4,

    run: function(creep){
        var wounded_creeps = creep.room.find(FIND_MY_CREEPS, {filter: (other) => other.hits < other.hitsMax});

        if(wounded_creeps.length > 0){
            var patient = _.sortBy(wounded_creeps, (other) => other.hits / other.hitsMax)[0];
            var range_to_patient = creep.pos.getRangeTo(patient);

            if(range_to_patient <= 1){
                creep.heal(patient);
            }
            else{
                if(range_to_patient <= 3) creep.rangedHeal(patient);
                creep.moveTo(patient, {visualizePathStyle: {stroke: '#00ff00'}});
            }
            return;
        }

        // Nobody hurt: stay close to a soldier, or wait near the spawn
        var soldiers = _.filter(creep.room.find(FIND_MY_CREEPS), (other) => other.memory.role == 'soldier');
        var closest_soldier = creep.pos.findClosestByRange(soldiers);

        if(closest_soldier){
            if(creep.pos.getRangeTo(closest_soldier) > 2){
                creep.moveTo(closest_soldier, {range: 2});
            }
            return;
        }

        var spawn = creep.room.find(FIND_MY_SPAWNS)[0];
        if(spawn && creep.pos.getRangeTo(spawn) > this.rally_range){
            creep.moveTo(spawn, {range: this.rally_range});
        }
    }
};

module.exports = healer;