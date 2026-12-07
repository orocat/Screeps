var towers = {
    // Corners of the free aisles at distance 3 and 5, so they never block extension access
    position_offsets: [[3, 3], [3, -3], [-3, 3], [-3, -3], [5, 5], [5, -5], [-5, 5], [-5, -5]],
    repair_below_fraction: 0.75,
    energy_reserve_fraction: 0.5,   // repairs only happen above this, the rest is kept for defense

    find_positions: function(spawn){
        var terrain = spawn.room.getTerrain();
        var positions = [];

        for(var i = 0; i < this.position_offsets.length; i++){
            var tile_x = spawn.pos.x + this.position_offsets[i][0];
            var tile_y = spawn.pos.y + this.position_offsets[i][1];

            if(tile_x < 2 || tile_x > 47 || tile_y < 2 || tile_y > 47) continue;
            if(terrain.get(tile_x, tile_y) == TERRAIN_MASK_WALL) continue;

            positions.push({x: tile_x, y: tile_y});
        }

        return positions;
    },

    // Plans towers up to min(controller allowance, desired_amount)
    plan: function(spawn, desired_amount){
        var room = spawn.room;
        if(!room.controller) return;

        var allowed_by_controller = CONTROLLER_STRUCTURES[STRUCTURE_TOWER][room.controller.level] || 0;
        var target_amount = Math.min(allowed_by_controller, desired_amount);
        if(target_amount == 0) return;

        var positions = this.find_positions(spawn);
        var built_amount = 0;
        var planned_amount = 0;
        var free_positions = [];

        for(var i = 0; i < positions.length; i++){
            var things_on_tile = room.lookAt(positions[i].x, positions[i].y);

            var has_tower = _.some(things_on_tile, (thing) =>
                thing.type == 'structure' && thing.structure.structureType == STRUCTURE_TOWER);
            var has_tower_site = _.some(things_on_tile, (thing) =>
                thing.type == 'constructionSite' && thing.constructionSite.structureType == STRUCTURE_TOWER);
            var is_free = _.every(things_on_tile, (thing) => thing.type == 'terrain' || thing.type == 'creep');

            if(has_tower) built_amount++;
            else if(has_tower_site) planned_amount++;
            else if(is_free) free_positions.push(positions[i]);
        }

        var still_needed = target_amount - built_amount - planned_amount;
        for(var j = 0; j < free_positions.length && still_needed > 0; j++){
            var result = room.createConstructionSite(free_positions[j].x, free_positions[j].y, STRUCTURE_TOWER);
            if(result == OK){
                still_needed--;
            }
            else if(result == ERR_FULL){
                break;
            }
            else{
                console.log("Tower plan: site at", free_positions[j].x + "," + free_positions[j].y, "failed with", result);
            }
        }
    },

    find_repair_target: function(tower){
        var room_memory = tower.room.memory;
        var target = Game.getObjectById(room_memory.tower_repair_target);

        if(target && target.hits < target.hitsMax) return target;

        room_memory.tower_repair_target = null;
        if(Game.time % 10 != 0) return null;   // only scan every 10 ticks

        var damaged_structures = tower.room.find(FIND_STRUCTURES, {
            filter: (structure) =>
                (structure.structureType == STRUCTURE_ROAD || structure.structureType == STRUCTURE_CONTAINER) &&
                structure.hits < structure.hitsMax * this.repair_below_fraction
        });
        var most_damaged = _.sortBy(damaged_structures, (structure) => structure.hits / structure.hitsMax)[0];

        if(most_damaged){
            room_memory.tower_repair_target = most_damaged.id;
            return most_damaged;
        }
        return null;
    },

    run: function(tower){
        var hostile_creeps = cache.find(tower.room, FIND_HOSTILE_CREEPS);

        if(hostile_creeps.length > 0){
            var hostile_healers = _.filter(hostile_creeps, (hostile) => _.some(hostile.body, (part) => part.type == HEAL));
            var targets = hostile_healers.length > 0 ? hostile_healers : hostile_creeps;
            tower.attack(tower.pos.findClosestByRange(targets));
            return;
        }

        var wounded_creeps = cache.find(tower.room, FIND_MY_CREEPS, 'wounded', (creep) => creep.hits < creep.hitsMax);
        if(wounded_creeps.length > 0){
            tower.heal(tower.pos.findClosestByRange(wounded_creeps));
            return;
        }

        if(tower.store[RESOURCE_ENERGY] < TOWER_ENERGY_COST) return;

        if(Game.time % 5 == 0){
            var fresh_ramparts = cache.find(tower.room, FIND_MY_STRUCTURES, 'fresh_ramparts', (structure) =>
                structure.structureType == STRUCTURE_RAMPART && structure.hits < 1000
            );
            if(fresh_ramparts.length > 0){
                tower.repair(fresh_ramparts[0]);
                return;
            }
        }

        var reserve = tower.store.getCapacity(RESOURCE_ENERGY) * this.energy_reserve_fraction;
        if(tower.store[RESOURCE_ENERGY] < reserve) return;

        var repair_target = this.find_repair_target(tower);
        if(repair_target) tower.repair(repair_target);
    },

    run_all: function(){
        for(var structure_id in Game.structures){
            var structure = Game.structures[structure_id];
            if(structure.structureType == STRUCTURE_TOWER){
                this.run(structure);
            }
        }
    }
};

module.exports = towers;