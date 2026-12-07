var extensions = {
    ring_distances: [2, 4, 6],   // aisles at 3 and 5 stay free so carriers can reach every extension

    // Every buildable ring tile, inner ring first. The 4 straight-line tiles stay open as gates.
    find_ring_positions: function(spawn){
        var terrain = spawn.room.getTerrain();
        var ring_positions = [];

        for(var r = 0; r < this.ring_distances.length; r++){
            var ring_distance = this.ring_distances[r];

            for(var x_offset = -ring_distance; x_offset <= ring_distance; x_offset++){
                for(var y_offset = -ring_distance; y_offset <= ring_distance; y_offset++){
                    if(Math.max(Math.abs(x_offset), Math.abs(y_offset)) != ring_distance) continue;
                    if(x_offset == 0 || y_offset == 0) continue;   // gates

                    var tile_x = spawn.pos.x + x_offset;
                    var tile_y = spawn.pos.y + y_offset;
                    if(tile_x < 2 || tile_x > 47 || tile_y < 2 || tile_y > 47) continue;
                    if(terrain.get(tile_x, tile_y) == TERRAIN_MASK_WALL) continue;

                    ring_positions.push({x: tile_x, y: tile_y});
                }
            }
        }

        return ring_positions;
    },

    // Plans extensions up to what the controller level allows.
    // Returns true once every extension we want is built.
    plan: function(spawn){
        var room = spawn.room;
        if(!room.controller) return true;

        var allowed_by_controller = CONTROLLER_STRUCTURES[STRUCTURE_EXTENSION][room.controller.level] || 0;
        var ring_positions = this.find_ring_positions(spawn);
        var target_amount = Math.min(allowed_by_controller, ring_positions.length);

        var built_amount = 0;
        var planned_amount = 0;
        var free_positions = [];

        for(var i = 0; i < ring_positions.length; i++){
            var position = ring_positions[i];
            var things_on_tile = room.lookAt(position.x, position.y);

            var has_extension = _.some(things_on_tile, (thing) =>
                thing.type == 'structure' && thing.structure.structureType == STRUCTURE_EXTENSION);
            var has_extension_site = _.some(things_on_tile, (thing) =>
                thing.type == 'constructionSite' && thing.constructionSite.structureType == STRUCTURE_EXTENSION);
            var is_free = _.every(things_on_tile, (thing) => thing.type == 'terrain' || thing.type == 'creep');

            if(has_extension) built_amount++;
            else if(has_extension_site) planned_amount++;
            else if(is_free) free_positions.push(position);
        }

        var still_needed = target_amount - built_amount - planned_amount;
        for(var j = 0; j < free_positions.length && still_needed > 0; j++){
            var result = room.createConstructionSite(free_positions[j].x, free_positions[j].y, STRUCTURE_EXTENSION);
            if(result == OK){
                still_needed--;
            }
            else if(result == ERR_FULL){
                break;
            }
            else{
                console.log("Extension plan: site at", free_positions[j].x + "," + free_positions[j].y, "failed with", result);
            }
        }

        return built_amount >= target_amount;
    }
};

module.exports = extensions;var extensions = {
    ring_distances: [2, 4, 6],   // aisles at 3 and 5 stay free so carriers can reach every extension

    // Every buildable ring tile, inner ring first. The 4 straight-line tiles stay open as gates.
    find_ring_positions: function(spawn){
        var terrain = spawn.room.getTerrain();
        var ring_positions = [];

        for(var r = 0; r < this.ring_distances.length; r++){
            var ring_distance = this.ring_distances[r];

            for(var x_offset = -ring_distance; x_offset <= ring_distance; x_offset++){
                for(var y_offset = -ring_distance; y_offset <= ring_distance; y_offset++){
                    if(Math.max(Math.abs(x_offset), Math.abs(y_offset)) != ring_distance) continue;
                    if(x_offset == 0 || y_offset == 0) continue;   // gates

                    var tile_x = spawn.pos.x + x_offset;
                    var tile_y = spawn.pos.y + y_offset;
                    if(tile_x < 2 || tile_x > 47 || tile_y < 2 || tile_y > 47) continue;
                    if(terrain.get(tile_x, tile_y) == TERRAIN_MASK_WALL) continue;

                    ring_positions.push({x: tile_x, y: tile_y});
                }
            }
        }

        return ring_positions;
    },

    // Plans extensions up to what the controller level allows.
    // Returns true once every extension we want is built.
    plan: function(spawn){
        var room = spawn.room;
        if(!room.controller) return true;

        var allowed_by_controller = CONTROLLER_STRUCTURES[STRUCTURE_EXTENSION][room.controller.level] || 0;
        var ring_positions = this.find_ring_positions(spawn);
        var target_amount = Math.min(allowed_by_controller, ring_positions.length);

        var built_amount = 0;
        var planned_amount = 0;
        var free_positions = [];

        for(var i = 0; i < ring_positions.length; i++){
            var position = ring_positions[i];
            var things_on_tile = room.lookAt(position.x, position.y);

            var has_extension = _.some(things_on_tile, (thing) =>
                thing.type == 'structure' && thing.structure.structureType == STRUCTURE_EXTENSION);
            var has_extension_site = _.some(things_on_tile, (thing) =>
                thing.type == 'constructionSite' && thing.constructionSite.structureType == STRUCTURE_EXTENSION);
            var is_free = _.every(things_on_tile, (thing) => thing.type == 'terrain' || thing.type == 'creep');

            if(has_extension) built_amount++;
            else if(has_extension_site) planned_amount++;
            else if(is_free) free_positions.push(position);
        }

        var still_needed = target_amount - built_amount - planned_amount;
        for(var j = 0; j < free_positions.length && still_needed > 0; j++){
            var result = room.createConstructionSite(free_positions[j].x, free_positions[j].y, STRUCTURE_EXTENSION);
            if(result == OK){
                still_needed--;
            }
            else if(result == ERR_FULL){
                break;
            }
            else{
                console.log("Extension plan: site at", free_positions[j].x + "," + free_positions[j].y, "failed with", result);
            }
        }

        return built_amount >= target_amount;
    }
};

module.exports = extensions;