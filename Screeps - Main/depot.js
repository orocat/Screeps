var cache = require('cache');
var sources = require('sources');

var depot = {
    controller_range: 4,           // containers within this range of the controller belong to the depot, not the silos
    distance_from_controller: 2,   // the new container is placed this far from the controller

    find_built: function(room){
        if(!room.controller) return null;

        return cache.once('depot:' + room.name, () => {
            var containers = room.controller.pos.findInRange(FIND_STRUCTURES, this.controller_range, {
                filter: (structure) =>
                    structure.structureType == STRUCTURE_CONTAINER &&
                    !sources.is_source_container_pos(structure.pos)
            });

            return _.sortBy(containers, (container) => container.pos.getRangeTo(room.controller))[0] || null;
        });
    },

    find_planned: function(room){
        if(!room.controller) return null;

        return room.controller.pos.findInRange(FIND_MY_CONSTRUCTION_SITES, this.controller_range, {
            filter: (site) =>
                site.structureType == STRUCTURE_CONTAINER &&
                !sources.is_source_container_pos(site.pos)
        })[0] || null;
    },

    // Places one container beside the controller, on the free tile closest to the spawn
    plan: function(room){
        if(!room.controller || !room.controller.my) return;
        if(this.find_built(room) || this.find_planned(room)) return;

        var spawn = room.find(FIND_MY_SPAWNS)[0];
        var terrain = room.getTerrain();
        var candidate_tiles = [];

        for(var x_offset = -this.distance_from_controller; x_offset <= this.distance_from_controller; x_offset++){
            for(var y_offset = -this.distance_from_controller; y_offset <= this.distance_from_controller; y_offset++){
                if(Math.max(Math.abs(x_offset), Math.abs(y_offset)) != this.distance_from_controller) continue;

                var tile_x = room.controller.pos.x + x_offset;
                var tile_y = room.controller.pos.y + y_offset;
                if(tile_x < 2 || tile_x > 47 || tile_y < 2 || tile_y > 47) continue;
                if(terrain.get(tile_x, tile_y) == TERRAIN_MASK_WALL) continue;

                var things_on_tile = room.lookAt(tile_x, tile_y);
                if(!_.every(things_on_tile, (thing) => thing.type == 'terrain' || thing.type == 'creep')) continue;

                var distance_to_spawn = spawn ? new RoomPosition(tile_x, tile_y, room.name).getRangeTo(spawn) : 0;
                candidate_tiles.push({x: tile_x, y: tile_y, distance: distance_to_spawn});
            }
        }

        var best_tile = _.sortBy(candidate_tiles, (tile) => tile.distance)[0];
        if(!best_tile){
            console.log('Depot plan: no free tile beside the controller in', room.name);
            return;
        }

        var result = room.createConstructionSite(best_tile.x, best_tile.y, STRUCTURE_CONTAINER);
        if(result != OK) console.log('Depot plan: site failed with', result);
    }
};

module.exports = depot;