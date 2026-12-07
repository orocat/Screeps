var spawner = require('spawner');
var silos = require('silos');
var extensions = require('extensions');
var towers = require('towers');
var depot = require('depot');
var sources = require('sources');
var defence = require('defence');
var cache = require('cache');

var planner = {
    road_site_ceiling: 60,        // roads stop being queued above this many sites
    container_cap: 5,             // the game's limit on containers per room
    road_replan_interval: 100,
    extension_recheck: 200,       // finished extensions are re-verified this often
    road_paths: {},               // path steps are static, so they are kept between ticks

    plan_roads: function(spawn){
        var room = spawn.room;
        var sites_in_use = cache.find(room, FIND_MY_CONSTRUCTION_SITES).length;
        if(sites_in_use >= this.road_site_ceiling) return;

        var reserved_positions = extensions.find_ring_positions(spawn).concat(towers.find_positions(spawn));
        var avoid_reserved_tiles = function(room_name, cost_matrix){
            for(var i = 0; i < reserved_positions.length; i++){
                cost_matrix.set(reserved_positions[i].x, reserved_positions[i].y, 255);
            }
            return cost_matrix;
        };

        var road_destinations = cache.find(room, FIND_SOURCES).slice();
        if(room.controller) road_destinations.push(room.controller);

        for(var i = 0; i < road_destinations.length; i++){
            var path_key = room.name + ':' + road_destinations[i].id;
            var path_steps = this.road_paths[path_key];

            if(!path_steps){
                path_steps = _.map(
                    room.findPath(spawn.pos, road_destinations[i].pos, {
                        ignoreCreeps: true,
                        range: 1,
                        costCallback: avoid_reserved_tiles
                    }),
                    (step) => ({x: step.x, y: step.y})
                );
                this.road_paths[path_key] = path_steps;
            }

            for(var j = 0; j < path_steps.length; j++){
                if(sites_in_use >= this.road_site_ceiling) return;

                var result = room.createConstructionSite(path_steps[j].x, path_steps[j].y, STRUCTURE_ROAD);
                if(result == OK) sites_in_use++;
                else if(result == ERR_FULL) return;
            }
        }
    },

    plan_extensions: function(spawn){
        var room = spawn.room;
        if(!room.controller) return;

        var finished_at_level = room.memory.extensions_done;
        if(finished_at_level === room.controller.level && Game.time % this.extension_recheck != 0) return;

        var all_built = extensions.plan(spawn);
        room.memory.extensions_done = all_built ? room.controller.level : null;
    },

    run: function(spawn){
        var phase = Game.time % 20;
        if(phase % 5 != 0) return;   // one planning step every 5 ticks

        var room = spawn.room;
        var level = (Memory.room_levels && Memory.room_levels[room.name]) || 0;
        var source_list = cache.find(room, FIND_SOURCES);

        if(phase == 0){
            // Source containers first, then extensions
            sources.plan(room, spawner.target_sources(spawn, level));
            this.plan_extensions(spawn);
        }
        else if(phase == 5){
            // Containers share a cap of 5: one per source, one at the controller, the rest are silos
            var silo_allowed = Math.max(0, this.container_cap - source_list.length - 1);
            silos.plan(spawn, Math.min(spawner.levels[level].storage_silos, silo_allowed));
            depot.plan(room);
        }
        else if(phase == 10){
            towers.plan(spawn, level == 0 ? 1 : Infinity);
            defence.plan(room);
        }
        else if(phase == 15 && Game.time % this.road_replan_interval == 15){
            this.plan_roads(spawn);
        }
    }
};

module.exports = planner;