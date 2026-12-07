var spawner = require('spawner');
var sources = require('sources');
var cache = require('cache');
var move = require('move');

var harvester = {
    choose_source: function(creep){
        var spawn = cache.spawn(creep.room);
        if(!spawn) return null;

        var creep_level = creep.memory.level || 0;
        var candidate_sources = spawner.target_sources(spawn, creep_level);

        var other_harvesters_with_a_source = _.filter(cache.creeps_of_role('harvester'), (other_creep) =>
            other_creep.memory.source && other_creep.name != creep.name
        );
        var harvesters_per_source = _.countBy(other_harvesters_with_a_source, (other_creep) => other_creep.memory.source);

        var sources_most_open_first = _.sortBy(candidate_sources, (source) =>
            -(spawner.harvesters_for_source(source, creep_level) - (harvesters_per_source[source.id] || 0))
        );

        return sources_most_open_first[0] || null;
    },

    run: function(creep){
        var assigned_source = Game.getObjectById(creep.memory.source);

        if(!assigned_source){
            assigned_source = this.choose_source(creep);
            if(!assigned_source) return;
            creep.memory.source = assigned_source.id;
        }

        // Take the container tile if it is free, so harvested energy lands in the container
        var container_tile = sources.container_position(assigned_source);
        var wants_tile = container_tile &&
                         creep.room.name == container_tile.roomName &&
                         !creep.pos.isEqualTo(container_tile) &&
                         container_tile.lookFor(LOOK_CREEPS).length == 0;

        var result = creep.harvest(assigned_source);

        if(result == OK){
            var harvested = Math.min(creep.getActiveBodyparts(WORK) * HARVEST_POWER, assigned_source.energy);
            cache.add_stat('harvested', harvested);
        }

        if(wants_tile){
            move.to(creep, container_tile, {visualizePathStyle: {stroke: '#ffaa00'}});
        }
        else if(result == ERR_NOT_IN_RANGE){
            move.to(creep, assigned_source, {visualizePathStyle: {stroke: '#ffaa00'}});
        }
    }
};

module.exports = harvester;