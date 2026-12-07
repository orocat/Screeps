var cache = require('cache');

var sources = {
    registry: function(){
        Memory.source_containers = Memory.source_containers || {};
        return Memory.source_containers;
    },

    // Walkable tile beside the source that is closest to the spawn (chosen once, terrain never changes)
    choose_tile: function(source){
        var room = source.room;
        var terrain = room.getTerrain();
        var spawn = cache.spawn(room);
        var anchor = spawn || room.controller || null;
        var best_tile = null;
        var best_distance = Infinity;

        for(var x_offset = -1; x_offset <= 1; x_offset++){
            for(var y_offset = -1; y_offset <= 1; y_offset++){
                if(x_offset == 0 && y_offset == 0) continue;

                var tile_x = source.pos.x + x_offset;
                var tile_y = source.pos.y + y_offset;
                if(tile_x < 1 || tile_x > 48 || tile_y < 1 || tile_y > 48) continue;
                if(terrain.get(tile_x, tile_y) == TERRAIN_MASK_WALL) continue;

                var distance = anchor
                    ? Math.max(Math.abs(tile_x - anchor.pos.x), Math.abs(tile_y - anchor.pos.y))
                    : 0;

                if(distance < best_distance){
                    best_distance = distance;
                    best_tile = {x: tile_x, y: tile_y};
                }
            }
        }

        return best_tile;
    },

    container_position: function(source){
        var registry = this.registry();
        var entry = registry[source.id];

        if(!entry){
            var tile = this.choose_tile(source);
            if(!tile) return null;

            entry = {x: tile.x, y: tile.y, room: source.room.name};
            registry[source.id] = entry;
        }

        return new RoomPosition(entry.x, entry.y, entry.room);
    },

    // True if this position is (or will be) a source container, so silos and the depot ignore it
    is_source_container_pos: function(pos){
        var registry = this.registry();

        for(var source_id in registry){
            var entry = registry[source_id];
            if(entry.x == pos.x && entry.y == pos.y && entry.room == pos.roomName) return true;
        }
        return false;
    },

    find_container: function(source){
        return cache.once('source_container:' + source.id, () => {
            var position = this.container_position(source);
            if(!position) return null;

            return _.find(position.lookFor(LOOK_STRUCTURES), (structure) =>
                structure.structureType == STRUCTURE_CONTAINER
            ) || null;
        });
    },

    // Queues a container beside each given source
    plan: function(room, source_list){
        for(var i = 0; i < source_list.length; i++){
            var position = this.container_position(source_list[i]);
            if(!position) continue;

            var structures = position.lookFor(LOOK_STRUCTURES);
            var sites = position.lookFor(LOOK_CONSTRUCTION_SITES);

            var has_container = _.some(structures, (structure) => structure.structureType == STRUCTURE_CONTAINER);
            var has_container_site = _.some(sites, (site) => site.structureType == STRUCTURE_CONTAINER);
            if(has_container || has_container_site) continue;

            // A queued road on this tile would block the container, so clear it (it is re-queued elsewhere)
            _.forEach(sites, (site) => site.remove());

            var blocked = _.some(structures, (structure) =>
                structure.structureType != STRUCTURE_ROAD && structure.structureType != STRUCTURE_RAMPART
            );
            if(blocked){
                console.log('Sources: tile', position.x + ',' + position.y, 'beside a source is blocked');
                continue;
            }

            var result = room.createConstructionSite(position, STRUCTURE_CONTAINER);
            if(result != OK && result != ERR_INVALID_TARGET){
                console.log('Sources: container site at', position.x + ',' + position.y, 'failed with', result);
            }
        }
    }
};

module.exports = sources;