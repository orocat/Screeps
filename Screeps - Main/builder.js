var energy = require('energy');
var sources = require('sources');
var cache = require('cache');
var carrier = require('carrier');
var move = require('move');

var builder = {
    retarget_interval: 50,
    build_range: 1,   // walk right up to the site

    // Lower number = built first
    priority_of: function(site){
        if(site.structureType == STRUCTURE_CONTAINER && sources.is_source_container_pos(site.pos)) return 0;
        if(site.structureType == STRUCTURE_EXTENSION) return 1;
        if(site.structureType == STRUCTURE_CONTAINER) return 2;
        if(site.structureType == STRUCTURE_TOWER) return 3;
        if(site.structureType == STRUCTURE_RAMPART) return 4;
        return 5;   // roads and everything else
    },

    find_site_to_build: function(creep, all_sites){
        var best_priority = _.min(_.map(all_sites, (site) => this.priority_of(site)));
        var best_sites = _.filter(all_sites, (site) => this.priority_of(site) == best_priority);

        return creep.pos.findClosestByRange(best_sites);
    },

    // Keep the current site until it is finished. Only switch if a higher-priority site has appeared.
    choose_site: function(creep, all_sites){
        var current_site = Game.getObjectById(creep.memory.build_target);
        var stale = Game.time - (creep.memory.build_target_time || 0) >= this.retarget_interval;

        if(current_site && !stale) return current_site;

        var best_site = this.find_site_to_build(creep, all_sites);
        creep.memory.build_target_time = Game.time;

        if(current_site && best_site && this.priority_of(current_site) <= this.priority_of(best_site)){
            return current_site;
        }

        creep.memory.build_target = best_site ? best_site.id : null;
        return best_site;
    },

    run: function(creep){
        var all_sites = cache.find(creep.room, FIND_MY_CONSTRUCTION_SITES);

        // Nothing to build: work as a temporary carrier
        if(all_sites.length == 0){
            if(!creep.memory.idle){
                creep.memory.idle = true;
                creep.memory.delivering = creep.store.getUsedCapacity(RESOURCE_ENERGY) > 0;
            }
            carrier.run(creep);
            return;
        }

        // A site appeared: go back to building with whatever energy is carried
        if(creep.memory.idle){
            creep.memory.idle = false;
            creep.memory.building = creep.store.getUsedCapacity(RESOURCE_ENERGY) > 0;
        }

        if(creep.memory.building && creep.store.getUsedCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.building = false;
        }
        if(!creep.memory.building && creep.store.getFreeCapacity(RESOURCE_ENERGY) == 0){
            creep.memory.building = true;
        }

        if(!creep.memory.building){
            energy.collect(creep);
            return;
        }

        var site = this.choose_site(creep, all_sites);
        if(!site) return;

        if(creep.build(site) == ERR_NOT_IN_RANGE){
            move.to(creep, site);
        }
    }
};

module.exports = builder;