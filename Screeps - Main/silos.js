var depot = require('depot');
var sources = require('sources');
var cache = require('cache');

var silos = {
    area_radius: 11,                 // silos live within this range of the spawn
    minimum_distance_from_spawn: 8,  // outside the extension rings
    container_limit: 5,

    find_spawn: function(room){
        return cache.spawn(room);
    },

    // Containers near the controller or beside a source belong to the depot / sources, not the silos
    is_other_container: function(room, pos){
        return (room.controller && pos.inRangeTo(room.controller, depot.controller_range)) ||
               sources.is_source_container_pos(pos);
    },

    find_built: function(room){
        return cache.once('silos_built:' + room.name, () => {
            var spawn = this.find_spawn(room);
            if(!spawn) return [];

            return spawn.pos.findInRange(FIND_STRUCTURES, this.area_radius, {
                filter: (structure) =>
                    structure.structureType == STRUCTURE_CONTAINER &&
                    !this.is_other_container(room, structure.pos)
            });
        });
    },

    find_planned: function(room){
        var spawn = this.find_spawn(room);
        if(!spawn) return [];

        return spawn.pos.findInRange(FIND_MY_CONSTRUCTION_SITES, this.area_radius, {
            filter: (site) =>
                site.structureType == STRUCTURE_CONTAINER &&
                !this.is_other_container(room, site.pos)
        });
    },

    find_with_space: function(creep){
        var silos_with_space = _.filter(this.find_built(creep.room), (silo) =>
            silo.store.getFreeCapacity(RESOURCE_ENERGY) > 0
        );
        return creep.pos.findClosestByRange(silos_with_space);
    },

    find_with_energy: function(creep){
        var silos_with_energy = _.filter(this.find_built(creep.room), (silo) =>
            silo.store[RESOURCE_ENERGY] > 0
        );
        return creep.pos.findClosestByRange(silos_with_energy);
    },

    find_free_tile: function(spawn){
        var room = spawn.room;
        var terrain = room.getTerrain();
        var candidate_tiles = [];

        for(var x_offset = -this.area_radius; x_offset <= this.area_radius; x_offset++){
            for(var y_offset = -this.area_radius; y_offset <= this.area_radius; y_offset++){
                var tile_x = spawn.pos.x + x_offset;
                var tile_y = spawn.pos.y + y_offset;

                if(tile_x < 2 || tile_x > 47 || tile_y < 2 || tile_y > 47) continue;

                var distance_from_spawn = Math.max(Math.abs(x_offset), Math.abs(y_offset));
                if(distance_from_spawn < this.minimum_distance_from_spawn) continue;
                if(terrain.get(tile_x, tile_y) == TERRAIN_MASK_WALL) continue;

                var tile_position = new RoomPosition(tile_x, tile_y, room.name);
                if(this.is_other_container(room, tile_position)) continue;

                var things_on_tile = room.lookAt(tile_x, tile_y);
                if(!_.every(things_on_tile, (thing) => thing.type == 'terrain')) continue;

                candidate_tiles.push({x: tile_x, y: tile_y, distance: distance_from_spawn});
            }
        }

        return _.sortBy(candidate_tiles, (tile) => tile.distance)[0] || null;
    },

    // Plans one new silo at a time. Returns true once every wanted silo is built.
    plan: function(spawn, desired_amount){
        var total_allowed = Math.min(desired_amount || 0, this.container_limit);
        var built_amount = this.find_built(spawn.room).length;
        var planned_amount = this.find_planned(spawn.room).length;

        if(built_amount >= total_allowed) return true;
        if(planned_amount > 0) return false;

        var tile = this.find_free_tile(spawn);
        if(!tile){
            console.log("Silo plan: no free tile within", this.area_radius, "of the spawn");
            return false;
        }

        var result = spawn.room.createConstructionSite(tile.x, tile.y, STRUCTURE_CONTAINER);
        if(result != OK){
            console.log("Silo plan: site at", tile.x + "," + tile.y, "failed with", result);
        }
        return false;
    }
};

module.exports = silos;